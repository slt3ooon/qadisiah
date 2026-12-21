import { skipToken, useQuery } from '@tanstack/react-query';
import { schoolRpc } from './api';

export function teacherAvailabilityKey(userId: string, day: string) {
  return ['school-live-availability', userId, day] as const;
}

export function useTeacherAvailability(userId: string, day: string, periodId: string | undefined) {
  return useQuery({
    queryKey: [...teacherAvailabilityKey(userId, day), periodId],
    queryFn: periodId ? () => schoolRpc('school_live_availability', { p_period_id: periodId, p_day: day }) : skipToken,
    retry: false,
  });
}
