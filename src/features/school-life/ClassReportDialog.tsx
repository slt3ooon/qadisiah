import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Award, ChartNoAxesColumn, ChevronRight, Printer, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import StatusMark from '@/components/ui/StatusMark';
import { useSchoolIdentity } from './SchoolIdentity';
import { formatSchoolDay, schoolRpc, type ClassObservations, type ObservationScope } from './api';
import { classReport, type ReportRow } from './class-report';
import { numberLabel as n } from './followup';

type DocumentType='certificate'|'support'|'plan'|'enrich';
const titles={
  certificate:'شهادة شكر وتقدير',support:'إشعار متابعة فردي',plan:'خطة دعم فردية',enrich:'خطة إثرائية',
};
const pages=['ملخص الفصل','لوحة الشرف','الدعم','كل الطلاب'];

export function ClassReportDialog({scope,data,disabled}:{
  scope:ObservationScope;data:ClassObservations;disabled:boolean;
}) {
  const [tab,setTab]=useState(0);
  const [selected,setSelected]=useState<{id:string;kind:DocumentType}|null>(null);
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!panel.current) return;
    panel.current.scrollTop=0;
    if (selected) panel.current.querySelector<HTMLButtonElement>('[data-back]')?.focus({preventScroll:true});
  },[selected,tab]);
  const {rows,average,finished,distribution,support,leaders}=classReport(data.students);
  const current=rows.find(r=>r.pupil.id===selected?.id);
  const label=[scope.p_grade+' / '+scope.p_section,scope.p_subject,formatSchoolDay(scope.p_day)].join(' · ');
  const period=data.start?'من '+formatSchoolDay(data.start):'جميع السجلات';
  return <Dialog onOpenChange={open=>{if(open){setTab(0);setSelected(null);}}}>
    <DialogTrigger asChild>
      <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-full bg-card" title="تحليل الفصل" aria-label="تحليل الفصل" disabled={disabled}>
        <ChartNoAxesColumn className="size-5" aria-hidden="true" />
      </Button>
    </DialogTrigger>
    <DialogContent ref={panel} dir="rtl" className="q-class-dialog">
      <div className="pr-7">
        <DialogTitle>{selected?titles[selected.kind]:'تحليل الفصل'}</DialogTitle>
        <DialogDescription className="mt-1">{label}</DialogDescription>
      </div>
      {current && selected ? <>
        <Button data-back variant="ghost" className="w-fit" onClick={()=>setSelected(null)}><ChevronRight aria-hidden="true" className="size-4" />العودة للتقرير</Button>
        <IndividualDocument row={current} scope={scope} kind={selected.kind} period={period} />
      </> : <>
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 sm:grid-cols-4" role="group" aria-label="أقسام التحليل">
          {pages.map((title,i)=><Button className="rounded-xl px-1 text-sm" key={title} variant={tab===i?'default':'ghost'}
            aria-pressed={tab===i} onClick={()=>setTab(i)}>{title}</Button>)}
        </div>
        <div key={tab} className="q-arrive grid min-w-0 gap-3">
          {tab===0 && <>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1 rounded-2xl bg-primary p-4 text-primary-foreground">
                <span className="text-sm">متوسط أعمال السنة</span>
                <strong className="text-2xl">{average===null?'—':n(average)+'٪'}</strong>
              </div>
              <div className="grid gap-1 rounded-2xl bg-secondary p-4 text-secondary-foreground">
                <span className="text-sm">مكتملو الرصد</span>
                <strong className="text-2xl">{n(finished)} من {n(rows.length)}</strong>
              </div>
            </div>
            <p className="text-sm leading-6 text-muted-foreground">{period} حتى {formatSchoolDay(scope.p_day)}. يشمل المتوسط والتوزيع من رُصدت لهم البنود الخمسة. المتبقي {n(rows.length-finished)}.</p>
            {finished>0 && <div className="grid gap-3 rounded-2xl bg-card p-4">
              {distribution.map(b=><div key={b.label} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-1 text-sm">
                <span>{b.label}</span>
                <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div className="q-score-bar h-full rounded-full bg-primary" style={{width:(b.count/finished)*100+'%'}} />
                </div><strong className="text-end">{n(b.count)}</strong>
              </div>)}
            </div>}
            <Button variant="outline" className="h-auto justify-between gap-2 whitespace-normal rounded-xl p-3" onClick={()=>setTab(2)}>
              مراجعة حالات الدعم <b>{n(support.length)}</b>
            </Button>
          </>}
          {tab===1 && <p className="text-sm text-muted-foreground">الترتيب حسب نقاط المتابعة الموجبة مع احتساب الأوسمة. يتشارك المتعادلون نفس المركز.</p>}
          {tab===2 && <p className="text-sm leading-6 text-muted-foreground">تظهر الحالات التي تقل فيها أعمال السنة المكتملة عن ٦٠٪ أو تتكرر فيها الملاحظات السلبية ثلاث مرات فأكثر.</p>}
          {(tab===0 || tab===1) && <>
            <h3 className="flex items-center gap-2 font-bold"><Trophy className="size-5 text-primary" aria-hidden="true" />
              {tab===0?'أعلى خمسة مراكز':'ترتيب نقاط المتابعة'}</h3>
            {!leaders.length && <p>لا توجد نقاط موجبة بعد.</p>}
            {leaders.filter(r=>tab===1 || r.rank<=5).map(r=>
              <div key={r.pupil.id} className="q-arrive flex items-center gap-2 rounded-2xl bg-card p-3">
                <b className="q-pop grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">{n(r.rank)}</b>
                <div className="min-w-0 grow break-words"><strong>{r.pupil.name}</strong><p className="text-sm text-muted-foreground">{n(r.points)} نقطة</p></div>
                <Button className="shrink-0 rounded-full" variant="outline" size="icon" aria-label={'شهادة تقدير · '+r.pupil.name}
                  title="شهادة تقدير" onClick={()=>setSelected({id:r.pupil.id,kind:'certificate'})}><Award className="size-5" /></Button>
              </div>)}
          </>}
          {tab>=2 && <>
            {!(tab===2?support:rows).length && <p>لا توجد نتائج.</p>}
            {(tab===2?support:rows).map(r=><article key={r.pupil.id} className="min-w-0 rounded-2xl bg-card p-4">
              <h3 className="break-words font-bold">{r.pupil.name}</h3>
              <RowSummary row={r} />
              <div className="mt-2 flex flex-wrap gap-1">
                {(['plan','enrich',...(r.support?['support']:[])] as DocumentType[]).map(kind=>
                  <Button key={kind} variant="outline" size="sm" className="rounded-xl" onClick={()=>setSelected({id:r.pupil.id,kind})}>{titles[kind]}</Button>)}
              </div>
            </article>)}
          </>}
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}

