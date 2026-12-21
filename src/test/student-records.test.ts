import { describe, expect, it } from 'vitest';
import { gradePercent, meanGrade, noticeTarget } from '@/lib/studentRecords';

describe('student dashboard data', () => {
  it('includes zeros and normalizes each score before averaging', () => {
    expect(meanGrade([{ current_grade: 8, max_grade: 10 }, { current_grade: 0, max_grade: 20 }])).toBe(40);
    expect(gradePercent({ current_grade: 0, max_grade: 10 })).toBe(0);
    expect(gradePercent({ current_grade: '8.00', max_grade: '10.00' })).toBe(80);
    expect(gradePercent({ current_grade: '', max_grade: '10.00' })).toBeNull();
    expect(meanGrade([])).toBeNull();
    expect(meanGrade([{ current_grade: 5, max_grade: 0 }])).toBeNull();
  });

  it('opens a specific timetable only for dated period notifications', () => {
    const attendance = (metadata: Parameters<typeof noticeTarget>[0]['metadata']) => noticeTarget({ type: 'attendance', metadata });
    expect(attendance({ period_id: 'p', date: '2026-12-17' }).path).toBe('/school-life?date=2026-12-17');
    for (const bad of [null, { date: '2026-12-17' }, { period_id: 'p', date: '2026-02-30' }, { period_id: 'p', date: 'invalid' }]) {
      expect(attendance(bad).path).toBe('/student-dashboard-new?tab=attendance');
    }
    expect(noticeTarget({ type: 'absence_excuse_result', metadata: null }).path).toBe('/student-dashboard-new?tab=attendance');
    expect(noticeTarget({ type: 'ticket', metadata: null }).path).toBeNull();
    expect(noticeTarget({ type: 'grade_change', metadata: null }).path).toBe('/student-dashboard-new?tab=grades');
  });
});
