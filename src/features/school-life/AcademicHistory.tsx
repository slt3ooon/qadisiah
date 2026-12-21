import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { Archive, BookOpen, ChevronLeft, ChevronRight, Medal, Search } from 'lucide-react';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import StatusMark from '@/components/ui/StatusMark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { schoolRpc, type HistoryPeriod, type HistoryRecord, type SchoolRole } from './api';
import { historyLabel, historyPoints, statuses } from './academic-history';
import { HistoryImport } from './HistoryImport';
import { useSchoolIdentity } from './SchoolIdentity';
import { SchoolServicesNav } from './SchoolServicesNav';
import { controlClass } from './ScheduleEditor';

const n=(value:number)=>value.toLocaleString('ar-SA',{useGrouping:false,maximumFractionDigits:6});
// Keep each signed Arabic number isolated from adjacent operators in an RTL page.
const signed=(value:number)=>n(value).replace(/\u061c/g,'').replace('-', '−');
const periodLabel=({year,term}:HistoryPeriod)=>n(year)+' هـ · الفصل '+['','الأول','الثاني','الثالث'][term];
const dateLabel=new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{dateStyle:'medium',timeZone:'Asia/Riyadh'});

export default function AcademicHistory() {
  const {loading,userId,profile,error,reload,identity}=useSchoolIdentity();
  if (!loading && !error && (!userId || profile?.brand!=='qadisiyah')) return <Navigate replace to={userId ? '/school-life' : identity.home} />;
  return <div dir="rtl" className="min-h-screen bg-background text-foreground">
    <Seo title={'السجل الدراسي | '+identity.name} description="أرشيف القادسية للمواد والتقييمات والحضور." path="/school-life/history" noindex />
    <Header user={profile && {name:profile.name,role:profile.role}} />
    <main id="school-main" tabIndex={-1} className="school-life-main mx-auto max-w-6xl px-4 pt-5 sm:px-8">
      <h1 className="mb-3 flex items-center gap-3 text-2xl font-bold sm:text-4xl">
        <span className="grid size-11 place-items-center rounded-2xl bg-secondary text-primary"><Archive aria-hidden="true" /></span>
        السجل الدراسي
      </h1>
      {loading ? <StatusMark status="running" label="جارٍ التحقق من الحساب…" /> :
        error || !userId || !profile ? <div role="alert">تعذّر التحقق من الحساب. <Button onClick={reload}>إعادة المحاولة</Button></div> :
        <>
          <SchoolServicesNav role={profile.role} brand={profile.brand} />
          <ArchiveBoard key={userId+profile.schoolId+profile.role} userId={userId} role={profile.role} />
        </>}
    </main>
  </div>;
}

function ArchiveBoard({userId,role}:{userId:string;role:SchoolRole}) {
  const [period,setPeriod]=useState('');
  const [search,setSearch]=useState('');
  const [draft,setDraft]=useState('');
  const [offset,setOffset]=useState(0);
  const [result,setResult]=useState('');
  const [year,term]=period.split('-').map(Number);
  const query=useQuery({
    queryKey:['academic-history',userId,role,period,search,offset],
    queryFn:()=>schoolRpc('school_qadisiyah_history',{p_year:year||null,p_term:term||null,p_search:search,p_offset:offset}),
    retry:false,gcTime:0,
  });
  return <div className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold">أرشيف القادسية لايف</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">سجلات سابقة لا تؤثر في الدرجات والحضور الحاليين.</p>
      </div>
      {role==='principal' && <HistoryImport userId={userId} onSuccess={(year,term,added)=>{
        setDraft(''); setSearch(''); setOffset(0); setPeriod(year+'-'+term);
        setResult(added ? 'عدد سجلات المواد المضافة '+n(added) : 'هذه السجلات محفوظة مسبقًا.');
        void query.refetch();
      }} />}
    </div>
    {result && <div role="status"><StatusMark status="done" label={result} strike={false} /></div>}
    <div className="flex min-w-0 flex-wrap gap-2">
      <select aria-label="فترة الأرشيف" className={controlClass+' sm:w-auto'} value={period}
        onChange={e=>{setOffset(0); setPeriod(e.target.value); setResult('');}}>
        <option value="">كل الفترات</option>
        {query.data?.periods.map(p=><option key={p.year+'-'+p.term} value={p.year+'-'+p.term}>{periodLabel(p)}</option>)}
      </select>
      <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={e=>{
        e.preventDefault();
        setOffset(0); setResult('');
        setSearch(draft.trim());
      }}>
        <Input value={draft} name="search" type="search" maxLength={120} aria-label="بحث في الأرشيف" className="h-11 min-w-0 rounded-full bg-card"
          placeholder={role==='student'?'المادة أو المعلم':'الطالب أو المادة أو الفصل'} onChange={e=>{setDraft(e.target.value); if (!e.target.value) {setSearch('');setOffset(0);}}} />
        <Button size="icon" className="size-11 shrink-0 rounded-full" aria-label="تنفيذ البحث"><Search aria-hidden="true" className="size-5" /></Button>
      </form>
    </div>
    {query.isPending ? <StatusMark status="running" label="جارٍ تحميل السجل…" /> :
      query.error ? <div role="alert" className="grid justify-items-start gap-2">{query.error.message}<Button onClick={()=>void query.refetch()}>إعادة المحاولة</Button></div> :
        !query.data.total ? <div role="status" className="rounded-3xl border border-dashed p-8 text-center">
          <BookOpen className="mx-auto mb-3 size-9 text-primary" aria-hidden="true" />
          {search ? 'لا توجد نتائج لهذا البحث.' : 'لا توجد سجلات مؤرشفة في هذه الفترة.'}
        </div> : <>
          <div className="flex items-center justify-between gap-2">
            <span role="status" className="text-sm font-semibold">سجلات المواد · {n(query.data.total)}</span>
            {query.data.total>20 && <div className="flex items-center gap-2">
              <Button size="icon" aria-label="السابق" disabled={!offset} onClick={()=>setOffset(offset-20)}><ChevronRight /></Button>
              {n(offset/20+1)} من {n(Math.ceil(query.data.total/20))}
              <Button size="icon" aria-label="التالي" disabled={offset+20>=query.data.total} onClick={()=>setOffset(offset+20)}><ChevronLeft /></Button>
            </div>}
          </div>
          <ul className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
            {query.data.rows.map(row=><li key={row.id} className="min-w-0"><SubjectRecord row={row} role={role} /></li>)}
          </ul>
        </>}
  </div>;
}

