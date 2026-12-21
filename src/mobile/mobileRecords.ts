import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { fetchSchoolTermSettings, fetchSystemHolidays } from '@/lib/termConfig';
import { hydrateStoredAttachments, safeHttpUrl, type StoredAttachment } from '@/lib/storage';

export type StudentAnnouncement = Omit<Tables<'announcements'>, 'attachments'> & { attachments: StoredAttachment[] };

export async function studentAnnouncements(schoolId: string): Promise<StudentAnnouncement[]> {
  const { data, error } = await supabase.from('announcements').select('*').eq('school_id', schoolId)
    .in('target_audience', ['all', 'students']).order('created_at', { ascending: false }).limit(20);
  if (error) throw error;
  return Promise.all(data.map(async row => {
    const files = Array.isArray(row.attachments) ? row.attachments as unknown as StoredAttachment[] : [];
    const attachments = await hydrateStoredAttachments('announcements', files).catch(() => []);
    return { ...row, attachments };
  }));
}

export async function studentNotices(studentId: string) {
  const { data, error } = await supabase.from('notifications').select('*').eq('student_id', studentId)
    .order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  return data;
}

export async function mobileRecords(userId: string, studentId: string, schoolId: string) {
  const [student, attendance, grades, school, terms, holidays] = await Promise.all([
    supabase.from(SCHOOL_STUDENT_TABLE).select('*').eq('id', studentId).eq('school_id', schoolId).eq('user_id', userId).single(),
    supabase.from('attendance_records').select('*').eq('student_id', studentId).order('date', { ascending: false }),
    supabase.from('grade_records').select('*').eq('student_id', studentId).order('created_at', { ascending: false }),
    supabase.from('schools').select('monthly_tests_url').eq('id', schoolId).maybeSingle(),
    fetchSchoolTermSettings(schoolId),
    fetchSystemHolidays(),
  ]);
  if (student.error) throw student.error;
  if (grades.error) throw grades.error;
  if (attendance.error) throw attendance.error;
  return {
    student: student.data, terms, holidays,
    attendance: attendance.data.map(row => ({ ...row, date: row.date.slice(0, 10) })),
    grades: grades.data.map(row => ({ ...row, date: row.date.slice(0, 10) })),
    monthlyTestsUrl: safeHttpUrl(school.data?.monthly_tests_url),
  };
}

export type MobileRecords = Awaited<ReturnType<typeof mobileRecords>>;
