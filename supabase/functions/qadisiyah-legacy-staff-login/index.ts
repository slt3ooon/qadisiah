import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, getClientIp, sha256Identifier } from '../_shared/security.ts'
import { checkLegacyStaff } from '../_shared/qadisiyah-legacy.ts'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return json({ error: 'الطريقة غير متاحة.' }, 405)
  try {
    const fields = await request.json().catch(() => null)
    const handle = typeof fields?.username === 'string' ? fields.username.trim().toLowerCase() : ''
    const pin = typeof fields?.password === 'string' ? fields.password : ''
    const newPin = typeof fields?.new_pin === 'string' ? fields.new_pin : undefined
    if (!/^[at][1-9][0-9]?$/.test(handle) || !pin || new TextEncoder().encode(pin).length > 72) {
      return json({ error: 'بيانات الدخول غير صحيحة.' }, 401)
    }
    if (newPin !== undefined && (newPin.length < 8 || newPin === pin || new TextEncoder().encode(newPin).length > 72)) {
      return json({ activate: true, error: 'اختر رمزًا جديدًا مختلفًا من ٨ خانات على الأقل.' }, 400)
    }
    const url = Deno.env.get('SUPABASE_URL')
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const publicKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
    if (!url || !key || !publicKey) throw new Error('Missing auth configuration')
    const ip = getClientIp(request)
    const options = { auth: { persistSession: false, autoRefreshToken: false } }
    const admin = createClient(url, key, options)
    const ipLimit = 'qad_legacy_staff_ip:' + await sha256Identifier(ip)
    const accountLimit = 'qad_legacy_staff_account:' + await sha256Identifier(handle)
    const rate = await consumeRateLimit(admin, ipLimit, 15, 600, 900)
    if (!rate.allowed || !(await consumeRateLimit(admin, accountLimit, 5, 600, 900)).allowed) {
      return json({ error: 'تجاوزت عدد المحاولات. أعد المحاولة لاحقًا.' }, 429)
    }
    const { data: school, error: schoolError } = await admin.from('schools').select('id').eq('code','QADISIYAH').single()
    if (schoolError || !school) throw new Error('School missing')

    const identity = 'qadisiyah-legacy-staff-' + handle
    const { data: profile, error: profileError } = await admin.from('profiles').select('user_id').eq('national_id',identity).maybeSingle()
    if (profileError) throw profileError
    if (!profile) {
      if (handle === 'a1') {
        const { count, error } = await admin.from('user_roles').select('user_id',{count:'exact',head:true}).eq('school_id',school.id).eq('role','principal')
        if (error) throw error
        if (count) return json({ error: 'حساب المدير مرتبط مسبقًا.' }, 409)
      } else {
        const { data: match, error } = await admin.from('school_staff_source_accounts').select('teacher_id').eq('school_id',school.id).eq('source_handle',handle).maybeSingle()
        if (error) throw error
        if (!match) return json({ error: 'بيانات الدخول غير صحيحة.' }, 401)
        const { data: imported, error: importError } = await admin.from('teachers').select('is_approved,national_id').eq('id',match.teacher_id).single()
        if (importError) throw importError
        if (imported.is_approved && imported.national_id.startsWith('qadisiyah-staff-')) {
          const userId = imported.national_id.slice('qadisiyah-staff-'.length)
          const { data: membership, error: membershipError } = await admin.from('user_roles').select('user_id')
            .eq('school_id', school.id).eq('user_id', userId).eq('role', 'teacher').maybeSingle()
          if (membershipError) throw membershipError
          if (!membership) return json({ error: 'بيانات الدخول غير صحيحة.' }, 401)

          const { data: account, error: authError } = await admin.auth.admin.getUserById(userId)
          if (authError) throw authError
          if (!account.user?.email) return json({ error: 'بيانات الدخول غير صحيحة.' }, 401)

          const { data: local, error: loginError } = await createClient(url, publicKey, options)
            .auth.signInWithPassword({ email: account.user.email, password: pin })
          if (loginError || !local.session || local.user?.id !== userId) {
            return json({ error: 'بيانات الدخول غير صحيحة.' }, 401)
          }
          await consumeRateLimit(admin, accountLimit, 5, 600, 900, true).catch(() => {})
          return json({ role: 'teacher', session: local.session })
        }
        if (imported.is_approved || imported.national_id !== 'qadisiyah-pending-' + match.teacher_id) {
          return json({ error: 'الحساب مرتبط ببريد مدرسي. استخدم دخول البريد.' }, 409)
        }
      }
    }
    const legacy = await checkLegacyStaff(handle, pin, newPin)
    if (!legacy.valid) return legacy.activate
      ? json({ activate: true, error: 'أدخل رمزًا دائمًا لتفعيل حساب القادسية.' }, 409)
      : json({ error: 'بيانات الدخول غير صحيحة أو الحساب مقفل مؤقتًا.' }, 401)
    if (legacy.principal !== (handle === 'a1')) return json({ error: 'صلاحية الحساب غير متطابقة.' }, 403)
    const role = legacy.principal ? 'principal' : 'teacher'
    const email = `qadisiyah_staff_${handle}@staff.internal`
    const password = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '')
    if (profile) {
      const { data: membership, error } = await admin.from('user_roles').select('user_id')
        .eq('school_id',school.id).eq('user_id',profile.user_id).eq('role',role).maybeSingle()
      if (error || !membership) throw error || new Error('School membership missing')
      const { data: existing, error: authError } = await admin.auth.admin.getUserById(profile.user_id)
      if (authError || existing.user?.email !== email) throw new Error('Unexpected Auth account')
      const { error: updateError } = await admin.auth.admin.updateUserById(profile.user_id, { password })
      if (updateError) throw updateError
    } else {
      const { data: created, error } = await admin.auth.admin.createUser({ email,password,email_confirm:true })
      if (error || !created?.user) throw error || new Error('Unable to create school account')
      const id = created.user.id
      const { error: linkError } = await admin.rpc('school_bind_legacy_qadisiyah_staff', { p_handle:handle,p_user:id,p_is_principal:legacy.principal })
      if (linkError) {
        const { data: linked, error: check } = await admin.from('user_roles').select('user_id').eq('user_id',id).eq('school_id',school.id).eq('role',role).maybeSingle()
        if (!check && !linked) await admin.auth.admin.deleteUser(id)
        if (!linked) throw linkError
      }
    }
    const { data: signIn, error: signInError } = await createClient(url, publicKey, options).auth.signInWithPassword({ email,password })
    if (signInError || !signIn.session) throw signInError || new Error('Session unavailable')
    await consumeRateLimit(admin, accountLimit, 5, 600, 900, true).catch(() => {})
    return json({ role, session:signIn.session })
  } catch {
    return json({ error: 'تعذر تسجيل الدخول مؤقتًا.' }, 503)
  }
})
