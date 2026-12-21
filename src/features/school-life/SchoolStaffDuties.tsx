import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { controlClass } from './ScheduleEditor';
import { schoolRpc, type DutyProgress, type DutyStatus, type StaffDuties } from './api';

const number = new Intl.NumberFormat('ar-SA');
const labels: Record<DutyStatus, string> = { todo: 'لم يبدأ', in_progress: 'قيد التنفيذ', done: 'مكتمل' };
const organizationalGuide = 'https://www.moe.gov.sa/ar/updates-and-media/updates/he-1443-903';

export default function SchoolStaffDuties() {
  const { profile, userId, loading, error, reload } = useSchoolIdentity();
  const staff = profile?.brand === 'qadisiyah' && profile.role !== 'student';

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="مهامي الوظيفية | القادسية" description="متابعة مهام منسوبي متوسطة القادسية." path="/school-life/duties" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><ListChecks aria-hidden="true" className="size-6" /></span>
          <h1 className="text-3xl font-bold sm:text-4xl">مهامي الوظيفية</h1>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-3"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/auth?school=qadisiyah">الدخول إلى كشوفي</Link></Button>}
        {!loading && userId && !error && !staff && <p>المهام الوظيفية متاحة لمنسوبي متوسطة القادسية.</p>}
        {staff && userId && <DutySheet key={userId} userId={userId} principal={profile.role === 'principal'} />}
      </main>
    </div>
  );
}

