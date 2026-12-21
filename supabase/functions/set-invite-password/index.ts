import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { hashPassword } from '../_shared/password.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization') || ''
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || ''
    if (!authHeader || !supabaseUrl || !serviceRoleKey || !anonKey) return json({ error: 'غير مصرح' }, 401)

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data: { user }, error: userError } = await userClient.auth.getUser()
    if (userError || !user) return json({ error: 'غير مصرح' }, 401)

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data: roles, error: roleError } = await admin
      .from('user_roles')
      .select('school_id')
      .eq('user_id', user.id)
      .eq('role', 'principal')
      .not('school_id', 'is', null)
      .limit(1)
    if (roleError) throw roleError
    const schoolId = roles?.[0]?.school_id
    if (!schoolId) return json({ error: 'غير مصرح - فقط مدير المدرسة يمكنه تعديل حماية الرابط' }, 403)

    const { password, action } = await req.json()
    let update: { invite_link_password_hash: string | null }
    if (action === 'remove') {
      update = { invite_link_password_hash: null }
    } else {
      if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
        return json({ error: 'كلمة المرور يجب أن تكون بين 12 و128 خانة' }, 400)
      }
      update = { invite_link_password_hash: await hashPassword(password) }
    }

    const { data: school, error: updateError } = await admin
      .from('schools')
      .update(update)
      .eq('id', schoolId)
      .select('id')
      .maybeSingle()
    if (updateError) throw updateError
    if (!school) return json({ error: 'لم يتم العثور على المدرسة' }, 404)

    return json({
      success: true,
      message: action === 'remove' ? 'تم إزالة كلمة المرور' : 'تم تعيين كلمة مرور الرابط بنجاح',
    })
  } catch (error) {
    console.error('set-invite-password error:', error instanceof Error ? error.message : 'unknown')
    return json({ error: 'تعذر تعديل حماية رابط الدعوة حالياً' }, 503)
  }
})
