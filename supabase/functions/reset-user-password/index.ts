import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, sha256Identifier } from '../_shared/security.ts'
import { hashPassword } from '../_shared/password.ts'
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
    if (!authHeader) return json({ error: 'غير مصرح' }, 401)
    const url = Deno.env.get('SUPABASE_URL') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || ''
    if (!url || !serviceKey || !anonKey) return json({ error: 'الخدمة غير متاحة مؤقتًا' }, 503)

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user }, error: userError } = await userClient.auth.getUser()
    if (userError || !user) return json({ error: 'جلسة غير صالحة' }, 401)
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

    const { data: roles, error: rolesError } = await admin
      .from('user_roles').select('role, school_id').eq('user_id', user.id).not('school_id', 'is', null)
    if (rolesError) throw rolesError
    const principalRole = roles?.find((role: any) => role.role === 'principal')
    const teacherRole = roles?.find((role: any) => role.role === 'teacher')
    const callerSchoolId = principalRole?.school_id || teacherRole?.school_id
    if (!callerSchoolId) return json({ error: 'غير مصرح' }, 403)

    let isApprovedCounselor = false
    if (!principalRole && teacherRole) {
      const { data: profile, error: profileError } = await admin
        .from('profiles').select('national_id').eq('user_id', user.id).maybeSingle()
      if (profileError) throw profileError
      const { data: staff, error: staffError } = await admin
        .from('teachers').select('position, is_approved, school_id')
        .eq('national_id', profile?.national_id || '').eq('school_id', callerSchoolId).maybeSingle()
      if (staffError) throw staffError
      isApprovedCounselor = staff?.is_approved === true
        && ['counselor', 'student_counselor', 'student_affairs_deputy'].includes(staff.position || '')
    }

    const { target_type: targetType, target_id: targetId, new_password: newPassword } = await req.json().catch(() => ({}))
    if (!['teacher', 'student'].includes(targetType) || typeof targetId !== 'string') return json({ error: 'الطلب غير صالح' }, 400)
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return json({ error: 'كلمة المرور يجب أن تكون بين 6 و128 خانة' }, 400)
    }
    const targetKey = await sha256Identifier(targetId)
    const rate = await consumeRateLimit(admin, `password_reset:${user.id}:${targetKey}`, 5, 900, 1800)
    if (!rate.allowed) return json({ error: 'عدد كبير من المحاولات. حاول لاحقًا.', retry_after: rate.retry_after_seconds }, 429)

    if (targetType === 'teacher') {
      if (!principalRole) return json({ error: 'فقط مدير المدرسة يستطيع تغيير كلمة مرور المعلم' }, 403)
      const { data: teacher, error } = await admin
        .from('teachers').select('id, national_id, school_id').eq('id', targetId).maybeSingle()
      if (error) throw error
      if (!teacher || teacher.school_id !== callerSchoolId) return json({ error: 'لم يتم العثور على المعلم' }, 404)
      const { data: profile, error: profileError } = await admin
        .from('profiles').select('user_id').eq('national_id', teacher.national_id).maybeSingle()
      if (profileError) throw profileError
      if (!profile?.user_id) return json({ error: 'حساب المعلم غير مكتمل' }, 409)
      const { error: updateError } = await admin.auth.admin.updateUserById(profile.user_id, { password: newPassword })
      if (updateError) throw updateError
    } else {
      if (!principalRole && !isApprovedCounselor) return json({ error: 'صلاحية مدير أو مرشد معتمد مطلوبة' }, 403)
      const { data: student, error } = await admin
        .from(studentTable).select('id, school_id').eq('id', targetId).maybeSingle()
      if (error) throw error
      if (!student || student.school_id !== callerSchoolId) return json({ error: 'لم يتم العثور على الطالب' }, 404)
      const passwordHash = await hashPassword(newPassword)
      const { error: credentialError } = await admin.from('student_credentials').upsert({
        student_id: student.id, password_hash: passwordHash, updated_at: new Date().toISOString(),
      })
      if (credentialError) throw credentialError
    }

    try { await consumeRateLimit(admin, `password_reset:${user.id}:${targetKey}`, 5, 900, 1800, true) } catch { /* password update already succeeded */ }
    return json({ success: true })
  } catch (error: any) {
    console.error('reset-user-password error:', error?.message)
    return json({ error: error?.message === 'RATE_LIMIT_UNAVAILABLE' ? 'خدمة الحماية غير متاحة مؤقتًا' : 'تعذر تغيير كلمة المرور' }, 500)
  }
})
