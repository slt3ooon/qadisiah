import { useId, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, Mail } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { SchoolCirculars } from './SchoolCirculars';
import { schoolRpc, type ParentMessage } from './api';

const stamp = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' });

export default function SchoolCommunityPage() {
  const [params] = useSearchParams();
  const inboxFirst = params.get('view') === 'inbox';
  const { profile, userId, loading, error, reload } = useSchoolIdentity();

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="تواصل المدرسة | كشوفي" description="التعاميم ومتابعة مراسلات أولياء الأمور." path="/school-life/community" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-xl bg-secondary text-primary"><Bell aria-hidden="true" className="size-6" /></span>
            <h1 className="text-3xl font-bold sm:text-4xl">تواصل المدرسة</h1>
          </div>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-2"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/auth">سجّل الدخول إلى كشوفي</Link></Button>}
        {!loading && userId && !profile && !error && <p>لا توجد عضوية مدرسية مفعّلة لهذا الحساب.</p>}
        {profile && userId && (
          <div className="grid gap-5" key={userId}>
            {inboxFirst && profile.role !== 'student' && <SchoolInbox userId={userId} />}
            <SchoolCirculars userId={userId} />
            {!inboxFirst && profile.role !== 'student' && <SchoolInbox userId={userId} />}
          </div>
        )}
      </main>
    </div>
  );
}

function SchoolInbox({ userId }: { userId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['school-parent-inbox', userId],
    queryFn: () => schoolRpc('school_inbox_threads', {}),
    retry: false,
  });

  if (query.isPending) return <p role="status">جارٍ تحميل بريد أولياء الأمور…</p>;
  if (!query.data?.enabled) {
    return query.error ? <p role="alert" className="text-sm text-destructive">{query.error.message}</p> : null;
  }
  return (
    <section className="rounded-2xl border bg-card p-4 sm:p-5" aria-labelledby="inbox-title">
      <h2 id="inbox-title" className="flex items-center gap-2 text-xl font-bold"><Mail className="size-5 text-primary" aria-hidden="true" />بريد أولياء الأمور</h2>
      {!query.data.threads.length && <p className="mt-3 text-sm text-muted-foreground">لم تصل رسائل من أولياء الأمور بعد.</p>}
      <ul className="mt-2 divide-y">
        {[...query.data.threads].sort((a,b) => Number(b.unread > 0) - Number(a.unread > 0)).map((thread) => (
          <li key={thread.studentId} className="py-2">
            <Button variant={open === thread.studentId ? 'secondary' : 'ghost'} className="h-auto w-full justify-between whitespace-normal px-2 py-2"
              onClick={() => setOpen(open === thread.studentId ? null : thread.studentId)} aria-expanded={open === thread.studentId}>
              <span>{thread.studentName} · {thread.grade} · {thread.section}</span>
              {thread.unread > 0 && <span className="shrink-0 rounded-full bg-primary px-2 py-1 text-xs text-primary-foreground">{thread.unread.toLocaleString('ar-SA')} جديدة</span>}
            </Button>
            {open === thread.studentId && (
              <SchoolInboxThread key={thread.studentId} studentId={thread.studentId} userId={userId} onRead={() => { void query.refetch(); }} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SchoolInboxThread({ studentId, userId, onRead }: { studentId: string; userId: string; onRead: () => void }) {
  const query = useQuery({
    queryKey: ['school-parent-thread', userId, studentId],
    queryFn: async () => {
      const messages = await schoolRpc('school_inbox_thread', { p_student: studentId });
      onRead();
      return messages;
    },
    retry: false,
    staleTime: 15_000,
  });
  const send = useMutation({
    mutationFn: (body: string) => schoolRpc('school_inbox_thread', { p_student: studentId, p_body: body }),
    onSuccess: () => { void query.refetch(); },
  });
  if (query.isPending) return <p role="status" className="p-2 text-sm">جارٍ تحميل الرسائل…</p>;
  if (query.error) return <p role="alert" className="p-2 text-sm text-destructive">{query.error.message}</p>;
  return <MailboxMessages messages={query.data} send={send} />;
}

export function ParentMailbox({ code }: { code: string }) {
  const mailboxId = useId();
  const query = useQuery({
    queryKey: ['parent-mail', mailboxId],
    queryFn: () => schoolRpc('school_parent_mail', { p_code: code }),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const send = useMutation({
    gcTime: 0,
    mutationFn: async (text: string) => {
      const result = await schoolRpc('school_parent_mail', { p_code: code, p_body: text });
      if (!result) throw new Error('انتهت صلاحية رمز المتابعة.');
      return result;
    },
    onSuccess: () => { void query.refetch(); },
  });
  return (
    <section className="rounded-2xl border bg-card p-5" aria-labelledby="parent-mailbox">
      <h2 id="parent-mailbox" className="text-xl font-bold">مراسلة المدرسة</h2>
      {query.isPending ? <p role="status" className="mt-3 text-sm">جارٍ تحميل الرسائل…</p>
        : !query.data ? <p role="alert" className="mt-3 text-sm text-destructive">{query.error?.message ?? 'انتهت صلاحية رمز المتابعة.'}</p>
          : <MailboxMessages messages={query.data} send={send} />}
    </section>
  );
}

function MailboxMessages({ messages, send }: {
  messages: ParentMessage[];
  send: {
    isPending: boolean;
    error: Error | null;
    mutate: (text: string, callbacks: { onSuccess: () => void }) => void;
  };
}) {
  const [draft, setDraft] = useState('');
  return (
    <div className="mt-3 grid gap-3">
      {messages.length > 0 && <ol className="max-h-80 space-y-2 overflow-y-auto" aria-label="الرسائل">
        {messages.map((message) => (
          <li className="rounded-lg bg-muted p-3 text-sm" key={message.id}>
            <p className="font-semibold">{message.direction === 'parent' ? 'ولي الأمر' : 'المدرسة'}</p>
            <p className="mt-1 whitespace-pre-wrap break-words leading-6">{message.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">{stamp.format(new Date(message.createdAt))}</p>
          </li>
        ))}
      </ol>}
      <form className="grid gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim() && !send.isPending) send.mutate(draft.trim(), { onSuccess: () => setDraft('') });
      }}>
        <label className="grid gap-1 text-sm font-semibold">
          الرسالة
          <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1500} rows={3} required />
        </label>
        <Button size="sm" className="w-fit" type="submit" disabled={send.isPending || !draft.trim()}>{send.isPending ? 'جارٍ الإرسال…' : 'إرسال الرسالة'}</Button>
        {send.error && <p role="alert" className="text-sm text-destructive">{send.error.message}</p>}
      </form>
    </div>
  );
}
