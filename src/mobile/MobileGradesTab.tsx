import { MyFollowup } from '@/features/school-life/YearWork';
import { useState } from 'react';
import { BookOpen, ChartNoAxesCombined } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';
import { gradePercent, meanGrade, numericScore } from '@/lib/studentRecords';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function MobileGradesTab({ grades }: { grades: Tables<'grade_records'>[] }) {
  const [subject, setSubject] = useState('');
  const subjects = [...new Set(grades.map(g => g.subject))];
  const filtered = subject ? grades.filter(g => g.subject === subject) : grades;
  const average = meanGrade(filtered);
  return (
    <section className="grid gap-4">
      <h1 className="text-3xl font-extrabold">كشف الدرجات</h1>
      <MyFollowup />
      <div className="flex flex-wrap gap-2" role="group" aria-label="اختيار المادة">
        {['', ...subjects].map(s => (
          <Button key={s} size="sm" variant={subject === s ? 'default' : 'outline'} aria-pressed={subject === s}
            onClick={() => setSubject(s)}>{s || 'الكل'}</Button>
        ))}
      </div>
      <div key={subject} className="q-arrive grid gap-3">
        {average !== null && (
          <section className="portal-banner !flex !min-h-0 !justify-between !p-5 !text-start">
            <div>
              <h2 className="font-semibold">{subject ? 'متوسط ' + subject : 'متوسط نسب الدرجات'}</h2>
              <bdi className="text-4xl font-extrabold text-primary">{average.toFixed(1)}%</bdi>
            </div>
            <ChartNoAxesCombined className="size-12 text-primary" aria-hidden="true" />
          </section>
        )}
        {!filtered.length && <p className="rounded-2xl border border-dashed p-5 text-muted-foreground">لم تُرصد درجات بعد.</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {filtered.map(grade => {
            const percent = gradePercent(grade);
            return (
              <li key={grade.id}>
                <Card className="grid h-full gap-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-2 font-bold"><BookOpen className="size-4 shrink-0 text-primary" aria-hidden="true"/>{grade.subject}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{grade.reason}</p>
                    </div>
                    <bdi dir="ltr" className="shrink-0 text-xl font-bold">{numericScore(grade.current_grade) ?? '—'} / {numericScore(grade.max_grade) ?? '—'}</bdi>
                  </div>
                  {percent !== null && <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <span style={{ width: Math.max(0, Math.min(percent, 100)) + '%' }} className="q-score-bar block h-full rounded-full bg-primary"/>
                  </div>}
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <time dir="ltr" dateTime={grade.date}>{grade.date}</time>
                    {percent !== null && <bdi>{Number(percent.toFixed(1))}%</bdi>}
                  </div>
                  {grade.notes && <p className="break-words text-sm">{grade.notes}</p>}
                </Card>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
