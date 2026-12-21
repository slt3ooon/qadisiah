import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookCheck, Check, Dices, Ellipsis, Heart, Medal, Search, Star, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import RubberSegment from '@/components/ui/RubberSegment';
import StatusMark from '@/components/ui/StatusMark';
import { StudentAvatar } from './AttendanceChoices';
import { useSchoolIdentity } from './SchoolIdentity';
import { controlClass } from './ScheduleEditor';
import { attendanceLabels, formatSchoolDay, schoolRpc, schoolToday, type ClassObservations,
  type ObservationAction, type ObservationRecord, type ObservationScope } from './api';
import { historyLabel } from './academic-history';
import { classSubjectChoices, medalCodes, numberLabel as n, observationTotals, parseExam, shortcuts } from './followup';
import { BatchObservationDialog } from './BatchObservationDialog';
import { EvaluationWeights } from './EvaluationWeights';
import { ClassReportDialog } from './ClassReportDialog';
import { YearWork, scoringNote } from './YearWork';
import { YearWorkRegister } from './YearWorkRegister';
import './followup.css';

const modes=[
  {value:'attendance',label:'الحضور'},
  {value:'followup',label:'المتابعة'},
  {value:'year',label:'أعمال السنة'},
];
const icons=[Check,Star,Heart,BookCheck];
type Pupil=ClassObservations['students'][number];

