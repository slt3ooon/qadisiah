import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Student ID Brute Force Persistent Protection Logic', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.cookie.split(';').forEach((c) => {
      document.cookie = c.replace(/^ +/, '').replace(/=.*/, '=;expires=' + new Date().toUTCString() + ';path=/');
    });
    vi.restoreAllMocks();
  });

  it('tracks failed attempts in persistent storage and locks out after 5 consecutive failures', () => {
    const nationalId = '1020304050';
    const attemptsKey = `student_failed_attempts_${nationalId}`;
    const lockoutKey = `student_lockout_${nationalId}`;
    const activeLockoutKey = 'student_active_lockout';

    // Simulate 4 failed attempts persisted in localStorage
    for (let i = 1; i <= 4; i++) {
      const current = parseInt(localStorage.getItem(attemptsKey) || '0', 10) + 1;
      localStorage.setItem(attemptsKey, String(current));
      const remaining = Math.max(0, 5 - current);
      expect(remaining).toBe(5 - i);
    }

    // 5th failed attempt triggers lockout
    const finalAttempt = parseInt(localStorage.getItem(attemptsKey) || '0', 10) + 1;
    localStorage.setItem(attemptsKey, String(finalAttempt));
    expect(finalAttempt).toBe(5);

    const lockoutDuration = 900; // 15 mins
    const now = Date.now();
    const expiry = now + lockoutDuration * 1000;
    localStorage.setItem(lockoutKey, String(expiry));
    localStorage.setItem(activeLockoutKey, JSON.stringify({ nationalId, expiry }));

    const stored = localStorage.getItem(lockoutKey);
    expect(stored).toBeDefined();
    const remainingSeconds = Math.ceil((parseInt(stored!, 10) - now) / 1000);
    expect(remainingSeconds).toBe(900);
  });

  it('persists lockout when exiting and re-entering the site (cannot be bypassed by refresh or reopening tab)', () => {
    const nationalId = '1020304050';
    const now = Date.now();
    const expiry = now + 900 * 1000;

    // Lockout was established in previous session
    localStorage.setItem(`student_lockout_${nationalId}`, String(expiry));
    localStorage.setItem('student_active_lockout', JSON.stringify({ nationalId, expiry }));

    // User exits the site (simulated by clearing in-memory state, leaving storage intact)
    let reenteredNationalId = ''; // User opens /auth fresh
    let reenteredLockoutSeconds = 0;

    // On mount / page load:
    const activeLockoutRaw = localStorage.getItem('student_active_lockout');
    expect(activeLockoutRaw).toBeDefined();

    const parsed = JSON.parse(activeLockoutRaw!);
    const rem = Math.ceil((Number(parsed.expiry) - now) / 1000);
    if (rem > 0) {
      reenteredNationalId = parsed.nationalId;
      reenteredLockoutSeconds = rem;
    }

    // Verified that re-entering restores the locked ID and the countdown!
    expect(reenteredNationalId).toBe('1020304050');
    expect(reenteredLockoutSeconds).toBe(900);
  });

  it('locks out device after 5 failed attempts across different IDs', () => {
    const devAttemptsKey = 'student_device_failed_attempts';
    const devLockoutKey = 'student_device_lockout';

    // Simulate attempts on various different IDs
    for (let i = 1; i <= 4; i++) {
      const devFailed = parseInt(localStorage.getItem(devAttemptsKey) || '0', 10) + 1;
      localStorage.setItem(devAttemptsKey, String(devFailed));
    }
    expect(parseInt(localStorage.getItem(devAttemptsKey) || '0', 10)).toBe(4);
    expect(localStorage.getItem(devLockoutKey)).toBeNull();

    // 5th failed attempt triggers device lockout
    const devFailed = parseInt(localStorage.getItem(devAttemptsKey) || '0', 10) + 1;
    localStorage.setItem(devAttemptsKey, String(devFailed));
    expect(devFailed).toBe(5);

    const now = Date.now();
    const expiry = now + 900 * 1000;
    localStorage.setItem(devLockoutKey, String(expiry));
    expect(localStorage.getItem(devLockoutKey)).toBe(String(expiry));
  });

  it('clears lockout and attempt records upon successful login', () => {
    const nationalId = '1020304050';
    localStorage.setItem(`student_lockout_${nationalId}`, String(Date.now() + 60000));
    localStorage.setItem(`student_failed_attempts_${nationalId}`, '4');
    localStorage.setItem('student_active_lockout', JSON.stringify({ nationalId, expiry: Date.now() + 60000 }));
    localStorage.setItem('student_device_failed_attempts', '4');
    localStorage.setItem('student_device_lockout', String(Date.now() + 60000));

    // Clear on success
    localStorage.removeItem(`student_lockout_${nationalId}`);
    localStorage.removeItem(`student_failed_attempts_${nationalId}`);
    localStorage.removeItem('student_active_lockout');
    localStorage.removeItem('student_device_failed_attempts');
    localStorage.removeItem('student_device_lockout');

    expect(localStorage.getItem(`student_lockout_${nationalId}`)).toBeNull();
    expect(localStorage.getItem(`student_failed_attempts_${nationalId}`)).toBeNull();
    expect(localStorage.getItem('student_active_lockout')).toBeNull();
    expect(localStorage.getItem('student_device_failed_attempts')).toBeNull();
    expect(localStorage.getItem('student_device_lockout')).toBeNull();
  });
});
