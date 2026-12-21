import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, getClientIp, sha256Identifier, verifyTurnstile } from '../_shared/security.ts'
import { hashPassword, verifyPassword } from '../_shared/password.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const body = await req.json()
    const { token, username, password, full_name, national_id, subjects, classes, invite_password, captcha_token } = body

    if (typeof token !== 'string' || !/^[a-f0-9]{32,128}$/i.test(token)) {
      return new Response(
        JSON.stringify({ error: 'رمز الدعوة مطلوب' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!username || !password) {
      return new Response(
        JSON.stringify({ error: 'اسم المستخدم وكلمة المرور مطلوبان' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
      return new Response(
        JSON.stringify({ error: 'اسم المستخدم يجب أن يكون 3-30 حرف (إنجليزي وأرقام فقط)' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!full_name || !national_id) {
      return new Response(
        JSON.stringify({ error: 'الاسم ورقم الهوية مطلوبان' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (typeof full_name !== 'string' || full_name.trim().length < 2 || full_name.length > 100) {
      return new Response(
        JSON.stringify({ error: 'الاسم يجب أن يكون بين 2 و 100 حرف' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!/^\d{10}$/.test(national_id)) {
      return new Response(
        JSON.stringify({ error: 'رقم الهوية يجب أن يكون 10 أرقام' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return new Response(
        JSON.stringify({ error: 'كلمة المرور يجب أن تكون بين 12 و128 خانة' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Validate subjects and classes are arrays of strings
    if (subjects && (!Array.isArray(subjects) || subjects.length > 50
      || subjects.some((s: any) => typeof s !== 'string' || s.length > 100))) {
      return new Response(
        JSON.stringify({ error: 'بيانات المواد غير صالحة' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (classes && (!Array.isArray(classes) || classes.length > 50
      || classes.some((c: any) => typeof c !== 'string' || c.length > 100))) {
      return new Response(
        JSON.stringify({ error: 'بيانات الفصول غير صالحة' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    })

    const clientIp = getClientIp(req)
    if (!await verifyTurnstile(captcha_token, clientIp)) {
      return new Response(JSON.stringify({ error: 'تعذر التحقق البشري' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }
    const clientKey = await sha256Identifier(clientIp)
    const accountKey = await sha256Identifier(`${username}:${national_id}`)
    const rateKey = `register_teacher:${clientKey}:${accountKey}`
    const limit = await consumeRateLimit(supabaseAdmin, rateKey, 5, 900, 900)
    if (!limit.allowed) {
      return new Response(JSON.stringify({ error: 'عدد كبير جداً من المحاولات. حاول لاحقاً.', retry_after: limit.retry_after_seconds }), {
        status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // Validate invite token
    const { data: school, error: schoolError } = await supabaseAdmin
      .from('schools')
      .select('id, name, code, school_level, teacher_invite_token_expires_at')
      .eq('teacher_invite_token', token)
      .maybeSingle()

    if (schoolError || !school) {
      return new Response(
        JSON.stringify({ error: 'رابط الدعوة غير صالح أو منتهي الصلاحية' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Check token expiration
    if (school.teacher_invite_token_expires_at && new Date(school.teacher_invite_token_expires_at) < new Date()) {
      return new Response(
        JSON.stringify({ error: 'رابط الدعوة منتهي الصلاحية. تواصل مع مدير المدرسة لتجديده.' }),
        { status: 410, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Check invite link password if set
    const { data: schoolPasswordData, error: schoolPasswordError } = await supabaseAdmin
      .from('schools')
      .select('invite_link_password_hash')
      .eq('id', school.id)
      .single()

    if (schoolPasswordError) {
      return new Response(JSON.stringify({ error: 'تعذر التحقق من حماية رابط الدعوة' }), {
        status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    if (schoolPasswordData?.invite_link_password_hash) {
      if (typeof invite_password !== 'string' || invite_password.length > 128) {
        return new Response(
          JSON.stringify({ error: 'كلمة مرور الرابط مطلوبة' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      const passwordCheck = await verifyPassword(invite_password, schoolPasswordData.invite_link_password_hash)
      if (!passwordCheck.valid) {
        return new Response(
          JSON.stringify({ error: 'كلمة مرور الرابط غير صحيحة' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (passwordCheck.needsRehash) {
        const { error: upgradeError } = await supabaseAdmin.from('schools').update({
          invite_link_password_hash: await hashPassword(invite_password),
        }).eq('id', school.id)
        if (upgradeError) throw upgradeError
      }
    }

    // Check if teacher with same national_id already exists in this school
    const { data: existingTeacher, error: existingTeacherError } = await supabaseAdmin
      .from('teachers')
      .select('id')
      .eq('national_id', national_id)
      .eq('school_id', school.id)
      .maybeSingle()

    if (existingTeacherError) throw existingTeacherError

    if (existingTeacher) {
      return new Response(
        JSON.stringify({ error: 'رقم الهوية مسجل بالفعل في هذه المدرسة' }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Check if this national_id is already linked to another account (unique constraint on profiles)
    const { data: existingProfileByNid, error: existingProfileError } = await supabaseAdmin
      .from('profiles')
      .select('user_id')
      .eq('national_id', national_id)
      .maybeSingle()

    if (existingProfileError) throw existingProfileError

    if (existingProfileByNid) {
      return new Response(
        JSON.stringify({ error: 'رقم الهوية مسجل بالفعل بحساب آخر. سجّل الدخول بحسابك أو استخدم رقم هوية صحيح.', field: 'national_id' }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const email = `${username.toLowerCase()}@kashof.app`

    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: 'teacher', national_id, username }
    })

    if (createError) {
      console.error('Create user error:', createError)
      const isDuplicate = createError.message?.toLowerCase().includes('already')
      return new Response(
        JSON.stringify({ error: isDuplicate ? 'اسم المستخدم مستخدم بالفعل.' : 'حدث خطأ في إنشاء الحساب' }),
        { status: isDuplicate ? 409 : 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const userId = newUser.user.id

    // Create profile
    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      user_id: userId,
      national_id,
      full_name: full_name.trim(),
    }, { onConflict: 'user_id' })

    if (profileError) {
      console.error('Create profile error:', profileError)
      await supabaseAdmin.auth.admin.deleteUser(userId)
      const isDuplicateNid = (profileError as any).code === '23505'
      return new Response(
        JSON.stringify({
          error: isDuplicateNid
            ? 'رقم الهوية مسجل بالفعل بحساب آخر. لم يتم إنشاء الحساب.'
            : 'تعذر إكمال ملف المعلم. لم يتم إنشاء الحساب، حاول مرة أخرى.',
          ...(isDuplicateNid ? { field: 'national_id' } : {}),
        }),
        { status: isDuplicateNid ? 409 : 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Create user role
    const { error: roleError } = await supabaseAdmin.from('user_roles').insert({
      user_id: userId,
      role: 'teacher',
      school_id: school.id,
    })

    if (roleError) {
      console.error('Create role error:', roleError)
      await supabaseAdmin.auth.admin.deleteUser(userId)
      return new Response(
        JSON.stringify({ error: 'تعذر إكمال صلاحيات المعلم. لم يتم إنشاء الحساب، حاول مرة أخرى.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Create teacher record
    const { error: teacherError } = await supabaseAdmin.from('teachers').insert({
      national_id,
      full_name: full_name.trim(),
      school_id: school.id,
      subjects: subjects || [],
      classes: classes || [],
      is_approved: false,
      position: 'teacher',
    })

    if (teacherError) {
      console.error('Create teacher error:', teacherError)
      await supabaseAdmin.auth.admin.deleteUser(userId)
      return new Response(
        JSON.stringify({ error: 'تعذر إكمال بيانات المعلم. لم يتم إنشاء الحساب، حاول مرة أخرى.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    try { await consumeRateLimit(supabaseAdmin, rateKey, 5, 900, 900, true) } catch { /* registration already succeeded */ }
    console.log(`Teacher registration completed for school ${school.id}`)

    return new Response(
      JSON.stringify({
        success: true,
        school_name: school.name,
        message: `تم إرسال طلب انضمامك لـ ${school.name}. في انتظار موافقة المدير.`,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    console.error('Register teacher error:', error)
    return new Response(
      JSON.stringify({ error: 'حدث خطأ غير متوقع' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
