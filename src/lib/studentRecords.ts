import type { Tables } from '@/integrations/supabase/types';

// PostgreSQL numeric columns can also arrive as decimal strings.
type GradeScore = { current_grade: number | string; max_grade: number | string };

export function numericScore(value: number | string): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const score = Number(value);
  return Number.isFinite(score) ? score : null;
}

// Equal weight per entry, as in the web subject chart. A recorded zero counts.
export function gradePercent({ current_grade, max_grade }: GradeScore): number | null {
  const score = numericScore(current_grade);
  const maximum = numericScore(max_grade);
  if (score === null || maximum === null || maximum <= 0) return null;
  return score / maximum * 100;
}

export function meanGrade(records: GradeScore[]): number | null {
  const values = records.map(gradePercent).filter((score): score is number => score !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function noticeTarget(notice: Pick<Tables<'notifications'>, 'type' | 'metadata'>) {
  if (notice.type === 'absence_excuse_result') {
    return { label: 'عذر غياب', path: '/student-dashboard-new?tab=attendance', action: 'عرض سجل الأعذار' };
  }
  const metadata = notice.metadata;
  if (notice.type === 'attendance') {
    if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      && typeof metadata.period_id === 'string' && metadata.period_id
      && typeof metadata.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(metadata.date)
      && Number.isFinite(Date.parse(metadata.date)) && new Date(metadata.date).toISOString().startsWith(metadata.date)) {
      return { label: 'تحضير الحصة', path: '/school-life?date=' + metadata.date, action: 'عرض جدول هذا اليوم' };
    }
    return { label: 'الحضور اليومي', path: '/student-dashboard-new?tab=attendance', action: 'عرض الحضور' };
  }
  if (notice.type === 'grade_change') return { label: 'إشعار درجات', path: '/student-dashboard-new?tab=grades', action: 'عرض الدرجات' };
  return { label: notice.type === 'ticket' ? 'ملاحظة سلوكية' : 'تنبيه مدرسي', path: null, action: null };
}
