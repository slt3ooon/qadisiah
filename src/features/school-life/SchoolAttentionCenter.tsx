import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  BellRing, ChevronLeft, CircleCheck, ClipboardCheck, FileHeart, HeartHandshake, Mail,
  Megaphone, MessagesSquare, RefreshCw, Search, type LucideIcon,
} from 'lucide-react';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { AbsenceExcusesManager } from '@/components/AbsenceExcusesManager';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import StatusMark from '@/components/ui/StatusMark';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { formatSchoolDay, schoolRpc, type AbsenceRun, type FollowStep } from './api';

const stages: { key: FollowStep; title: string; owner: string }[] = [
  { key: 'parent', title: 'التواصل مع ولي الأمر', owner: 'الوكيل' },
  { key: 'counselor', title: 'متابعة الموجّه الطلابي', owner: 'الموجّه الطلابي' },
  { key: 'principal', title: 'قرار المدير', owner: 'المدير' },
];
const required = (run: AbsenceRun) => stages.slice(0, run.days);
const completed = (run: AbsenceRun) => required(run).every(step => run.done[step.key]);
const count = (n: number) => n.toLocaleString('ar-SA');
const stamp = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Riyadh' });
const filters = { pending: 'بانتظار المتابعة', mine: 'مسؤوليتي', done: 'مكتملة', all: 'الكل' } as const;

export default function SchoolAttentionCenter() {
  const { loading, userId, profile, error, reload, identity } = useSchoolIdentity();
  if (!loading && (!userId || profile?.role === 'student')) return <Navigate replace to={userId ? '/school-life' : identity.home} />;
  return <div dir="rtl" className="min-h-screen bg-background text-foreground">
    <Seo title={'مركز المتابعة | ' + identity.name} description="متابعة الغياب والرعاية والتواصل المدرسي." path="/school-life/alerts" noindex />
    <Header user={profile && { name: profile.name, role: profile.role }} />
    <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-6 sm:px-8">
      <h1 className="mb-3 flex items-center gap-3 text-3xl font-bold sm:text-4xl">
        <span className="grid size-11 place-items-center rounded-2xl bg-secondary text-primary"><BellRing aria-hidden="true" /></span>
        مركز المتابعة
      </h1>
      {loading ? <StatusMark status="running" label="جارٍ التحقق من حساب المدرسة…" />
        : !profile || !userId || error ? <div role="alert">تعذّر التحقق من الحساب. <Button onClick={reload}>إعادة المحاولة</Button></div>
        : <>
          <SchoolServicesNav role={profile.role} brand={profile.brand}/>
          <AttentionBoard key={userId + profile.schoolId} userId={userId} schoolId={profile.schoolId} />
        </>}
    </main>
  </div>;
}

