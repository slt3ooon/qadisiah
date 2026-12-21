import type { PortfolioMarks } from './api';

export const criteria = [
  'أداء الواجبات الوظيفية', 'إعداد وتنفيذ خطة التعلم', 'توظيف تقنيات ووسائل التعلم',
  'التنويع في استراتيجيات التدريس', 'تهيئة بيئة تعليمية', 'الإدارة الصفية',
  'تنويع أساليب التقويم', 'تحليل نتائج المتعلمين وتشخيص مستوياتهم',
  'تحسين نتائج المتعلمين', 'التفاعل مع أولياء الأمور', 'التفاعل مع المجتمع المهني',
];

export const weight = (criterion: number) => [5, 6].includes(criterion) ? 5 : 10;

export function coverage(entries: {criteria: number[]}[]) {
  const counts = criteria.map((_, index) => entries.filter(e => e.criteria.includes(index + 1)).length);
  const covered = counts.filter(Boolean).length;
  return { counts, covered, percent: Math.round(covered * 100 / criteria.length) };
}

export function evaluate(marks: PortfolioMarks) {
  let assessed = 0, earned = 0, possible = 0;
  criteria.forEach((_, index) => {
    const level = marks[index + 1]?.level;
    if (!level) return;
    assessed++;
    possible += weight(index + 1);
    earned += level * weight(index + 1) / 5;
  });
  return { assessed, earned, possible };
}
