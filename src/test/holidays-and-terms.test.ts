import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  checkDateHoliday,
  OFFICIAL_SAUDI_MOE_HOLIDAYS,
  saveSystemHolidaysAsync,
  fetchSystemHolidays,
  getSystemHolidaysSync,
  SYSTEM_SETTINGS_SQL_SCRIPT,
  type HolidayInfo,
} from '@/lib/termConfig';

describe('Official MOE Holidays & Holiday Checking System', () => {
  it('contains valid Saudi official Ministry of Education holidays', () => {
    expect(OFFICIAL_SAUDI_MOE_HOLIDAYS.length).toBeGreaterThan(5);

    OFFICIAL_SAUDI_MOE_HOLIDAYS.forEach((holiday) => {
      expect(holiday.id).toBeDefined();
      expect(holiday.name).toBeTruthy();
      expect(holiday.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(holiday.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(holiday.startDate <= holiday.endDate).toBe(true);
      expect(holiday.type).toBe('national');
    });
  });

  it('detects weekends (Friday and Saturday) automatically as holidays', () => {
    // 2026-09-25 is Friday
    const fridayCheck = checkDateHoliday('2026-09-25');
    expect(fridayCheck.isHoliday).toBe(true);
    expect(fridayCheck.type).toBe('weekend');

    // 2026-09-26 is Saturday
    const saturdayCheck = checkDateHoliday('2026-09-26');
    expect(saturdayCheck.isHoliday).toBe(true);
    expect(saturdayCheck.type).toBe('weekend');

    // 2026-09-27 is Sunday (regular school day)
    const sundayCheck = checkDateHoliday('2026-09-27');
    expect(sundayCheck.isHoliday).toBe(false);
  });

  it('detects official holidays when passed in systemHolidays list', () => {
    const holidays: HolidayInfo[] = [
      {
        id: 'national-day-test',
        name: 'اليوم الوطني',
        startDate: '2026-09-23',
        endDate: '2026-09-23',
        type: 'national',
      },
    ];

    // 2026-09-23 is Wednesday (not weekend, but holiday)
    const holidayCheck = checkDateHoliday('2026-09-23', undefined, holidays);
    expect(holidayCheck.isHoliday).toBe(true);
    expect(holidayCheck.name).toContain('اليوم الوطني');
  });

  it('detects between-terms vacations based on term dates', () => {
    const termsConfig = {
      termsCount: 2,
      terms: [],
      dates: {
        term_1: { termId: 'term_1', startDate: '2026-08-20', endDate: '2026-12-31' },
        term_2: { termId: 'term_2', startDate: '2027-01-10', endDate: '2027-06-15' },
      },
    };

    // 2027-01-05 is between term 1 and term 2
    const betweenTermsCheck = checkDateHoliday('2027-01-05', termsConfig, []);
    expect(betweenTermsCheck.isHoliday).toBe(true);
    expect(betweenTermsCheck.type).toBe('between_terms');
  });

  it('gracefully saves holidays to local cache without throwing even if remote DB table is missing', async () => {
    const testHolidays: HolidayInfo[] = [
      {
        id: 'custom-holiday-1',
        name: 'إجازة تجريبية',
        startDate: '2026-10-01',
        endDate: '2026-10-02',
        type: 'school',
      },
    ];

    const result = await saveSystemHolidaysAsync(testHolidays);
    expect(result.success).toBe(true);

    const syncHolidays = getSystemHolidaysSync();
    expect(syncHolidays.some((h) => h.id === 'custom-holiday-1')).toBe(true);
  });

  it('provides the SQL fix script with system_settings and school_settings definitions', () => {
    expect(SYSTEM_SETTINGS_SQL_SCRIPT).toContain('public.system_settings');
    expect(SYSTEM_SETTINGS_SQL_SCRIPT).toContain('public.school_settings');
    expect(SYSTEM_SETTINGS_SQL_SCRIPT).toContain('save_system_holidays');
    expect(SYSTEM_SETTINGS_SQL_SCRIPT).toContain('get_system_holidays');
  });
});
