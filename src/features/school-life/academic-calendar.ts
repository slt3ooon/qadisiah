import type { HolidayInfo, SchoolTermsConfig } from '@/lib/termConfig';
import holidayDates from './academic-holidays.json';

export const moeCalendarUrl = 'https://www.moe.gov.sa/ar/education/academic-calendar';

export interface AcademicEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  kind: 'holiday' | 'term' | 'staff';
  source: 'national' | 'system' | 'school';
}

// Calendar for the Eastern Province and the other regions on the general school calendar.
// Holiday ranges are inclusive. The end-of-year break begins after school on June 24.
const officialHolidays = holidayDates.map((event): AcademicEvent => ({ ...event, kind: 'holiday', source: 'national' }));

const milestoneDates = [
  { id: 'moe-school-start-1448', title: 'بداية العام الدراسي ١٤٤٨–١٤٤٩هـ', date: '2026-08-23', kind: 'term' },
  { id: 'moe-school-end-1448', title: 'آخر يوم دراسي في العام', date: '2027-06-24', kind: 'term' },
  { id: 'moe-admin-return-1449', title: 'عودة الهيئة الإدارية والمشرفين', date: '2027-08-10', kind: 'staff' },
  { id: 'moe-teacher-return-1449', title: 'عودة المعلمين', date: '2027-08-15', kind: 'staff' },
  { id: 'moe-school-start-1449', title: 'بداية العام الدراسي ١٤٤٩–١٤٥٠هـ', date: '2027-08-22', kind: 'term' },
] as const;

export function isCalendarDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function configuredHolidays(holidays: HolidayInfo[], source: 'school' | 'system'): AcademicEvent[] {
  if (!Array.isArray(holidays)) return [];
  return holidays.filter((holiday) => holiday && holiday.type !== 'weekend' && isCalendarDate(holiday.startDate)
    && isCalendarDate(holiday.endDate) && holiday.startDate <= holiday.endDate).map((holiday) => ({
    id: source + '-' + holiday.id,
    title: holiday.name,
    start: holiday.startDate,
    end: holiday.endDate,
    kind: 'holiday',
    source,
  }));
}

export function makeAcademicEvents(terms: SchoolTermsConfig, systemHolidays: HolidayInfo[]): AcademicEvent[] {
  const school = configuredHolidays(terms.customHolidays ?? [], 'school');
  const system = configuredHolidays(systemHolidays, 'system');
  const configuredTerms = terms.isConfigured ? terms.terms.flatMap((term): AcademicEvent[] => {
    const dates = terms.dates[term.id];
    if (!isCalendarDate(dates?.startDate) || !isCalendarDate(dates?.endDate) || dates.endDate < dates.startDate) return [];
    return [{ id: term.id, title: term.name, start: dates.startDate, end: dates.endDate, kind: 'term', source: 'school' }];
  }) : [];

  const referenceHolidays = officialHolidays.filter((official) => !system.some((local) =>
    local.id === 'system-' + official.id || local.start === official.start,
  ));
  const milestones = milestoneDates.map(({ id, title, date, kind }): AcademicEvent => ({
    id, title, start: date, end: date, kind, source: 'national',
  }));
  return [...school, ...system, ...referenceHolidays, ...configuredTerms, ...milestones]
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export function holidayOn(events: AcademicEvent[], day: string): AcademicEvent | undefined {
  const matches = events.filter((event) => event.kind === 'holiday' && event.start <= day && day <= event.end);
  return matches.find((event) => event.source === 'school') ?? matches.find((event) => event.source === 'system') ?? matches[0];
}

export function daysUntil(day: string, today: string): number {
  return Math.round((Date.parse(day + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86_400_000);
}

export function selectCalendarDate(value: string | null, today: string) {
  return value && value >= '2000-01-01' && value <= '2100-12-31' && isCalendarDate(value)
    ? value
    : today;
}
