import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { schoolRpc, type CoverPlan, type Schedule } from './api';

const number = new Intl.NumberFormat('ar-SA');

export function CoverPlanner({ schedule, day, onSaved }: { schedule: Schedule; day: string; onSaved: () => void }) {
  const [proposal, setProposal] = useState<CoverPlan>();
  const [saved, setSaved] = useState<CoverPlan>();
  const plan = useMutation({
    mutationFn: (expected?: CoverPlan) => schoolRpc('school_live_cover_plan', { p_day: day, p_expected: expected }),
    onSuccess: (result, expected) => {
      if (expected) {
        setProposal(undefined);
        setSaved(result);
        onSaved();
      } else {
        setProposal(result);
        setSaved(undefined);
      }
    },
  });

  if (!proposal && !saved && !schedule.periods.some((period) => period.needsCover)) return null;

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="cover-planner-title">
      <h2 id="cover-planner-title" className="text-lg font-bold">توزيع حصص الانتظار</h2>
      {!proposal && !saved && <p className="text-sm text-muted-foreground">
        اقترح بدلاء بحسب فراغهم وعدد حصصهم لهذا اليوم، ثم راجع الأسماء قبل الاعتماد.
      </p>}
      {!proposal && !saved && !plan.error &&
        <Button className="w-fit" disabled={plan.isPending} onClick={() => plan.mutate(undefined)}>
          {plan.isPending ? 'جارٍ إعداد التوزيع…' : 'اقترح توزيع الحصص'}
        </Button>}
      {plan.error && <div className="grid justify-items-start gap-2">
        <p role="alert" className="text-sm text-destructive">{plan.error.message}</p>
        <Button variant="outline" disabled={plan.isPending} onClick={() => plan.mutate(undefined)}>عرض اقتراح جديد</Button>
      </div>}
      {proposal && (
        <div className="grid gap-3">
          <h3 className="font-semibold">التوزيع المقترح</h3>
          {proposal.assignments.length > 0 && (
            <ul className="divide-y rounded-lg border px-3">
              {proposal.assignments.map(({ periodId, period, subject, grade, section, teacherName }) => (
                <li key={periodId} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm">
                  <span>الحصة {number.format(period)} · {subject} · {grade} / {section}</span>
                  <span className="font-semibold">{teacherName}</span>
                </li>
              ))}
            </ul>
          )}
          <p role="status" className="text-sm text-muted-foreground">
            {proposal.uncovered.length > 0
              ? 'حصص بحاجة إلى توزيع يدوي · ' + number.format(proposal.uncovered.length)
              : proposal.assignments.length === 0 ? 'جميع حصص اليوم مغطاة.' : 'توجد تغطية مقترحة لكل الحصص المتبقية.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {proposal.assignments.length > 0 && <Button disabled={plan.isPending || Boolean(plan.error)} onClick={() => plan.mutate(proposal)}>
              {plan.isPending ? 'جارٍ اعتماد التوزيع…' : 'اعتماد التوزيع'}
            </Button>}
            <Button variant="outline" disabled={plan.isPending} onClick={() => { setProposal(undefined); plan.reset(); }}>إغلاق الاقتراح</Button>
          </div>
        </div>
      )}
      {saved && <div className="grid justify-items-start gap-2">
        <p role="status" className="text-sm">تم توزيع الحصص · {number.format(saved.assignments.length)}
          {saved.uncovered.length > 0 && ' · المتبقي ' + number.format(saved.uncovered.length)}</p>
        {!plan.error && schedule.periods.some((p) => p.needsCover) && <Button variant="outline" disabled={plan.isPending} onClick={() => plan.mutate(undefined)}>
          عرض اقتراح جديد
        </Button>}
      </div>}
    </section>
  );
}
