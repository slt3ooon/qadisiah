import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { FileUp, History } from 'lucide-react';
import StatusMark from '@/components/ui/StatusMark';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { schoolRpc } from './api';
import { matchHistory, parseHistory, type HistoryPackage } from './academic-history';
import { controlClass } from './ScheduleEditor';

type ImportProps={userId:string;onSuccess:(year:number,term:number,added:number)=>void};
const n=(value:number)=>value.toLocaleString('ar-SA',{useGrouping:false});

export function HistoryImport({userId,onSuccess}:ImportProps) {
  const [open,setOpen]=useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button className="min-h-11 rounded-2xl"><FileUp className="size-5" aria-hidden="true" />استيراد السجل الدراسي</Button>
    </DialogTrigger>
    <DialogContent dir="rtl" className="max-h-[92dvh] w-[95%] max-w-2xl gap-3 overflow-y-auto rounded-3xl p-4 sm:rounded-3xl sm:p-6">
      <DialogTitle className="pr-8 text-lg">استيراد السجل الدراسي</DialogTitle>
      <DialogDescription className="leading-6">
        استخدم حزمة القادسية لايف بعد ربط الطلاب والموظفين وإسناد الفصول. تُقرأ الحزمة على جهازك قبل الاعتماد.
      </DialogDescription>
      <HistoryFile userId={userId} onSuccess={(year,term,added)=>{onSuccess(year,term,added); setOpen(false);}} />
    </DialogContent>
  </Dialog>;
}

function HistoryFile(props:ImportProps) {
  const read=useMutation({
    gcTime:0,
    mutationFn:async (file:File)=>parseHistory(await file.text()),
  });
  if (read.data) return <HistoryPreview {...props} pack={read.data} clear={read.reset} />;
  return <div className="grid min-w-0 gap-3">
    <label className="grid min-w-0 gap-3 rounded-2xl border border-dashed bg-muted/40 p-4 text-sm font-bold">
      <History className="size-7 text-primary" aria-hidden="true" />ملف سجل القادسية
      <Input type="file" accept=".json,application/json" disabled={read.isPending} onChange={e=>{
        const file=e.target.files?.[0]; e.target.value='';
        if (file) read.mutate(file);
      }} />
    </label>
    {read.isPending && <StatusMark status="running" label="جارٍ فحص السجلات…" />}
    {read.error && <p role="alert" className="text-sm text-destructive">{read.error.message}</p>}
  </div>;
}

