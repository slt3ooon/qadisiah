import { supabase } from '@/integrations/supabase/client';

export type OfflineActionType = 'ATTENDANCE_UPSERT' | 'GRADE_INSERT' | 'TICKET_UPSERT';

export interface OfflineQueueItem {
  id: string;
  ownerUserId: string;
  type: OfflineActionType;
  payload: unknown;
  createdAt: string;
  description: string;
}

const STORAGE_PREFIX = 'kashofi_offline_queue_v2_';
type QueueSubscriber = (queue: OfflineQueueItem[], isOnline: boolean) => void;

const subscribers = new Set<QueueSubscriber>();
let activeUserId: string | null = null;
let isSyncing = false;

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

function loadQueue(userId = activeUserId): OfflineQueueItem[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(storageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is OfflineQueueItem =>
      item && item.ownerUserId === userId && typeof item.id === 'string' && typeof item.type === 'string'
    );
  } catch {
    return [];
  }
}

function saveQueue(userId: string, queue: OfflineQueueItem[]) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(queue));
  } catch (error) {
    console.warn('Failed to save offline queue:', error);
  }
  notifySubscribers();
}

function notifySubscribers() {
  const queue = loadQueue();
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  subscribers.forEach((subscriber) => subscriber(queue, online));
}

async function requireCurrentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw error || new Error('يلزم تسجيل الدخول قبل الحفظ دون اتصال');
  activeUserId = data.user.id;
  return data.user.id;
}

export function subscribeToOfflineSync(callback: QueueSubscriber): () => void {
  subscribers.add(callback);
  callback(loadQueue(), typeof navigator !== 'undefined' ? navigator.onLine : true);
  void requireCurrentUserId().then(() => notifySubscribers()).catch(() => undefined);
  return () => subscribers.delete(callback);
}

export async function enqueueOfflineAction(
  type: OfflineActionType,
  payload: unknown,
  description: string,
): Promise<OfflineQueueItem> {
  const ownerUserId = await requireCurrentUserId();
  const item: OfflineQueueItem = {
    id: crypto.randomUUID(),
    ownerUserId,
    type,
    payload,
    createdAt: new Date().toISOString(),
    description,
  };

  const queue = loadQueue(ownerUserId);
  queue.push(item);
  saveQueue(ownerUserId, queue);

  if (navigator.onLine) void syncOfflineQueue();
  return item;
}

export function getPendingQueueCount(): number {
  return loadQueue().length;
}

export function getPendingQueueItems(): OfflineQueueItem[] {
  return loadQueue();
}

export async function syncOfflineQueue(): Promise<{ synced: number; failed: number }> {
  if (isSyncing || !navigator.onLine) return { synced: 0, failed: 0 };

  const ownerUserId = await requireCurrentUserId();
  const snapshot = loadQueue(ownerUserId);
  if (snapshot.length === 0) return { synced: 0, failed: 0 };

  isSyncing = true;
  const succeededIds = new Set<string>();
  let failed = 0;

  try {
    for (const item of snapshot) {
      try {
        let error: { message?: string } | null = null;

        if (item.type === 'ATTENDANCE_UPSERT') {
          const attendance = item.payload as { date: string; records: Array<{ student_id: string; status: string }> };
          const result = await supabase.rpc('save_attendance_batch' as never, {
            p_date: attendance.date,
            p_records: attendance.records,
          } as never);
          error = result.error;
        } else if (item.type === 'GRADE_INSERT') {
          const rows = Array.isArray(item.payload) ? item.payload : [item.payload];
          const result = await supabase.from('grade_records').insert(rows);
          error = result.error;
        } else if (item.type === 'TICKET_UPSERT') {
          const rows = Array.isArray(item.payload) ? item.payload : [item.payload];
          const result = await supabase.from('student_tickets' as any).insert(rows);
          error = result.error;
        }

        if (error) throw error;
        succeededIds.add(item.id);
      } catch (error) {
        console.warn(`Sync failed for item ${item.id}:`, error);
        failed += 1;
      }
    }

    const latest = loadQueue(ownerUserId);
    saveQueue(ownerUserId, latest.filter((item) => !succeededIds.has(item.id)));
    return { synced: succeededIds.size, failed };
  } finally {
    isSyncing = false;
  }
}

if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((_event, session) => {
    activeUserId = session?.user.id ?? null;
    notifySubscribers();
  });

  window.addEventListener('online', () => {
    notifySubscribers();
    void syncOfflineQueue();
  });
  window.addEventListener('offline', notifySubscribers);
}