export function ClassWorkspace({children,group,teacher}:{
  children:ReactNode; group?:{key:string;grade:string;section:string};
  teacher:{id:string;subjects:string[];teaching_pairs?:unknown};
}) {
  const {profile}=useSchoolIdentity();
  const [mode,setMode]=useState('attendance');
  const [day,setDay]=useState(schoolToday);
  const [selected,setSelected]=useState('');
  const [search,setSearch]=useState('');
  const [picked,setPicked]=useState('');
  const [busy,setBusy]=useState(false);
  const subjects=group ? classSubjectChoices(teacher.subjects??[],group.key,teacher.teaching_pairs) : [];
  const subject=subjects.includes(selected) ? selected : subjects[0];
  if (!group?.grade || !subject || profile?.brand!=='qadisiyah' || profile.teacherId!==teacher.id || profile.role!=='teacher') {
    return <>{children}</>;
  }
  const scope={p_grade:group.grade,p_section:group.section,p_subject:subject,p_day:day};
  const observing=mode!=='attendance';
  return <div className="grid min-w-0 gap-4">
    <RubberSegment items={modes} value={mode} onChange={setMode} aria-label="مساحة الفصل"
      disabled={busy} size="lg" className="q-follow-nav" radius={25} trackColor="hsl(var(--muted))"
      thumbColor="hsl(var(--primary))" textColor="hsl(var(--foreground))" activeTextColor="hsl(var(--primary-foreground))" />
    <div hidden={observing}>{children}</div>
    {observing && <section className="q-arrive grid min-w-0 gap-3" aria-label="متابعة الفصل">
      <div className="grid grid-cols-2 items-end gap-2 sm:max-w-lg">
        <label className="grid min-w-0 gap-1 text-sm font-semibold">المادة
          <select className={controlClass+' min-w-0 !rounded-2xl !bg-card'} value={subject} disabled={busy}
            onChange={e=>{setSelected(e.target.value);setPicked('');}}>
            {subjects.map(s=><option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold">تاريخ الرصد
          <Input type="date" className="h-11 min-w-0 rounded-2xl bg-card px-2 text-sm" value={day}
            min="2000-01-01" max={schoolToday()} disabled={busy}
            onChange={e=>{setDay(e.target.value);setPicked('');}} />
        </label>
      </div>
      {day && day<=schoolToday() && day>='2000-01-01' ?
        <ObservationList key={day+'|'+subject} scope={scope} teacherId={teacher.id} year={mode==='year'}
          search={search} setSearch={setSearch} picked={picked} setPicked={setPicked} busy={busy} setBusy={setBusy} />
        : <p role="alert">اختر تاريخًا لا يتجاوز اليوم.</p>}
    </section>}
  </div>;
}

function ObservationList({scope,teacherId,year,search,setSearch,picked,setPicked,busy,setBusy}:{
  scope:ObservationScope;teacherId:string;year:boolean;search:string;setSearch:(s:string)=>void;
  picked:string;setPicked:(id:string)=>void;busy:boolean;setBusy:(b:boolean)=>void;
}) {
  const client=useQueryClient();
  const key=['class-observations',teacherId,scope] as const;
  const query=useQuery({
    queryKey:key,queryFn:()=>schoolRpc('school_class_followup',scope),retry:false,gcTime:0,
    refetchOnWindowFocus:false,refetchOnReconnect:false,
  });
  const save=useMutation({
    mutationFn:({pupil,action}:{pupil:Pupil;action:ObservationAction})=>schoolRpc('school_record_followup',{
      ...scope,...action,p_student:pupil.id,p_revision:pupil.record.revision,p_version:query.data!.version,
    }),gcTime:0,retry:false,
    onMutate:()=>setBusy(true),
    onSuccess:(record,{pupil})=>{
      client.setQueryData<ClassObservations>(key,data=>data && ({
        ...data,students:data.students.map(s=>s.id===pupil.id ? {...s,record} : s),
      }));
    },
    onSettled:()=>setBusy(false),
  });
  if (query.isPending) return <StatusMark status="running" label="جارٍ تحميل المتابعة…" />;
  if (query.error) return <div role="alert">{query.error.message} <Button onClick={()=>void query.refetch()}>إعادة المحاولة</Button></div>;
  const {weights,students,start}=query.data;
  const normal=(s:string)=>s.trim().replace(/[أإآ]/g,'ا');
  const visible=students.filter(s=>normal(s.name).includes(normal(search)));
  const present=visible.filter(s=>s.attendance!=='absent' && s.attendance!=='excused');
  const others=present.filter(s=>s.id!==picked);
  const candidates=others.length ? others : present;
  const chosen=present.find(s=>s.id===picked);
  const sorted=chosen ? [chosen,...visible.filter(s=>s!==chosen)] : visible;
  const problem=save.isError && <div role="alert" className="rounded-2xl border bg-card p-3 text-sm">
    <p>{save.error.message}</p>
    <Button className="mt-2" variant="outline" disabled={query.isFetching} onClick={async()=>{
      const refreshed=await query.refetch();
      if (refreshed.isSuccess) save.reset();
    }}>تحديث القائمة</Button>
  </div>;
  return <>
    <div className="flex min-w-0 items-center gap-2">
      <label className="relative min-w-0 grow">
        <Search className="absolute right-4 top-3 size-5 text-muted-foreground" aria-hidden="true" />
        <Input className="h-11 rounded-2xl border-0 bg-card pr-11 shadow-sm" type="search" value={search}
          onChange={e=>{setSearch(e.target.value);setPicked('');}} disabled={busy}
          placeholder="بحث" aria-label="بحث في متابعة الفصل" />
      </label>
      <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-full bg-card" disabled={!candidates.length || busy}
        aria-label="اختيار طالب عشوائي من غير الغائبين" title="اختيار طالب عشوائي من غير الغائبين"
        onClick={()=>setPicked(candidates[Math.floor(Math.random()*candidates.length)].id)}>
        <Dices aria-hidden="true" className="size-5" />
      </Button>
      {!year && <BatchObservationDialog scope={scope} data={query.data} disabled={busy || save.isError || query.isFetching}
        onSaved={next=>{save.reset();client.setQueryData(key,next);}}
        onRefresh={()=>void query.refetch()} />}
      <ClassReportDialog scope={scope} data={query.data} disabled={busy || query.isFetching} />
    </div>
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs leading-5 text-muted-foreground">
        {start ? 'من '+formatSchoolDay(start) : 'جميع السجلات'} حتى {formatSchoolDay(scope.p_day)}
        {!year && ' · الأعداد على الأزرار لليوم المختار'}
      </p>
      <EvaluationWeights scope={scope} data={query.data} disabled={busy || save.isError || query.isFetching}
        onSaved={next=>{save.reset();client.setQueryData(key,next);}}
        onRefresh={()=>void query.refetch()} />
    </div>
    {year && <>
      <YearWorkRegister scope={scope} disabled={busy || query.isFetching}
        ids={visible.map(pupil=>pupil.id)} filtered={!!search.trim()} />
      <p className="text-sm leading-6 text-muted-foreground">{scoringNote}</p>
    </>}
    {chosen && <div key={chosen.id} className="q-arrive flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary px-3 py-1 text-sm text-secondary-foreground">
      <strong role="status">وقع الاختيار على {chosen.name}</strong>
      <Button size="sm" variant="ghost" onClick={()=>setPicked('')}>إلغاء التحديد</Button>
    </div>}
    {save.isError && !visible.some(s=>s.id===save.variables?.pupil.id) && problem}
    {!visible.length && <p role="status" className="py-6 text-center text-muted-foreground">لا يوجد طلاب مطابقون.</p>}
    <ul className="q-roster q-follow-list">
      {sorted.map(pupil=>{
        const current=save.variables?.pupil.id===pupil.id;
        return <li key={pupil.id} className={chosen===pupil?'!border-primary ring-2 ring-primary/20':''}>
          <ObservationCard pupil={pupil} year={year} weights={weights} labels={query.data.labels} disabled={busy || save.isError || query.isFetching}
            onRecord={action=>save.mutate({pupil,action})} />
          {current && <div className="mt-2 text-sm">
            {save.isPending ? <StatusMark status="running" label="جارٍ الحفظ…" /> : save.isError ? problem :
              <span role="status"><StatusMark status="done" label={save.variables.action.p_action==='undo'?'تم التراجع':'حُفظ الرصد'} strike={false} /></span>}
          </div>}
        </li>;
      })}
    </ul>
  </>;
}

function actionLabel(last:NonNullable<ObservationRecord['last']>,labels:Record<string,string>) {
  if (last.action==='exam') return 'الاختبار '+n(last.amount);
  return (last.action==='award'?'منح وسام ':last.action==='withdraw'?'إزالة وسام ':'')+(labels[last.code!]??historyLabel(last.code!));
}

function ObservationCard({pupil,year,weights,labels,disabled,onRecord}:{
  pupil:Pupil;year:boolean;weights:Record<string,number>;labels:Record<string,string>;disabled:boolean;onRecord:(action:ObservationAction)=>void;
}) {
  const [open,setOpen]=useState(false);
  const {record,name,attendance}=pupil;
  const {points}=observationTotals(record);
  const evaluate=(code:string)=>onRecord({p_action:'evaluate',p_code:code,p_exam:null});
  return <>
    <div className="mb-4 flex min-w-0 items-center gap-3">
      <StudentAvatar name={name} />
      <div className="min-w-0 grow">
        <h3 className="break-words font-bold">{name}</h3>
        {attendance && <p className={attendance==='absent' || attendance==='excused' ? 'inline-block rounded-full bg-rose-100 px-2 text-xs font-semibold text-rose-900 dark:bg-rose-950 dark:text-rose-200' : 'text-xs text-muted-foreground'}>{attendanceLabels[attendance]}</p>}
      </div>
      <span key={points} className="q-pop min-w-14 rounded-full bg-primary px-3 py-0.5 text-center font-bold text-primary-foreground">
        <span className="sr-only">نقاط المتابعة </span><bdi dir="ltr">{n(points)}</bdi>
      </span>
    </div>
    {year ? <>
      <YearWork record={record} />
      <ExamInput key={record.exam??'none'} pupil={pupil} disabled={disabled} onRecord={onRecord} />
    </> : <>
      <div className="q-quick" role="group" aria-label={'تقييم '+name}>
        {shortcuts.map((code,i)=>{
          const Icon=icons[i];
          const count=record.marks[code]?.daily;
          return <button key={code} className={'q-'+code} disabled={disabled} onClick={()=>evaluate(code)}
            aria-label={historyLabel(code)+' · '+name} title={historyLabel(code)+' ('+n(weights[code])+')'}>
            <span><Icon aria-hidden="true" fill={i===1||i===2?'currentColor':'none'} />
              {!!count && <b key={count} className="q-pop">{n(count)}</b>}
            </span>{historyLabel(code)}
          </button>;
        })}
        <button aria-expanded={open} aria-label={'المزيد من التقييمات · '+name} onClick={()=>setOpen(!open)}>
          <span><Ellipsis aria-hidden="true" /></span>المزيد
        </button>
      </div>
      {open && <div className="q-arrive">
        <h4 className="my-3 text-sm font-bold">الأوسمة</h4>
        <div className="q-options">
          {medalCodes.map(code=>{
            const active=record.medals.includes(code);
            return <button key={code} aria-pressed={active} disabled={disabled}
              onClick={()=>onRecord({p_action:active?'withdraw':'award',p_code:code,p_exam:null})}>
              <Medal key={String(active)} className="q-pop size-4 shrink-0" aria-hidden="true" />{historyLabel(code)}
            </button>;
          })}
        </div>
        <h4 className="my-3 text-sm font-bold">كل التقييمات وقيمتها بالنقاط</h4>
        <div className="q-options">
          {Object.entries(weights).map(([code,weight])=><button key={code} disabled={disabled} onClick={()=>evaluate(code)}>
            <span className="min-w-0 break-words">{labels[code]??historyLabel(code)}</span><bdi dir="ltr" className="ms-auto font-bold">{weight>0?'+':''}{n(weight)}</bdi>
          </button>)}
        </div>
      </div>}
    </>}
    {record.last && <div className="mt-3 flex items-center justify-between gap-1 border-t pt-1 text-sm">
      <span className="min-w-0 break-words text-muted-foreground">آخر رصد لليوم · {actionLabel(record.last,labels)}</span>
      <Button variant="ghost" className="shrink-0 gap-1 rounded-full px-2 text-primary" disabled={disabled}
        aria-label={'تراجع عن آخر رصد · '+name} onClick={()=>onRecord({p_action:'undo',p_code:null,p_exam:null})}>
        <Undo2 className="size-4" aria-hidden="true" />تراجع
      </Button>
    </div>}
  </>;
}

function ExamInput({pupil,disabled,onRecord}:{
  pupil:Pupil;disabled:boolean;onRecord:(action:ObservationAction)=>void;
}) {
  const [input,setInput]=useState(pupil.record.exam?.toString()??'');
  const value=parseExam(input);
  return <form className="mt-4 border-t pt-3" onSubmit={e=>{
    e.preventDefault();
    if (!disabled && value!==null && pupil.record.exam!==value) onRecord({p_action:'exam',p_code:null,p_exam:value});
  }}>
    <div className="flex items-end gap-2">
      <label className="grid min-w-0 grow gap-1 text-sm font-semibold">درجة الاختبار من ٢٠
        <Input inputMode="decimal" aria-label={'درجة اختبار '+pupil.name} placeholder="٠ – ٢٠" autoComplete="off"
          className="h-11 rounded-xl" value={input} disabled={disabled} onChange={e=>setInput(e.target.value)} />
      </label>
      <Button type="submit" className="h-11 rounded-xl" disabled={disabled || value===null || pupil.record.exam===value}>حفظ الدرجة</Button>
    </div>
    {input && value===null && <p role="alert" className="mt-2 text-sm text-destructive">أدخل رقمًا من ٠ إلى ٢٠ بمنزلتين عشريتين كحد أقصى.</p>}
  </form>;
}