function DutySheet({ userId, principal }: { userId: string; principal: boolean }) {
  const cache = useQueryClient();
  const key = ['school-staff-duties', userId];
  const query = useQuery({ queryKey: key, queryFn: () => schoolRpc('school_staff_duties', {}), retry: false });
  const [roleId, setRole] = useState('');
  const [filter, setFilter] = useState<DutyStatus | 'all'>('all');
  const filterSelect = useRef<HTMLSelectElement>(null);
  if (query.isPending) return <p role="status">جارٍ تحميل المهام…</p>;
  if (query.error) return <div role="alert" className="grid justify-items-start gap-2">
    <p>{query.error.message}</p><Button onClick={() => void query.refetch()}>إعادة المحاولة</Button>
  </div>;
  const role = query.data.roles.find((entry) => entry.id === roleId) ?? query.data.roles[0];
  if (!role) return <p>لا توجد تكليفات وظيفية لهذا الحساب.</p>;

  const progress = new Map(query.data.progress.filter((entry) => entry.role === role.id).map((entry) => [entry.task, entry]));
  const groups = role.groups.map((group, i) => ({
    title: group.title,
    tasks: group.items.map((title, j) => {
      const task = i + '.' + j;
      return { title, entry: progress.get(task) ?? { role: role.id, task, status: 'todo' as const, note: '' } };
    }),
  }));
  const total = role.groups.reduce((sum, group) => sum + group.items.length, 0);
  const done = query.data.progress.filter((entry) => entry.role === role.id && entry.status === 'done').length;
  const visible = groups.map((group) => ({
    ...group, tasks: group.tasks.filter(({ entry }) => filter === 'all' || entry.status === filter),
  })).filter((group) => group.tasks.length);
  const saveProgress = (entry: DutyProgress) => {
    cache.setQueryData<StaffDuties>(key, (current) => current && ({
      ...current,
      progress: [...current.progress.filter((p) => p.role !== entry.role || p.task !== entry.task), entry],
    }));
    const visibleAfterSave = filter === 'all' || filter === entry.status;
    if (!visibleAfterSave) filterSelect.current?.focus();
    return visibleAfterSave;
  };

  return (
    <div className="grid gap-4">
      <section className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="duty-role-summary">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 id="duty-role-summary" className="text-xl font-bold">{role.title}</h2>
          <div className="flex flex-wrap gap-2">
            {role.id === 'digital' && <Button asChild><Link to="/school-life/development">برنامج الخبير الرقمي</Link></Button>}
            <Button asChild variant="outline">
              <a href={organizationalGuide}>الدليل التنظيمي للمدارس <ExternalLink aria-hidden="true" className="size-4" /></a>
            </Button>
          </div>
        </div>
        {query.data.roles.length > 1 && <label className="grid max-w-sm gap-1 text-sm font-semibold">
          الدور الوظيفي
          <select className={controlClass} value={role.id} onChange={(event) => { setRole(event.target.value); setFilter('all'); }}>
            {query.data.roles.map((option) => <option value={option.id} key={option.id}>{option.title}</option>)}
          </select>
        </label>}
        <p role="status" className="text-sm font-semibold">{number.format(done)} من {number.format(total)} مهمة مكتملة</p>
        <progress aria-label="تقدّم المهام المكتملة" value={done} max={total}
          className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-secondary [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:bg-primary" />
      </section>
      {principal && <DutyAssignmentManager userId={userId} />}
      <label className="grid max-w-sm gap-1 text-sm font-semibold">
        حالة المهمة
        <select ref={filterSelect} className={controlClass} value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
          <option value="all">كل المهام</option>
          {Object.entries(labels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>
      {!visible.length && <p role="status" className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">لا توجد مهام بهذه الحالة.</p>}
      {visible.map((group) => (
        <section key={group.title} className="rounded-xl border bg-card p-4 sm:p-5">
          <h3 className="mb-2 text-lg font-bold">{group.title}</h3>
          <ul className="divide-y">
            {group.tasks.map(({ title, entry }) => <DutyRow key={role.id + '|' + entry.task} title={title} entry={entry} onSaved={saveProgress} />)}
          </ul>
        </section>
      ))}
      <details className="rounded-xl border bg-card p-4">
        <summary className="w-fit cursor-pointer font-bold">السجلات والنماذج المرتبطة بالدور</summary>
        <ul className="mt-3 grid list-inside list-disc gap-1 text-sm">{role.records.map((record) => <li key={record}>{record}</li>)}</ul>
      </details>
    </div>
  );
}

function DutyRow({ title, entry, onSaved }: { title: string; entry: DutyProgress; onSaved: (entry: DutyProgress) => boolean }) {
  const [open, setOpen] = useState(false);
  const summary = useRef<HTMLElement>(null);
  const save = useMutation({
    mutationFn: (updated: DutyProgress) => schoolRpc('school_staff_save_duty', {
      p_role: updated.role, p_task: updated.task, p_status: updated.status, p_note: updated.note,
    }),
    onSuccess: (_, updated) => {
      const visible = onSaved(updated);
      setOpen(false);
      if (visible) summary.current?.focus();
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save.mutate({ ...entry, status: fields.get('status') as DutyStatus, note: String(fields.get('note') ?? '').trim() });
  };

  return (
    <li>
      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary ref={summary} className="min-h-11 cursor-pointer py-2.5 text-sm">
          <span className="font-semibold">{title}</span>{' '}
          <span className="inline-block rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">{labels[entry.status]}</span>
        </summary>
        {open && <form onSubmit={submit} className="mb-3 grid gap-3 rounded-lg border p-3">
          <label className="grid max-w-sm gap-1 text-sm">تحديث الحالة
            <select name="status" className={controlClass} defaultValue={entry.status}>
              {Object.entries(labels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">ملاحظة خاصة بحسابك
            <Textarea name="note" rows={3} maxLength={500} defaultValue={entry.note} />
          </label>
          <Button type="submit" className="w-fit" disabled={save.isPending}>حفظ المهمة</Button>
          {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
        </form>}
      </details>
    </li>
  );
}

function DutyAssignmentManager({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [staffId, setStaff] = useState('');
  const assignments = useQuery({
    queryKey: ['school-staff-duty-assignments', userId],
    queryFn: () => schoolRpc('school_staff_duty_assignments', {}),
    enabled: open,
    retry: false,
  });
  const change = useMutation({
    mutationFn: ({ teacher, role, enabled }: { teacher: string; role: string; enabled: boolean }) =>
      schoolRpc('school_staff_set_duty_assignment', { p_teacher_id: teacher, p_role: role, p_enabled: enabled }),
    onSuccess: () => { void assignments.refetch(); },
  });
  const staff = assignments.data?.staff.find(({ id }) => id === staffId);
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!staff) return;
    const form = event.currentTarget;
    change.mutate({ teacher: staff.id, role: String(new FormData(form).get('role')), enabled: true }, { onSuccess: () => form.reset() });
  };

  return (
    <details className="rounded-xl border bg-card p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer font-bold">التكليفات الوظيفية الإضافية</summary>
      {open && <div className="mt-3 grid gap-3">
        {assignments.isPending && <p role="status" className="text-sm">جارٍ تحميل التكليفات…</p>}
        {assignments.error && <div role="alert" className="grid justify-items-start gap-2">
          <p className="text-sm">{assignments.error.message}</p><Button onClick={() => void assignments.refetch()}>إعادة المحاولة</Button>
        </div>}
        {assignments.data && <>
          <label className="grid max-w-sm gap-1 text-sm">الموظف
            <select className={controlClass} value={staffId} onChange={(event) => { setStaff(event.target.value); change.reset(); }}>
              <option value="">اختر الموظف</option>
              {assignments.data.staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          {staff && <>
            <form key={staff.id} className="grid gap-2" onSubmit={add}>
              <label className="grid max-w-sm gap-1 text-sm">الدور الإضافي
                <select name="role" className={controlClass} required defaultValue="">
                  <option value="" disabled>اختر الدور</option>
                  {assignments.data.roles.filter((role) => !staff.baseRoles.includes(role.id) && !staff.extraRoles.includes(role.id))
                    .map((role) => <option key={role.id} value={role.id}>{role.title}</option>)}
                </select>
              </label>
              <Button type="submit" variant="outline" className="w-fit" disabled={change.isPending || assignments.isFetching}>إضافة التكليف</Button>
            </form>
            {staff.extraRoles.length > 0 && <ul aria-label="التكليفات الإضافية للموظف" className="divide-y">
              {assignments.data.roles.filter((role) => staff.extraRoles.includes(role.id)).map((role) => (
                <li key={role.id} className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm">
                  {role.title}
                  <Button type="button" variant="ghost" size="sm" disabled={change.isPending || assignments.isFetching}
                    onClick={() => change.mutate({ teacher: staff.id, role: role.id, enabled: false })}>إزالة التكليف</Button>
                </li>
              ))}
            </ul>}
          </>}
          {change.error && <p role="alert" className="text-sm text-destructive">{change.error.message}</p>}
          {change.isSuccess && <p role="status" className="text-sm">حُدّثت التكليفات الإضافية.</p>}
        </>}
      </div>}
    </details>
  );
}