function SubjectRecord({row,role}:{row:HistoryRecord;role:SchoolRole}) {
  const evaluations=Object.entries(row.evaluations);
  const attendance=Object.entries(row.attendance).sort(([a],[b])=>b.localeCompare(a));
  const scored=Boolean(evaluations.length || row.annual);
  return <article className="q-arrive grid min-w-0 scroll-mt-20 gap-4 rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"><BookOpen aria-hidden="true" /></span>
      <div className="min-w-0">
        <span className="text-sm text-muted-foreground">{periodLabel(row)}</span>
        <h3 className="break-words text-lg font-bold">{row.subject}{role!=='student' && ' · '+row.student}</h3>
        <p className="break-words text-sm text-muted-foreground">{row.grade} / {row.section}{role!=='teacher' && ' · '+row.teacher}</p>
      </div>
    </div>
    <dl className="grid grid-cols-2 gap-2">
      <div className="rounded-2xl bg-secondary p-3 text-secondary-foreground">
        <dt className="text-sm">نقاط القادسية</dt><dd className="mt-1 break-words text-xl font-bold">{scored ? <bdi dir="ltr">{signed(historyPoints(row))}</bdi> : '—'}</dd>
      </div>
      <div className="rounded-2xl bg-muted p-3">
        <dt className="text-sm">الاختبار</dt><dd className="mt-1 text-xl font-bold">{row.annual ? n(row.annual.exam)+' من ٢٠' : '—'}</dd>
      </div>
    </dl>
    {Boolean(row.annual?.medals.length) && <ul className="flex flex-wrap gap-2">
      {row.annual.medals.map(m=><li key={m} className="flex min-w-0 items-center gap-1 rounded-xl bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
        <Medal aria-hidden="true" className="size-4 shrink-0" /><span className="break-all">{historyLabel(m)}</span>
      </li>)}
    </ul>}
    <details className="border-t pt-3" onToggle={e=>{
      const item=e.currentTarget;
      if (item.open && item.getBoundingClientRect().bottom>window.innerHeight-100) {
        item.closest('article')?.scrollIntoView({
          block:'start', behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant':'smooth',
        });
      }
    }}>
      <summary className="min-h-11 cursor-pointer text-sm font-bold leading-7 text-primary">بنود التقييم ({n(evaluations.length)}) وحضور المادة ({n(attendance.length)})</summary>
      <div className="mt-3 grid min-w-0 gap-3 text-sm">
        {scored && <p className="leading-6 text-muted-foreground">تجمع النقاط التقييمات والاختبار و٣٫٥ نقاط لكل وسام.</p>}
        {!!evaluations.length && <ul aria-label="التقييمات" className="divide-y">
          {evaluations.map(([key,value])=><li key={key} className="flex flex-wrap justify-between gap-2 py-2">
            <span className="break-all">{historyLabel(key)}</span>
            <span dir="ltr" className="inline-flex flex-wrap gap-1 tabular-nums">
              <bdi dir="ltr">{n(value.count)}</bdi> × <bdi dir="ltr">{signed(value.degree)}</bdi> =
              <bdi dir="ltr">{signed(Math.round(value.count*value.degree*1000000)/1000000)}</bdi>
            </span>
          </li>)}
        </ul>}
        {!!attendance.length && <ul aria-label="حضور المادة" className="divide-y rounded-xl bg-muted px-3">
          {attendance.map(([day,status])=><li key={day} className="flex flex-wrap justify-between gap-1 py-2">
            <time dateTime={day}>{dateLabel.format(new Date(day))}</time><strong className="text-primary">{statuses[status]}</strong>
          </li>)}
        </ul>}
        <p className="text-muted-foreground">تاريخ التصدير · {dateLabel.format(new Date(row.exportedAt))}</p>
      </div>
    </details>
  </article>;
}
