const encoder = new TextEncoder()
const CURRENT_ALGORITHM = 'pbkdf2_sha256'
const CURRENT_ITERATIONS = 25_000
const LEGACY_ITERATIONS = 10_000

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

function fromHex(value: string): Uint8Array | null {
  if (value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) return null
  return Uint8Array.from(value.match(/.{2}/g) || [], (part) => parseInt(part, 16))
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256,
  )
  return toHex(new Uint8Array(bits))
}

function constantTimeEqual(left: string, right: string): boolean {
  let difference = left.length ^ right.length
  for (let index = 0; index < Math.min(left.length, right.length); index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return difference === 0
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const digest = await derive(password, salt, CURRENT_ITERATIONS)
  return `${CURRENT_ALGORITHM}$${CURRENT_ITERATIONS}$${toHex(salt)}$${digest}`
}

export async function verifyPassword(password: string, stored: string): Promise<{ valid: boolean; needsRehash: boolean }> {
  try {
    let iterations: number
    let saltHex: string
    let expectedHex: string
    let needsRehash = false

    if (stored.includes('$')) {
      const [algorithm, iterationText, parsedSalt, parsedDigest, extra] = stored.split('$')
      iterations = Number(iterationText)
      saltHex = parsedSalt
      expectedHex = parsedDigest
      if (extra || algorithm !== CURRENT_ALGORITHM || !Number.isInteger(iterations)
        || iterations < LEGACY_ITERATIONS || iterations > 1_000_000) {
        return { valid: false, needsRehash: false }
      }
      needsRehash = iterations !== CURRENT_ITERATIONS
    } else {
      const [parsedSalt, parsedDigest, extra] = stored.split(':')
      if (extra) return { valid: false, needsRehash: false }
      saltHex = parsedSalt
      expectedHex = parsedDigest
      needsRehash = true

      if (saltHex?.length !== 32 || expectedHex?.length !== 64) return { valid: false, needsRehash: false }
      const salt = fromHex(saltHex)
      if (!salt) return { valid: false, needsRehash: false }

      // Try standard legacy (10,000), client hash (100,000), and current (25,000)
      for (const iter of [LEGACY_ITERATIONS, 100_000, CURRENT_ITERATIONS]) {
        const computed = await derive(password, salt, iter)
        if (constantTimeEqual(computed, expectedHex.toLowerCase())) {
          return { valid: true, needsRehash: true }
        }
      }
      return { valid: false, needsRehash: false }
    }

    if (saltHex?.length !== 32 || expectedHex?.length !== 64) return { valid: false, needsRehash: false }
    const salt = fromHex(saltHex)
    if (!salt) return { valid: false, needsRehash: false }
    const computed = await derive(password, salt, iterations)
    return { valid: constantTimeEqual(computed, expectedHex.toLowerCase()), needsRehash }
  } catch {
    return { valid: false, needsRehash: false }
  }
}
