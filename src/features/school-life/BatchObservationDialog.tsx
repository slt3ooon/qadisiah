import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Undo2, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import StatusMark from '@/components/ui/StatusMark';
import { historyLabel } from './academic-history';
import { attendanceLabels, formatSchoolDay, schoolRpc, type BatchObservation, type ClassObservations, type ObservationScope } from './api';
import { numberLabel as n } from './followup';

export function BatchObservationDialog({scope,data,disabled,onSaved,onRefresh}:{
  scope:ObservationScope;data:ClassObservations;disabled:boolean;
  onSaved:(data:ClassObservations)=>void;onRefresh:()=>void;
}) {
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [code,setCode]=useState('');
  const [filter,setFilter]=useState('');
  const [review,setReview]=useState(false);
  const [undo,setUndo]=useState(false);
  const {students,weights,lastBatch}=data;
  const label=(key:string)=>data.labels[key]??historyLabel(key);
  const members=students.filter(s=>selected.includes(s.id));
  const displayed=students.filter(s=>s.name.includes(filter.trim()));
  const all=displayed.length>0 && displayed.every(s=>selected.includes(s.id));
  const canUndo=lastBatch && Object.entries(lastBatch.members).every(([id,revision])=>
    students.some(s=>s.id===id && s.record.revision===revision));
  const save=useMutation({
    mutationFn:(change:BatchObservation)=>schoolRpc('school_batch_followup',{...scope,...change,p_version:data.version}),
    onSuccess:onSaved,retry:false,gcTime:0,
  });
  function reset() {
    setSelected([]);setFilter('');setCode('');setReview(false);setUndo(false);save.reset();
  }
  function submit() {
    if (!members.length || save.isPending || disabled || !code) return;
    if (undo) {
      if (canUndo) save.mutate({p_members:null,p_code:null,p_undo:lastBatch.id});
    } else {
      save.mutate({p_members:Object.fromEntries(members.map(s=>[s.id,s.record.revision])),p_code:code,p_undo:null});
    }
  }
  return <Dialog open={open} onOpenChange={next=>{
    if (save.isPending) return;
    if (next) reset();
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <Button className="size-11 shrink-0 rounded-full bg-card" variant="outline" size="icon"
        aria-label="تقييم جماعي" title="تقييم جماعي" disabled={disabled || !students.length}>
        <UsersRound className="size-5" aria-hidden="true" />
      </Button>
    </DialogTrigger>
    <DialogContent dir="rtl" className="q-class-dialog">
      <div className="pr-7">
        <DialogTitle>{undo?'تراجع عن التقييم الجماعي':review?'مراجعة التقييم':'تقييم جماعي'}</DialogTitle>
        <DialogDescription className="mt-1">{scope.p_grade} / {scope.p_section} · {scope.p_subject} · {formatSchoolDay(scope.p_day)}</DialogDescription>
      </div>
      {save.isError ? <div className="grid gap-3" role="alert">
        <p>{save.error.message}</p>
        <Button onClick={()=>{setOpen(false);onRefresh();}}>تحديث القائمة</Button>
      </div> : save.isSuccess ? <div className="q-arrive grid gap-4 rounded-2xl bg-card p-4">
        <span role="status"><StatusMark status="done" strike={false} label={undo?'تم التراجع عن التقييم الجماعي':'حُفظ التقييم الجماعي'} /></span>
        <strong className="min-w-0 break-words">{label(code)} · عدد الطلاب {n(members.length)}</strong>
        <Button onClick={()=>setOpen(false)}>العودة إلى الفصل</Button>
        {!undo && canUndo && <Button variant="outline" onClick={()=>{save.reset();setUndo(true);}}>مراجعة التراجع</Button>}
      </div> : review ? <div className="q-arrive grid min-w-0 gap-3">
        <div className="min-w-0 break-words rounded-2xl bg-secondary p-3 font-semibold text-secondary-foreground">
          {undo?'إلغاء رصد':'رصد'} «{label(code)}» · <bdi dir="ltr">{n((undo?-1:1)*weights[code])}</bdi> لكل طالب
        </div>
        <p>عدد الطلاب {n(members.length)}</p>
        <ul className="max-h-[35dvh] divide-y overflow-y-auto rounded-2xl bg-card px-3">
          {members.map(s=><li className="flex justify-between gap-2 py-2" key={s.id}>
            <span className="break-words">{s.name}</span>
            <span className="shrink-0 text-sm text-muted-foreground">{s.attendance && attendanceLabels[s.attendance]}</span>
          </li>)}
        </ul>
        {save.isPending ? <StatusMark status="running" label="جارٍ الحفظ…" /> : <div className="flex flex-wrap gap-2">
          <Button className="grow" onClick={submit} disabled={disabled || (undo && !canUndo)}>{undo?'تأكيد التراجع':'تأكيد الرصد'}</Button>
          <Button variant="outline" onClick={()=>undo?reset():setReview(false)}>{undo?'إلغاء':'تعديل الاختيار'}</Button>
        </div>}
      </div> : <>
        {canUndo && <Button className="h-auto min-w-0 whitespace-normal break-all rounded-2xl" variant="outline" onClick={()=>{
          setCode(lastBatch.code);setSelected(Object.keys(lastBatch.members));setReview(true);setUndo(true);
        }}><Undo2 className="size-4" aria-hidden="true" />تراجع عن آخر تقييم جماعي · {label(lastBatch.code)}</Button>}
        <label className="grid min-w-0 gap-1 text-sm font-semibold">التقييم
          <select className="h-11 min-w-0 rounded-xl border bg-card px-3" value={code} onChange={e=>setCode(e.target.value)}>
            <option value="">اختر التقييم</option>
            {Object.entries(weights).map(([key,value])=><option key={key} value={key}>{label(key)} ({n(value)})</option>)}
          </select>
        </label>
        <Input placeholder="بحث باسم الطالب" aria-label="بحث في التقييم الجماعي" value={filter} onChange={e=>setFilter(e.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
          <strong role="status">المحددون {n(members.length)} من {n(students.length)}</strong>
          <Button size="sm" variant="ghost" disabled={!displayed.length} onClick={()=>{
            const ids=displayed.map(s=>s.id);
            setSelected(all ? selected.filter(id=>!ids.includes(id)) : [...new Set([...selected,...ids])]);
          }}>{all?'إلغاء تحديد الظاهرين':'تحديد الظاهرين'}</Button>
        </div>
        <div className="max-h-[34dvh] min-w-0 divide-y overflow-y-auto overscroll-contain rounded-2xl bg-card p-1" role="group" aria-label="طلاب الفصل">
          {!displayed.length && <p className="p-3">لا توجد نتائج.</p>}
          {displayed.map(s=>{
            const checked=selected.includes(s.id);
            return <button key={s.id} aria-pressed={checked} className="flex min-h-12 w-full items-center gap-2 rounded-xl px-2 text-start hover:bg-muted aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
              onClick={()=>setSelected(checked?selected.filter(id=>id!==s.id):[...selected,s.id])}>
              <span className="grid size-6 shrink-0 place-items-center rounded-full border border-primary">
                {checked && <Check aria-hidden="true" className="size-4" />}
              </span>
              <span className="min-w-0 grow break-words">{s.name}</span>
              {s.attendance && <span className="text-sm">{attendanceLabels[s.attendance]}</span>}
            </button>;
          })}
        </div>
        <Button disabled={!members.length || !code} onClick={()=>setReview(true)}>مراجعة الأسماء ({n(members.length)})</Button>
      </>}
    </DialogContent>
  </Dialog>;
}
