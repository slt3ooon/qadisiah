import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarRange, ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSchoolIdentity } from './SchoolIdentity';
import { SchoolServicesNav } from './SchoolServicesNav';
import { controlClass } from './ScheduleEditor';
import { holidayOn, selectCalendarDate } from './academic-calendar';
import { useAcademicCalendar } from './useAcademicCalendar';
import { changeSchoolDay, formatSchoolDay, schoolRpc, schoolToday, schoolWeekday, type ClassworkKind, type Period, type WeeklyClasswork } from './api';
import './classwork-print.css';

const number = new Intl.NumberFormat('ar-SA');
const clock = new Intl.DateTimeFormat('ar-SA', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
const labels: Record<ClassworkKind, string> = { lesson: 'درس', plan: 'خطة تدريس', assignment: 'واجب', quiz: 'اختبار' };

export default function SchoolWeeklyPlan() {
  const { profile, userId, loading, error, reload } = useSchoolIdentity();
  const allowed = profile?.brand === 'qadisiyah' && profile.role !== 'student';

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="الخطة الأسبوعية | القادسية" description="الحصص وخطط التدريس ومواعيد التسليم في متوسطة القادسية." path="/school-life/weekly-plan" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><CalendarRange aria-hidden="true" className="size-6" /></span>
          <h1 className="text-3xl font-bold sm:text-4xl">الخطة الأسبوعية</h1>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-2"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/auth?school=qadisiyah">الدخول إلى كشوفي</Link></Button>}
        {!loading && userId && !error && !allowed && <p>الخطة الأسبوعية متاحة لمنسوبي متوسطة القادسية.</p>}
        {allowed && userId && <Plan key={userId + '|' + profile.schoolId} userId={userId} schoolId={profile.schoolId} school={profile.schoolName} />}
      </main>
    </div>
  );
}

type PlanDay = { date: string; holiday?: string; periods: Period[]; work: WeeklyClasswork[] };
type Scope = { grade: string; section: string; subject: string };
const targetKey = ({ grade, section, subject }: Scope) => JSON.stringify([grade, section, subject]);
const targetLabel = ({ grade, section, subject }: Scope) => subject + ' · ' + grade + ' · فصل ' + section;