function HistoryPreview({pack,userId,onSuccess,clear}:ImportProps & {pack:HistoryPackage;clear:()=>void}) {
  const [year,setYear]=useState('');
  const [term,setTerm]=useState('');
  const [choices,setChoices]=useState<Map<string,string>>(new Map());
  const [confirmed,setConfirmed]=useState(false);
  const directory=useQuery({
    queryKey:['history-mapping',userId],gcTime:0,retry:false,refetchOnWindowFocus:false,
    queryFn:async ()=>{
      const [students,staff]=await Promise.all([schoolRpc('school_qadisiyah_accounts',{}),schoolRpc('school_qadisiyah_staff_directory',{})]);
      return {accounts:students.accounts,staff};
    },
  });
  const data=directory.data;
  const preview=useMemo(()=>data && matchHistory(pack,data.accounts,data.staff,choices),[data,pack,choices]);
  const save=useMutation({
    gcTime:0,
    mutationFn:()=>schoolRpc('school_qadisiyah_import_history',{
      p_year:Number(year),p_term:Number(term),p_exported:pack.exportedAt,p_rows:preview!.rows,
    }),
    onSuccess:added=>onSuccess(Number(year),Number(term),added),
  });
  if (directory.error) return <div role="alert">{directory.error.message}<Button onClick={()=>void directory.refetch()}>إعادة المحاولة</Button></div>;
  if (!preview) return <StatusMark status="running" label="جارٍ مطابقة الحسابات…" />;
  const complete=preview.ready && Number(year)>=1400 && Number(year)<=1599 && term!=='' && confirmed;
  return <form className="q-arrive grid min-w-0 gap-3" onSubmit={e=>{
    e.preventDefault();
    if (complete && !save.isPending) save.mutate();
  }}>
    <fieldset className="grid min-w-0 gap-3 text-sm" disabled={save.isPending} onChange={()=>{if (save.error) save.reset();}}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>تصدير {new Date(pack.exportedAt).toLocaleDateString('ar-SA-u-ca-gregory',{timeZone:'Asia/Riyadh'})}</span>
        <Button type="button" variant="ghost" onClick={clear}>تغيير الملف</Button>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {Object.entries({ 'التقييمات':preview.counts.evaluations,'أعمال السنة':preview.counts.annual,'حضور المواد':preview.counts.attendance }).map(([key,value])=>
          <div key={key} className="rounded-2xl bg-secondary px-1 py-3 text-secondary-foreground">
            <strong key={value} className="q-pop block text-xl">{n(value)}</strong><span className="text-xs">{key}</span>
          </div>)}
      </div>
      <div role="status" className="flex flex-wrap justify-between gap-1">
        <strong>السجلات المطابقة · {n(preview.rows.length)} من {n(pack.groups.length)}</strong>
        {pack.skipped>0 && <span className="text-muted-foreground">سجلات تجريبية مستبعدة · {n(pack.skipped)}</span>}
      </div>
      {preview.missing.length>0 && <div role="alert" className="rounded-2xl border p-3">
        <strong>أكمل المطابقة من إدارة اليوم الدراسي ثم أعد فتح الحزمة.</strong>
        <ul className="mt-1 list-inside list-disc break-words">{preview.missing.map(m=><li key={m}>{m}</li>)}</ul>
      </div>}
      {preview.unmatched.length>0 && <div className="grid min-w-0 gap-2 rounded-2xl bg-muted p-3">
        <p className="leading-6">تعذّر تحديد حسابات هذه الأسماء. اختر الطالب من الفصل نفسه بعد التأكد من هويته.</p>
        {preview.unmatched.map(g=><label key={g.studentKey} className="grid min-w-0 gap-1 break-words font-semibold">
          {g.reference} · {g.grade} / {g.section}
          <select className={controlClass+' min-w-0'} aria-label={'مطابقة الطالب '+g.reference} required
            value={choices.get(g.studentKey) ?? ''} onChange={e=>{
              setChoices(new Map(choices).set(g.studentKey,e.target.value));setConfirmed(false);
            }}>
            <option value="">اختر الحساب</option>
            {data.accounts.filter(a=>{
              const original=pack.students.get(a.username);
              return a.grade===g.grade && a.section===g.section && original?.full_name===a.name &&
                original.grade===g.grade && original.section===g.section;
            }).map(a=><option key={a.username} value={a.username}>{a.name} · {a.username}</option>)}
          </select>
        </label>)}
      </div>}
      {preview.summaries.length>0 && <details className="min-w-0 rounded-2xl border p-3" open={preview.summaries.length<4 || undefined}>
        <summary className="cursor-pointer font-bold">المواد والفصول ({n(preview.summaries.length)})</summary>
        <ul className="mt-2 divide-y">
          {preview.summaries.map(({course,teacher,students},i)=><li key={i} className="break-words py-2 leading-6">
            <strong>{course.subject} · {course.grade} / {course.section}</strong>
            <details>
              <summary className="cursor-pointer py-1 font-semibold text-primary">{teacher} · عرض الطلاب ({n(students.length)})</summary>
              <ul className="grid gap-1 rounded-xl bg-muted p-2">
                {students.map(student=><li className="flex flex-wrap justify-between gap-2" key={student.studentId}>
                  <span>{student.name}</span><bdi className="text-muted-foreground">{student.username}</bdi>
                </li>)}
              </ul>
            </details>
          </li>)}
        </ul>
      </details>}
      <p className="leading-6 text-muted-foreground">الحزمة لا تحدد الفترة الدراسية. اختر الفترة التي تخصها السجلات قبل حفظها في الأرشيف.</p>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 font-semibold">العام الدراسي الهجري
          <Input inputMode="numeric" required maxLength={4} placeholder="مثال ١٤٤٨" value={year} onChange={e=>{
            setYear(e.target.value.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^0-9]/g,''));
            setConfirmed(false);
          }} />
        </label>
        <label className="grid min-w-0 gap-1 font-semibold">الفصل الدراسي
          <select className={controlClass} value={term} required onChange={e=>{setTerm(e.target.value);setConfirmed(false);}}>
            <option value="">اختر الفصل</option><option value="1">الأول</option><option value="2">الثاني</option><option value="3">الثالث</option>
          </select>
        </label>
      </div>
      {year && (Number(year)<1400 || Number(year)>1599) && <p role="alert" className="text-destructive">أدخل العام الهجري بأربعة أرقام من ١٤٠٠ إلى ١٥٩٩.</p>}
      <label className="flex min-h-11 items-center gap-2 leading-6">
        <input type="checkbox" checked={confirmed} disabled={!preview.ready} required onChange={e=>setConfirmed(e.target.checked)} />
        راجعت الحسابات والفترة وأوافق على حفظ السجلات للقراءة فقط
      </label>
      <Button type="submit" className="min-h-11 rounded-2xl" disabled={!complete || directory.isFetching}>
        {save.isPending ? <StatusMark status="running" label="جارٍ حفظ الأرشيف…" /> : 'اعتماد السجلات'}
      </Button>
      {save.error && <p role="alert" className="text-destructive">{save.error.message}</p>}
    </fieldset>
  </form>;
}
