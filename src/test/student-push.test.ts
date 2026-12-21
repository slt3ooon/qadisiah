import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStudentPushAvailability, subscribeStudentPush, unsubscribeStudentPush } from '@/lib/studentPush';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke } },
}));

describe('student device push subscription', () => {
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/example',
    toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/example', keys: { p256dh: 'key', auth: 'auth' } }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  };
  const subscribe = vi.fn().mockResolvedValue(subscription);
  const getSubscription = vi.fn().mockResolvedValue(null);

  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValueOnce({ data: { publicKey: 'AQID' }, error: null });
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
    subscribe.mockClear();
    getSubscription.mockReset().mockResolvedValue(null);
    subscription.unsubscribe.mockClear();
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    Object.defineProperty(window, 'PushManager', { configurable: true, value: class {} });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve({ pushManager: { getSubscription, subscribe } }),
        getRegistration: vi.fn().mockResolvedValue({ pushManager: { getSubscription } }) },
    });
  });

  it('registers this browser subscription with the server', async () => {
    expect(getStudentPushAvailability()).toBe('granted');
    await subscribeStudentPush();
    expect(subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: new Uint8Array([1, 2, 3]) });
    expect(invoke).toHaveBeenNthCalledWith(1, 'student-push', { body: { action: 'key' } });
    expect(invoke).toHaveBeenNthCalledWith(2, 'student-push', {
      body: { action: 'subscribe', subscription: subscription.toJSON() },
    });
  });

  it('does not register without notification permission', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'denied' } });
    await expect(subscribeStudentPush()).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('removes the browser subscription when the student signs out', async () => {
    getSubscription.mockResolvedValue(subscription);
    await unsubscribeStudentPush();
    expect(subscription.unsubscribe).toHaveBeenCalledOnce();
    expect(invoke).toHaveBeenCalledWith('student-push', {
      body: { action: 'unsubscribe', subscription: { endpoint: subscription.endpoint } },
    });
  });

  it('reports an insecure page before requesting permission', () => {
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false });
    expect(getStudentPushAvailability()).toBe('insecure');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('reports missing browser push support', () => {
    Object.defineProperty(window, 'PushManager', { configurable: true, value: undefined });
    delete (window as Window & { PushManager?: unknown }).PushManager;
    expect(getStudentPushAvailability()).toBe('unsupported');
  });
});
