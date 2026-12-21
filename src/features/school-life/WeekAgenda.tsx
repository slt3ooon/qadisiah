import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarArrowDown, Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { controlClass } from './ScheduleEditor';
import { useSchoolIdentity } from './SchoolIdentity';
import { holidayOn, type AcademicEvent } from './academic-calendar';
import { changeSchoolDay, formatSchoolDay, schoolRpc, schoolToday, schoolWeekday, type ScheduleDay, type SchoolLiveProfile } from './api';
import { makeSchoolCalendar } from './school-calendar';
import './week-agenda.css';

const number = new Intl.NumberFormat('ar-SA');
const arabic = new Intl.Collator('ar-SA');

export function WeekAgenda({ userId, profile, day, events, calendarLoading, openDay }: {
  userId: string;
  profile: SchoolLiveProfile;
  day: string;
  events: AcademicEvent[];
  calendarLoading: boolean;
  openDay: (date: string) => void;
}) {
  const { identity } = useSchoolIdentity();
  const [teacherFilter, setTeacher] = useState('');
  const [classFilter, setClass] = useState('');
  const start = changeSchoolDay(day, -schoolWeekday(day));
  const query = useQuery({
    queryKey: ['school-live-week', userId, profile.schoolId, start],
    queryFn: () => schoolRpc('school_live_week', { p_day: start }),
    retry: false,
    refetchOnMount: 'always',
  });

  if (query.isPending || calendarLoading) return <p role="status">جارٍ تحميل الجدول الأسبوعي…</p>;
  if (query.error) return <div role="alert" className="grid justify-items-start gap-2">
    <p>{query.error.message}</p><Button onClick={() => { void query.refetch(); }}>إعادة المحاولة</Button>
  </div>;

  const teacherNames = new Map<string, string>();
  const classNames = new Map<string, string>();
  const today = schoolToday();
  const schedule = query.data.map(({ day: date, periods }) => {
    const holiday = holidayOn(events, date);
    return { day: date, holiday, periods: holiday && date >= today ? [] : periods };
  });
  for (const { periods } of schedule) {
    for (const period of periods) {
      teacherNames.set(period.teacherId, period.teacherName);
      if (period.coverId && period.coverName) teacherNames.set(period.coverId, period.coverName);
      classNames.set(period.grade + '|' + period.section, period.grade + ' · ' + period.section);
    }
  }
  const teacher = teacherNames.has(teacherFilter) ? teacherFilter : '';
  const section = classNames.has(classFilter) ? classFilter : '';
  const week = schedule.map(({ day: date, periods, holiday }) => ({
    day: date,
    holiday,
    periods: periods.filter((period) =>
      (!teacher || period.teacherId === teacher || period.coverId === teacher)
      && (!section || period.grade + '|' + period.section === section),
    ).sort((a, b) => a.period - b.period || arabic.compare(a.grade, b.grade) || arabic.compare(a.section, b.section)),
  }));
  const total = week.reduce((count, date) => count + date.periods.length, 0);
  const scope = [teacherNames.get(teacher), classNames.get(section)].filter(Boolean).join(' · ');
  const end = changeSchoolDay(start, 4);

  const exportCalendar = () => {
    const url = URL.createObjectURL(new Blob([makeSchoolCalendar(week, profile.schoolName)], {
      type: 'text/calendar;charset=utf-8',
    }));
    const download = document.createElement('a');
    download.href = url;
    download.download = 'school-week-' + start + '.ics';
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  return (
    <section className="grid gap-4" aria-labelledby="weekly-timetable-heading">
      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 id="weekly-timetable-heading" className="text-xl font-bold">الجدول الأسبوعي</h3>
            <p className="mt-1 text-sm text-muted-foreground">من {formatSchoolDay(start)} إلى {formatSchoolDay(end)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {profile.brand === 'qadisiyah' && profile.role !== 'student' && <Button asChild variant="outline" className="min-h-11">
              <Link to={'/school-life/weekly-plan?date=' + start}>الخطة الأسبوعية</Link>
            </Button>}
            {total > 0 && <>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => window.print()}>
                <Printer aria-hidden="true" className="size-4" /> طباعة الجدول
              </Button>
              <Button type="button" variant="outline" className="min-h-11" onClick={exportCalendar}>
                <CalendarArrowDown aria-hidden="true" className="size-4" /> تنزيل ملف التقويم
              </Button>
            </>}
          </div>
        </div>
        {profile.canManage && (classNames.size > 1 || teacherNames.size > 1) && (
          <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
            {teacherNames.size > 1 && (
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                المعلّم في جدول الأسبوع
                <select className={controlClass + ' min-w-0'} value={teacher} onChange={(event) => setTeacher(event.target.value)}>
                  <option value="">جميع المعلمين</option>
                  {[...teacherNames].sort(([, a], [, b]) => arabic.compare(a, b)).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            {classNames.size > 1 && (
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                الفصل في جدول الأسبوع
                <select className={controlClass + ' min-w-0'} value={section} onChange={(event) => setClass(event.target.value)}>
                  <option value="">جميع الفصول</option>
                  {[...classNames].sort(([, a], [, b]) => arabic.compare(a, b)).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {total ? 'الحصص المعروضة ' + number.format(total) : 'لا توجد حصص ضمن هذا العرض للأسبوع المحدد.'}
        </p>
      </div>
      <ol aria-label="أيام الأسبوع الدراسي" className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {week.map(({ day: date, periods, holiday }) => (
          <li key={date} className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
            <Button type="button" onClick={() => openDay(date)} variant="link"
              className="h-auto min-h-11 max-w-full whitespace-normal p-0 text-start">{formatSchoolDay(date)}</Button>
            {holiday && <p className="py-1 text-sm font-semibold">{holiday.title}</p>}
            {periods.length ? <ul className="divide-y">
              {periods.map((period) => (
                <li className="grid gap-0.5 break-words py-2 text-sm" key={period.id}>
                  <span className="font-semibold">{number.format(period.period)}. {period.subject}</span>
                  <bdi className="w-fit text-muted-foreground">{period.startsAt} – {period.endsAt}</bdi>
                  <span className="text-muted-foreground">{period.grade} · {period.section}</span>
                  <span>{period.coverName ? 'التغطية · ' + period.coverName : period.teacherName}</span>
                </li>
              ))}
            </ul> : !holiday && <p className="text-sm text-muted-foreground">لا توجد حصص.</p>}
          </li>
        ))}
      </ol>
      {total > 0 && createPortal(
        <PrintableWeek week={week} school={profile.schoolName} mark={identity.mark} range={[start, end]} scope={scope} />,
        document.body,
      )}
    </section>
  );
}

function PrintableWeek({ week, school, mark, range, scope }: {
  week: Array<ScheduleDay & { holiday?: AcademicEvent }>;
  school: string;
  mark: string;
  range: [string, string];
  scope: string;
}) {
  return (
    <article className="school-timetable-print" dir="rtl" lang="ar" aria-labelledby="print-week-title">
      <header>
        <img src={mark} alt="" width={48} height={48} />
        <div>
          <p>{school}</p>
          <h1 id="print-week-title">جدول الحصص الأسبوعي</h1>
          <p>من {formatSchoolDay(range[0])} إلى {formatSchoolDay(range[1])}</p>
          {scope && <p>{scope}</p>}
        </div>
      </header>
      {week.map(({ day, periods, holiday }) => periods.length ? (
        <table key={day}>
          <caption>{formatSchoolDay(day)}</caption>
          <thead>
            <tr>
              <th scope="col">الحصة</th><th scope="col">الوقت</th><th scope="col">المادة</th>
              <th scope="col">الفصل</th><th scope="col">المعلّم</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((period) => (
              <tr key={period.id}>
                <td>{number.format(period.period)}</td>
                <td><bdi>{period.startsAt} – {period.endsAt}</bdi></td>
                <th scope="row">{period.subject}</th>
                <td>{period.grade} · {period.section}</td>
                <td>{period.coverName ? 'التغطية · ' + period.coverName : period.teacherName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : holiday && <p key={day}>{formatSchoolDay(day)} · {holiday.title}</p>)}
    </article>
  );
}
