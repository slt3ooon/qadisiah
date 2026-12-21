import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { consumeRateLimit, getClientIp, sha256Identifier, verifyGateProof, verifyTurnstile } from '../_shared/security.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

function generateSchoolCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (byte) => chars[byte % chars.length]).join('').slice(0, 8)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let createdUserId: string | null = null
  let createdSchoolId: string | null = null
  let admin: any = null
  try {
    const body = await req.json().catch(() => ({}))
    const { username, password, school_name: schoolName, school_level: schoolLevel, gate_proof: gateProof, captcha_token: captchaToken } = body
    const clientIp = getClientIp(req)
    const clientKey = await sha256Identifier(clientIp)

    if (!await verifyGateProof(gateProof, 'school', clientKey)) return json({ error: 'انتهت صلاحية بوابة التسجيل أو لم يتم التحقق منها' }, 403)
    if (!await verifyTurnstile(captchaToken, clientIp)) return json({ error: 'تعذر التحقق البشري' }, 403)

    if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
      return json({ error: 'اسم المستخدم يجب أن يكون 3-30 حرفًا إنجليزيًا أو رقمًا' }, 400)
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return json({ error: 'كلمة المرور يجب أن تكون بين 12 و128 خانة' }, 400)
    }
    if (typeof schoolName !== 'string' || schoolName.trim().length < 3 || schoolName.trim().length > 100) {
      return json({ error: 'اسم المدرسة يجب أن يكون بين 3 و100 حرف' }, 400)
    }
    if (!['elementary', 'middle', 'high'].includes(schoolLevel)) return json({ error: 'المرحلة الدراسية غير صالحة' }, 400)

    const url = Deno.env.get('SUPABASE_URL') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || ''
    if (!url || !serviceKey || !anonKey) return json({ error: 'إعدادات الخادم غير مكتملة' }, 503)
    admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

    const accountKey = await sha256Identifier(username)
    const proofKey = await sha256Identifier(String(gateProof))
    const proofUse = await consumeRateLimit(admin, `gate_proof:${proofKey}`, 1, 300, 300)
    if (!proofUse.allowed) return json({ error: 'تم استخدام إثبات بوابة التسجيل من قبل. تحقق من البوابة مرة أخرى.' }, 409)
    const rateKey = `register_school:${clientKey}:${accountKey}`
    const rate = await consumeRateLimit(admin, rateKey, 3, 1800, 1800)
    if (!rate.allowed) return json({ error: 'عدد كبير من المحاولات. حاول لاحقًا.', retry_after: rate.retry_after_seconds }, 429)

    const email = `${username.toLowerCase()}@kashof.app`
    const { data: newUser, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { role: 'principal', username },
    })
    if (createError || !newUser?.user) {
      if ((createError as any)?.message?.toLowerCase().includes('already')) return json({ error: 'اسم المستخدم مستخدم بالفعل.' }, 409)
      throw createError || new Error('Unable to create user')
    }
    createdUserId = newUser.user.id

    let school: any = null
    for (let attempt = 0; attempt < 5 && !school; attempt++) {
      const { data, error } = await admin.from('schools').insert({
        name: schoolName.trim(), code: generateSchoolCode(), school_level: schoolLevel,
      }).select('id, name, code, school_level').single()
      if (!error) school = data
      else if ((error as any).code !== '23505') throw error
    }
    if (!school) throw new Error('Unable to allocate a unique school code')
    createdSchoolId = school.id

    const { error: profileError } = await admin.from('profiles').insert({
      user_id: createdUserId,
      national_id: `principal-${createdUserId}`,
      full_name: schoolName.trim(),
    })
    if (profileError) throw profileError

    const { error: roleError } = await admin.from('user_roles').insert({
      user_id: createdUserId, role: 'principal', school_id: createdSchoolId,
    })
    if (roleError) throw roleError

    const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: signInData, error: signInError } = await anon.auth.signInWithPassword({ email, password })
    if (signInError || !signInData.session) throw signInError || new Error('Unable to issue session')

    await consumeRateLimit(admin, rateKey, 3, 1800, 1800, true)
    return json({ session: signInData.session, school }, 201)
  } catch (error: any) {
    if (admin && createdSchoolId) {
      try { await admin.from('schools').delete().eq('id', createdSchoolId) } catch { /* best-effort rollback */ }
    }
    if (admin && createdUserId) {
      try { await admin.auth.admin.deleteUser(createdUserId) } catch { /* best-effort rollback */ }
    }
    console.error('register-school error:', error?.message)
    const status = error?.message === 'RATE_LIMIT_UNAVAILABLE' ? 503 : 500
    return json({ error: status === 503 ? 'خدمة الحماية غير متاحة مؤقتًا' : 'تعذر إكمال تسجيل المدرسة' }, status)
  }
})
