import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ChevronRight, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import StatusMark from '@/components/ui/StatusMark';
import { historyLabel } from './academic-history';
import { evaluationPart, numberLabel as n, parseWeight } from './followup';
import { schoolRpc, type ClassObservations, type ObservationScope, type WeightPreview } from './api';

export function EvaluationWeights({scope,data,disabled,onSaved,onRefresh}:{
  scope:ObservationScope;data:ClassObservations;disabled:boolean;
  onSaved:(data:ClassObservations)=>void;onRefresh:()=>void;
}) {
  const [open,setOpen]=useState(false);
  const [search,setSearch]=useState('');
  // Empty string is the list, null starts a new custom item.
  const [code,setCode]=useState<string|null>('');
  const [name,setName]=useState('');
  const [input,setInput]=useState('');
  const [impact,setImpact]=useState<WeightPreview|null>(null);
  const {weights,defaults,labels}=data;
  const label=(key:string)=>labels[key]??historyLabel(key);
  const title=code===null?name.trim():label(code);
  const value=parseWeight(input);
  const original=code ? weights[code] : null;
  const part=code && evaluationPart(code);
  const duplicate=code===null && Object.keys(weights).some(k=>label(k).toLowerCase()===title.toLowerCase());
  const candidates=Object.keys(weights).filter(k=>label(k).includes(search.trim())).sort((a,b)=>
    Number(!!labels[b])-Number(!!labels[a]) || label(a).localeCompare(label(b),'ar'));
  const save=useMutation({
    mutationFn:()=>schoolRpc('school_set_followup_weight',{
      ...scope,p_version:data.version,p_code:code,p_label:code===null?title:null,p_weight:value!,p_confirm:impact,
    }),gcTime:0,retry:false,
    onSuccess:response=>{
      if ('weights' in response) onSaved(response);
      else setImpact(response);
    },
  });
  function select(key:string|null) {
    save.reset();setCode(key);setName('');setInput(key?String(weights[key]):'2');setImpact(null);
  }
  const saved=save.isSuccess && 'weights' in save.data;
  const valid=!!title && !duplicate && value!==null && value!==original && !disabled;
  return <Dialog open={open} onOpenChange={next=>{
    if (save.isPending) return;
    if (next) {setSearch('');select('');}
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <Button disabled={disabled} variant="ghost" size="sm" className="shrink-0 rounded-full px-2 text-primary"
        aria-label="أوزان التقييم" title="أوزان التقييم وإضافة تقييم مخصص">
        <SlidersHorizontal className="size-4" aria-hidden="true" />الأوزان
      </Button>
    </DialogTrigger>
    <DialogContent dir="rtl" className="q-class-dialog">
      <div className="pr-8">
        <DialogTitle>{saved?'تم الحفظ':impact?'مراجعة الأثر':code===''?'أوزان التقييم':code===null?'تقييم مخصص':'تعديل الوزن'}</DialogTitle>
        <DialogDescription className="mt-1">تسري الأوزان على جميع فصولك وموادك.</DialogDescription>
      </div>
      {saved ? <div className="q-arrive grid min-w-0 grid-cols-1 gap-3 rounded-2xl bg-card p-4">
        <span role="status"><StatusMark status="done" label={code===null?'أُضيف التقييم':'حُفظ الوزن'} strike={false} /></span>
        <p className="min-w-0 break-words font-bold">{title} · <bdi dir="ltr">{n(value!)}</bdi></p>
        <Button onClick={()=>setOpen(false)}>العودة إلى الفصل</Button>
      </div> : code==='' ? <>
        <Button className="rounded-xl" onClick={()=>select(null)}><Plus className="size-5" aria-hidden="true" />إضافة تقييم مخصص</Button>
        <Input type="search" aria-label="بحث في التقييمات" placeholder="ابحث عن تقييم" className="h-11 rounded-xl"
          value={search} onChange={e=>setSearch(e.target.value)} />
        <ul className="max-h-[50dvh] divide-y overflow-auto overscroll-contain rounded-2xl bg-card p-1">
          {!candidates.length && <li className="p-3">لا توجد نتائج.</li>}
          {candidates.map(key=><li key={key}>
            <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              onClick={()=>select(key)}>
              <span className="grid min-w-0 grow gap-1">
                <strong className="break-words"><span className="sr-only">تعديل وزن </span>{label(key)}</strong>
                <span className="text-xs text-muted-foreground">{labels[key]?'مخصص · ':''}{evaluationPart(key)??'نقاط المتابعة فقط'}</span>
              </span>
              <bdi className="min-w-14 rounded-full bg-secondary px-2 text-center font-bold text-secondary-foreground" dir="ltr">{n(weights[key])}</bdi>
            </button>
          </li>)}
        </ul>
      </> : <div key={impact?'impact':'edit'} className="q-arrive grid min-w-0 gap-3">
        <Button className="w-fit rounded-full" variant="ghost" disabled={save.isPending}
          onClick={()=>{if (impact) {setImpact(null);save.reset();} else select('');}}>
          <ChevronRight className="size-4" aria-hidden="true" />{impact?'تعديل':'كل التقييمات'}
        </Button>
        {code===null && !impact ? <label className="grid gap-1 text-sm font-semibold">اسم التقييم
          <Input className="h-11 rounded-xl" placeholder="مثال، قائد المجموعة" value={name} maxLength={50}
            disabled={save.isPending} onChange={e=>{setName(e.target.value);save.reset();}} />
        </label> : <h3 className="min-w-0 break-words text-xl font-bold">{title}</h3>}
        {duplicate && <p role="alert">اسم التقييم مستخدم. اختر اسمًا آخر.</p>}
        <p className="text-sm leading-6 text-muted-foreground">{part?'يدخل في نقاط المتابعة وبند '+part+' ضمن أعمال السنة.':'يدخل في نقاط المتابعة فقط.'}</p>
        {impact ? <>
          <div className="grid grid-cols-2 gap-2">
            {([['الوزن السابق',impact.before],['الوزن الجديد',impact.after]] as const).map(([caption,amount])=>
              <div key={caption} className="grid gap-1 rounded-2xl bg-secondary p-4 text-secondary-foreground">
                <span>{caption}</span><bdi dir="ltr" className="q-pop text-right text-2xl font-bold">{amount===null?'—':n(amount)}</bdi>
              </div>)}
          </div>
          <p className="rounded-2xl bg-card p-3 leading-7">{impact.events ?
            <>عدد الطلاب المتأثرين {n(impact.students)} · مرات الرصد {n(impact.events)}<br />سيُعاد حساب النقاط في كل فصولك وفتراتك السابقة والحالية.</>:
            'لا يوجد رصد سابق لهذا التقييم.'} يبقى الأرشيف المستورد وكشف الدرجات دون تغيير.</p>
        </> : <>
          <label className="grid gap-1 text-sm font-semibold">قيمة التقييم بالنقاط
            <Input className="h-12 rounded-xl text-center text-lg" dir="ltr" value={input} disabled={save.isPending}
              onChange={e=>{setInput(e.target.value);save.reset();}} />
          </label>
          <p className="text-sm text-muted-foreground">أدخل عددًا صحيحًا أو نصف نقطة بين −١٠٠ و١٠٠. القيمة السالبة تخصم نقاطًا.</p>
          {input && value===null && <p role="alert">راجع القيمة، مثل ٢ أو −١٫٥.</p>}
          {code && defaults[code]!=null && defaults[code]!==value && <Button variant="outline" className="rounded-xl" disabled={save.isPending}
            onClick={()=>{setInput(String(defaults[code]));save.reset();}}>
            <RotateCcw className="size-4" aria-hidden="true" />استعادة الوزن الافتراضي <bdi dir="ltr">{n(defaults[code])}</bdi>
          </Button>}
        </>}
        {save.error && <div role="alert" className="grid gap-2 text-sm">
          <p>{save.error.message}</p>
          <Button variant="outline" onClick={()=>{setOpen(false);onRefresh();}}>تحديث الفصل</Button>
        </div>}
        {save.isPending ? <StatusMark status="running" label={impact?'جارٍ الحفظ…':'جارٍ حساب الأثر…'} /> :
          <Button className="rounded-xl" disabled={!valid || (save.isError && !!impact)} onClick={()=>save.mutate()}>
            {impact?'تأكيد الحفظ':'مراجعة الأثر'}
          </Button>}
      </div>}
    </DialogContent>
  </Dialog>;
}
