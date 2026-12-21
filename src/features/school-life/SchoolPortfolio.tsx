import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Archive, ArrowRight, ChevronLeft, FilePlus2, FolderOpen, LockKeyhole, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import StatusMark from '@/components/ui/StatusMark';
import { supabase } from '@/integrations/supabase/client';
import { schoolRpc, type PortfolioData, type PortfolioEntry, type StaffRating } from './api';
import { controlClass } from './ScheduleEditor';
import { coverage, criteria } from './portfolio';
import { PortfolioReviewForm } from './PortfolioReviewForm';
import { PortfolioPrint } from './PortfolioPrint';

const files = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const evidenceBucket = 'school-staff-evidence';
const dayLabel = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' });
const number = (n: number) => n.toLocaleString('ar-SA');
const panel = 'min-w-0 rounded-3xl border bg-card p-4 shadow-sm sm:p-5';

export function Portfolio({ userId, principal, digital }: { userId: string; principal: boolean; digital: boolean }) {
  const [selected, select] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [past, setPast] = useState<number>();
  const query = useQuery({
    queryKey: ['school-staff-portfolio', userId],
    queryFn: () => schoolRpc('school_staff_portfolio', {}),
    gcTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  const refresh = () => { void query.refetch(); };
  if (query.isPending) return <StatusMark status="running" label="جارٍ تحميل ملف الإنجاز…" />;
  if (query.error) return <div role="alert"><p>{query.error.message}</p><Button onClick={refresh}>إعادة المحاولة</Button></div>;
  const data = query.data;
  if (!data.archives) return <LegacyPortfolio data={data} principal={principal} userId={userId} refresh={refresh} digital={digital} />;
  const teacher = data.ratings.find(t => t.id === selected);
  if (principal && !teacher) {
    const current = new Map<string, PortfolioEntry[]>();
    const active = new Map(data.ratings.map(t => [t.id,t.cycle]));
    for (const entry of data.entries) {
      if (entry.cycle !== active.get(entry.teacherId)) continue;
      const list = current.get(entry.teacherId) ?? [];
      list.push(entry);
      current.set(entry.teacherId, list);
    }
    const rows = data.ratings.map(t => ({ ...t, items: current.get(t.id) ?? [] }))
      .filter(t => t.name.includes(search.trim()) && (filter === 'all' || Boolean(t.items.length) === (filter === 'shared')));
    return <section className="grid gap-4 q-arrive">
      <div>
        <h2 className="text-xl font-bold">ملفات المعلمين</h2>
        <p className="mt-1 text-sm text-muted-foreground">المعلمون الذين شاركوا شواهد هذا العام · {number(current.size)} من {number(data.ratings.length)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-0 grow">
          <Search aria-hidden="true" className="absolute right-4 top-3 size-5 text-muted-foreground" />
          <Input className="h-11 rounded-full bg-card pr-11" type="search" aria-label="بحث باسم المعلم" placeholder="بحث باسم المعلم" value={search} onChange={e=>setSearch(e.target.value)} />
        </label>
        <select className={controlClass + ' sm:w-auto'} aria-label="حالة المشاركة" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">جميع المعلمين</option><option value="shared">شارك شواهد</option><option value="empty">لم يشارك بعد</option>
        </select>
      </div>
      {!rows.length && <p role="status">لا توجد ملفات مطابقة.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(row => <li key={row.id} className="min-w-0">
          <button type="button" className={panel + ' q-arrive grid w-full gap-4 text-start transition-colors hover:border-primary'} onClick={()=>select(row.id)}>
            <span className="flex items-center gap-3 font-bold">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-secondary text-primary"><FolderOpen aria-hidden="true" /></span>
              <span className="min-w-0 grow break-words">{row.name}</span>
              <ChevronLeft aria-hidden="true" className="size-5 shrink-0" />
            </span>
            <Progress entries={row.items} />
          </button>
        </li>)}
      </ul>
    </section>;
  }
  const archives = data.archives.filter(a => !teacher || a.teacherId === teacher.id);
  const archive = archives.find(a=>a.cycle === past);
  const cycle = archive?.cycle ?? teacher?.cycle ?? data.cycle!;
  const entries = data.entries.filter(e => e.cycle === cycle && (!teacher || e.teacherId === teacher.id));
  const review = data.reviews.find(r => r.teacherId === teacher?.id && r.cycle === cycle);
  return <div className="grid min-w-0 gap-4">
    {teacher && <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={()=>{select(''); setPast(undefined);}}><ArrowRight aria-hidden="true" className="size-4" />ملفات المعلمين</Button>
      <h2 className="break-words text-xl font-bold">{teacher.name}</h2>
    </div>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      {archives.length ? <select className={controlClass + ' sm:w-auto'} aria-label="عام الملف" value={archive?.cycle ?? ''} onChange={e=>setPast(Number(e.target.value))}>
        <option value="">العام الحالي</option>
        {archives.map(a=><option key={a.cycle} value={a.cycle}>{a.label} · للقراءة فقط</option>)}
      </select> : <h2 className="font-bold">العام الحالي</h2>}
      <PortfolioPrint entries={entries} year={archive?.label ?? 'العام الحالي'} />
    </div>
    {teacher && (!archive || review) && <a href="#portfolio-review" className="w-fit font-semibold text-primary underline underline-offset-4">الانتقال إلى تقييم المعايير</a>}
    <EvidenceList key={cycle} entries={entries} cycle={cycle} userId={userId} editable={!teacher && !archive} digital={digital} refresh={refresh} />
    {teacher && (!archive || review) && <div id="portfolio-review" className={panel + ' scroll-mt-24 print:hidden'}>
      <PortfolioReviewForm key={cycle + '-' + (review?.revision ?? 0)} teacher={teacher} cycle={cycle} review={review} archived={Boolean(archive)} refresh={refresh} />
      {!archive && <details className="mt-4 border-t pt-4">
        <summary className="cursor-pointer font-bold">التقدير العام المستقل عن تقييم المعايير</summary>
        <div className="mt-3"><RatingForm teacher={teacher} refresh={refresh} /></div>
      </details>}
    </div>}
    {!teacher && !archive && entries.length > 0 && <ArchiveForm cycle={cycle} entries={entries} refresh={refresh} />}
  </div>;
}

function Progress({entries}: {entries: PortfolioEntry[]}) {
  const result = coverage(entries);
  return <span className="grid gap-2">
    <span className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>{number(result.covered)} من ١١ معيارًا</span>
      <strong className="text-primary">{number(result.percent)}٪</strong>
    </span>
    <span className="flex gap-1" aria-hidden="true">
      {result.counts.map((n, i)=><span key={i} className={'h-2 grow rounded-full ' + (n ? 'q-score-bar bg-primary' : 'bg-muted')} />)}
    </span>
  </span>;
}

type ListProps = { entries: PortfolioEntry[]; cycle: number; userId: string; editable: boolean; digital: boolean; refresh: () => void };

function EvidenceList({ entries, cycle, userId, editable, digital, refresh }: ListProps) {
  const [criterion, setCriterion] = useState(0);
  const [visibility, setVisibility] = useState('all');
  const hasPrivate = entries.some(item=>!item.shared);
  const list = entries.filter(e => (!criterion || e.criteria.includes(criterion)) &&
    (!hasPrivate || visibility === 'all' || e.shared === (visibility === 'shared')));
  const counts = coverage(entries).counts;
  return <section className="q-arrive grid min-w-0 gap-4">
    <div className={panel + ' bg-gradient-to-bl from-primary/10 to-card'}>
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-primary text-primary-foreground"><FolderOpen aria-hidden="true" /></span>
        <div><h2 className="text-lg font-bold">تغطية المعايير</h2><span className="text-sm text-muted-foreground">عدد الشواهد {number(entries.length)}</span></div>
      </div>
      <Progress entries={entries} />
    </div>
    {editable && <details className={panel} open={digital || undefined}>
      <summary className="flex cursor-pointer items-center gap-2 font-bold text-primary"><FilePlus2 aria-hidden="true" className="size-5" />إضافة شاهد</summary>
      <EvidenceForm cycle={cycle} refresh={refresh} initialCriterion={digital ? 3 : 1} />
    </details>}
    {entries.length > 0 && <div className="grid min-w-0 gap-2 sm:flex">
      <select className={controlClass} aria-label="تصفية حسب المعيار" value={criterion} onChange={e=>setCriterion(Number(e.target.value))}>
        <option value={0}>جميع المعايير</option>
        {criteria.map((name,i)=><option key={name} value={i+1}>{name} ({number(counts[i])})</option>)}
      </select>
      {hasPrivate && <select className={controlClass + ' sm:w-auto'} aria-label="ظهور الشاهد" value={visibility} onChange={e=>setVisibility(e.target.value)}>
        <option value="all">كل الشواهد</option><option value="shared">المشاركة</option><option value="private">الخاصة</option>
      </select>}
    </div>}
    {!list.length && <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">لا توجد شواهد في هذه القائمة.</p>}
    <ul className="grid min-w-0 gap-3">
      {list.map(entry => <li key={entry.id + '-' + entry.revision} className={panel + ' q-arrive'}>
        <div className="flex flex-wrap gap-2">
          {entry.criteria.map(n => <span key={n} className="rounded-xl bg-secondary px-3 py-1 text-sm font-semibold text-primary">{criteria[n-1]}</span>)}
        </div>
        <h3 className="mt-3 break-words text-xl font-bold">{entry.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{entry.teacherName} · {dayLabel.format(new Date(entry.createdAt))} · {entry.shared ? 'مرسل للمراجعة' : 'خاص'}</p>
        <p className="my-3 whitespace-pre-wrap break-words text-sm leading-7">{entry.summary}</p>
        {entry.attachment && <EvidenceLink path={entry.attachment} />}
        {editable && <details className="mt-3 rounded-xl bg-muted p-3">
          <summary className="cursor-pointer font-semibold">إدارة الشاهد</summary>
          <EvidenceForm cycle={cycle} entry={entry} refresh={refresh} />
          <AttachmentForm entry={entry} userId={userId} refresh={refresh} />
        </details>}
      </li>)}
    </ul>
  </section>;
}

function ArchiveForm({cycle, entries, refresh}: Pick<ListProps,'cycle'|'entries'|'refresh'>) {
  const archive = useMutation({
    mutationFn: (label: string) => schoolRpc('school_portfolio_archive', {
      p_cycle: cycle, p_label: label, p_expected: Object.fromEntries(entries.map(e => [e.id,e.revision])),
    }),
    onSuccess: refresh,
  });
  return <details className={panel}>
    <summary className="cursor-pointer font-bold"><Archive aria-hidden="true" className="ml-2 inline size-5" />أرشفة العام</summary>
    <form className="mt-4 grid gap-3" onSubmit={event => {
      event.preventDefault();
      archive.mutate(String(new FormData(event.currentTarget).get('label')));
    }}>
      <p className="text-sm leading-7"><LockKeyhole aria-hidden="true" className="ml-1 inline size-4" />ستنتقل كل الشواهد ومرفقاتها إلى أرشيف للقراءة فقط. ستبقى الشواهد المشاركة متاحة للمدير، ويبدأ ملف جديد فارغ.</p>
      <label>اسم العام<Input name="label" required maxLength={40} /></label>
      <label className="flex items-center gap-2"><input required type="checkbox" />أوافق على إقفال العام نهائيًا</label>
      <Button disabled={archive.isPending}>أرشفة وبدء عام جديد</Button>
      {archive.error && <p role="alert">{archive.error.message}</p>}
    </form>
  </details>;
}

function EvidenceForm({ entry, refresh, cycle, initialCriterion = 1 }: { cycle?: number; entry?: PortfolioEntry; refresh: () => void; initialCriterion?: number }) {
  const [primary, setPrimary] = useState(entry?.criterion ?? initialCriterion);
  const save = useMutation({
    gcTime: 0,
    mutationFn: (fields: FormData) => cycle ? schoolRpc('school_portfolio_save', {
      p_id: entry?.id ?? null, p_cycle: cycle, p_revision: entry?.revision ?? 0,
      p_criteria: [primary, ...fields.getAll('other').map(Number).filter(n => n !== primary)],
      p_title: String(fields.get('title')), p_summary: String(fields.get('summary')),
      p_shared: fields.get('share') === 'on',
    }) : schoolRpc('school_staff_save_evidence', {
      p_id: entry?.id ?? null, p_criterion: Number(fields.get('criterion')),
      p_title: String(fields.get('title')), p_summary: String(fields.get('summary')),
      p_shared: fields.get('share') === 'on',
    }),
    onSuccess: refresh,
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    save.mutate(new FormData(form), { onSuccess: () => { if (!entry) { form.reset(); setPrimary(initialCriterion); } } });
  };

  return (
    <form className="mt-3 grid min-w-0 gap-3" onSubmit={submit}>
      <label className="grid min-w-0 gap-1 text-sm">المعيار
        <select name="criterion" className={controlClass} value={primary} onChange={e=>setPrimary(Number(e.target.value))}>
          {criteria.map((label, i) => <option value={i + 1} key={label}>{label}</option>)}
        </select>
      </label>
      {cycle && <details className="rounded-2xl bg-background p-3 text-sm">
        <summary className="cursor-pointer font-semibold">ربط بمعايير إضافية</summary>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {criteria.map((name, i)=>i+1 !== primary && <label key={name} className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="other" value={i+1} defaultChecked={entry?.criteria.includes(i+1)} />{name}
          </label>)}
        </div>
      </details>}
      <label className="grid min-w-0 gap-1 text-sm">العنوان<Input name="title" maxLength={150} defaultValue={entry?.title} required /></label>
      <label className="grid min-w-0 gap-1 text-sm">وصف الشاهد<Textarea name="summary" rows={3} maxLength={5000} defaultValue={entry?.summary} required /></label>
      <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="share" defaultChecked={entry?.shared} /> مشاركة مع مدير المدرسة للمراجعة</label>
      <Button className="w-fit" type="submit" disabled={save.isPending}>{save.isPending ? <StatusMark status="running" label="جارٍ الحفظ…" /> : 'حفظ الشاهد'}</Button>
      {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
      {save.isSuccess && <p role="status" className="text-sm"><StatusMark status="done" strike={false} label="حُفظ الشاهد. يمكنك إرفاق ملف من «إدارة الشاهد»." /></p>}
    </form>
  );
}

function AttachmentForm({ entry, userId, refresh }: { entry: PortfolioEntry; userId: string; refresh: () => void }) {
  const upload = useMutation({
    gcTime: 0,
    mutationFn: async (file: File) => {
      const extension = files[file.type as keyof typeof files];
      if (!extension || file.size > 10 * 1024 * 1024 || !file.size) throw new Error('اختر ملف PDF أو صورة لا يتجاوز حجمها ١٠ ميغابايت.');
      const path = userId + '/' + entry.id + '/evidence.' + extension;
      const { error } = await supabase.storage.from(evidenceBucket).upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw new Error('تعذّر رفع المرفق. حاول مرة أخرى.');
      await schoolRpc('school_staff_attach_evidence', { p_id: entry.id, p_attachment: path });
    },
    onSuccess: refresh,
  });

  return (
    <form className="mt-4 grid gap-2 border-t pt-3" onSubmit={(event) => {
      event.preventDefault();
      const file = new FormData(event.currentTarget).get('evidence');
      if (file instanceof File) upload.mutate(file);
    }}>
      <label className="grid min-w-0 gap-1 text-sm">
        ملف الشاهد
        <Input type="file" name="evidence" accept={Object.keys(files).join(',')} required />
      </label>
      <Button variant="outline" size="sm" type="submit" className="w-fit" disabled={upload.isPending}>رفع المرفق</Button>
      {upload.error && <p role="alert" className="text-sm text-destructive">{upload.error.message}</p>}
      {upload.isSuccess && <p role="status" className="text-sm">رُفع المرفق.</p>}
    </form>
  );
}

function EvidenceLink({ path }: { path: string }) {
  const fetchUrl = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const { data, error } = await supabase.storage.from(evidenceBucket).createSignedUrl(path, 120);
      if (error || !data?.signedUrl) throw new Error('تعذّر فتح الشاهد.');
      return data.signedUrl;
    },
  });
  return (
    <div className="grid justify-items-start gap-2">
      <Button type="button" size="sm" variant="outline" disabled={fetchUrl.isPending} onClick={() => fetchUrl.mutate()}>عرض رابط المرفق</Button>
      {fetchUrl.data && <a href={fetchUrl.data} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary underline">فتح المرفق في نافذة جديدة</a>}
      {fetchUrl.error && <p role="alert" className="text-sm text-destructive">{fetchUrl.error.message}</p>}
    </div>
  );
}

function RatingForm({ teacher, refresh }: { teacher: StaffRating; refresh: () => void }) {
  const rate = useMutation({
    gcTime: 0,
    mutationFn: (score: number) => schoolRpc('school_staff_rate', { p_teacher: teacher.id, p_rating: score }),
    onSuccess: refresh,
  });
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
      event.preventDefault();
      rate.mutate(Number(new FormData(event.currentTarget).get('rating')));
    }}>
      <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
        {teacher.name}
        <select name="rating" className={controlClass + ' w-auto'} defaultValue={teacher.rating ?? ''} required>
          <option value="" disabled>اختر تقديرًا</option>
          {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level.toLocaleString('ar-SA')} من ٥</option>)}
        </select>
      </label>
      <Button variant="outline" size="sm" disabled={rate.isPending}>حفظ</Button>
      {rate.isSuccess && <p role="status" className="text-sm">حُفظ التقدير.</p>}
      {rate.error && <p role="alert" className="text-sm text-destructive">{rate.error.message}</p>}
    </form>
  );
}


// Keep the existing single-criterion workflow available until the new RPCs are installed.
function LegacyPortfolio({ data, principal, userId, digital, refresh }: {
  data: PortfolioData; principal: boolean; userId: string; digital: boolean; refresh: () => void;
}) {
  return (
    <div className="grid gap-5">
      {!principal && <details className="rounded-xl border bg-card p-4" open={digital || undefined}>
        <summary className="w-fit cursor-pointer font-bold">إضافة شاهد</summary>
        <EvidenceForm refresh={refresh} initialCriterion={digital ? 3 : 1} />
      </details>}
      {principal && <details className="rounded-xl border bg-card p-4">
        <summary className="w-fit cursor-pointer font-bold">تقدير أداء المعلمين</summary>
        <p className="mt-2 text-sm text-muted-foreground">يرى مدير المدرسة هذه التقديرات في حسابه.</p>
        <ul className="divide-y">{data.ratings.map((teacher) => <li key={teacher.id} className="py-3"><RatingForm teacher={teacher} refresh={refresh} /></li>)}</ul>
      </details>}
      <section aria-labelledby="portfolio-title">
        <h2 id="portfolio-title" className="mb-3 text-2xl font-bold">{principal ? 'الشواهد المرسلة للمراجعة' : 'شواهدي'}</h2>
        {!data.entries.length && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">لا توجد شواهد في هذه القائمة.</p>}
        <ul className="grid gap-3">
          {data.entries.map((entry) => (
            <li key={entry.id} className="rounded-xl border bg-card p-4">
              <p className="text-sm font-semibold text-primary">{criteria[entry.criterion - 1]}</p>
              <h3 className="mt-1 break-words text-xl font-bold">{entry.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{entry.teacherName} · {dayLabel.format(new Date(entry.createdAt))}{!principal && (entry.shared ? ' · مرسل للمراجعة' : ' · خاص')}</p>
              <p className="my-3 whitespace-pre-wrap break-words text-sm leading-7">{entry.summary}</p>
              {entry.attachment && <EvidenceLink path={entry.attachment} />}
              {!principal && (
                <details className="mt-3 rounded-xl bg-muted p-3">
                  <summary className="w-fit cursor-pointer font-semibold">إدارة الشاهد</summary>
                  <EvidenceForm entry={entry} refresh={refresh} />
                  <AttachmentForm entry={entry} userId={userId} refresh={refresh} />
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
