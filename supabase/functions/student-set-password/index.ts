import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, getClientIp } from '../_shared/security.ts'
import { hashPassword, verifyPassword } from '../_shared/password.ts'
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
    const authHeader = req.headers.get('Authorization') || ''
    const url = Deno.env.get('SUPABASE_URL') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || ''
    if (!authHeader || !url || !serviceKey || !anonKey) return json({ error: 'غير مصرح' }, 401)

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user }, error: userError } = await userClient.auth.getUser()
    if (userError || !user) return json({ error: 'جلسة غير صالحة' }, 401)

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const body = await req.json().catch(() => ({}))
    const action = body.action || (body.password ? 'set' : 'check')
    const rate = await consumeRateLimit(
      admin,
      `student_password:${user.id}:${getClientIp(req)}`,
      action === 'check' ? 30 : 5,
      900,
      1800,
    )
    if (!rate.allowed) return json({ error: 'عدد كبير من المحاولات. حاول لاحقاً.', retry_after: rate.retry_after_seconds }, 429)

    // Only the caller's own student record (never a client-supplied id)
    let student: any = null
    const { data: studentByUser } = await admin
      .from(studentTable).select('id, user_id, national_id, school_id').eq('user_id', user.id).maybeSingle()
    student = studentByUser

    if (!student) return json({ error: 'لم يتم العثور على بيانات الطالب' }, 404)

    // Look up credential from student_credentials by student.id, student.user_id, or body.student_id
    let credential: any = null
    const { data: credByStudentId } = await admin
      .from('student_credentials').select('password_hash').eq('student_id', student.id).maybeSingle()
    if (credByStudentId?.password_hash) credential = credByStudentId


    if (!credential && student.user_id) {
      const { data: credByUserId } = await admin
        .from('student_credentials').select('password_hash').eq('student_id', student.user_id).maybeSingle()
      if (credByUserId?.password_hash) credential = credByUserId
    }

    // Fallback: check students table if password_hash column exists
    let fallbackHash: string | null = null
    try {
      const { data: studentWithHash } = await admin
        .from(studentTable).select('password_hash').eq('id', student.id).maybeSingle() as any
      if (studentWithHash?.password_hash) fallbackHash = studentWithHash.password_hash
    } catch { /* column might not exist */ }

    const storedHash = credential?.password_hash || fallbackHash
    const hasPassword = Boolean(storedHash)

    if (action === 'check') return json({ hasPassword })
    if (action !== 'set') return json({ error: 'الإجراء غير صالح' }, 400)

    const oldPassword = body.oldPassword
    const password = body.password

    // STRICT OLD PASSWORD VERIFICATION:
    // If the account has a password in DB, OR the client flag indicates it, OR an old password was submitted:
    const requiresOldPassword = hasPassword || Boolean(body.hasPassword) || Boolean(oldPassword && typeof oldPassword === 'string' && oldPassword.trim().length > 0)
    if (requiresOldPassword) {
      if (!oldPassword || typeof oldPassword !== 'string' || oldPassword.trim().length === 0) {
        return json({ error: 'يرجى إدخال كلمة المرور القديمة' }, 400)
      }
      if (!storedHash) {
        // Account has a password flag or old password was sent, but hash was not resolved:
        // NEVER allow bypass!
        return json({ error: 'كلمة المرور القديمة غير صحيحة' }, 400)
      }
      const oldPasswordCheck = await verifyPassword(oldPassword.trim(), storedHash)
      if (!oldPasswordCheck.valid) {
        return json({ error: 'كلمة المرور القديمة غير صحيحة' }, 400)
      }
    }

    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل' }, 400)
    }

    const newHash = await hashPassword(password)
    const { error: updateError } = await admin.from('student_credentials').upsert({
      student_id: student.id,
      password_hash: newHash,
      updated_at: new Date().toISOString(),
    })
    if (updateError) throw updateError

    // Also update students table if column exists
    try {
      await (admin.from(studentTable) as any).update({ password_hash: newHash }).eq('id', student.id)
    } catch { /* ignore */ }

    try { await consumeRateLimit(admin, `student_password:${user.id}:${getClientIp(req)}`, 5, 900, 1800, true) } catch { /* write already succeeded */ }
    return json({ success: true, hasPassword: true })
  } catch (error: any) {
    console.error('student-set-password error:', error?.message)
    return json({ error: error?.message === 'RATE_LIMIT_UNAVAILABLE' ? 'خدمة الحماية غير متاحة مؤقتاً' : 'تعذر تغيير كلمة المرور' }, 500)
  }
})
