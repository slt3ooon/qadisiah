import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarDays, ChevronLeft, ExternalLink } from 'lucide-react';
import StatusMark from '@/components/ui/StatusMark';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AbsenceExcuseDialog } from '@/components/AbsenceExcuseDialog';
import { attendanceLabels, formatSchoolDay, type PeriodStatus } from '@/features/school-life/api';
import { StudentSchoolPanel } from '@/features/school-life/StudentSchoolPanel';
import { StudentAvatar } from '@/features/school-life/AttendanceChoices';
import { fetchSchoolAbsenceExcuses } from '@/lib/absenceExcuses';
import type { AcademicYearAttendanceStats } from '@/lib/termConfig';
import type { MobileRecords } from './mobileRecords';
import type { MobileTab } from './MobileBottomBar';
import { openExternalLink } from './externalLinks';

type Summary = { records: MobileRecords; stats: AcademicYearAttendanceStats };

export function MobileStudentHome({ records, stats, unread, onNavigate, average }: Summary & {
  unread: number;
  onNavigate: (tab: MobileTab) => void;
  average: number | null;
}) {
  const { student, monthlyTestsUrl } = records;
  return (
    <div className="grid min-w-0 gap-4">
      <header className="flex items-center gap-3">
        <StudentAvatar name={student.full_name} />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-xl font-extrabold">{student.full_name}</h1>
          <p className="text-sm text-muted-foreground">{student.grade} · فصل {student.class}</p>
        </div>
        <button type="button" onClick={() => onNavigate('alerts')} aria-label={'التنبيهات غير المقروءة ' + unread}
          className="relative grid size-11 shrink-0 place-items-center rounded-full bg-card shadow-sm">
          <Bell className="size-5" aria-hidden="true"/>
          {unread > 0 && <span className="absolute end-0 top-0 size-3 rounded-full border-2 border-card bg-destructive" />}
        </button>
      </header>
      <div className="grid grid-cols-2 gap-2 rounded-3xl p-4 text-center" style={{ background: 'var(--hero-paper, hsl(var(--muted)))' }}>
        {([
          ['attendance', 'نسبة الحضور', stats.totalAcademicDays ? stats.attendanceRate : null],
          ['grades', 'متوسط الدرجات', average],
        ] as const).map(([tab, label, value]) => (
          <button key={tab} onClick={() => onNavigate(tab)} className="grid justify-items-center gap-1 rounded-xl p-1 hover:bg-card/40">
            <span className="text-sm font-semibold">{label}</span>
            <bdi className="text-3xl font-extrabold text-primary">{value === null ? '—' : value.toFixed(1) + '%'}</bdi>
          </button>
        ))}
      </div>
      <StudentSchoolPanel />
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" className="h-12 justify-between" onClick={() => onNavigate('attendance')}>
          الحضور وأعذار الغياب <ChevronLeft aria-hidden="true" />
        </Button>
        {monthlyTestsUrl && <Button variant="outline" className="h-12 justify-between" onClick={() => openExternalLink(monthlyTestsUrl)}>
          جدول الاختبارات الشهرية <ExternalLink aria-hidden="true" />
        </Button>}
      </div>
    </div>
  );
}

export function MobileAttendance({ records, stats }: Summary) {
  const { student } = records;
  const attendance = records.attendance.filter(row =>
    row.date >= stats.startAcademicYearDate && row.date <= stats.endAcademicYearDate);
  const [selected, setSelected] = useState<MobileRecords['attendance'][number] | null>(null);
  const excuses = useQuery({
    queryKey: ['student-excuses', student.school_id, student.id],
    queryFn: async () => (await fetchSchoolAbsenceExcuses(student.school_id)).filter(e => e.student_id === student.id),
    gcTime: 0,
  });
  return (
    <section className="grid gap-4">
      <h1 className="text-3xl font-extrabold">الحضور وأعذار الغياب</h1>
      <dl className="grid grid-cols-4 gap-2">
        {Object.entries({ حضور: stats.presentDays, غياب: stats.absentDays, تأخر: stats.lateDays, بعذر: stats.excusedDays }).map(([label, count]) =>
          <div key={label} className="rounded-2xl bg-card px-1 py-3 text-center shadow-sm">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-bold text-primary">{count}</dd>
          </div>)}
      </dl>
      <Button asChild variant="outline"><Link to="/school-life"><CalendarDays aria-hidden="true"/>تحضير الحصص</Link></Button>
      <h2 className="text-xl font-bold">سجل الحضور اليومي</h2>
      {excuses.isError && <div role="alert" className="grid gap-2 rounded-2xl bg-card p-3">
        تعذّر تحميل حالة الأعذار.
        <Button variant="outline" onClick={() => void excuses.refetch()}>إعادة المحاولة</Button>
      </div>}
      {!attendance.length && <p className="text-muted-foreground">لا توجد سجلات يومية بعد.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {attendance.map(row => {
          const excuse = excuses.data?.find(e => e.attendance_id === row.id || e.absence_date === row.date);
          return <li key={row.id}>
            <Card className="grid gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <time dateTime={row.date}>{formatSchoolDay(row.date)}</time>
                <strong className={row.status === 'absent' ? 'text-destructive' : 'text-primary'}>
                  {attendanceLabels[row.status as PeriodStatus] ?? row.status}
                </strong>
              </div>
              {row.notes && <p className="text-sm text-muted-foreground">{row.notes}</p>}
              {excuse && <StatusMark strike={false} className="font-semibold"
                status={excuse.status === 'approved' ? 'done' : excuse.status === 'rejected' ? 'failed' : 'pending'}
                label={{ approved: 'عذر مقبول', rejected: 'عذر مرفوض', pending: 'العذر قيد المراجعة' }[excuse.status]} />}
              {excuse?.status === 'rejected' && excuse.review_notes &&
                <p className="text-sm [overflow-wrap:anywhere]">سبب الرفض — {excuse.review_notes}</p>}
              {row.status === 'absent' && !excuses.isError && (!excuse || excuse.status === 'rejected') && <Button variant="secondary"
                disabled={excuses.isPending} onClick={() => setSelected(row)}>{excuse ? 'إعادة رفع عذر' : 'تقديم عذر غياب'}</Button>}
            </Card>
          </li>;
        })}
      </ul>
      {selected && <AbsenceExcuseDialog open onOpenChange={open => { if (!open) setSelected(null); }}
        student={student} absenceDate={selected.date} attendanceId={selected.id}
        onSuccess={() => { setSelected(null); void excuses.refetch(); }} />}
    </section>
  );
}
