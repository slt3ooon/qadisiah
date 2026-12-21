import { useEffect, useState } from 'react';
import { CalendarRange, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { daysUntil, moeCalendarUrl, type AcademicEvent } from './academic-calendar';
import { formatSchoolDay, schoolToday } from './api';
import { useAcademicCalendar } from './useAcademicCalendar';

const number = new Intl.NumberFormat('ar-SA');
const hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh',
});
const kindLabels: Record<AcademicEvent['kind'], string> = { holiday: 'إجازة', term: 'موعد دراسي', staff: 'موعد للموظفين' };
const sourceLabels: Record<AcademicEvent['source'], string> = { national: 'التقويم العام', system: 'إعدادات كشوفي', school: 'إعدادات المدرسة' };

export default function SchoolAcademicCalendar() {
  const { profile, userId, loading, error, reload } = useSchoolIdentity();
  const isQadisiyah = profile?.brand === 'qadisiyah';
  const calendar = useAcademicCalendar(userId, isQadisiyah ? profile.schoolId : undefined);
  const [period, setPeriod] = useState<'upcoming' | 'past'>('upcoming');
  const [today, setToday] = useState(schoolToday);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(schoolToday()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const events = calendar.data?.filter((event) => profile?.role !== 'student' || event.kind !== 'staff') ?? [];
  const soon = events.find((event) => event.start >= today);
  const visible = period === 'upcoming'
    ? events.filter((event) => event.end >= today)
    : events.filter((event) => event.end < today).slice().reverse();

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="التقويم الدراسي | القادسية" description="المواعيد الدراسية وإجازات متوسطة القادسية بالخبر." path="/school-life/calendar" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
            <CalendarRange aria-hidden="true" className="size-6" />
          </span>
          <h1 className="text-3xl font-bold sm:text-4xl">التقويم الدراسي</h1>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-3"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/qadisiyah/login">الدخول إلى القادسية</Link></Button>}
        {!loading && userId && !error && !isQadisiyah && <p>التقويم متاح لحسابات متوسطة القادسية.</p>}
        {isQadisiyah && calendar.isPending && <p role="status">جارٍ تحميل المواعيد الدراسية…</p>}
        {isQadisiyah && calendar.error && <div role="alert" className="grid justify-items-start gap-3">
          <p>تعذّر تحميل التقويم الدراسي.</p><Button onClick={() => void calendar.refetch()}>إعادة المحاولة</Button>
        </div>}
        {isQadisiyah && calendar.data && (
          <div className="grid gap-5">
            {soon && <section className="grid gap-2 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="academic-next">
              <h2 id="academic-next" className="text-lg font-bold">أقرب موعد</h2>
              <p className="text-xl font-bold">{soon.title}</p>
              <p className="text-sm text-muted-foreground">
                <time dateTime={soon.start}>{formatSchoolDay(soon.start)}</time> · {soon.start === today ? 'اليوم' : 'بعد ' + number.format(daysUntil(soon.start, today)) + ' يوم'}
              </p>
            </section>}
            <section aria-labelledby="academic-events" className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="academic-events" className="text-2xl font-bold">المواعيد الدراسية</h2>
                <Button asChild variant="outline">
                  <a href={moeCalendarUrl}>تقويم وزارة التعليم <ExternalLink aria-hidden="true" className="size-4" /></a>
                </Button>
              </div>
              <div role="group" aria-label="تصفية المواعيد" className="flex flex-wrap gap-2">
                <Button type="button" variant={period === 'upcoming' ? 'secondary' : 'outline'}
                  aria-pressed={period === 'upcoming'} onClick={() => setPeriod('upcoming')}>القادمة والجارية</Button>
                <Button type="button" variant={period === 'past' ? 'secondary' : 'outline'}
                  aria-pressed={period === 'past'} onClick={() => setPeriod('past')}>السابقة</Button>
              </div>
              {visible.length === 0 ? <p role="status" className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                لا توجد مواعيد في هذا العرض.
              </p> : <ul className="grid gap-3 sm:grid-cols-2">
                {visible.map((event) => <EventCard key={event.id} event={event} />)}
              </ul>}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function EventCard({ event }: { event: AcademicEvent }) {
  return (
    <li className="grid content-start gap-2 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-secondary px-2 py-1 font-semibold">{kindLabels[event.kind]}</span>
        <span className="text-muted-foreground">{sourceLabels[event.source]}</span>
      </div>
      <h3 className="text-lg font-bold">{event.title}</h3>
      <p className="text-sm">
        <time dateTime={event.start}>{formatSchoolDay(event.start)}</time>
        {event.start !== event.end && <> إلى <time dateTime={event.end}>{formatSchoolDay(event.end)}</time></>}
      </p>
      <p className="text-sm text-muted-foreground">
        {hijri.format(new Date(event.start + 'T12:00:00Z'))}
        {event.start !== event.end && ' إلى ' + hijri.format(new Date(event.end + 'T12:00:00Z'))}
      </p>
      {event.kind !== 'staff' && <Button asChild variant="link" className="min-h-11 w-fit px-0">
        <Link to={'/school-life?date=' + event.start}>عرض جدول هذا اليوم</Link>
      </Button>}
    </li>
  );
}
