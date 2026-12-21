import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BriefcaseBusiness, GraduationCap, HeartHandshake } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Portfolio } from './SchoolPortfolio';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { schoolRpc, type CareCase, type CareCategory, type CareStatus } from './api';
import { controlClass } from './ScheduleEditor';

const careLabels: Record<CareCategory, string> = { guidance: 'الإرشاد الطلابي', health: 'الرعاية الصحية', permission: 'استئذان', visit: 'زيارة' };
const careStates: Record<CareStatus, string> = { open: 'جديد', in_progress: 'قيد المتابعة', resolved: 'مكتمل' };
const dayLabel = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' });

export default function SchoolStaffPage({ space }: { space: 'portfolio' | 'care' }) {
  const { profile, identity, userId, loading, error, reload } = useSchoolIdentity();
  const [params] = useSearchParams();
  const digital = profile?.brand === 'qadisiyah' && params.get('criterion') === '3';
  const portfolio = space === 'portfolio';
  const title = portfolio ? 'ملف الإنجاز المهني' : 'الرعاية الطلابية';
  const Icon = portfolio ? BriefcaseBusiness : HeartHandshake;

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title={title + ' | ' + identity.name} description={title + ' في بوابة المدرسة.'} path={'/school-life/' + space} noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-5 sm:px-8 sm:pt-8">
        <div className="mb-3 flex items-center justify-between gap-1 sm:mb-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon aria-hidden="true" className="size-6" /></span>
            <h1 className="text-2xl font-bold sm:text-4xl">{title}</h1>
          </div>
          {portfolio && profile?.brand === 'qadisiyah' && profile.role !== 'student' && (
            <Button asChild variant="outline" className="size-11 shrink-0 rounded-full p-0 sm:w-auto sm:px-4">
              <Link to="/school-life/development" title="موارد التطوير المهني">
                <GraduationCap className="size-5" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">موارد التطوير المهني</span>
              </Link>
            </Button>
          )}
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-2"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/auth">سجّل الدخول إلى {identity.name}</Link></Button>}
        {!loading && userId && !profile && !error && <p>لا توجد عضوية مدرسية مفعّلة لهذا الحساب.</p>}
        {profile && userId && (portfolio
          ? profile.role === 'student' ? <p>ملف الإنجاز مخصص للمعلمين وإدارة المدرسة.</p>
            : <div className="print:hidden"><Portfolio key={userId + '|' + digital} userId={userId} principal={profile.role === 'principal'} digital={digital} /></div>
          : <Care key={userId} userId={userId} student={profile.role === 'student'} />)}
      </main>
    </div>
  );
}

