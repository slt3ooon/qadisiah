import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, getClientIp, sha256Identifier } from '../_shared/security.ts'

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
    const { token } = await req.json()
    if (typeof token !== 'string' || !/^[a-f0-9]{32,128}$/i.test(token)) {
      return json({ error: 'رابط الدعوة غير صالح أو منتهي الصلاحية' }, 400)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    if (!supabaseUrl || !serviceRoleKey) throw new Error('SERVER_CONFIGURATION_ERROR')

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const ip = getClientIp(req)
    const tokenKey = await sha256Identifier(token)
    const limit = await consumeRateLimit(admin, `validate_invite:${ip}:${tokenKey}`, 20, 900, 900)
    if (!limit.allowed) {
      return json({
        error: 'عدد كبير جداً من المحاولات. حاول لاحقاً.',
        retry_after: limit.retry_after_seconds,
      }, 429)
    }

    const { data: school, error } = await admin
      .from('schools')
      .select('id, name, code, school_level, teacher_invite_token_expires_at, invite_link_password_hash')
      .eq('teacher_invite_token', token)
      .maybeSingle()
    if (error) throw error
    if (!school) return json({ error: 'رابط الدعوة غير صالح أو منتهي الصلاحية' }, 404)

    if (school.teacher_invite_token_expires_at
      && new Date(school.teacher_invite_token_expires_at).getTime() <= Date.now()) {
      return json({ error: 'رابط الدعوة منتهي الصلاحية. تواصل مع مدير المدرسة لتجديده.' }, 410)
    }

    try { await consumeRateLimit(admin, `validate_invite:${ip}:${tokenKey}`, 20, 900, 900, true) } catch { /* validation already succeeded */ }
    return json({
      school: {
        id: school.id,
        name: school.name,
        code: school.code,
        school_level: school.school_level,
      },
      requires_password: typeof school.invite_link_password_hash === 'string'
        && school.invite_link_password_hash.length > 0,
    })
  } catch (error) {
    console.error('validate-teacher-invite error:', error instanceof Error ? error.message : 'unknown')
    return json({ error: 'تعذر التحقق من رابط الدعوة حالياً' }, 503)
  }
})
