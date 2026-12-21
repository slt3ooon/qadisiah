import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import StatusMark from '@/components/ui/StatusMark';
import { schoolRpc, type PortfolioMarks, type PortfolioReview, type StaffRating } from './api';
import { criteria, evaluate, weight } from './portfolio';

const number = (n: number) => n.toLocaleString('ar-SA');

export function PortfolioReviewForm({teacher, cycle, review, archived, refresh}: {
  teacher: StaffRating; cycle: number; review?: PortfolioReview; archived: boolean; refresh: () => void;
}) {
  const [draft, setDraft] = useState<PortfolioMarks>(review?.marks ?? {});
  const total = evaluate(draft);
  const save = useMutation({
    gcTime: 0,
    mutationFn: () => schoolRpc('school_portfolio_review', {
      p_teacher: teacher.id, p_cycle: cycle, p_revision: review?.revision ?? 0, p_marks: draft,
    }),
    onSuccess: refresh,
  });
  const update = (id: number, change: PortfolioMarks[number]) => {
    save.reset();
    setDraft(previous => ({...previous, [id]: {...previous[id], ...change}}));
  };
  return <form onSubmit={e => {e.preventDefault(); save.mutate();}}>
    <h2 className="scroll-mt-24 text-xl font-bold">تقييم المعايير</h2>
    <p className="mt-1 text-sm leading-6 text-muted-foreground">
      <LockKeyhole aria-hidden="true" className="ml-1 inline size-4" />الدرجات والملاحظات خاصة بحسابك ولا تظهر في نسخة الطباعة.
    </p>
    <div className="my-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary p-4 text-primary" role="status">
      <span>تم تقييم {number(total.assessed)} من ١١</span>
      {total.possible > 0 && <strong key={total.earned} className="q-arrive text-lg">
        {number(total.earned)} من {number(total.possible)} نقطة{total.possible === 100 && ' · ' + number(total.earned / 20) + ' من ٥'}
      </strong>}
    </div>
    <fieldset disabled={archived || save.isPending} className="grid min-w-0 gap-3 md:grid-cols-2">
      {criteria.map((label, i) => {
        const id = i + 1;
        const mark = draft[id];
        return <fieldset key={label} className="min-w-0 rounded-2xl border p-3">
          <legend className="max-w-full px-1 text-sm font-bold">{number(id)}. {label}</legend>
          <div className="mb-2 flex items-center justify-between text-sm text-muted-foreground">
            <span>الوزن {number(weight(id))}٪</span>
            {mark?.level && !archived && <button type="button" className="rounded-lg px-2 py-1 font-semibold text-primary underline" onClick={()=>update(id,{level:undefined})}>مسح الدرجة</button>}
          </div>
          <div className="mb-3 grid grid-cols-5 gap-1">
            {[1,2,3,4,5].map(level=><button type="button" key={level}
              aria-label={label + '، ' + number(level) + ' من ٥'}
              aria-pressed={mark?.level === level}
              onClick={()=>update(id,{level})}
              className="grid min-h-11 place-items-center rounded-2xl bg-muted font-bold transition-colors aria-pressed:bg-primary aria-pressed:text-primary-foreground">
              <span className={mark?.level === level ? 'q-pop' : undefined}>{number(level)}</span>
            </button>)}
          </div>
          <Textarea aria-label={'ملاحظة ' + label} placeholder="ملاحظة خاصة" rows={2} className="min-h-12 rounded-xl" maxLength={300}
            value={mark?.note ?? ''} onChange={e=>update(id,{note:e.target.value})} />
        </fieldset>;
      })}
    </fieldset>
    {!archived && <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button disabled={save.isPending || draft === review?.marks || !Object.keys(draft).length}>{save.isPending
        ? <StatusMark status="running" label="جارٍ الحفظ…" /> : 'حفظ تقييم المعايير'}</Button>
      {review && draft === review.marks && <StatusMark status="done" label="التقييم محفوظ" strike={false} />}
      {save.error && <p role="alert">{save.error.message}</p>}
    </div>}
  </form>;
}
