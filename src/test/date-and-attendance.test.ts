import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLocalDateISO } from '@/lib/date';
import { calculateFullAcademicYearStats, type SchoolTermsConfig } from '@/lib/termConfig';

afterEach(() => vi.useRealTimers());

describe('calendar dates', () => {
  it('formats the local calendar date without converting through UTC', () => {
    expect(getLocalDateISO(new Date(2026, 0, 2, 0, 5))).toBe('2026-01-02');
    expect(getLocalDateISO(new Date(2026, 10, 12, 23, 55))).toBe('2026-11-12');
  });
});

describe('attendance statistics', () => {
  const config: SchoolTermsConfig = {
    termsCount: 2,
    terms: [],
    academicYearStart: '2026-08-23',
    academicYearEnd: '2027-06-30',
    dates: {
      term_1: { termId: 'term_1', startDate: '2026-08-23', endDate: '2026-12-31' },
      term_2: { termId: 'term_2', startDate: '2027-01-10', endDate: '2027-06-30' },
    },
  };

  it('counts excused days separately and gives them full attendance credit', () => {
    const result = calculateFullAcademicYearStats([
      { date: '2026-09-01', status: 'present' },
      { date: '2026-09-02', status: 'late' },
      { date: '2026-09-03', status: 'absent' },
      { date: '2026-09-04', status: 'excused' },
      { date: '2025-09-01', status: 'absent' },
    ], config, [], null, 'explicit_db');

    expect(result).toMatchObject({
      totalAcademicDays: 4,
      presentDays: 1,
      lateDays: 1,
      absentDays: 1,
      excusedDays: 1,
      attendanceRate: 63,
    });
  });

  it('counts imported records without inventing attendance in pre-enrollment gaps', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 27, 12));
    const result = calculateFullAcademicYearStats([
      { date: '2026-08-23', status: 'excused' },
      { date: '2025-08-24', status: 'absent' },
    ], config, [], '2026-08-26T10:00:00Z', 'full_year');
    expect(result).toMatchObject({ totalAcademicDays: 3, presentDays: 2, excusedDays: 1, absentDays: 0 });
  });

  it('does not count school days before the student was created', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 27, 12));
    const result = calculateFullAcademicYearStats([], config, [], '2026-08-26T10:00:00Z', 'full_year');
    expect(result.startAcademicYearDate).toBe('2026-08-26');
    expect(result.totalAcademicDays).toBe(2);
  });
});
