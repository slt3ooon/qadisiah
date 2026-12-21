import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, createGateProof, getClientIp, sha256Identifier } from '../_shared/security.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

async function equalSecrets(left: string, right: string): Promise<boolean> {
  const enc = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(left)),
    crypto.subtle.digest('SHA-256', enc.encode(right)),
  ])
  const aa = new Uint8Array(a)
  const bb = new Uint8Array(b)
  let difference = aa.length ^ bb.length
  for (let index = 0; index < Math.min(aa.length, bb.length); index++) difference |= aa[index] ^ bb[index]
  return difference === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const { page_type: pageType, password } = await req.json().catch(() => ({}))
    if (!['school', 'admin'].includes(pageType) || typeof password !== 'string' || password.length > 256) {
      return json({ error: 'بيانات التحقق غير صالحة' }, 400)
    }

    const correctPassword = pageType === 'admin'
      ? (Deno.env.get('ADMIN_GATE_PASSWORD') || Deno.env.get('SCHOOL_REGISTER_PASSWORD'))
      : Deno.env.get('SCHOOL_REGISTER_PASSWORD')

    const url = Deno.env.get('SUPABASE_URL') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    if (!correctPassword || !url || !serviceKey) return json({ error: 'خدمة التحقق غير مهيأة' }, 503)

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const clientIp = getClientIp(req)
    const clientKey = await sha256Identifier(clientIp)
    const key = `page_gate:${pageType}:${clientKey}`
    const rate = await consumeRateLimit(admin, key, 5, 900, 900)
    if (!rate.allowed) return json({ error: 'عدد كبير من المحاولات. حاول لاحقًا.', retry_after: rate.retry_after_seconds }, 429)

    if (!await equalSecrets(password, correctPassword)) return json({ error: 'كلمة المرور غير صحيحة' }, 401)
    const proof = await createGateProof(pageType, clientKey)
    if (!proof) return json({ error: 'خدمة إثبات التسجيل غير مهيأة' }, 503)
    await consumeRateLimit(admin, key, 5, 900, 900, true)
    return json({ success: true, verified: true, gate_proof: proof, expires_in: 300 })
  } catch (error: any) {
    console.error('verify-page-password error:', error?.message)
    return json({ error: error?.message === 'RATE_LIMIT_UNAVAILABLE' ? 'خدمة الحماية غير متاحة مؤقتًا' : 'تعذر التحقق' }, 503)
  }
})
