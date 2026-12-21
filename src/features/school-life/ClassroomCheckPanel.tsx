import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { controlClass } from './ScheduleEditor';
import { checkKinds, responseLabels, voteLetters } from './classroom-checks';
import { formatSchoolDay, schoolRpc, schoolToday, type ClassroomCheckView, type ClassroomResponse } from './api';
import './classroom-check-print.css';

const number = new Intl.NumberFormat('ar-SA');
const percent = new Intl.NumberFormat('ar-SA', { style: 'percent', maximumFractionDigits: 0 });

export function ClassroomCheckPanel({ id, userId, school, mark, refreshSessions }: {
  id: string;
  userId: string;
  school: string;
  mark: string;
  refreshSessions: () => void;
}) {
  const [draft, setDraft] = useState<Record<string, ClassroomResponse | null>>({});
  const query = useQuery({
    queryKey: ['school-classroom-check', userId, id],
    queryFn: () => schoolRpc('school_classroom_check_view', { p_check_id: id }),
    retry: false,
  });
  const save = useMutation({
    mutationFn: () => schoolRpc('school_classroom_check_save', {
      p_check_id: id, p_marks: Object.entries(draft).map(([student_id, value]) => ({ student_id, value })),
    }),
    onSuccess: async () => { await query.refetch(); setDraft({}); },
  });
  const close = useMutation({
    mutationFn: () => schoolRpc('school_classroom_check_close', { p_check_id: id }),
    onSuccess: async () => { await query.refetch(); refreshSessions(); },
  });
  if (query.isPending) return <p role="status">جارٍ تحميل جلسة التقويم…</p>;
  if (query.error) return <div role="alert" className="grid justify-items-start gap-2">
    <p>{query.error.message}</p><Button onClick={() => void query.refetch()}>إعادة المحاولة</Button>
  </div>;

  const { check, students } = query.data;
  const labels = responseLabels(check.kind);
  const closed = Boolean(check.closedAt);
  const unsaved = Object.keys(draft).length > 0 && !closed;
  const responseFor = (student: ClassroomCheckView['students'][number]) => {
    const pending = draft[student.studentId];
    return closed || pending === undefined ? student.response : pending;
  };
  const totals = new Map<ClassroomResponse, number>();
  let answered = 0;
  for (const student of students) {
    const response = responseFor(student);
    if (response) {
      answered++;
      totals.set(response, (totals.get(response) ?? 0) + 1);
    }
  }
  const successes = check.kind === 'exit' ? totals.get('full') : check.correctChoice ? totals.get(check.correctChoice) : undefined;
  const printLabel = check.kind === 'exit' ? 'طباعة بطاقات الخروج' : 'طباعة بطاقات التصويت';
  const setResponse = (student: ClassroomCheckView['students'][number], response: ClassroomResponse | null) => {
    save.reset();
    setDraft((previous) => {
      const next = { ...previous };
      if (response === student.response) delete next[student.studentId];
      else next[student.studentId] = response;
      return next;
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (unsaved) save.mutate();
  };

  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="classroom-check-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="classroom-check-title" className="text-xl font-bold">{checkKinds[check.kind]}</h2>
          <p className="text-sm text-muted-foreground">{check.grade} · {check.section} · {check.subject} · {formatSchoolDay(schoolToday(new Date(check.createdAt)))}</p>
        </div>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold">{closed ? 'جلسة منتهية' : 'التسجيل مفتوح'}</span>
      </div>
      <p className="my-3 break-words text-lg font-semibold">{check.prompt}</p>
      {check.kind === 'vote' && <p className="mb-3 text-sm text-muted-foreground">يرفع الطالب بطاقته وحرف إجابته في الأعلى، ثم يرصد المعلم الحرف بجانب رقم الطالب.</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => window.print()}>
          <Printer aria-hidden="true" className="size-4" />{printLabel}
        </Button>
      </div>
      <div className="grid gap-2 rounded-lg bg-secondary p-3">
        <p className="text-sm font-semibold" aria-live="polite">
          {check.kind === 'exit' ? 'رُصد فهم' : 'سُجّل تصويت'} {number.format(answered)} من {number.format(students.length)} طالب
          {unsaved && ' · تغييرات بانتظار الحفظ'}
        </p>
        <dl className="flex flex-wrap gap-3 text-sm">
          {Object.entries(labels).map(([key, label]) => {
            const count = totals.get(key as ClassroomResponse) ?? 0;
            return <div key={key} className="grid gap-0.5 rounded-lg bg-card px-3 py-2">
              <dt>{label}{check.correctChoice === key && ' · الإجابة الصحيحة'}</dt>
              <dd className="font-semibold">
                {number.format(count)}
                {answered > 0 && <span className="ms-2 text-xs font-normal text-muted-foreground">{percent.format(count / answered)}</span>}
              </dd>
            </div>;
          })}
        </dl>
        {answered > 0 && (check.kind === 'exit' || check.correctChoice) && <p className="text-sm">
          {check.kind === 'exit' ? 'نسبة الإتقان بين من قيّمهم المعلم' : 'نسبة الإجابات الصحيحة بين المشاركين'} {percent.format((successes ?? 0) / answered)}
        </p>}
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-3">
        <ul className="divide-y rounded-lg border" aria-label="قائمة طلاب الجلسة">
          {students.map((student) => (
            <li key={student.studentId} className="grid grid-cols-[minmax(0,1fr)_minmax(7rem,11rem)] items-center gap-2 p-3 sm:gap-4">
              <label htmlFor={'check-' + student.studentId} className="min-w-0 break-words text-sm font-semibold">
                {check.kind === 'vote' && <span className="me-2 text-muted-foreground">{number.format(student.cardNumber)}</span>}{student.name}
              </label>
              <select id={'check-' + student.studentId} className={controlClass + ' min-w-0'} value={responseFor(student) ?? ''}
                disabled={closed || save.isPending || close.isPending}
                onChange={(event) => setResponse(student, (event.target.value || null) as ClassroomResponse | null)}>
                <option value="">لم يُرصد</option>
                {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </li>
          ))}
        </ul>
        {(save.error || close.error) && <div role="alert" className="grid justify-items-start gap-2">
          <p className="text-sm text-destructive">{(save.error ?? close.error)?.message}</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>تحديث الجلسة</Button>
        </div>}
        {save.isSuccess && <p role="status" className="text-sm">حُفظ رصد الجلسة.</p>}
        {!closed && <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!unsaved || save.isPending || close.isPending}>حفظ الرصد</Button>
          <Button type="button" variant="outline" disabled={unsaved || save.isPending || close.isPending} onClick={() => close.mutate()}>إنهاء الجلسة</Button>
        </div>}
      </form>
      {createPortal(<ClassroomCards data={query.data} school={school} mark={mark} />, document.body)}
    </section>
  );
}

function ClassroomCards({ data, school, mark }: { data: ClassroomCheckView; school: string; mark: string }) {
  const { check, students } = data;
  const exit = check.kind === 'exit';
  return (
    <article className="classroom-check-print" dir="rtl" lang="ar" aria-labelledby="classroom-card-title">
      <header>
        <img src={mark} alt="" width="42" height="42" />
        <div>
          <p>{school}</p>
          <h1 id="classroom-card-title">{exit ? 'بطاقات الخروج' : 'بطاقات التصويت'}</h1>
          <p>{check.grade} · {check.section} · {check.subject}</p>
        </div>
      </header>
      <div className="classroom-card-grid">
        {exit ? Array.from({ length: 4 }, (_, i) => (
          <section key={i} className="classroom-exit-card">
            <h2>بطاقة الخروج</h2>
            <p>{check.prompt}</p>
            <p>الاسم ..................................................................</p>
            <p>أهم ما تعلّمته اليوم</p><div className="classroom-writing-line" />
            <p>سؤال ما زال عندي</p><div className="classroom-writing-line" />
            <p>مستوى فهمي</p>
            <ul className="classroom-exit-options">
              <li>□ أتقنتُ المهارة</li><li>□ فهمتُ جزءًا منها</li><li>□ أحتاج مساعدة</li>
            </ul>
          </section>
        )) : students.map(({ studentId, cardNumber }) => (
          <div key={studentId} className="classroom-vote-card" aria-label={'بطاقة ' + number.format(cardNumber)}>
            <span className="classroom-vote-top">{voteLetters.a}</span>
            <span className="classroom-vote-right">{voteLetters.b}</span>
            <span className="classroom-vote-bottom">{voteLetters.c}</span>
            <span className="classroom-vote-left">{voteLetters.d}</span>
            <strong>{number.format(cardNumber)}</strong>
          </div>
        ))}
      </div>
    </article>
  );
}
