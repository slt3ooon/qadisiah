import { skipToken, useQuery } from '@tanstack/react-query';
import { fetchSchoolTermSettings, fetchSystemHolidays } from '@/lib/termConfig';
import { makeAcademicEvents } from './academic-calendar';

export function useAcademicCalendar(userId: string | null | undefined, schoolId: string | undefined) {
  return useQuery({
    queryKey: ['academic-calendar', userId, schoolId],
    queryFn: userId && schoolId ? async () => {
      const [terms, holidays] = await Promise.all([fetchSchoolTermSettings(schoolId), fetchSystemHolidays()]);
      return makeAcademicEvents(terms, holidays);
    } : skipToken,
  });
}
