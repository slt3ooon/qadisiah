import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../supabase/functions/_shared/password';
import { hashPassword as clientHash, verifyPassword as clientVerify } from '../lib/passwordUtils';

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

async function makeLegacyHash(password: string): Promise<string> {
  const salt = new Uint8Array(16).fill(7);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const digest = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 10_000, hash: 'SHA-256' },
    key,
    256,
  );
  return `${toHex(salt)}:${toHex(new Uint8Array(digest))}`;
}

describe('server password hashing', () => {
  it('creates the current versioned format and rejects a wrong password', async () => {
    const encoded = await hashPassword('A-strong-password-123');
    expect(encoded).toMatch(/^pbkdf2_sha256\$25000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    await expect(verifyPassword('A-strong-password-123', encoded)).resolves.toEqual({ valid: true, needsRehash: false });
    await expect(verifyPassword('wrong-password', encoded)).resolves.toEqual({ valid: false, needsRehash: false });
  });

  it('accepts the legacy format once and marks it for transparent upgrade', async () => {
    const legacy = await makeLegacyHash('Legacy-password-123');
    await expect(verifyPassword('Legacy-password-123', legacy)).resolves.toEqual({ valid: true, needsRehash: true });
  });
});

describe('client password utilities', () => {
  it('hashes password and verifies correct & wrong passwords accurately', async () => {
    const hash = await clientHash('StudentPass123');
    expect(hash).toMatch(/^pbkdf2_sha256\$25000\$/);
    const correctCheck = await clientVerify('StudentPass123', hash);
    expect(correctCheck).toBe(true);
    const wrongCheck = await clientVerify('wrongPassword', hash);
    expect(wrongCheck).toBe(false);
  });

  it('verifies legacy formatted passwords', async () => {
    const legacy = await makeLegacyHash('OldStudentPass');
    const check = await clientVerify('OldStudentPass', legacy);
    expect(check).toBe(true);
    const wrong = await clientVerify('NotOldStudentPass', legacy);
    expect(wrong).toBe(false);
  });
});

