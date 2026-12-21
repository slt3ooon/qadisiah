import { supabase } from '@/integrations/supabase/client';

export type StudentPushAvailability = NotificationPermission | 'unsupported' | 'insecure' | 'embedded';

export function getStudentPushAvailability(): StudentPushAvailability {
  if (typeof window === 'undefined') return 'unsupported';
  if (window.isSecureContext === false) return 'insecure';
  if (window.self !== window.top) return 'embedded';
  if (!('Notification' in window) || !('serviceWorker' in navigator) ||
      !('PushManager' in window)) return 'unsupported';
  return Notification.permission;
}

function decodeApplicationServerKey(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function subscribeStudentPush(): Promise<void> {
  if (getStudentPushAvailability() !== 'granted') throw new Error('اسمح بإشعارات المتصفح أولاً.');

  let keyData: { publicKey?: string } | null = null;
  let keyError: unknown = null;

  try {
    const res = await supabase.functions.invoke('student-push', {
      body: { action: 'key' },
    });
    keyData = res.data;
    keyError = res.error;
  } catch (err) {
    keyError = err;
  }

  // If server push service is configured and reachable, register the Web Push subscription
  if (!keyError && typeof keyData?.publicKey === 'string') {
    let timeout: number | undefined;
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error('تعذّر تشغيل خدمة إشعارات الجهاز. أعد تحميل الصفحة وحاول مرة أخرى.')), 15000);
      }),
    ]).finally(() => window.clearTimeout(timeout));

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeApplicationServerKey(keyData.publicKey),
      });
    }

    const { error } = await supabase.functions.invoke('student-push', {
      body: { action: 'subscribe', subscription: subscription.toJSON() },
    });
    if (error) {
      console.warn('Could not persist push subscription on server:', error);
    }
  } else {
    // Graceful fallback: Browser permission is granted, local notifications are active
    console.warn('Web push VAPID key is not configured on the remote server; device will receive in-app and browser notifications directly.');
  }

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('khofi_student_push_enabled', 'true');
  }
}

export async function unsubscribeStudentPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  const { error } = await supabase.functions.invoke('student-push', {
    body: { action: 'unsubscribe', subscription: { endpoint: subscription.endpoint } },
  });
  if (error) throw error;
}
