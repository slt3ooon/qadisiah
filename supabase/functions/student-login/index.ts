import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, getClientIp, sha256Identifier, verifyTurnstile } from '../_shared/security.ts'
import { hashPassword, verifyPassword } from '../_shared/password.ts'
import { checkLegacyStudent } from '../_shared/qadisiyah-legacy.ts'
import { schoolStudentTable } from '../_shared/school-project.ts'

const studentTable = schoolStudentTable(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SCHOOL_STUDENT_TABLE') === 'khofi_students')

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const { national_id: nationalId, username, password, new_password: newPassword, school_code: schoolCode, captcha_token: captchaToken } = await req.json().catch(() => ({}))
    const alias = typeof username === 'string' ? username.trim().toLowerCase() : ''
    const school = typeof schoolCode === 'string' ? schoolCode.trim().toLowerCase() : ''
    const providedPassword = typeof password === 'string' ? password : ''
    const passwordBytes = new TextEncoder().encode(providedPassword).length
    if (passwordBytes > 256) return json({ error: 'بيانات الدخول غير صحيحة' }, 401)
    if (alias ? !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(alias) || !school || school.length > 40 || !providedPassword
      : typeof nationalId !== 'string' || !/^\d{10}$/.test(nationalId)) {
      return json({ error: 'بيانات الدخول غير صحيحة' }, 401)
    }

    const url = Deno.env.get('SUPABASE_URL') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || ''
    if (!url || !serviceKey || !anonKey) return json({ error: 'الخدمة غير متاحة مؤقتًا' }, 503)
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const clientIp = getClientIp(req)
    const requiresCaptcha = !alias || school !== 'qadisiyah'
    if (requiresCaptcha && !await verifyTurnstile(captchaToken, clientIp)) return json({ error: 'تعذر التحقق البشري' }, 403)

    const clientKey = await sha256Identifier(clientIp)
    const accountKey = await sha256Identifier(alias ? JSON.stringify(['qadisiyah', school, alias]) : nationalId)

    // 1. IP-level protection: max 15 student login attempts from this IP within 10 minutes (600s), blocked for 15 minutes (900s)
    const ipRateKey = `student_ip:${clientKey}`
    const ipRate = await consumeRateLimit(admin, ipRateKey, 15, 600, 900)
    if (!ipRate.allowed) {
      return json({
        error: 'تم تجاوز الحد الأقصى للمحاولات من هذا الجهاز. يرجى الانتظار والمحاولة لاحقًا.',
        retry_after: ipRate.retry_after_seconds,
        code: 'IP_LOCKED',
      }, 429)
    }

    // 2. Student ID level brute-force protection: max 5 failed attempts on this national ID across any IP within 15 minutes (900s), blocked for 15 minutes (900s)
    const idRateKey = `student_id:${accountKey}`
    const idRate = await consumeRateLimit(admin, idRateKey, 5, 900, 900)
    if (!idRate.allowed) {
      return json({
        error: 'تم قفل تسجيل الدخول لهذا الحساب مؤقتًا لحمايته من محاولات التخمين. يرجى المحاولة لاحقًا.',
        retry_after: idRate.retry_after_seconds,
        code: 'STUDENT_ID_LOCKED',
      }, 429)
    }

    // 3. Combined IP + Student ID pair rate limit: max 5 attempts per 15 minutes
    const pairRateKey = `student_login:${clientKey}:${accountKey}`
    const pairRate = await consumeRateLimit(admin, pairRateKey, 5, 900, 900)
    if (!pairRate.allowed) {
      return json({
        error: 'عدد كبير من المحاولات غير الصحيحة. يرجى المحاولة لاحقًا.',
        retry_after: pairRate.retry_after_seconds,
        code: 'PAIR_LOCKED',
      }, 429)
    }

    let student: any = null
    if (alias) {
      const { data, error } = await admin.rpc('school_qadisiyah_student_login', {
        p_school_code: school,
        p_username: alias,
      })
      if (error) throw error
      student = data?.[0] ?? null
    } else {
      const { data: matches, error: studentError } = await admin
        .from(studentTable).select('id, user_id, national_id, full_name, grade, class, school_id').eq('national_id', nationalId).limit(10)
      if (studentError) throw studentError
      if (!matches?.length) return json({ error: 'بيانات الدخول غير صحيحة' }, 401)

      if (matches.length === 1) student = matches[0]
      else if (typeof schoolCode === 'string' && schoolCode.trim()) {
        const schoolIds = matches.map((item: any) => item.school_id)
        const { data: schools, error } = await admin.from('schools').select('id, code').in('id', schoolIds)
        if (error) throw error
        const matchingSchool = schools?.find((item: any) => item.code.toLowerCase() === schoolCode.trim().toLowerCase())
        student = matches.find((item: any) => item.school_id === matchingSchool?.id) || null
      } else {
        return json({ requires_school_code: true, error: 'أدخل رمز المدرسة لإكمال تسجيل الدخول' }, 409)
      }
    }
    if (!student) return json({ error: 'بيانات الدخول غير صحيحة' }, 401)

    const { data: credential, error: credentialError } = await admin
      .from('student_credentials').select('password_hash').eq('student_id', student.id).maybeSingle()
    if (credentialError) throw credentialError
    if (!credential?.password_hash) {
      if (!alias || school !== 'qadisiyah' || !/^s[0-9]{4}$/.test(alias) || student.user_id) {
        return json({ error: 'لم يتم تعيين كلمة مرور لهذا الحساب. يرجى مراجعة إدارة المدرسة أو المعلم لتعيين كلمة مرور.', code: 'PASSWORD_NOT_SET' }, 403)
      }
      const legacy = await checkLegacyStudent(alias, providedPassword)
      if (!legacy.valid) return json({ error: 'بيانات الدخول غير صحيحة' }, 401)

      let passwordToSave = providedPassword
      if (legacy.mustChange) {
        if (typeof newPassword !== 'string') {
          return json({ must_change: true, error: 'أدخل كلمة مرور جديدة لإكمال أول تسجيل دخول.' }, 409)
        }
        if (newPassword.length < 12 || newPassword === providedPassword
          || new TextEncoder().encode(newPassword).length > 256) {
          return json({ must_change: true, error: 'استخدم كلمة مرور مختلفة من ١٢ خانة على الأقل.' }, 400)
        }
        passwordToSave = newPassword
      }
      const { data: savedCredential, error: saveError } = await admin.from('student_credentials').upsert({
        student_id: student.id, password_hash: await hashPassword(passwordToSave),
      }, { onConflict: 'student_id', ignoreDuplicates: true }).select('student_id').maybeSingle()
      if (saveError) throw saveError
      if (!savedCredential) return json({ error: 'أُعد تسجيل الدخول بكلمة المرور الحالية.' }, 409)
    } else {
      if (!providedPassword) {
        return json({ requires_password: true, student_name: student.full_name, error: 'هذا الحساب محمي بكلمة مرور، يرجى إدخال كلمة المرور' }, 400)
      }
      const passwordCheck = await verifyPassword(providedPassword, credential.password_hash)
      if (!passwordCheck.valid) return json({ error: 'بيانات الدخول غير صحيحة' }, 401)
      if (passwordCheck.needsRehash) {
        const { error: upgradeError } = await admin.from('student_credentials').update({
          password_hash: await hashPassword(providedPassword), updated_at: new Date().toISOString(),
        }).eq('student_id', student.id)
        if (upgradeError) throw upgradeError
      }
    }

    let email = alias ? `qadisiyah_${student.id}@students.internal` : `student_${nationalId}_${student.school_id.slice(0, 8)}@students.internal`
    // GoTrue hashes passwords with bcrypt, which accepts at most 72 bytes.
    // Two UUIDs separated by a dash are 73 bytes and made every valid login fail.
    const temporaryPassword = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '')
    const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    let userId = student.user_id as string | null

    if (userId) {
      const { data: existingAuth, error: existingAuthError } = await admin.auth.admin.getUserById(userId)
      if (existingAuthError || !existingAuth?.user?.email) throw existingAuthError || new Error('Student Auth user is incomplete')
      email = existingAuth.user.email
      const { error } = await admin.auth.admin.updateUserById(userId, { password: temporaryPassword })
      if (error) throw error
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email, password: temporaryPassword, email_confirm: true,
        user_metadata: { role: 'student' },
      })
      if (error || !data?.user) throw error || new Error('Unable to create student user')
      userId = data.user.id
      const { error: bindingError } = await admin.rpc('school_live_bind_student', {
        p_student: student.id, p_school: student.school_id, p_user: userId,
      })
      if (bindingError) {
        // A lost response can follow a committed transaction. Only clean up an unbound Auth account.
        const check = await admin.from(studentTable).select('user_id').eq('id', student.id).single()
        if (check.error) throw bindingError
        if (check.data.user_id !== userId) {
          await admin.auth.admin.deleteUser(userId)
          throw bindingError
        }
      }
    }

    const { data: signIn, error: signInError } = await anon.auth.signInWithPassword({ email, password: temporaryPassword })
    if (signInError || !signIn.session) {
      throw signInError || new Error('Unable to issue student session')
    }
    try {
      await Promise.all([
        consumeRateLimit(admin, pairRateKey, 5, 900, 900, true),
        consumeRateLimit(admin, idRateKey, 5, 900, 900, true),
      ])
    } catch { /* successful login remains successful */ }

    return json({
      session: signIn.session,
      student: {
        id: student.id, full_name: student.full_name, grade: student.grade,
        class: student.class, school_id: student.school_id, has_password: true,
      },
    })
  } catch (error: any) {
    console.error('student-login error:', error?.message)
    return json({ error: error?.message === 'RATE_LIMIT_UNAVAILABLE' ? 'خدمة الحماية غير متاحة مؤقتًا' : 'تعذر تسجيل الدخول مؤقتًا' }, 503)
  }
})
