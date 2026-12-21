import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer, Sheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import StatusMark from '@/components/ui/StatusMark';
import { useSchoolIdentity } from './SchoolIdentity';
import { formatSchoolDay, schoolRpc, type ObservationScope } from './api';
import { classReport, yearGrade, type ReportRow } from './class-report';
import { numberLabel as n } from './followup';
import './year-register.css';

export function YearWorkRegister({scope,disabled,ids,filtered}:{
  scope:ObservationScope;disabled:boolean;ids:string[];filtered:boolean;
}) {
  const [open,setOpen]=useState(false);
  const {profile,identity}=useSchoolIdentity();
  const query=useQuery({
    queryKey:['year-register',profile?.teacherId,scope],
    queryFn:()=>schoolRpc('school_class_followup',scope),
    enabled:open,retry:false,gcTime:0,staleTime:0,refetchOnWindowFocus:false,
    refetchOnReconnect:false,
  });
  // Print only the saved roster reviewed here. A student who left the class
  // cannot appear, and a newly enrolled student isn't silently added.
  const students=(query.data?.students??[]).filter(student=>ids.includes(student.id));
  const rows=classReport(students).rows;
  const period=(query.data?.start?'من '+formatSchoolDay(query.data.start)+' ':'')+'حتى '+formatSchoolDay(scope.p_day);
  const heading=scope.p_grade+' / '+scope.p_section+' · '+scope.p_subject;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button variant="outline" className="h-11 min-w-0 justify-center rounded-2xl bg-card text-primary sm:w-fit" disabled={disabled || ids.length===0}>
        <Sheet className="size-5" aria-hidden="true" />كشف أعمال السنة ({n(ids.length)})
      </Button>
    </DialogTrigger>
    <DialogContent dir="rtl" className="q-class-dialog q-register">
      <div className="pr-8">
        <DialogTitle>كشف أعمال السنة</DialogTitle>
        <DialogDescription>{heading} · {period}</DialogDescription>
      </div>
      {query.isPending || query.isFetching ? <StatusMark status="running" label="جارٍ تحديث الكشف…" /> :
        query.error ? <div role="alert">{query.error.message} <Button onClick={()=>void query.refetch()}>تحديث</Button></div> :
          !rows.length ? <p role="status">لا يوجد طلاب ضمن هذا الاختيار.</p> : <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{filtered?'نتائج البحث فقط':'طلاب الفصل'} · {n(rows.length)}</strong>
              <Button className="rounded-xl" onClick={()=>window.print()}>
                <Printer className="size-4" aria-hidden="true" />طباعة أو حفظ PDF
              </Button>
            </div>
            <p className="text-sm leading-6 text-muted-foreground">يعرض الكشف الدرجات المحفوظة. تشير الشرطة إلى بند لم يُرصد. يظهر التقدير بعد اكتمال البنود الخمسة.</p>
            <div className="q-arrive grid min-w-0 gap-2 lg:hidden">
              {rows.map(row=><details key={row.pupil.id} className="min-w-0 rounded-2xl bg-card p-3">
                <summary className="cursor-pointer break-words font-semibold">
                  {row.pupil.name} · {score(row.total)} من ٦٠
                  <span className="block text-sm font-normal text-muted-foreground">{yearGrade(row)}</span>
                </summary>
                <ul className="mt-2 divide-y text-sm">
                  {row.parts.map(part=><li key={part.label} className="flex justify-between gap-2 py-2">
                    {part.label}<span>{score(part.score)} من {n(part.max)}</span>
                  </li>)}
                </ul>
              </details>)}
            </div>
            <div className="q-arrive hidden min-w-0 lg:block"><RegisterTable rows={rows} /></div>
            {open && createPortal(<article className="q-register-print" dir="rtl">
              <header>
                <img src={identity.mark} alt="" height="50" width="50" />
                <div><strong>{profile?.schoolName??identity.name}</strong><h1>كشف أعمال السنة</h1></div>
                <div><b>{heading}</b><p>{period}</p></div>
              </header>
              <p>المعلم · {profile?.name} | {filtered?'نتائج البحث فقط':'طلاب الفصل'} · {n(rows.length)}</p>
              <RegisterTable rows={rows}/>
              <p>تشير الشرطة إلى بند لم يُرصد. المجموع مؤقت حتى اكتمال الرصد.</p>
            </article>,document.body)}
          </>}
    </DialogContent>
  </Dialog>;
}

const score=(value:number|null)=>value===null?'—':n(value);

function RegisterTable({rows}:{rows:ReportRow[]}) {
  return <table className="q-year-table">
    <caption className="sr-only">درجات أعمال السنة من ستين</caption>
    <thead>
      <tr>
        <th scope="col">م</th>
        <th scope="col">اسم الطالب</th>
        {rows[0].parts.map(part=><th scope="col" key={part.label}>{part.label}<br />({n(part.max)})</th>)}
        <th scope="col">المجموع<br />(٦٠)</th>
        <th scope="col">التقدير</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((row,i)=><tr key={row.pupil.id}>
        <td>{n(i+1)}</td>
        <th scope="row">{row.pupil.name}</th>
        {row.parts.map(part=><td key={part.label}>{score(part.score)}</td>)}
        <td><strong>{score(row.total)}</strong></td>
        <td>{yearGrade(row)}</td>
      </tr>)}
    </tbody>
  </table>;
}
