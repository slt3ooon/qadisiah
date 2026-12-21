import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, sha256Identifier } from '../_shared/security.ts'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { headers, status })
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const positions = new Set([
  'teacher', 'student_affairs_deputy', 'educational_deputy', 'counselor', 'activity_leader', 'health_coordinator',
])

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return json({ error: 'الطريقة غير متاحة.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const authorization = request.headers.get('Authorization') ?? ''
  if (!url || !publicKey || !serverKey) return json({ error: 'خدمة الحسابات غير مفعّلة في هذه البيئة.' }, 503)
  if (!authorization.startsWith('Bearer ')) return json({ error: 'سجّل الدخول للمتابعة.' }, 401)

  try {
    const admin = createClient(url, serverKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const scoped = createClient(url, publicKey, {
      global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user } } = await admin.auth.getUser(authorization.slice(7))
    if (!user) return json({ error: 'انتهت جلسة الدخول.' }, 401)
    const { data: profile, error: profileError } = await scoped.rpc('school_live_profile')
    if (profileError || profile?.role !== 'principal' || profile?.brand !== 'qadisiyah') {
      return json({ error: 'إنشاء هذه الحسابات متاح لمدير القادسية.' }, 403)
    }
    const input = await request.json().catch(() => null)
    const name = text(input?.name)
    const email = text(input?.email).toLowerCase()
    const position = text(input?.position)
    const handle = text(input?.sourceHandle).toLowerCase()
    const password = typeof input?.password === 'string' ? input.password : ''
    const passwordBytes = new TextEncoder().encode(password).length
    if (name.length < 2 || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || passwordBytes < 12 || passwordBytes > 72 || !positions.has(position)
      || handle && (!/^[a-z0-9][a-z0-9._-]{1,39}$/.test(handle) || /^x[1-4]$/.test(handle))) {
      return json({ error: 'راجع البريد والمسمى واستخدم كلمة مرور أولية من ١٢ خانة على الأقل.' }, 400)
    }
    const rate = await consumeRateLimit(admin, 'qadisiyah_staff:' + await sha256Identifier(user.id), 35, 3600, 3600)
    if (!rate.allowed) return json({ error: 'بلغت حد إنشاء الحسابات لهذه الساعة.' }, 429)

    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (created.error || !created.data?.user) {
      return json({ error: 'تعذّر إنشاء الحساب. تحقق من أنّ البريد غير مستخدم.' }, 409)
    }
    const staffId = created.data.user.id
    const link = await admin.rpc('school_qadisiyah_link_staff', {
      p_principal: user.id, p_school: profile.schoolId, p_user: staffId, p_name: name,
      p_position: position, p_source_handle: handle || null,
    })
    if (!link.error) return json({ teacherId: link.data })

    const check = await admin.from('user_roles').select('user_id').eq('user_id', staffId).eq('school_id',profile.schoolId).maybeSingle()
    if (check.data) return json({ linked: true })
    if (!check.error) await admin.auth.admin.deleteUser(staffId)
    return json({ error: link.error.code === '23505' ? 'اسم الحساب المرجعي مستخدم داخل المدرسة.' : 'تعذّر ربط العضوية. تحقق من قائمة المعلمين قبل إعادة المحاولة.' }, 409)
  } catch {
    return json({ error: 'تعذّر الاتصال بخدمة إنشاء الحسابات.' }, 503)
  }
})
