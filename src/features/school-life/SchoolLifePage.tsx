import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, GraduationCap, School, UsersRound } from 'lucide-react';
import { Header } from '@/components/Header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Seo } from '@/components/Seo';
import { supabase } from '@/integrations/supabase/client';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { SchoolIllustration } from './SchoolIllustration';
import { QadisiyahPortalActions } from './QadisiyahPortalActions';
import { PeriodRoll } from './PeriodRoll';
import { CoverPlanner } from './CoverPlanner';
import { WeekAgenda } from './WeekAgenda';
import { TeacherAvailabilityPanel } from './TeacherAvailabilityPanel';
import { teacherAvailabilityKey } from './useTeacherAvailability';
import { holidayOn, selectCalendarDate } from './academic-calendar';
import { useAcademicCalendar } from './useAcademicCalendar';
import { ParentAccessManager } from './ParentPortal';
import { StaffRosterImport } from './StaffRosterImport';
import { QadisiyahAccountManager, QadisiyahStaffAccountManager } from './QadisiyahAccounts';
import { ScheduleEditor, StaffAbsences, SubstituteEditor } from './ScheduleEditor';
import { attendanceLabels, changeSchoolDay, formatSchoolDay, schoolRpc, schoolToday, schoolWeekday, type Period, type SchoolLiveProfile } from './api';

const periodNumber = new Intl.NumberFormat('ar-SA');