function Care({ userId, student }: { userId: string; student: boolean }) {
  const [params, setParams] = useSearchParams();
  const activeOnly = !student && params.get('view') === 'active';
  const [current, setCurrent] = useState<{ grade: string; section: string } | null>(null);
  const query = useQuery({
    queryKey: ['school-care', userId, current],
    queryFn: () => schoolRpc('school_care_list', { p_grade: current?.grade ?? null, p_section: current?.section ?? null }),
    retry: false,
  });
  const cases = query.data?.cases.filter(item => !activeOnly || (item.canManage && item.status !== 'resolved')) ?? [];
  const refresh = () => { void query.refetch(); };
  const create = useMutation({
    mutationFn: (fields: FormData) => schoolRpc('school_care_create', {
      p_student: student ? null : String(fields.get('student')),
      p_category: student ? 'guidance' : String(fields.get('category')) as CareCategory,
      p_details: String(fields.get('details')).trim(),
    }),
    onSuccess: refresh,
  });
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    create.mutate(new FormData(form), { onSuccess: () => form.reset() });
  };

  return (
    <div className="grid gap-5">
      {query.isPending && <p role="status">جارٍ تحميل سجل المتابعة…</p>}
      {query.error && <div role="alert"><p>{query.error.message}</p><Button onClick={refresh}>إعادة المحاولة</Button></div>}
      {query.data && <>
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 text-xl font-bold">{student ? 'طلب مساعدة من المرشد' : 'إضافة إحالة أو متابعة'}</h2>
          {!student && <label className="mb-3 grid max-w-sm gap-1 text-sm">الفصل
            <select className={controlClass} value={current ? JSON.stringify(current) : ''} onChange={(event) => setCurrent(event.target.value ? JSON.parse(event.target.value) : null)}>
              <option value="">اختر الفصل</option>
              {query.data.classes.map((group) => <option key={group.grade + '|' + group.section} value={JSON.stringify(group)}>{group.grade} · {group.section}</option>)}
            </select>
          </label>}
          {(student || query.data.students.length > 0) && (
            <form className="grid gap-3" key={current ? current.grade + '|' + current.section : 'no-class'} onSubmit={add}>
              {!student && <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm">الطالب<select name="student" className={controlClass} defaultValue="" required>
                  <option value="" disabled>اختر الطالب</option>
                  {query.data.students.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select></label>
                <label className="grid gap-1 text-sm">نوع المتابعة<select name="category" className={controlClass}>
                  {query.data.categories.map((category) => <option key={category} value={category}>{careLabels[category]}</option>)}
                </select></label>
              </div>}
              <label className="grid gap-1 text-sm">{student ? 'بماذا يمكن أن يساعدك المرشد؟' : 'تفاصيل المتابعة'}<Textarea name="details" rows={3} maxLength={2500} required /></label>
              <Button className="w-fit" type="submit" disabled={create.isPending}>{student ? 'إرسال إلى المرشد' : 'حفظ الإحالة'}</Button>
              {create.error && <p role="alert" className="text-sm text-destructive">{create.error.message}</p>}
              {create.isSuccess && <p role="status" className="text-sm">أُرسلت المتابعة.</p>}
            </form>
          )}
        </section>
        <section aria-labelledby="care-cases" className={activeOnly ? 'order-first' : undefined}>
          <h2 id="care-cases" className="mb-3 text-2xl font-bold">{student ? 'طلباتي' : 'طلبات المتابعة'}</h2>
          {!student && <Button variant="outline" className="mb-3" aria-pressed={activeOnly}
            onClick={() => setParams(activeOnly ? {} : { view: 'active' })}>{activeOnly ? 'عرض كل الطلبات' : 'الطلبات التي تنتظر متابعتي'}</Button>}
          {cases.length === 0 && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">لا توجد طلبات متابعة في هذه القائمة.</p>}
          <ul className="grid gap-3">
            {cases.map((item) => <li key={item.id} className="rounded-xl border bg-card p-4"><CareCard item={item} refresh={refresh} /></li>)}
          </ul>
        </section>
      </>}
    </div>
  );
}

function CareCard({ item, refresh }: { item: CareCase; refresh: () => void }) {
  const update = useMutation({
    mutationFn: (state: CareStatus) => schoolRpc('school_care_update', { p_case: item.id, p_status: state }),
    onSuccess: refresh,
  });
  return <>
    <div className="flex flex-wrap justify-between gap-2">
      <h3 className="text-lg font-bold">{careLabels[item.category]} · {item.studentName}</h3>
      <span className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold">{careStates[item.status]}</span>
    </div>
    <p className="mt-1 text-sm text-muted-foreground">{dayLabel.format(new Date(item.createdAt))}</p>
    <p className="my-2 whitespace-pre-wrap break-words text-sm leading-7">{item.details}</p>
    {item.canManage && <label className="grid max-w-xs gap-1 text-sm">حالة المتابعة
      <select className={controlClass} value={update.isPending ? update.variables : item.status} disabled={update.isPending}
        onChange={(event) => update.mutate(event.target.value as CareStatus)}>
        {Object.entries(careStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>}
    {update.error && <p role="alert" className="mt-2 text-sm text-destructive">{update.error.message}</p>}
  </>;
}