function Plan({ userId, schoolId, school }: { userId: string; schoolId: string; school: string }) {
  const { identity } = useSchoolIdentity();
  const [params, updateParams] = useSearchParams();
  const [filter, setFilter] = useState('');
  const today = schoolToday();
  const selected = selectCalendarDate(params.get('date'), today);
  const start = changeSchoolDay(selected, -schoolWeekday(selected));
  const end = changeSchoolDay(start, 6);
  const setDay = (date: string) => { if (date) updateParams({ date }); };
  const schedule = useQuery({
    queryKey: ['school-live-week', userId, schoolId, start],
    queryFn: () => schoolRpc('school_live_week', { p_day: start }),
    retry: false,
  });
  const activity = useQuery({
    queryKey: ['school-learning-week', userId, schoolId, start],
    queryFn: () => schoolRpc('school_learning_week', { p_day: start }),
    retry: false,
    refetchOnMount: 'always',
  });
  const calendar = useAcademicCalendar(userId, schoolId);
  const pending = schedule.isPending || activity.isPending || calendar.isPending;
  const error = schedule.error ?? activity.error ?? calendar.error;

  const entries = activity.data ?? [];
  const options = new Map<string, Scope>();
  for (const day of schedule.data ?? []) for (const period of day.periods) options.set(targetKey(period), period);
  for (const item of entries) options.set(targetKey(item), item);
  const byDate = new Map<string, WeeklyClasswork[]>();
  for (const item of entries) {
    if (filter && targetKey(item) !== filter) continue;
    const date = schoolToday(new Date(item.dueAt));
    const dated = byDate.get(date) ?? [];
    dated.push(item);
    byDate.set(date, dated);
  }
  const days: PlanDay[] = Array.from({ length: 7 }, (_, offset) => {
    const date = changeSchoolDay(start, offset);
    const holiday = holidayOn(calendar.data ?? [], date)?.title;
    const periods = holiday ? [] : (schedule.data?.find((day) => day.day === date)?.periods ?? [])
      .filter((period) => !filter || targetKey(period) === filter).sort((a, b) => a.period - b.period);
    return { date, holiday, periods, work: byDate.get(date) ?? [] };
  }).filter((day, offset) => offset < 5 || day.work.length > 0);
  const hasContent = days.some((day) => day.periods.length || day.work.length);
  const range = formatSchoolDay(start) + ' إلى ' + formatSchoolDay(end);
  const filterLabel = options.get(filter);

  return (
    <div className="grid gap-4">
      <section className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-label="اختيار الأسبوع">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold">{range}</p>
          {!pending && !error && hasContent && <Button variant="outline" type="button" onClick={() => window.print()}>
            <Printer aria-hidden="true" className="size-4" /> طباعة الخطة
          </Button>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="icon" type="button" aria-label="الأسبوع السابق" onClick={() => setDay(changeSchoolDay(start, -7))}><ChevronRight aria-hidden="true" /></Button>
          <Input aria-label="تاريخ ضمن الأسبوع" className="w-auto" dir="ltr" type="date" min="2000-01-01" max="2100-12-31" value={selected} onChange={(e) => setDay(e.target.value)} />
          <Button variant="outline" size="icon" type="button" aria-label="الأسبوع التالي" onClick={() => setDay(changeSchoolDay(start, 7))}><ChevronLeft aria-hidden="true" /></Button>
          <Button variant="outline" type="button" onClick={() => setDay(today)}>هذا الأسبوع</Button>
        </div>
        {!pending && !error && (options.size > 1 || filter) && <label className="grid max-w-sm gap-1 text-sm font-semibold">
          الفصل والمادة
          <select className={controlClass} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">كل الفصول والمواد</option>
            {filter && !filterLabel && <option value={filter}>اختيارك من الأسبوع السابق</option>}
            {[...options].map(([key, item]) => <option key={key} value={key}>{targetLabel(item)}</option>)}
          </select>
        </label>}
      </section>
      {pending && <p role="status">جارٍ تحميل خطة الأسبوع…</p>}
      {error && <div role="alert" className="grid justify-items-start gap-2"><p>{error.message}</p>
        <Button onClick={() => { void schedule.refetch(); void activity.refetch(); void calendar.refetch(); }}>إعادة المحاولة</Button>
      </div>}
      {!pending && !error && <>
        {!hasContent && <p className="rounded-xl border border-dashed p-4 text-sm">لا توجد حصص أو أنشطة مؤرخة ضمن هذا العرض.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {days.map((day) => <DayCard key={day.date} day={day} />)}
        </div>
        {hasContent && createPortal(
          <article className="classwork-print-sheet" dir="rtl" lang="ar" aria-labelledby="weekly-plan-print">
            <header><img src={identity.mark} width={46} height={46} alt="" /><div>
              <p>{school}</p><h1 id="weekly-plan-print">الخطة الأسبوعية</h1><p>{range}</p>
              {filterLabel && <p>{targetLabel(filterLabel)}</p>}
            </div></header>
            {days.filter((day) => day.holiday || day.periods.length || day.work.length).map((day) => <DayCard key={day.date} day={day} print />)}
          </article>,
          document.body,
        )}
      </>}
    </div>
  );
}

function DayCard({ day, print = false }: { day: PlanDay; print?: boolean }) {
  return (
    <section className={print ? 'classwork-plan-day' : 'grid min-w-0 content-start gap-2 rounded-xl border bg-card p-4'}>
      <h2 className="font-bold">{formatSchoolDay(day.date)}</h2>
      {day.holiday && <p className="text-sm font-semibold">{day.holiday}</p>}
      {day.periods.length > 0 && <ul aria-label="الحصص" className="divide-y">
        {day.periods.map((period) => <li key={period.id} className="py-2 text-sm">
          <p className="break-words font-semibold">{targetLabel(period)}</p>
          <p className="text-muted-foreground">الحصة {number.format(period.period)} · <bdi>{period.startsAt} – {period.endsAt}</bdi>
            {period.coverName && ' · البديل ' + period.coverName}</p>
        </li>)}
      </ul>}
      {day.work.length > 0 && <ul aria-label="خطط التدريس والأنشطة" className="divide-y">
        {day.work.map((item) => <li key={item.id} className="grid gap-1 py-2 text-sm">
          {print ? <p>{item.title}</p> : <Link className="w-fit break-words font-semibold text-primary underline underline-offset-4"
            to={'/school-life/learning?work=' + item.id}>{item.title}</Link>}
          <p className="text-muted-foreground">{labels[item.kind]} · {targetLabel(item)}
            {item.kind === 'assignment' || item.kind === 'quiz' ? ' · ' + clock.format(new Date(item.dueAt)) : ''}
            {!item.publishedAt && ' · مسودة'}</p>
        </li>)}
      </ul>}
      {!day.holiday && day.periods.length === 0 && day.work.length === 0 && <p className="text-sm text-muted-foreground">لا توجد حصص أو أنشطة.</p>}
    </section>
  );
}
