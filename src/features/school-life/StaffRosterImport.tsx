import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, FileUp, Link2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import StatusMark from '@/components/ui/StatusMark';
import { getPositionLabel } from '@/lib/schoolConfig';
import { schoolRpc, type StaffDirectoryItem, type StaffMapping } from './api';
import { QadisiyahStaffAccountManager } from './QadisiyahAccounts';
import { hasCourse, readQadisiyahStaff, type StaffSource } from './qadisiyah-roster';
import { controlClass } from './ScheduleEditor';

const n = (value: number) => value.toLocaleString('ar-SA');
type Package = ReturnType<typeof readQadisiyahStaff>;

export function StaffRosterImport({ userId, refresh }: { userId: string; refresh: () => void }) {
  return <Dialog>
    <DialogTrigger asChild>
      <Button variant="outline" className="min-h-12 w-full justify-start rounded-2xl">
        <Link2 className="size-5" aria-hidden="true" />مطابقة موظفي القادسية
      </Button>
    </DialogTrigger>
    <DialogContent dir="rtl" className="max-h-[92dvh] w-[95%] max-w-3xl gap-3 overflow-y-auto rounded-3xl p-4 sm:rounded-3xl sm:p-6">
      <DialogTitle className="pr-8 text-lg">مطابقة موظفي القادسية</DialogTitle>
      <DialogDescription className="leading-6">
        اختر حزمة الترحيل من القادسية لايف. تبدأ المعاينة على جهازك، ويقتصر الحفظ على الموظفين الذين تختارهم.
      </DialogDescription>
      <StaffFile userId={userId} refresh={refresh} />
    </DialogContent>
  </Dialog>;
}

function StaffFile({ userId, refresh }: { userId: string; refresh: () => void }) {
  const [pack, setPack] = useState<Package>();
  const preview = useMutation({
    gcTime:0,
    mutationFn: async (file: File) => readQadisiyahStaff(await file.text()),
    onSuccess: setPack,
  });
  if (pack) return <StaffMatches pack={pack} userId={userId} refresh={refresh} clear={()=>{setPack(undefined); preview.reset();}} />;
  return <div className="grid min-w-0 gap-3">
    <label className="grid min-w-0 gap-3 rounded-2xl border border-dashed bg-muted/40 p-4 text-sm font-bold">
      <FileUp aria-hidden="true" className="size-7 text-primary" />حزمة الموظفين والفصول
      <Input type="file" accept=".json,application/json" disabled={preview.isPending} onChange={e=>{
        const file=e.target.files?.[0];
        e.target.value='';
        if (file) preview.mutate(file);
      }} />
    </label>
    {preview.isPending && <StatusMark status="running" label="جارٍ فحص الحسابات…" />}
    {preview.error && <p role="alert" className="text-sm text-destructive">{preview.error.message}</p>}
  </div>;
}

