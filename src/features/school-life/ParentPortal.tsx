import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import StatusMark from '@/components/ui/StatusMark';
import { Input } from '@/components/ui/input';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { schoolRpc, attendanceLabels, type ClassOption, type ParentStudent } from './api';
import { controlClass } from './ScheduleEditor';
import { ParentMailbox } from './SchoolCommunityPage';

const shortDate = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Riyadh',
});
const displayDate = (value: string) => shortDate.format(new Date(value.length === 10 ? value + 'T12:00:00Z' : value));
const number = new Intl.NumberFormat('ar-SA');

export default function ParentPortal() {
  const [code, setCode] = useState('');
  const [mailboxCode, setMailboxCode] = useState<string | null>(null);
  const summary = useMutation({
    gcTime: 0,
    mutationFn: async (value: string) => {
      const args = { p_code: value };
      const [record, homework] = await Promise.all([schoolRpc('school_parent_summary', args), schoolRpc('school_parent_classwork', args)]);
      return record ? { ...record, homework: homework ?? [] } : null;
    },
    onSuccess: (record, value) => {
      if (record) { setMailboxCode(value); setCode(''); }
    },
  });
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    summary.mutate(code.trim().toLowerCase());
  };
  const record = summary.data;

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="متابعة ولي الأمر | متوسطة القادسية" description="عرض الحضور والدرجات برمز المتابعة الصادر من المدرسة." path="/parent" noindex />
      <Header />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-4xl px-4 pt-8 sm:px-8 sm:pt-12">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><KeyRound aria-hidden="true" className="size-6" /></span>
          <h1 className="text-3xl font-bold sm:text-4xl">متابعة ولي الأمر</h1>
        </div>

        {!record ? (
          <form onSubmit={handleSubmit} className="grid max-w-xl gap-4 rounded-2xl border bg-card p-5 sm:p-6">
            <label className="grid gap-2 font-semibold" htmlFor="parent-code">
              رمز المتابعة
              <Input id="parent-code" dir="ltr" type="password" autoComplete="off" spellCheck={false}
                maxLength={64} minLength={64} pattern="[0-9a-fA-F]{64}" required value={code} disabled={summary.isPending}
                aria-describedby="parent-help" onChange={(event) => { summary.reset(); setCode(event.target.value.trim()); }} />
            </label>
            <p id="parent-help" className="text-sm leading-6 text-muted-foreground">استخدم رمز المتابعة الذي تسلّمته من المدرسة لعرض سجلات الطالب.</p>
            {(summary.error || summary.isSuccess && record === null) && (
              <p role="alert" className="text-sm text-destructive">{summary.error?.message ?? 'رمز المتابعة غير صالح أو انتهت صلاحيته.'}</p>
            )}
            <Button type="submit" className="w-fit" disabled={summary.isPending}>
              {summary.isPending ? <StatusMark status="running" label="جارٍ التحقق…" /> : <>عرض السجل<ArrowLeft aria-hidden="true" className="size-4" /></>}
            </Button>
          </form>
        ) : (
          <div className="grid gap-5">
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-5" aria-label="بيانات الطالب">
              <div>
                <h2 className="text-2xl font-bold">{record.name}</h2>
                <p className="text-sm text-muted-foreground">{record.schoolName} · {record.grade} · فصل {record.section}</p>
              </div>
              <Button variant="outline" onClick={() => { summary.reset(); setCode(''); setMailboxCode(null); }}>إغلاق السجل</Button>
            </section>
            <section className="rounded-2xl border bg-card p-5" aria-labelledby="parent-periods">
              <h2 id="parent-periods" className="text-xl font-bold">تحضير الحصص</h2>
              {record.periodAttendance.length ? (
                <ul className="mt-2 divide-y">
                  {record.periodAttendance.map(({ day, status, subject, period }) => (
                    <li key={day + '|' + period} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                      <span>{subject} · الحصة {number.format(period)} · {displayDate(day)}</span>
                      <span className="font-semibold">{attendanceLabels[status]}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-muted-foreground">لا توجد حصص مرصودة بعد.</p>}
            </section>
            <section className="rounded-2xl border bg-card p-5" aria-labelledby="parent-daily">
              <h2 id="parent-daily" className="text-xl font-bold">سجل الحضور اليومي</h2>
              {record.dailyAttendance.length ? (
                <ul className="mt-2 divide-y">
                  {record.dailyAttendance.map(({ day, status }, index) => (
                    <li key={day + '|' + index} className="flex justify-between gap-2 py-2 text-sm">
                      <span>{displayDate(day)}</span><span className="font-semibold">{attendanceLabels[status] ?? 'حالة مرصودة'}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-muted-foreground">لا يوجد حضور يومي مرصود بعد.</p>}
            </section>
            <section className="rounded-2xl border bg-card p-5" aria-labelledby="parent-homework">
              <h2 id="parent-homework" className="text-xl font-bold">الواجبات</h2>
              {record.homework.length ? <ul className="mt-2 divide-y">
                {record.homework.map(({ title, subject, dueAt, submittedAt }, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                    <span>{title} · {subject}</span>
                    <span className="font-semibold">{submittedAt ? 'تم التسليم' : dueAt ? 'التسليم حتى ' + displayDate(dueAt) : 'بانتظار التسليم'}</span>
                  </li>
                ))}
              </ul> : <p className="mt-2 text-sm text-muted-foreground">لا توجد واجبات منشورة بعد.</p>}
            </section>
            <section className="rounded-2xl border bg-card p-5" aria-labelledby="parent-grades">
              <h2 id="parent-grades" className="text-xl font-bold">آخر الدرجات</h2>
              {record.grades.length ? (
                <ul className="mt-2 divide-y">
                  {record.grades.map(({ day, subject, score, maxScore }, index) => (
                    <li key={day + '|' + index} className="flex justify-between gap-2 py-2 text-sm">
                      <span>{subject} · {displayDate(day)}</span>
                      <bdi className="font-semibold">{number.format(score)} / {number.format(maxScore)}</bdi>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-muted-foreground">لا توجد درجات مرصودة بعد.</p>}
            </section>
          </div>
        )}
        {record && mailboxCode && <div className="mt-5"><ParentMailbox code={mailboxCode} /></div>}
        <Link className="mt-6 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline" to="/qadisiyah">العودة إلى بوابة القادسية</Link>
      </main>
    </div>
  );
}

export function ParentAccessManager({ userId, classes }: { userId: string; classes: ClassOption[] }) {
  const [classIndex, setClassIndex] = useState('');
  const group = classIndex === '' ? undefined : classes[Number(classIndex)];
  const query = useQuery({
    queryKey: ['school-parent-students', userId, group?.grade, group?.section],
    queryFn: () => schoolRpc('school_parent_students', { p_grade: group!.grade, p_section: group!.section }),
    enabled: Boolean(group),
    retry: false,
  });
  return (
    <details className="rounded-xl border bg-card p-4 sm:p-5">
      <summary className="w-fit cursor-pointer font-bold">رموز متابعة أولياء الأمور</summary>
      <label className="my-4 grid max-w-md gap-1.5 text-sm font-semibold">
        اختر فصلًا لإدارة رموز المتابعة
        <select className={controlClass} value={classIndex} onChange={(event) => setClassIndex(event.target.value)}>
          <option value="">اختر الفصل</option>
          {classes.map(({ grade, section }, i) => <option key={grade + '|' + section} value={i}>{grade} · {section}</option>)}
        </select>
      </label>
      {group && query.isPending && <p role="status">جارٍ تحميل أسماء الطلاب…</p>}
      {query.error && <p role="alert" className="text-sm text-destructive">{query.error.message}</p>}
      {query.data && <ul key={classIndex} className="divide-y">
        {query.data.map((student) => (
          <li key={student.id} className="py-3">
            <ParentAccessRow student={student} onChanged={() => { void query.refetch(); }} />
          </li>
        ))}
      </ul>}
    </details>
  );
}

function ParentAccessRow({ student, onChanged }: { student: ParentStudent; onChanged: () => void }) {
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState<'issue' | 'revoke'>();
  const issue = useMutation({
    gcTime: 0,
    mutationFn: () => schoolRpc('school_parent_issue', { p_student_id: student.id }),
    onSuccess: () => { setConfirm(undefined); setNotice('أُصدر رمز المتابعة. احفظه قبل إغلاق هذه الصفحة.'); onChanged(); },
  });
  const revoke = useMutation({
    mutationFn: () => schoolRpc('school_parent_revoke', { p_student_id: student.id }),
    onSuccess: () => { issue.reset(); setConfirm(undefined); setNotice('أُلغي وصول ولي الأمر.'); onChanged(); },
  });
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{student.name}</p>
          <p className="text-xs text-muted-foreground">{student.expiresAt ? 'صالح حتى ' + displayDate(student.expiresAt) : 'بدون رمز متابعة'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={issue.isPending || revoke.isPending}
            onClick={() => student.expiresAt ? setConfirm('issue') : issue.mutate()}>{student.expiresAt ? 'استبدال الرمز' : 'إصدار رمز'}</Button>
          {student.expiresAt && <Button variant="ghost" size="sm" onClick={() => setConfirm('revoke')}>إلغاء الرمز</Button>}
        </div>
      </div>
      {confirm && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm">
          <p>{confirm === 'issue' ? 'إصدار رمز جديد يُلغي الرمز السابق.' : 'هل تريد إلغاء رمز المتابعة الحالي؟'}</p>
          <Button size="sm" disabled={issue.isPending || revoke.isPending}
            onClick={() => confirm === 'issue' ? issue.mutate() : revoke.mutate()}>تأكيد</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(undefined)}>رجوع</Button>
        </div>
      )}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {issue.data && (
        <label className="grid max-w-xl gap-1 text-sm">
          رمز {student.name}
          <Input dir="ltr" readOnly value={issue.data} onFocus={(event) => event.target.select()} />
        </label>
      )}
      {(issue.error || revoke.error) && <p role="alert" className="text-sm text-destructive">{issue.error?.message ?? revoke.error?.message}</p>}
    </div>
  );
}
