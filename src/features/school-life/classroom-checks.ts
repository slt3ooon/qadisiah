import type { ClassroomCheckKind, ClassroomResponse, ClassroomVote } from './api';

export const checkKinds: Record<ClassroomCheckKind, string> = { exit: 'بطاقة الخروج', vote: 'تصويت البطاقات' };
export const voteLetters: Record<ClassroomVote, string> = { a: 'أ', b: 'ب', c: 'ج', d: 'د' };
const exitLabels = { full: 'أتقن', partial: 'فهم جزئي', help: 'يحتاج مساعدة' };

export function responseLabels(kind: ClassroomCheckKind): Partial<Record<ClassroomResponse, string>> {
  return kind === 'exit' ? exitLabels : voteLetters;
}