function StaffMatches({ pack, userId, refresh, clear }: {
  pack: Package; userId: string; refresh: () => void; clear: () => void;
}) {
  const cache=useQueryClient();
  const [search, setSearch]=useState('');
  const [picks, setPicks]=useState<Map<string,StaffDirectoryItem>>(new Map());
  const [confirming, setConfirming]=useState(false);
  const directory=useQuery({
    queryKey:['qadisiyah-staff-directory',userId], gcTime:0, retry:false, refetchOnWindowFocus:false,
    queryFn:()=>schoolRpc('school_qadisiyah_staff_directory',{}),
  });
  const reload=async()=>{
    await directory.refetch();
    void cache.invalidateQueries({queryKey:['school-learning',userId]});
    void cache.invalidateQueries({queryKey:['school-staff-portfolio',userId]});
    refresh();
  };
  const save=useMutation({
    gcTime:0,
    mutationFn:(rows:StaffMapping[])=>schoolRpc('school_qadisiyah_import_staff',{p_rows:rows}),
    onSuccess:async()=>{
      setPicks(new Map());
      setConfirming(false);
      await reload();
    },
  });
  const staff=directory.data ?? [];
  const selected=pack.staff.flatMap(source=>{
    const target=picks.get(source.handle);
    return target ? [{source,target}] : [];
  });
  const choose=(handle:string, target?:StaffDirectoryItem)=>{
    save.reset();
    const next=new Map(picks);
    if (target) next.set(handle,target); else next.delete(handle);
    setPicks(next);
  };
  const visible=pack.staff.filter(s=>[s.handle,s.name,s.subject].some(label=>label.toLowerCase().includes(search.trim().toLowerCase())));
  if (directory.isPending) return <StatusMark status="running" label="جارٍ تحميل دليل الموظفين…" />;
  if (directory.error) return <div role="alert"><p>{directory.error.message}</p><Button onClick={()=>void reload()}>إعادة المحاولة</Button></div>;
  const assignments=selected.reduce((sum,{source,target})=>sum+source.courses.filter(c=>!hasCourse(target,c)).length,0);
  return <div className="q-arrive grid min-w-0 gap-3">
    <div className="rounded-2xl bg-secondary px-4 py-3 text-sm leading-7 text-secondary-foreground">
      <strong className="block">{confirming ? 'مراجعة الربط والإسناد' : 'موظفو الحزمة'}</strong>
      {confirming
        ? <>عدد الموظفين {n(selected.length)} · إسنادات جديدة {n(assignments)}. تُضاف الفصول والمواد إلى الإسنادات السابقة مع بقاء المسمى الوظيفي.</>
        : <>
          <div className="flex flex-wrap gap-x-4">
            <span>عدد الموظفين {n(pack.staff.length)}</span><span>الإسنادات {n(pack.courses)}</span>
          </div>
          <p className="text-xs leading-6">استُبعدت حسابات التجربة ({n(pack.demos)}) ومدير المدرسة ({n(pack.directors)})</p>
        </>}
    </div>
    {!confirming && <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 flex-1">
        <Search aria-hidden="true" className="absolute right-3 top-3 size-5 text-muted-foreground" />
        <Input type="search" className="h-11 rounded-full pr-10" aria-label="بحث في موظفي الحزمة" placeholder="الاسم أو المعرّف أو المادة" value={search} onChange={e=>setSearch(e.target.value)} />
      </label>
      <Button variant="ghost" onClick={clear} disabled={save.isPending}>تغيير الملف</Button>
    </div>}
    {save.isSuccess && <div role="status"><StatusMark status="done" label={'تم تحديث سجلات الموظفين · '+n(save.data)} strike={false} /></div>}
    {confirming ? <ul className="grid min-w-0 gap-2">
      {selected.map(({source,target})=><li key={source.handle} className="rounded-2xl border bg-card p-4">
        <strong className="break-words">{source.name} · <bdi>{source.handle}</bdi></strong>
        <p className="mt-1 text-sm">الحساب المختار · {target.name} · {getPositionLabel(target.position)}</p>
        {source.name!==target.name && <p className="my-1 text-sm font-bold text-destructive">الاسمان مختلفان. تأكد من هوية الموظف قبل الاعتماد.</p>}
        <Courses source={source} target={target} />
      </li>)}
    </ul> : <ul className="grid min-w-0 gap-3">
      {visible.map(source=>{
        const linked=staff.find(t=>t.handle===source.handle);
        const target=linked ?? picks.get(source.handle);
        const available=staff.filter(t=>!t.handle && !selected.some(p=>p.source!==source && p.target.id===t.id));
        const complete=linked && source.courses.every(c=>hasCourse(linked,c));
        return <li key={source.handle} className="q-arrive grid min-w-0 gap-3 rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="break-words">{source.name}</strong>
            <bdi className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">{source.handle}</bdi>
          </div>
          <p className="text-sm text-muted-foreground">{source.role==='admin' ? 'إداري' : 'معلم'}{source.subject && ' · '+source.subject}</p>
          <Courses source={source} target={target} />
          {linked ? <>
            <span className="flex items-center gap-2 text-sm font-bold text-primary"><Check aria-hidden="true" className="size-4" />مرتبط بحساب {linked.name}</span>
            {!complete && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={picks.has(source.handle)}
              onChange={e=>choose(source.handle,e.target.checked ? linked : undefined)} />إضافة الإسنادات الناقصة</label>}
          </> : <>
            <label className="grid min-w-0 gap-1 text-sm font-semibold">الحساب المعتمد
              <select className={controlClass+' min-w-0'} aria-label={'مطابقة '+source.name} value={target?.id ?? ''}
                onChange={e=>choose(source.handle,available.find(t=>t.id===e.target.value))}>
                <option value="">تخطّي هذا الموظف</option>
                {available.map(t=><option key={t.id} value={t.id}>
                  {t.name} · {getPositionLabel(t.position)}{staff.some(other=>other.id!==t.id && other.name===t.name) && ' · '+t.id.slice(-6)}
                </option>)}
              </select>
            </label>
            {!target && <QadisiyahStaffAccountManager source={source} onCreated={()=>void reload()} />}
          </>}
        </li>;
      })}
      {!visible.length && <li role="status">لا توجد نتائج مطابقة.</li>}
    </ul>}
    {save.error && <div role="alert" className="text-sm">
      <p className="text-destructive">{save.error.message}</p>
      <Button variant="ghost" onClick={()=>{setPicks(new Map()); setConfirming(false); save.reset(); void reload();}}>تحديث القائمة وإعادة المطابقة</Button>
    </div>}
    <div className="sticky -bottom-4 flex flex-wrap items-center gap-2 border-t bg-background py-3 sm:-bottom-6">
      {confirming ? <>
        <Button disabled={save.isPending} onClick={()=>save.mutate(selected.map(({source,target})=>({
          teacher_id:target.id, handle:source.handle, revision:target.revision, courses:source.courses,
        })))}>
          {save.isPending ? <StatusMark status="running" label="جارٍ الحفظ…" /> : 'اعتماد الربط والإسناد'}
        </Button>
        <Button variant="outline" disabled={save.isPending} onClick={()=>setConfirming(false)}>تعديل</Button>
      </> : <Button disabled={!selected.length || save.isPending || directory.isFetching} onClick={()=>setConfirming(true)}>مراجعة المحدد ({n(selected.length)})</Button>}
    </div>
  </div>;
}

function Courses({source,target}:{source:StaffSource;target?:StaffDirectoryItem}) {
  if (!source.courses.length) return <span className="text-sm text-muted-foreground">ربط الحساب فقط، دون إسناد فصول</span>;
  return <ul className="grid gap-1 text-sm sm:grid-cols-2">
    {source.courses.map(course=><li key={JSON.stringify(course)} className="flex items-center gap-2 rounded-xl bg-muted/60 p-2">
      <BookOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 break-words">{course.grade} / {course.section} · {course.subject}
        {target && <strong className="text-primary">{hasCourse(target,course) ? ' · مسند' : ' · جديد'}</strong>}
      </span>
    </li>)}
  </ul>;
}
