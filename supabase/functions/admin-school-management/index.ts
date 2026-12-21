import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { schoolStudentTable } from '../_shared/school-project.ts'

const studentTable = schoolStudentTable(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SCHOOL_STUDENT_TABLE') === 'khofi_students')

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

function readJwtAal(authHeader: string): string | null {
  try {
    const token = authHeader.replace(/^Bearer\s+/i, '')
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = payload + '='.repeat((4 - payload.length % 4) % 4)
    return JSON.parse(atob(padded))?.aal || null
  } catch {
    return null
  }
}

async function listStoragePaths(client: any, bucket: string, folder: string): Promise<string[]> {
  const paths: string[] = []
  let offset = 0
  while (true) {
    const { data, error } = await client.storage.from(bucket).list(folder, {
      limit: 100,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    })
    if (error) throw error
    const entries = data || []
    for (const entry of entries) {
      const path = folder ? `${folder}/${entry.name}` : entry.name
      if (entry.id) paths.push(path)
      else paths.push(...await listStoragePaths(client, bucket, path))
    }
    if (entries.length < 100) break
    offset += entries.length
  }
  return paths
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader) return json({ error: 'غير مصرح' }, 401)

    const url = Deno.env.get('SUPABASE_URL') || ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    if (!url || !anonKey || !serviceKey) return json({ error: 'إعدادات الخادم غير مكتملة' }, 503)

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user }, error: userError } = await userClient.auth.getUser()
    if (userError || !user) return json({ error: 'جلسة غير صالحة' }, 401)

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: adminRole, error: roleError } = await admin
      .from('user_roles').select('id').eq('user_id', user.id).eq('role', 'admin').limit(1)
    if (roleError || !adminRole?.length) return json({ error: 'صلاحية مدير النظام مطلوبة' }, 403)

    const body = await req.json().catch(() => ({}))
    const { action, school_id: schoolId } = body
    if (!schoolId || typeof schoolId !== 'string') return json({ error: 'معرف المدرسة مطلوب' }, 400)

    const { data: school, error: schoolError } = await admin.from('schools').select('id, name').eq('id', schoolId).maybeSingle()
    if (schoolError) throw schoolError
    if (!school) return json({ error: 'المدرسة غير موجودة' }, 404)

    if (action === 'reset_principal_password') {
      const password = body.new_password
      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        return json({ error: 'كلمة المرور يجب أن تكون بين 6 و128 خانة' }, 400)
      }
      const { data: role, error } = await admin
        .from('user_roles').select('user_id').eq('school_id', schoolId).eq('role', 'principal').limit(1).maybeSingle()
      if (error) throw error
      if (!role?.user_id) return json({ error: 'لم يتم العثور على حساب مدير المدرسة' }, 404)
      const { error: updateError } = await admin.auth.admin.updateUserById(role.user_id, { password })
      if (updateError) throw updateError
      return json({ success: true })
    }

    if (action === 'delete_school') {
      const { data: roles, error: rolesError } = await admin
        .from('user_roles').select('user_id, role').eq('school_id', schoolId)
      if (rolesError) throw rolesError
      const { data: students, error: studentsError } = await admin
        .from(studentTable).select('user_id').eq('school_id', schoolId).not('user_id', 'is', null)
      if (studentsError) throw studentsError

      const candidateUserIds = new Set<string>()
      for (const role of roles || []) if (role.role !== 'admin' && role.user_id !== user.id) candidateUserIds.add(role.user_id)
      for (const student of students || []) if (student.user_id && student.user_id !== user.id) candidateUserIds.add(student.user_id)

      for (const bucket of ['announcements', 'activities']) {
        const paths = await listStoragePaths(admin, bucket, schoolId)
        for (let index = 0; index < paths.length; index += 100) {
          const { error } = await admin.storage.from(bucket).remove(paths.slice(index, index + 100))
          if (error) throw error
        }
      }

      const { data: conversations, error: conversationError } = await admin
        .from('conversations').select('id').eq('school_id', schoolId)
      if (conversationError) throw conversationError
      const conversationIds = (conversations || []).map((item: any) => item.id)
      if (conversationIds.length) {
        const { error } = await admin.from('messages').delete().in('conversation_id', conversationIds)
        if (error) throw error
      }
      const { error: deleteConversationError } = await admin.from('conversations').delete().eq('school_id', schoolId)
      if (deleteConversationError) throw deleteConversationError

      const { error: deleteSchoolError } = await admin.from('schools').delete().eq('id', schoolId)
      if (deleteSchoolError) throw deleteSchoolError

      for (const userId of candidateUserIds) {
        const { data: remainingRoles, error } = await admin.from('user_roles').select('id').eq('user_id', userId).limit(1)
        if (error) throw error
        if (!remainingRoles?.length) {
          const { error: deleteUserError } = await admin.auth.admin.deleteUser(userId)
          if (deleteUserError) throw deleteUserError
        }
      }
      return json({ success: true, deleted_school: school.name })
    }

    return json({ error: 'إجراء غير معروف' }, 400)
  } catch (error: any) {
    console.error('admin-school-management error:', error?.message)
    return json({ error: 'تعذر إكمال العملية الإدارية' }, 500)
  }
})
