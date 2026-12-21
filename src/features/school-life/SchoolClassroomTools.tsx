import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSchoolIdentity } from './SchoolIdentity';
import { SchoolServicesNav } from './SchoolServicesNav';
import { controlClass } from './ScheduleEditor';
import { ClassroomCheckPanel } from './ClassroomCheckPanel';
import { checkKinds, voteLetters } from './classroom-checks';
import { formatSchoolDay, schoolRpc, schoolToday, type ClassroomCheckKind, type ClassroomVote, type LearningTarget } from './api';

export default function SchoolClassroomTools() {
  const { profile, userId, loading, error, reload } = useSchoolIdentity();
  const canUse = profile?.brand === 'qadisiyah' && profile.role !== 'student';

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="أدوات التقويم الصفي | القادسية" description="بطاقات الخروج والتصويت في متوسطة القادسية." path="/school-life/classroom-tools" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><ListChecks aria-hidden="true" className="size-6" /></span>
          <h1 className="text-3xl font-bold sm:text-4xl">أدوات التقويم الصفي</h1>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-3"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/auth?school=qadisiyah">الدخول إلى كشوفي</Link></Button>}
        {!loading && userId && !error && !canUse && <p>هذه الأدوات متاحة لمنسوبي متوسطة القادسية.</p>}
        {canUse && userId && <ClassroomWorkspace key={userId} userId={userId} school={profile.schoolName} />}
      </main>
    </div>
  );
}

function ClassroomWorkspace({ userId, school }: { userId: string; school: string }) {
  const { identity } = useSchoolIdentity();
  const [active, setActive] = useState('');
  const sessions = useQuery({
    queryKey: ['school-classroom-checks', userId],
    queryFn: () => schoolRpc('school_classroom_checks_list', {}),
    retry: false,
  });
  const learning = useQuery({
    queryKey: ['school-learning', userId],
    queryFn: () => schoolRpc('school_learning_list', {}),
    retry: false,
  });
  const currentId = active || sessions.data?.[0]?.id;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(16rem,21rem)_minmax(0,1fr)]">
      <aside className="grid min-w-0 gap-3" aria-label="جلسات التقويم الصفي">
        <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby="start-classroom-check">
          <h2 id="start-classroom-check" className="text-lg font-bold">بدء جلسة</h2>
          {learning.isPending && <p role="status" className="text-sm">جارٍ تحميل فصولك…</p>}
          {learning.error && <p role="alert" className="text-sm text-destructive">{learning.error.message}</p>}
          {learning.data?.targets.length === 0 && <p className="text-sm text-muted-foreground">أسند المادة والفصل أولًا من جدول المدرسة.</p>}
          {learning.data && learning.data.targets.length > 0 && <StartForm targets={learning.data.targets} onStart={(id) => {
            setActive(id);
            void sessions.refetch();
          }} />}
        </section>
        {sessions.isPending && <p role="status" className="text-sm">جارٍ تحميل أحدث الجلسات…</p>}
        {sessions.error && <div role="alert" className="grid justify-items-start gap-2">
          <p className="text-sm">{sessions.error.message}</p><Button onClick={() => void sessions.refetch()}>إعادة المحاولة</Button>
        </div>}
        {Boolean(sessions.data?.length) && <label className="grid gap-1 rounded-xl border bg-card p-4 text-sm font-semibold">
          أحدث الجلسات
          <select className={controlClass} value={currentId} onChange={(event) => setActive(event.target.value)}>
            {sessions.data?.map((session) => <option key={session.id} value={session.id}>
              {checkKinds[session.kind]} · {session.subject} · {session.section} · {formatSchoolDay(schoolToday(new Date(session.createdAt)))}
            </option>)}
          </select>
        </label>}
      </aside>
      {currentId && <ClassroomCheckPanel key={currentId} id={currentId} userId={userId} school={school} mark={identity.mark}
        refreshSessions={() => void sessions.refetch()} />}
    </div>
  );
}

function StartForm({ targets, onStart }: { targets: LearningTarget[]; onStart: (id: string) => void }) {
  const [kind, setKind] = useState<ClassroomCheckKind>('exit');
  const start = useMutation({
    mutationFn: (fields: FormData) => {
      const target = targets[Number(fields.get('target'))];
      if (!target) throw new Error('اختر الفصل والمادة.');
      return schoolRpc('school_classroom_check_start', {
        p_kind: kind, p_grade: target.grade, p_section: target.section, p_subject: target.subject,
        p_prompt: String(fields.get('prompt') ?? ''), p_correct: (fields.get('correct') || null) as ClassroomVote | null,
      });
    },
    onSuccess: onStart,
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    start.mutate(new FormData(event.currentTarget));
  };

  return (
    <form className="grid min-w-0 gap-3" onSubmit={submit}>
      <label className="grid gap-1 text-sm">نوع الجلسة
        <select className={controlClass} value={kind}
          onChange={(event) => setKind(event.target.value as ClassroomCheckKind)} disabled={start.isPending}>
          {Object.entries(checkKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">الفصل والمادة
        <select name="target" className={controlClass + ' min-w-0'} defaultValue={targets.length === 1 ? '0' : ''} required>
          <option value="" disabled>اختر الفصل والمادة</option>
          {targets.map((target, i) => <option key={target.grade + '|' + target.section + '|' + target.subject} value={i}>
            {target.grade} · {target.section} · {target.subject}
          </option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        {kind === 'exit' ? 'هدف الدرس' : 'سؤال التصويت'}
        <Input name="prompt" key={kind} required maxLength={300} />
      </label>
      {kind === 'vote' && <label className="grid gap-1 text-sm">الإجابة الصحيحة (اختياري)
        <select name="correct" className={controlClass} defaultValue="">
          <option value="">تصويت مفتوح</option>
          {Object.entries(voteLetters).map(([key, letter]) => <option key={key} value={key}>{letter}</option>)}
        </select>
      </label>}
      <Button type="submit" className="w-fit" disabled={start.isPending}>بدء الجلسة</Button>
      {start.error && <p role="alert" className="text-sm text-destructive">{start.error.message}</p>}
    </form>
  );
}