function RowSummary({row}:{row:ReportRow}) {
  return <div className="text-sm leading-7">
    <p>أعمال السنة {row.total===null?'غير مرصودة':n(row.total)+' من ٦٠'}{!row.complete && ' · اكتمل '+n(row.recorded)+' من ٥ بنود'}</p>
    <p>ملاحظات سلبية {n(row.negative)} · أيام الغياب بما فيها المعذورة {n(row.pupil.absences)}</p>
  </div>;
}

function IndividualDocument({row,scope,kind,period}:{
  row:ReportRow;scope:ObservationScope;kind:DocumentType;period:string;
}) {
  const {profile,identity,userId}=useSchoolIdentity();
  const client=useQueryClient();
  const certificate=kind==='certificate';
  const date=formatSchoolDay(scope.p_day);
  const label=scope.p_subject+' · '+scope.p_grade+' / '+scope.p_section;
  const evidence=useMutation({
    retry:false,gcTime:0,
    mutationFn:async()=>{
      const portfolio=await schoolRpc('school_staff_portfolio',{});
      if(!portfolio.cycle) throw new Error('ملف الإنجاز غير مفعّل لهذا العام.');
      const title=titles[kind]+' · '+label;
      const summary='أعددت '+titles[kind]+' للطالب '+row.pupil.name+' في '+date+' لمادة '+scope.p_subject+'.';
      if(portfolio.entries.some(e=>e.teacherId===profile?.teacherId && e.cycle===portfolio.cycle && e.title===title && e.summary===summary)) return 'الشاهد موجود في ملف الإنجاز.';
      await schoolRpc('school_portfolio_save',{p_cycle:portfolio.cycle,p_revision:0,p_id:null,p_title:title,p_summary:summary,
        p_criteria:[certificate?5:kind==='support'?10:9],p_shared:false});
      return 'حُفظ شاهد خاص في ملف الإنجاز.';
    },
    onSuccess:()=>client.invalidateQueries({queryKey:['school-staff-portfolio',userId]}),
  });
  const recorded=row.parts.filter(p=>p.score!==null).sort((a,b)=>a.score!/a.max-b.score!/b.max);
  const focus=kind==='enrich'?recorded[recorded.length-1]:recorded[0];
  const documentBody=<div className="q-paper q-arrive" data-certificate={certificate}>
    <img src={identity.mark} alt="" width="54" height="54" />
    <strong>{profile?.schoolName??identity.name}</strong>
    <h2>{titles[kind]}</h2>
    <p>{label}</p>
    {certificate && <p>يسرّ معلم المادة أن يشكر الطالب</p>}
    <h3>{row.pupil.name}</h3>
    {certificate ? <p>على تفاعله ومشاركته وحصوله على {n(row.points)} نقطة متابعة. مع أطيب التمنيات له بدوام التوفيق.</p> :
      <>
        <RowSummary row={row} />
        {kind==='support' ? <p>نأمل من ولي الأمر مراجعة أعمال الطالب معه والتواصل مع معلم المادة لتحديد ما يحتاج إلى تدريب ومتابعة تقدمه.</p> :
          <ol>
            <li>{focus?'مراجعة بند '+focus.label+' مع الطالب وتحديد هدف قابل للقياس.':'تحديد مستوى الطالب أولًا بنشاط قصير.'}</li>
            <li>{kind==='enrich'?'إعداد مشروع تطبيقي في المادة وعرض النتائج على الزملاء.':'تقديم تدريب متدرج على المهارة المختارة ومراجعة الأخطاء مع الطالب.'}</li>
            <li>مراجعة التقدم بعد أسبوعين وتوثيق النتيجة.</li>
          </ol>}
      </>}
    <p>{period==='جميع السجلات'?'تاريخ الرصد':period+' حتى'} {date}</p>
    <footer>المعلم · {profile?.name}</footer>
  </div>;
  return <>
    {documentBody}
    <Button onClick={()=>window.print()}><Printer aria-hidden="true" className="size-4" />طباعة أو حفظ PDF</Button>
    {createPortal(<section className="q-single-print" dir="rtl">{documentBody}</section>,document.body)}
    <Button variant="outline" className="h-auto whitespace-normal rounded-xl p-3" disabled={evidence.isPending || evidence.isSuccess} onClick={()=>evidence.mutate()}>
      إضافة شاهد نصي خاص باسم الطالب إلى ملف الإنجاز
    </Button>
    {evidence.isSuccess && <span role="status"><StatusMark status="done" label={evidence.data} strike={false} /></span>}
    {evidence.error && <p role="alert">{evidence.error.message}</p>}
  </>;
}
