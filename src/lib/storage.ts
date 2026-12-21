import { supabase } from '@/integrations/supabase/client';

export interface StoredAttachment {
  name: string;
  type?: string;
  path?: string;
  url?: string;
}

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
const DOCUMENT_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'txt']);

export function validateUploadFile(file: File, kind: 'image' | 'document' | 'announcement', maxBytes = 10 * 1024 * 1024): void {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const allowed = kind === 'image'
    ? IMAGE_EXTENSIONS
    : kind === 'announcement'
      ? new Set([...IMAGE_EXTENSIONS, 'pdf'])
      : new Set([...IMAGE_EXTENSIONS, ...DOCUMENT_EXTENSIONS]);
  if (!allowed.has(extension)) throw new Error(`نوع الملف غير مسموح: ${file.name}`);
  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error(`حجم الملف يجب أن يكون بين 1 بايت و${Math.floor(maxBytes / 1024 / 1024)} م.ب`);
  }
}

export function safeHttpUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export async function signStoragePath(bucket: string, path?: string | null): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 10 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function hydrateStoredAttachments(
  bucket: string,
  attachments: StoredAttachment[] | null | undefined,
): Promise<StoredAttachment[]> {
  return Promise.all((attachments || []).map(async (attachment) => ({
    ...attachment,
    url: attachment.path
      ? await signStoragePath(bucket, attachment.path) || undefined
      : safeHttpUrl(attachment.url) || undefined,
  })));
}

export async function hydrateAnnouncementRows<T extends { attachments?: StoredAttachment[] | null }>(rows: T[]): Promise<T[]> {
  return Promise.all(rows.map(async (row) => ({
    ...row,
    attachments: await hydrateStoredAttachments('announcements', row.attachments),
  })));
}
