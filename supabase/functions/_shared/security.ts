export type RateLimitResult = {
  allowed: boolean
  retry_after_seconds: number
  remaining?: number
}

const encoder = new TextEncoder()

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4)
  const binary = atob(padded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function isPlausibleIp(value: string): boolean {
  return /^[0-9a-f:.]{3,64}$/i.test(value)
}

export function getClientIp(req: Request): string {
  const candidates = [
    req.headers.get('cf-connecting-ip'),
    req.headers.get('x-real-ip'),
    req.headers.get('x-forwarded-for')?.split(',')[0],
  ]
  for (const candidate of candidates) {
    const value = candidate?.trim()
    if (value && isPlausibleIp(value)) return value.toLowerCase()
  }
  return 'unknown'
}

export async function sha256Identifier(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value.trim().toLowerCase()))
  return bytesToBase64Url(new Uint8Array(digest)).slice(0, 32)
}

export async function verifyTurnstile(token: unknown, remoteIp?: string): Promise<boolean> {
  const secret = Deno.env.get('TURNSTILE_SECRET_KEY')
  if (!secret || secret.startsWith('your-')) return false
  if (typeof token !== 'string' || token.length < 10 || token.length > 4096) return false

  try {
    const body = new URLSearchParams({ secret, response: token })
    if (remoteIp && remoteIp !== 'unknown') body.set('remoteip', remoteIp)
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    if (!response.ok) return false
    const result = await response.json()
    return result?.success === true
  } catch {
    return false
  }
}

async function getProofKey(): Promise<CryptoKey | null> {
  const secret = Deno.env.get('REGISTRATION_PROOF_SECRET')
  if (!secret || secret.length < 32) return null
  return crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'],
  )
}

export async function createGateProof(pageType: string, binding: string, ttlSeconds = 300): Promise<string | null> {
  const key = await getProofKey()
  if (!key || !binding) return null
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({
    pageType,
    binding,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    nonce: crypto.randomUUID(),
  })))
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return `${payload}.${bytesToBase64Url(new Uint8Array(signature))}`
}

export async function verifyGateProof(token: unknown, expectedPageType: string, expectedBinding: string): Promise<boolean> {
  if (typeof token !== 'string' || token.length > 2048) return false
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra) return false
  const key = await getProofKey()
  if (!key) return false
  try {
    const valid = await crypto.subtle.verify('HMAC', key, base64UrlToBytes(signature) as Uint8Array<ArrayBuffer>, encoder.encode(payload))
    if (!valid) return false
    const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload)))
    return parsed?.pageType === expectedPageType
      && parsed?.binding === expectedBinding
      && Number.isInteger(parsed?.exp)
      && parsed.exp >= Math.floor(Date.now() / 1000)
  } catch {
    return false
  }
}

export async function consumeRateLimit(
  adminClient: any,
  key: string,
  maxAttempts: number,
  windowSeconds: number,
  blockSeconds: number,
  reset = false,
): Promise<RateLimitResult> {
  const { data, error } = await adminClient.rpc('consume_rate_limit', {
    p_key: key,
    p_max_attempts: maxAttempts,
    p_window_seconds: windowSeconds,
    p_block_seconds: blockSeconds,
    p_reset: reset,
  })
  if (error) throw new Error('RATE_LIMIT_UNAVAILABLE')
  const result = Array.isArray(data) ? data[0] : data
  if (!result || typeof result.allowed !== 'boolean') throw new Error('RATE_LIMIT_UNAVAILABLE')
  return {
    allowed: result.allowed,
    retry_after_seconds: result.retry_after_seconds ?? result.retry_after ?? 0,
    remaining: result.remaining,
  }
}