function AttentionBoard({ userId, schoolId }: { userId: string; schoolId: string }) {
  const client = useQueryClient();
  const [params] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<keyof typeof filters>('pending');
  const [selection, setSelection] = useState<{ run: AbsenceRun; stage: typeof stages[number] } | null>(null);
  const [feedback, setFeedback] = useState('');
  const key = ['school-attention', userId, schoolId];
  const query = useQuery({
    queryKey: key, queryFn: () => schoolRpc('school_attention_center', {}), retry: false,
    gcTime: 0, refetchInterval: selection ? false : 60_000,
  });
  const record = useMutation({
    mutationFn: ({ run, stage }: NonNullable<typeof selection>) =>
      schoolRpc('school_attention_center', { p_first: run.first, p_last: run.last, p_step: stage.key }),
    onMutate: async () => { await client.cancelQueries({ queryKey: key }); },
    onSuccess: (summary, { stage }) => {
      client.setQueryData(key, summary);
      setSelection(null);
      setFeedback('سُجّلت خطوة «' + stage.title + '».');
    },
    onError: () => { setSelection(null); void query.refetch(); },
  });
  if (query.isPending) return <StatusMark status="running" label="جارٍ تحميل المتابعات…" />;
  if (query.error || !query.data) return <section role="alert" className="grid justify-items-start gap-3 rounded-2xl border bg-card p-5">
    <p>{query.error?.message ?? 'تعذّر تحميل المتابعات.'}</p>
    <Button onClick={() => void query.refetch()}>إعادة المحاولة</Button>
  </section>;

  const data = query.data;
  const excuses = params.get('view') === 'excuses' && data.pendingExcuses !== null;
  const links: { title: string; value: number | null; to: string; icon: LucideIcon; tint: string }[] = [
    { title: 'أعذار للمراجعة', value: data.pendingExcuses, to: '?view=excuses', icon: FileHeart, tint: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
    { title: 'طلبات الرعاية', value: data.care, to: '/school-life/care?view=active', icon: HeartHandshake, tint: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
    { title: 'بريد أولياء الأمور', value: data.parentMail, to: '/school-life/community?view=inbox', icon: Mail, tint: 'bg-sky-500/10 text-sky-800 dark:text-sky-300' },
    { title: 'تعاميم لتأكيدها', value: data.circulars, to: '/school-life/community', icon: Megaphone, tint: 'bg-violet-500/10 text-violet-800 dark:text-violet-300' },
    { title: 'محادثات جديدة', value: data.chats, to: '/chat', icon: MessagesSquare, tint: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' },
  ];
  const visibleLinks = links.filter(item => item.value !== null);
  const matches = data.runs.filter(run => {
    if (filter === 'mine' && !required(run).some(stage => !run.done[stage.key] && data.allowed.includes(stage.key))) return false;
    if (filter === 'done' && !completed(run) || filter === 'pending' && completed(run)) return false;
    return [run.name,run.grade,run.section].join(' ').includes(search.trim());
  });
  const pending = data.runs.filter(run => !completed(run)).length;
  if (excuses) return <div className="q-arrive grid min-w-0 grid-cols-1 gap-3">
    <Link to="/school-life/alerts" className="w-fit font-semibold text-primary underline">العودة إلى ملخص المتابعة</Link>
    <AbsenceExcusesManager schoolId={schoolId} onExcuseProcessed={() => void query.refetch()} />
  </div>;

  return <div className="grid min-w-0 grid-cols-1 gap-5">
    <section aria-labelledby="attention-summary" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 id="attention-summary" className="text-xl font-bold">تنبيهات المدرسة</h2>
          <p className="text-sm text-muted-foreground">{formatSchoolDay(data.today)}</p></div>
        <Button variant="outline" className="rounded-full" disabled={query.isFetching || record.isPending}
          onClick={() => void query.refetch()}><RefreshCw className={cn('size-4', query.isFetching && 'animate-spin')} aria-hidden="true"/>تحديث</Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] sm:gap-3">
        {visibleLinks.map(({ title, value, icon: Icon, to, tint }, index) =>
          <Link key={to} to={to}
            className={cn('q-arrive grid min-w-0 gap-1 rounded-2xl border bg-card px-3 py-2 shadow-sm hover:border-primary/60 sm:p-4',
              index === visibleLinks.length-1 && index%2===0 && 'col-span-2 flex items-center gap-2 [&>span:first-child]:gap-2 [&>span:last-child]:flex-1 sm:col-span-1 sm:grid')}
            style={{ animationDelay: index * 45 + 'ms' }}>
            <span className="flex items-center justify-between">
              <span className={cn('grid size-8 place-items-center rounded-xl',tint)}><Icon className="size-5" aria-hidden="true"/></span>
              <span key={value} className="q-pop text-2xl font-bold tabular-nums">{count(value ?? 0)}</span>
            </span>
            <span className="flex items-center justify-between gap-1 text-sm font-semibold">{title}<ChevronLeft className="size-4 shrink-0 text-primary" aria-hidden="true"/></span>
          </Link>)}
      </div>
    </section>
    {data.allowed.length > 0 && <section aria-labelledby="follow-heading" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="follow-heading" className="text-2xl font-bold">متابعة الغياب</h2>
        <span className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold">{count(pending)} بانتظار المتابعة</span>
      </div>
      <p className="text-sm text-muted-foreground">غياب اليوم وآخر ثلاثة أيام دراسية، باستثناء الجمعة والسبت.</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-0 flex-1 basis-52 sm:max-w-xs">
          <Search aria-hidden="true" className="absolute start-3 top-3 size-5 text-muted-foreground" />
          <Input type="search" placeholder="بحث بالطالب أو الفصل" aria-label="بحث بالطالب أو الفصل" className="min-h-11 rounded-2xl bg-card ps-10"
            value={search} onChange={e=>setSearch(e.target.value)} />
        </div>
        <div role="group" aria-label="تصفية المتابعات" className="flex flex-wrap gap-1">
          {(Object.keys(filters) as (keyof typeof filters)[]).map(f=><Button key={f} className="rounded-full px-2 text-xs min-[370px]:px-3 min-[370px]:text-sm"
            variant={filter===f?'default':'outline'} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{filters[f]}</Button>)}
        </div>
      </div>
      {feedback && <StatusMark status="done" label={feedback} strike={false} />}
      {record.error && <p role="alert" className="text-destructive">{record.error.message}</p>}
      {!matches.length ? <p role="status" className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground">
        {search.trim() ? 'لا توجد نتائج لهذا البحث.' : 'لا توجد حالات في هذه القائمة.'}
      </p> : <ul key={filter} className="q-arrive grid min-w-0 gap-3 md:grid-cols-[repeat(auto-fit,minmax(330px,1fr))]">
        {matches.map(run=><li key={run.first} className="grid min-w-0 content-start gap-3 rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="text-lg font-bold">{run.name}</h3>
              <p className="text-sm text-muted-foreground">{run.grade} · فصل {run.section}</p></div>
            <span className={cn('rounded-full bg-secondary px-3 py-1 text-sm font-semibold',run.days>=3 && !completed(run) && 'bg-rose-500/10 text-rose-800 dark:text-rose-300')}>
              {run.days===1?'يوم واحد':run.days===2?'يومان متتاليان':count(run.days)+(run.days>10?' يومًا':' أيام متتالية')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-muted/70 px-3 py-2 text-sm">
            <bdi dir="ltr">{run.since}{run.days > 1 && ' – ' + run.latest}</bdi>
            <span>بعذر {count(run.excused)} · بدون عذر {count(run.days-run.excused)}</span>
          </div>
          <ol className={cn("divide-y",matches.length === 1 && "lg:flex lg:flex-wrap lg:justify-between lg:gap-4 lg:!divide-transparent")}>
            {required(run).map(stage=>{
              const log = run.done[stage.key];
              const Icon = log ? CircleCheck : ClipboardCheck;
              return <li key={stage.key} className={cn("flex flex-wrap items-center justify-between gap-2 py-3 last:pb-0",matches.length === 1 && "lg:flex-1 lg:rounded-2xl lg:ring-1 lg:ring-border lg:p-3 lg:last:pb-3")}>
                <div className="flex items-start gap-2">
                  <Icon aria-hidden="true" className={cn('mt-1 size-5 shrink-0 text-muted-foreground',log && 'q-pop text-emerald-700 dark:text-emerald-300')}/>
                  <div><p className="text-sm font-semibold">{stage.title}</p>
                    <p className="text-sm text-muted-foreground">{log ? 'أنجزها ' + log.name + ' · ' + stamp.format(new Date(log.at)) : stage.owner}</p>
                  </div>
                </div>
                {!log && data.allowed.includes(stage.key) &&
                  <Button variant="secondary" aria-label={'توثيق ' + stage.title + ' للطالب ' + run.name}
                    onClick={()=>{ record.reset(); setFeedback(''); setSelection({ run, stage }); }}>توثيق</Button>}
              </li>;
            })}
          </ol>
        </li>)}
      </ul>}
    </section>}
    <AlertDialog open={!!selection} onOpenChange={open=>{ if (!open && !record.isPending) setSelection(null); }}>
      <AlertDialogContent dir="rtl" className="w-[calc(100%-2rem)] rounded-3xl text-start">
        <AlertDialogTitle>توثيق {selection?.stage.title}</AlertDialogTitle>
        <AlertDialogDescription>
          تأكّد من إتمام الإجراء للطالب {selection?.run.name} قبل التوثيق. يُحفظ اسمك ووقت التنفيذ، ولا تُرسل رسالة تلقائية.
        </AlertDialogDescription>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel disabled={record.isPending}>إلغاء</AlertDialogCancel>
          <Button disabled={!selection || record.isPending} onClick={()=>selection && record.mutate(selection)}>
            {record.isPending ? <StatusMark status="running" label="جارٍ التوثيق…" /> : 'تأكيد التوثيق'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