export function QadisiyahHome() {
  const { profile: signedIn } = useSchoolIdentity();
  const profile = signedIn?.brand === 'qadisiyah' ? signedIn : null;
  const board = profile?.role === 'student' ? '/student-dashboard-new'
    : profile?.role === 'teacher' ? '/teacher-dashboard-new' : '/principal-dashboard';

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="بوابة متوسطة القادسية بالخبر" description="خدمات المدرسة للطلاب والمعلمين والإدارة وأولياء الأمور." path="/qadisiyah" />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pb-28 pt-8 sm:px-8 sm:pt-12">
        {!profile && <QadisiyahPortalActions />}
        <section className="portal-banner">
          <div className="portal-content">
              <p className="mb-2 text-sm font-bold text-primary">متوسطة القادسية بالخبر</p>
              <h1 className="text-4xl font-bold leading-[1.2] sm:text-5xl">بوابة القادسية</h1>
              <p className="mt-4 max-w-lg text-base leading-8 text-muted-foreground">
                تابع جدول الحصص والحضور والدرجات، وادخل إلى خدمات المدرسة بحسابك.
              </p>
              {profile && (
                <div className="mt-7 flex flex-wrap gap-3">
                  <Button size="lg" asChild>
                    <Link to="/school-life">اليوم الدراسي<ArrowLeft aria-hidden="true" className="size-4" /></Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild><Link to={board}>لوحتي</Link></Button>
                </div>
              )}
            </div>
          <SchoolIllustration />
        </section>
        {profile ? (
          <div className="mt-6"><SchoolServicesNav role={profile.role} brand={profile.brand} /></div>
        ) : (
          <div className="portal-roles">
            {[
              { title: 'دخول الطلاب', description: 'باسم المستخدم وكلمة المرور', url: '/qadisiyah/login', icon: GraduationCap },
              { title: 'دخول المعلمين', description: 'الحصص والتحضير ورصد الدرجات', url: '/qadisiyah/staff-login', icon: ClipboardCheck },
              { title: 'دخول الإدارة', description: 'الطلاب والمعلمون وتنظيم الحصص', url: '/qadisiyah/staff-login?group=administration', icon: School },
              { title: 'أولياء الأمور', description: 'متابعة الطالب برمز ولي الأمر', url: '/parent', icon: UsersRound },
            ].map(({ title, description, url, icon: Icon }) => (
              <Link key={title} to={url} className="portal-link">
                <span className="portal-badge"><Icon aria-hidden="true" className="size-5" /></span>
                <span className="grid gap-1"><span className="text-lg font-bold">{title}</span><span className="text-sm text-muted-foreground">{description}</span></span>
                <ArrowLeft aria-hidden="true" className="portal-next" />
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default function SchoolLifePage() {
  const { profile, loading, error, reload, userId } = useSchoolIdentity();

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="اليوم الدراسي | كشوفي" description="جدول الحصص والتحضير والتغطية المدرسية." path="/school-life" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} onLogout={() => { void supabase.auth.signOut(); }} />
      <main id="school-main" tabIndex={-1} aria-labelledby="school-life-title" className="school-life-main mx-auto w-full max-w-6xl px-4 pt-7 sm:px-8 sm:pt-10">
        <div className="mb-7 flex flex-wrap items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-secondary text-primary">
            <CalendarDays aria-hidden="true" className="size-6" />
          </span>
          <div>
            <h1 id="school-life-title" className="text-3xl font-bold leading-tight sm:text-4xl">اليوم الدراسي</h1>
            {profile && <p className="mt-1 text-sm text-muted-foreground">{profile.schoolName}</p>}
          </div>
        </div>

        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status" className="rounded-xl border bg-card p-5">جارٍ تحميل الجدول…</p>}
        {!loading && !userId && <Button asChild><Link to="/auth">سجّل الدخول إلى كشوفي</Link></Button>}
        {!loading && error && (
          <div role="alert" className="grid justify-items-start gap-3 rounded-xl border bg-card p-5">
            <p>{error.message}</p><Button variant="outline" onClick={reload}>إعادة المحاولة</Button>
          </div>
        )}
        {!loading && userId && !profile && !error && <p className="rounded-xl border bg-card p-5">لا توجد عضوية مدرسية مفعّلة لهذا الحساب.</p>}
        {profile && userId && <ScheduleContent key={userId} userId={userId} profile={profile} committed={reload} />}
      </main>
    </div>
  );
}

function ScheduleContent({ profile, userId, committed }: { profile: SchoolLiveProfile; userId: string; committed: () => void }) {
  const queryClient = useQueryClient();
  const today = schoolToday();
  const [params, setParams] = useSearchParams();
  const day = selectCalendarDate(params.get('date'), today);
  const calendar = useAcademicCalendar(userId, profile.brand === 'qadisiyah' ? profile.schoolId : undefined);
  const calendarLoading = profile.brand === 'qadisiyah' && calendar.isPending;
  const holiday = holidayOn(calendar.data ?? [], day);
  const isClosed = Boolean(holiday && day >= today);
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const [rollFor, setRollFor] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const query = useQuery({
    queryKey: ['school-live-timings', userId, profile.schoolId, day],
    queryFn: () => schoolRpc('school_live_timings', { p_day: day }),
    retry: false,
  });
  const refresh = () => {
    void query.refetch();
    void queryClient.invalidateQueries({ queryKey: teacherAvailabilityKey(userId, day) });
  };
  const activate = useMutation({
    mutationFn: () => schoolRpc('school_live_enable_brand', {}),
    onSuccess: committed,
  });
  const remove = useMutation({
    mutationFn: (id: string) => schoolRpc('school_live_remove_period', { p_period_id: id }),
    onSuccess: () => {
      setRemoveId(null);
      setStatus('حُذفت الحصة الأسبوعية.');
      refresh();
    },
  });

  const selectDay = (next: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) return;
    setParams((previous) => {
      const updated = new URLSearchParams(previous);
      if (next === today) updated.delete('date');
      else updated.set('date', next);
      return updated;
    }, { replace: true });
    setRollFor(null);
    setRemoveId(null);
    setStatus('');
    remove.reset();
  };

  const canMark = (period: Period) => day <= today && !isClosed &&
    (profile.canManage || profile.teacherId === (period.coverId ?? period.teacherId));

  const allPeriods = query.data?.periods ?? [];
  const visiblePeriods = isClosed && !profile.canManage
    ? []
    : allPeriods.filter((p) => !classFilter || classFilter === p.grade + '|' + p.section);
  return (
    <div className="grid gap-5">
      {!profile.brand && profile.role === 'principal' && profile.schoolName.includes('القادسية') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
          <p className="text-sm">فعّل هوية القادسية لهذه المدرسة لعرضها بعد تسجيل الدخول.</p>
          <Button variant="outline" onClick={() => activate.mutate()} disabled={activate.isPending}>تفعيل هوية القادسية</Button>
          {activate.error && <p role="alert" className="text-sm text-destructive">{activate.error.message}</p>}
        </div>
      )}
      <section aria-labelledby="schedule-title" className="rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="schedule-title" className="text-xl font-bold">جدول الحصص</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{formatSchoolDay(day)}</p>
          </div>
          <div role="group" aria-label="طريقة عرض الجدول" className="flex gap-2">
            <Button variant={mode === 'day' ? 'secondary' : 'outline'} aria-pressed={mode === 'day'} onClick={() => setMode('day')}>اليوم</Button>
            <Button variant={mode === 'week' ? 'secondary' : 'outline'} aria-pressed={mode === 'week'} onClick={() => setMode('week')}>الأسبوع</Button>
          </div>
          <div className="flex w-full max-w-md flex-wrap items-center gap-2 sm:w-auto">
            <Button variant="outline" size="icon" className="size-11" onClick={() => selectDay(changeSchoolDay(day, mode === 'week' ? -7 : -1))} aria-label={mode === 'week' ? 'الأسبوع السابق' : 'اليوم السابق'}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
            <Input dir="ltr" aria-label="تاريخ الجدول" type="date" min="2000-01-01" max="2100-12-31" className="h-11 w-auto min-w-0 flex-1" value={day} onChange={(event) => selectDay(event.target.value)} />
            <Button variant="outline" size="icon" className="size-11" onClick={() => selectDay(changeSchoolDay(day, mode === 'week' ? 7 : 1))} aria-label={mode === 'week' ? 'الأسبوع التالي' : 'اليوم التالي'}>
              <ChevronLeft aria-hidden="true" className="size-4" />
            </Button>
            <Button variant="outline" onClick={() => selectDay(today)} disabled={day === today}>التاريخ الحالي</Button>
          </div>
        </div>
      </section>

      {mode === 'week' && <WeekAgenda userId={userId} profile={profile} day={day}
        events={calendar.data ?? []} calendarLoading={calendarLoading} openDay={(target) => {
        selectDay(target);
        setMode('day');
      }} />}
      {mode === 'day' && (query.isPending || calendarLoading && day >= today) && <p role="status" className="rounded-xl border bg-card p-5">جارٍ تحميل حصص اليوم…</p>}
      {mode === 'day' && query.error && <div role="alert" className="grid justify-items-start gap-3 rounded-xl border bg-card p-5"><p>{query.error.message}</p><Button variant="outline" onClick={refresh}>إعادة المحاولة</Button></div>}
      {status && <p role="status" className="text-sm">{status}</p>}

      {mode === 'day' && query.data && (!calendarLoading || day < today) && <>
        {holiday && <aside aria-label="تنبيه التقويم الدراسي" className="grid gap-2 rounded-xl border bg-secondary p-4 text-secondary-foreground sm:p-5">
          <h2 className="font-bold">{holiday.title}</h2>
          {isClosed && profile.canManage && <p className="text-sm">الحصص أدناه من الجدول الأسبوعي المتكرر.</p>}
          <Link className="w-fit text-sm font-semibold underline underline-offset-4" to="/school-life/calendar">عرض التقويم الدراسي</Link>
        </aside>}
        {profile.canManage && allPeriods.length > 0 && <dl aria-label="متابعة جدول اليوم" className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            ['حصص اليوم', allPeriods.length],
            ['حصص رُصد تحضيرها', allPeriods.filter((p) => p.markedCount).length],
            ['حصص بحاجة إلى تغطية', isClosed ? 0 : allPeriods.filter((p) => p.needsCover).length],
          ].map(([label, total]) => <div key={label} className="grid gap-1 rounded-xl border bg-card p-3 sm:p-4">
            <dt className="text-xs font-semibold text-muted-foreground sm:text-sm">{label}</dt>
            <dd className="text-xl font-bold sm:text-2xl">{periodNumber.format(Number(total))}</dd>
          </div>)}
        </dl>}
        {profile.canManage && day >= today && !isClosed && schoolWeekday(day) <= 4 && (
          <CoverPlanner key={day} schedule={query.data} day={day} onSaved={refresh} />
        )}
        <div className={profile.canManage ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,21rem)]' : 'grid gap-5'}>
          <section aria-label="حصص اليوم" className="grid min-w-0 gap-3">
            {profile.canManage && query.data.classes.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              الفصل
              <select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setRollFor(null); }}
                className="h-11 rounded-lg border border-input bg-card px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">جميع الفصول</option>
                {query.data.classes.map((c) => <option key={c.grade + '|' + c.section} value={c.grade + '|' + c.section}>{c.grade} · {c.section}</option>)}
              </select>
            </label>}
        {!visiblePeriods.length ? (
          <p className="rounded-xl border border-dashed p-5 text-muted-foreground">
            {isClosed ? 'لا توجد حصص دراسية في الإجازة.' : schoolWeekday(day) > 4 ? 'هذا اليوم خارج الجدول الأسبوعي.' : classFilter ? 'لا توجد حصص لهذا الفصل في اليوم المختار.' : 'لا توجد حصص في جدولك لهذا اليوم.'}
          </p>
        ) : (
          <ol className="space-y-3">
            {visiblePeriods.slice().sort((a, b) => a.period - b.period || a.section.localeCompare(b.section)).map((period) => (
              <li key={period.id} className="rounded-xl border bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary font-bold text-primary" aria-label={'الحصة ' + period.period}>
                      {periodNumber.format(period.period)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-bold">{period.subject}</h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">{period.grade} · فصل {period.section}</p>
                      {period.needsCover && !isClosed && <p className="mt-1 text-sm font-semibold text-primary">بحاجة إلى معلّم بديل</p>}
                      <p className="mt-0.5 text-sm">{period.coverName ? 'التغطية · ' + period.coverName : period.teacherName}</p>
                    </div>
                  </div>
                  <p className="flex items-center gap-1.5 whitespace-nowrap text-sm text-muted-foreground">
                    <Clock3 aria-hidden="true" className="size-4" /><bdi>{period.startsAt} – {period.endsAt}</bdi>
                  </p>
                </div>
                {(canMark(period) || profile.canManage) && <div className="mt-4 flex flex-wrap gap-2">
                  {canMark(period) && <span className="self-center rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold">
                    {period.markedCount ? 'رُصد تحضير ' + periodNumber.format(period.markedCount) + ' طالب' : 'لم يُرصد التحضير'}
                  </span>}
                  {canMark(period) && <Button size="sm" variant="outline" onClick={() => setRollFor(rollFor === period.id ? null : period.id)}
                    aria-expanded={rollFor === period.id} aria-controls={'roll-for-' + period.id}>تحضير الحصة</Button>}
                  {profile.canManage && <Button size="sm" variant="ghost" onClick={() => { remove.reset(); setRemoveId(removeId === period.id ? null : period.id); }}>حذف الحصة الأسبوعية</Button>}
                </div>}
                {profile.canManage && day >= today && !isClosed && (
                  <SubstituteEditor key={period.id + day} period={period} userId={userId} day={day} onSaved={refresh} />
                )}
                {removeId === period.id && <div className="mt-3 grid justify-items-start gap-2 rounded-xl border p-3">
                  <p className="text-sm">تحذف هذه العملية الحصة من الجدول الأسبوعي والتغطيات المرتبطة بها.</p>
                  <Button variant="destructive" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(period.id)}>تأكيد الحذف</Button>
                  {remove.error && <p role="alert" className="text-sm text-destructive">{remove.error.message}</p>}
                </div>}
                {rollFor === period.id && canMark(period) && (
                  <div id={'roll-for-' + period.id} className="mt-4 border-t pt-4">
                    <PeriodRoll key={period.id + day} period={period} day={day} userId={userId} refreshTimetable={refresh} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
          </section>
          {profile.canManage && <aside className="grid gap-3" aria-labelledby="school-actions">
            <h2 id="school-actions" className="text-lg font-bold">إدارة اليوم الدراسي</h2>
            <ScheduleEditor key={day} data={query.data} day={day} onSaved={refresh} />
            {!isClosed && <>
              <StaffAbsences key={'staff-' + day} teachers={query.data.teachers} absent={query.data.staffAbsences ?? []} day={day} onSaved={refresh} />
              <TeacherAvailabilityPanel key={'availability-' + day} userId={userId} day={day} periods={allPeriods} />
            </>}
            {profile.role === 'principal' && profile.brand === 'qadisiyah' && <>
              <QadisiyahAccountManager userId={userId} />
              <StaffRosterImport userId={userId} refresh={refresh} />
              <QadisiyahStaffAccountManager />
            </>}
            {profile.role === 'principal' && <ParentAccessManager userId={userId} classes={query.data.classes} />}
          </aside>}
        </div>
        {profile.role === 'student' && <section className="rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="my-attendance">
          <h2 id="my-attendance" className="mb-3 text-xl font-bold">تحضير حصصي خلال ٣٠ يومًا</h2>
          {!query.data.myAttendance.length ? <p className="text-sm text-muted-foreground">لا يوجد تحضير مرصود في هذه الفترة.</p> : (
            <ul className="divide-y">
              {query.data.myAttendance.map((entry) => (
                <li key={entry.day + '|' + entry.period} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div>
                    <p className="font-semibold">{entry.subject} · الحصة {periodNumber.format(entry.period)}</p>
                    <p className="text-muted-foreground">{formatSchoolDay(entry.day)}</p>
                  </div>
                  <span className="rounded-full bg-secondary px-2.5 py-1 font-semibold">{attendanceLabels[entry.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>}
      </>}
    </div>
  );
}
