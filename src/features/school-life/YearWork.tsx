import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpenCheck, Medal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import StatusMark from '@/components/ui/StatusMark';
import { useSchoolIdentity } from './SchoolIdentity';
import { formatSchoolDay, schoolRpc, type ObservationSummary } from './api';
import { historyLabel } from './academic-history';
import { numberLabel as n, observationTotals } from './followup';

export function YearWork({record}:{record:ObservationSummary}) {
  const {parts,total,points}=observationTotals(record);
  return <div className="q-arrive grid min-w-0 gap-3 text-sm">
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-2xl bg-secondary p-3 text-secondary-foreground">
        <p>أعمال السنة</p><strong className="text-lg">{total===null ? 'لم تُرصد' : n(total)+' من ٦٠'}</strong>
      </div>
      <div className="rounded-2xl bg-muted p-3">
        <p>نقاط المتابعة</p><strong className="text-lg"><bdi dir="ltr">{n(points)}</bdi></strong>
      </div>
    </div>
    {parts.map(p=><div key={p.label}>
      <div className="mb-1 flex flex-wrap justify-between gap-1">
        <span>{p.label}</span><span>{p.score===null ? '—' : n(p.score)} من {n(p.max)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div key={p.score} className="q-score-bar h-full rounded-full bg-primary" style={{width:(p.score??0)*100/p.max+'%'}} />
      </div>
    </div>)}
    {!!record.medals.length && <ul className="flex flex-wrap gap-1">{record.medals.map(code=>
      <li key={code} className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 font-semibold text-secondary-foreground">
        <Medal className="size-4" aria-hidden="true" />{historyLabel(code)}
      </li>)}</ul>}
    {Object.keys(record.marks).length>0 && <details>
      <summary className="cursor-pointer py-1 font-semibold text-primary">تفصيل نقاط التقييم</summary>
      <ul className="mt-2 divide-y">
        {Object.entries(record.marks).map(([key,item])=><li key={key} className="flex flex-wrap justify-between gap-2 py-2">
          <span className="min-w-0 break-words">{item.label??historyLabel(key)} ({n(item.count)})</span>
          <bdi dir="ltr">{n(item.points)}</bdi>
        </li>)}
      </ul>
    </details>}
  </div>;
}

export const scoringNote='تُحتسب كل ملاحظة في بند واحد كحد أقصى. تشمل نقاط المتابعة الاختبار والتقييمات و٣٫٥ نقاط لكل وسام. لا تُضاف الأوسمة لدرجة أعمال السنة.';

export function MyFollowup() {
  const {profile,userId}=useSchoolIdentity();
  const [open,setOpen]=useState(false);
  const active=profile?.brand==='qadisiyah' && profile.role==='student';
  const query=useQuery({
    queryKey:['my-followup',userId,profile?.schoolId],enabled:active && open,
    queryFn:()=>schoolRpc('school_student_followup',{}),gcTime:0,retry:false,
  });
  if (!active) return null;
  return <details className="mb-4 min-w-0 rounded-3xl border bg-card p-4 shadow-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer py-1 text-base font-bold text-primary">
      <BookOpenCheck className="mx-1 inline size-5" aria-hidden="true" />متابعتي وأعمال السنة
    </summary>
    {open && <div className="mt-3 grid min-w-0 gap-4">
      {query.isPending ? <StatusMark status="running" label="جارٍ تحميل المتابعة…" /> :
        query.error ? <div role="alert">{query.error.message} <Button onClick={()=>void query.refetch()}>إعادة المحاولة</Button></div> :
          !query.data.subjects.length ? <p role="status">لم تُسجّل ملاحظات في هذه الفترة.</p> : <>
            <p className="text-sm leading-7 text-muted-foreground">{query.data.start ? 'منذ '+formatSchoolDay(query.data.start) : 'جميع الأيام المسجلة'} · {scoringNote}</p>
            <ul className="grid min-w-0 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {query.data.subjects.map((entry,index)=><li key={index} className="grid min-w-0 gap-3 rounded-2xl border p-3">
                <h3 className="break-words font-bold">{entry.subject} · {entry.teacher}</h3>
                <YearWork record={entry.record} />
              </li>)}
            </ul>
          </>}
    </div>}
  </details>;
}
