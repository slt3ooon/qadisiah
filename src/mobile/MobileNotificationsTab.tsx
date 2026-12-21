import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Megaphone, Paperclip } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { noticeTarget } from '@/lib/studentRecords';
import { openExternalLink } from './externalLinks';
import type { StudentAnnouncement } from './mobileRecords';

type Notice = Tables<'notifications'>;
const filters = { all: 'الكل', notice: 'التنبيهات', announcement: 'الإعلانات' } as const;
type Filter = keyof typeof filters;

export function MobileNotificationsTab({ notifications, announcements, studentId }: {
  notifications: Notice[];
  announcements: StudentAnnouncement[];
  studentId: string;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const client = useQueryClient();
  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').update({ is_read: true })
        .eq('id', id).eq('student_id', studentId).select('id').single();
      if (error) throw error;
    },
    onSuccess: (_, id) => {
      client.setQueryData<Notice[]>(['mobile-notifications', studentId],
        list => list?.map(n => n.id === id ? { ...n, is_read: true } : n));
    },
  });
  const items = [
    ...notifications.map(n => ({ ...n, kind: 'notice' as const })),
    ...announcements.map(a => ({ ...a, kind: 'announcement' as const })),
  ].filter(item => filter === 'all' || item.kind === filter)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return (
    <section className="grid gap-4">
      <h1 className="text-3xl font-extrabold">الإشعارات والتنبيهات</h1>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(filters) as Filter[]).map(key => (
          <Button key={key} variant={filter === key ? 'default' : 'outline'} size="sm"
            aria-pressed={filter === key} onClick={() => setFilter(key)}>{filters[key]}</Button>
        ))}
      </div>
      <Link className="w-fit font-semibold text-primary underline underline-offset-4" to="/school-life/community">تعاميم المدرسة</Link>
      {markRead.error && <p role="alert">تعذّر تحديث حالة القراءة. حاول مرة أخرى.</p>}
      {!items.length && <p>لا توجد رسائل في هذه الفئة.</p>}
      <ul key={filter} className="q-arrive grid gap-3 sm:grid-cols-2">
        {items.map(item => {
          const target = item.kind === 'notice' ? noticeTarget(item) : null;
          const Icon = target ? Bell : Megaphone;
          return <li key={item.kind + item.id}>
            <Card className="grid gap-3 p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Icon className="size-4 text-primary" aria-hidden="true" />
                <span>{target?.label ?? 'إعلان مدرسي'}</span>
                <time className="ms-auto" dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString('ar-SA')}</time>
              </div>
              <h2 className="font-bold">{item.title}</h2>
              <p className="whitespace-pre-wrap break-words text-sm">{item.kind === 'notice' ? item.message : item.content}</p>
              {item.kind === 'announcement' && item.attachments?.map((a, i) =>
                a.url && <button key={i} className="flex items-center gap-1 break-all text-sm text-primary underline"
                  onClick={() => openExternalLink(a.url!)}><Paperclip aria-hidden="true" className="size-4" />{a.name}</button>)}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {target?.path && <Link className="text-sm font-semibold text-primary underline underline-offset-4" to={target.path}>{target.action}</Link>}
                {item.kind === 'notice' && !item.is_read &&
                  <Button size="sm" variant="secondary" disabled={markRead.isPending} onClick={() => markRead.mutate(item.id)}>
                    <CheckCheck aria-hidden="true" />تحديد كمقروء
                  </Button>}
              </div>
            </Card>
          </li>;
        })}
      </ul>
    </section>
  );
}
