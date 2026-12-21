import type { ClassworkItem } from './api';

const count = new Intl.NumberFormat('ar-SA');

export function taskState(item: ClassworkItem, student: boolean) {
  if (!student) {
    if (!item.publishedAt) return { label: 'مسودة تحتاج اعتمادًا', required: true };
    if (item.ungradedCount) return { label: count.format(item.ungradedCount) + ' بانتظار الرصد', required: true };
    return { label: 'معتمد', required: false, done: true };
  }
  if (item.locked) return { label: 'بانتظار الدرس السابق', required: false };
  if (item.kind === 'lesson' && item.submittedAt && (item.score ?? 0) < 70) return { label: 'متاح لإعادة المحاولة', required: true };
  if (item.score !== null) return { label: 'رُصدت النتيجة', required: false, done: true };
  if (item.submittedAt) return { label: 'تم التسليم', required: false, done: true };
  if (item.kind !== 'lesson' && item.dueAt && Date.parse(item.dueAt) < Date.now()) return { label: 'فات موعد التسليم', required: false };
  return { label: item.kind === 'lesson' ? 'درس متاح' : 'بانتظار التسليم', required: true };
}
