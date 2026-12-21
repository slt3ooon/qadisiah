import type { ScheduleDay } from './api';

const encoder = new TextEncoder();

function asCalendarText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&');
}

function utcStamp(date: Date) {
  return date.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
}

function periodStamp(day: string, time: string) {
  return utcStamp(new Date(day + 'T' + time + '+03:00'));
}

function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;

  const parts: string[] = [];
  let part = '';
  let size = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > 75) {
      parts.push(part);
      part = ' ';
      size = 1;
    }
    part += character;
    size += bytes;
  }
  return [...parts, part].join('\r\n');
}

export function makeSchoolCalendar(week: ScheduleDay[], school: string, generatedAt = new Date()) {
  const stamp = utcStamp(generatedAt);
  const events = week.flatMap(({ day, periods }) => periods.flatMap((period) => [
    'BEGIN:VEVENT',
    'UID:' + period.id + '-' + day + '@kashoufi',
    'DTSTAMP:' + stamp,
    'DTSTART:' + periodStamp(day, period.startsAt),
    'DTEND:' + periodStamp(day, period.endsAt),
    'SUMMARY:' + asCalendarText(period.subject),
    'DESCRIPTION:' + asCalendarText([
      school,
      'الحصة ' + period.period + ' · ' + period.grade + ' / ' + period.section,
      period.coverName ? 'المعلّم البديل ' + period.coverName : period.teacherName,
    ].join('\n')),
    'END:VEVENT',
  ]));

  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kashoufi//School Schedule//AR', 'CALSCALE:GREGORIAN',
    ...events, 'END:VCALENDAR', '',
  ].map(foldLine).join('\r\n');
}
