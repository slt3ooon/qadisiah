import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import StatusMark from '@/components/ui/StatusMark';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { teacherPositions } from '@/lib/schoolConfig';
import { controlClass } from './ScheduleEditor';
import { supabase } from '@/integrations/supabase/client';
import { useSchoolIdentity } from './SchoolIdentity';
import { schoolRpc, type QadisiyahRosterRow } from './api';
import { readQadisiyahStudents, validHandle, type StaffSource } from './qadisiyah-roster';

export function QadisiyahStudentLogin() {
  const navigate = useNavigate();
  const { branded, profile } = useSchoolIdentity();
  const [mustChange, setMustChange] = useState(false);
  const login = useMutation({
    gcTime: 0,
    mutationFn: async (fields: FormData) => {
      const newPassword = mustChange ? String(fields.get('new_password')) : undefined;
      if (mustChange && newPassword !== fields.get('confirm_password')) {
        throw new Error('تأكد من تطابق كلمة المرور الجديدة.');
      }
      const body = {
        username: String(fields.get('username')).trim(),
        school_code: String(fields.get('school')).trim(),
        password: String(fields.get('password')),
        new_password: newPassword,
      };
      const { data, error } = await supabase.functions.invoke('student-login', { body });
      if (error) {
        const response = error.context;
        const payload = response instanceof Response ? await response.json().catch(() => null) : null;
        if (payload?.must_change === true) setMustChange(true);
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'تعذّر تسجيل الدخول. تأكد من البيانات وحاول مرة أخرى.');
      }
      if (!data?.session) throw new Error('تعذّر تسجيل الدخول. حاول مرة أخرى.');
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (sessionError) throw new Error('تعذّر إعداد الجلسة. سجّل الدخول مرة أخرى.');
    },
    onSuccess: () => navigate('/student-dashboard-new', { replace: true }),
  });
  if (profile?.role === 'student' && profile.brand === 'qadisiyah') return <Navigate replace to="/student-dashboard-new" />;

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="دخول طلاب القادسية" description="تسجيل دخول طالب متوسطة القادسية باسم المستخدم." path="/qadisiyah/login" noindex />
      <Header />
      <main id="school-main" tabIndex={-1} className="mx-auto grid w-full max-w-lg gap-5 px-4 py-8 sm:py-12">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><GraduationCap aria-hidden="true" className="size-6" /></span>
          <h1 className="text-3xl font-bold">دخول طلاب القادسية</h1>
        </div>
        <form className="grid gap-4 rounded-2xl border bg-card p-5 sm:p-6" onSubmit={(event) => {
          event.preventDefault();
          login.mutate(new FormData(event.currentTarget));
        }}>
          <label className="grid gap-1.5 text-sm font-semibold">اسم المستخدم<Input name="username" dir="ltr"
            autoComplete="username" autoCapitalize="none" minLength={3} maxLength={40} pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,39}" required /></label>
          <label className="grid gap-1.5 text-sm font-semibold">رمز المدرسة<Input name="school" dir="ltr" autoCapitalize="none" maxLength={40} defaultValue="QADISIYAH" required /></label>
          <label className="grid gap-1.5 text-sm font-semibold">كلمة المرور<Input name="password" type="password" autoComplete="current-password" required /></label>
          {mustChange && <>
            <label className="grid gap-1.5 text-sm font-semibold">كلمة المرور الجديدة<Input name="new_password" type="password" autoComplete="new-password" minLength={12} required /></label>
            <label className="grid gap-1.5 text-sm font-semibold">تأكيد كلمة المرور الجديدة<Input name="confirm_password" type="password" autoComplete="new-password" minLength={12} required /></label>
            <button type="button" className="w-fit text-sm text-primary underline" onClick={() => {
              setMustChange(false); login.reset();
            }}>العودة لتسجيل الدخول</button>
          </>}

          {login.error && <p role="alert" className="text-sm text-destructive">{login.error.message}</p>}
          <Button type="submit" disabled={login.isPending}>{login.isPending ? <StatusMark status="running" label="جارٍ تسجيل الدخول…" /> : 'تسجيل الدخول'}</Button>
        </form>
        <Link to="/qadisiyah/staff-login" className="text-sm font-semibold text-primary underline">دخول المعلمين والإدارة</Link>
        <Link className="text-sm font-semibold text-primary underline-offset-4 hover:underline" to={branded ? '/qadisiyah' : '/'}>
          العودة إلى البوابة
        </Link>
      </main>
    </div>
  );
}

export function QadisiyahLegacyStaffLogin() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const group = params.get('group') === 'administration' ? 'administration' : 'teacher';
  const emailMode = params.get('method') === 'email';
  const [selection, setSelection] = useState('');
  const [filter, setFilter] = useState('');
  const directory = useQuery({
    queryKey: ['qadisiyah-staff-picker'],
    enabled: !emailMode,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('school_qadisiyah_staff_picker' as never);
      if (error) throw new Error('تعذّر تحميل دليل الحسابات.');
      return (data ?? []) as { handle: string; display_name: string; staff_group: string }[];
    },
  });
  const normalized = filter.trim().replace(/[أإآ]/g, 'ا');
  const accounts = (directory.data ?? []).filter(row => row.staff_group === group &&
    (row.handle.includes(normalized.toLowerCase()) || row.display_name.replace(/[أإآ]/g, 'ا').includes(normalized)));
  const selected = directory.data?.find(row => row.handle === selection && row.staff_group === group);
  const [activation, setActivation] = useState(false);
  const login = useMutation({
    gcTime: 0,
    mutationFn: async (fields: FormData) => {
      if (emailMode) {
        const { error } = await supabase.auth.signInWithPassword({
          email: String(fields.get('email')).trim().toLowerCase(),
          password: String(fields.get('password')),
        });
        if (error) throw new Error('تحقق من البريد المدرسي وكلمة المرور ثم حاول مرة أخرى.');
        try {
          const profile = await schoolRpc('school_live_profile', {});
          if (profile?.brand !== 'qadisiyah' ||
              (profile.role !== 'principal' && (profile.role !== 'teacher' || !profile.teacherId))) {
            throw new Error('هذا البريد غير مرتبط بحساب موظف مفعّل في متوسطة القادسية.');
          }
          return profile.role;
        } catch (error) {
          await supabase.auth.signOut({ scope: 'local' });
          throw error;
        }
      }
      const newPin = activation ? String(fields.get('new_pin')) : undefined;
      if (activation && newPin !== fields.get('confirm_pin')) throw new Error('تأكد من تطابق الرمز الجديد.');
      const { data, error } = await supabase.functions.invoke('qadisiyah-legacy-staff-login', { body: {
        username: String(fields.get('username')).trim(),
        password: String(fields.get('password')),
        new_pin: newPin,
      } });
      if (error) {
        const response = error.context;
        const result = response instanceof Response ? await response.json().catch(() => null) : null;
        if (result?.activate === true) setActivation(true);
        throw new Error(typeof result?.error === 'string' ? result.error : 'تعذر تسجيل الدخول.');
      }
      if (!data?.session || !['principal', 'teacher'].includes(data.role)) throw new Error('تعذر إعداد جلسة الدخول.');
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (sessionError) throw new Error('تعذر إعداد جلسة الدخول.');
      return data.role;
    },
    onSuccess: (role) => navigate(role === 'principal' ? '/principal-dashboard' : '/teacher-dashboard-new', { replace: true }),
  });
  const resetForm = () => {
    setSelection('');
    setFilter('');
    setActivation(false);
    login.reset();
  };

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="دخول موظفي القادسية" description="الدخول بمعرف القادسية لايف." path="/qadisiyah/staff-login" noindex />
      <Header />
      <main id="school-main" className="mx-auto grid w-full max-w-lg gap-5 px-4 py-8">
        <h1 className="text-3xl font-bold">دخول المعلمين والإدارة</h1>
        <nav aria-label="نوع الحساب" className="grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1">
          {[['teacher','المعلمون'],['administration','الإدارة']].map(([key,label]) => (
            <Button key={key} asChild variant={group === key ? 'default' : 'ghost'} className="rounded-xl">
              <Link to={'?group=' + key + (emailMode ? '&method=email' : '')}
                aria-current={group === key ? 'page' : undefined} onClick={resetForm}>{label}</Link>
            </Button>
          ))}
        </nav>
        {!emailMode && directory.isPending && <StatusMark status="running" label="جارٍ تحميل الحسابات…" />}
        {!emailMode && directory.isError && <div role="alert" className="rounded-2xl border p-3">{directory.error.message}
          <Button variant="ghost" onClick={() => void directory.refetch()}>أعد المحاولة</Button>
        </div>}
        {!emailMode && !selected && directory.isSuccess && <section className="q-arrive grid gap-3 rounded-2xl border bg-card p-4" aria-label="اختيار الحساب">
          <label className="grid gap-1.5 text-sm font-semibold">اختر اسمك
            <Input type="search" value={filter} onChange={e => setFilter(e.target.value)} placeholder="ابحث بالاسم أو المعرّف" />
          </label>
          <ul className="grid max-h-72 gap-1 overflow-auto">
            {accounts.map(row => <li key={row.handle}>
              <Button type="button" variant="ghost" className="h-auto min-h-11 w-full justify-between gap-2 whitespace-normal text-start"
                onClick={() => {setSelection(row.handle);setActivation(false);login.reset();}}>
                <span className="break-words font-semibold">{row.display_name}</span><bdi className="text-muted-foreground" dir="ltr">{row.handle}</bdi>
              </Button>
            </li>)}
            {!accounts.length && <li className="p-3 text-sm text-muted-foreground">ما فيه حساب يطابق البحث.</li>}
          </ul>
        </section>}
        {(emailMode || selected) && (
        <form key={emailMode ? 'email' : selected?.handle} className="grid gap-4 rounded-2xl border bg-card p-5 sm:p-6" onSubmit={(event) => {
          event.preventDefault();
          login.mutate(new FormData(event.currentTarget));
        }}>
          {emailMode ? <label className="grid gap-1.5 text-sm font-semibold">البريد المدرسي
            <Input name="email" type="email" dir="ltr" autoComplete="username" required />
          </label> : selected && <>
          <input name="username" type="hidden" value={selected.handle} />
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary px-3 py-2 text-secondary-foreground">
            <strong>{selected.display_name}</strong>
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => {
              setSelection('');setActivation(false);login.reset();
            }}>تغيير الحساب</Button>
          </div>
          </>}
          <label className="grid gap-1.5 text-sm font-semibold">
            {emailMode ? 'كلمة المرور' : activation ? 'رمز التفعيل الأصلي' : 'رمز الدخول'}<Input
            name="password" type="password" autoComplete="current-password" required /></label>
          {!emailMode && activation && <>
            <label className="grid gap-1.5 text-sm font-semibold">رمز الدخول الجديد<Input name="new_pin"
              type="password" autoComplete="new-password" minLength={8} required /></label>
            <label className="grid gap-1.5 text-sm font-semibold">تأكيد الرمز الجديد<Input name="confirm_pin"
              type="password" autoComplete="new-password" minLength={8} required /></label>
            <button type="button" className="w-fit text-sm text-primary underline" onClick={() => {
              setActivation(false); login.reset();
            }}>العودة لتسجيل الدخول</button>
          </>}

          {login.error && <p role="alert" className="text-sm text-destructive">{login.error.message}</p>}
          <Button type="submit" disabled={login.isPending}>
            {login.isPending ? <StatusMark status="running" label="جارٍ التحقق…" /> : activation ? 'تفعيل الحساب' : 'تسجيل الدخول'}
          </Button>
        </form>
        )}
        <a href="https://wa.me/qr/7PCVZ4GGQWULE1" target="_blank" rel="noopener noreferrer"
          className="w-fit text-sm font-semibold text-primary underline">نسيت الرمز؟ تواصل مع الدعم الفني</a>
        {!login.isPending && <Link to={'?group=' + group + (emailMode ? '' : '&method=email')}
          onClick={resetForm} className="w-fit text-sm font-semibold text-primary underline">
          {emailMode ? 'الدخول باختيار الاسم' : 'الدخول بالبريد المدرسي'}
        </Link>}
        <Link to="/qadisiyah" className="text-sm font-semibold text-primary underline">العودة إلى البوابة</Link>
      </main>
    </div>
  );
}

function parseRoster(text: string): QadisiyahRosterRow[] {
  const lines = text.trim().split(/\r?\n/).filter((line) => line.trim());
  if (lines[0]?.startsWith('username\t')) lines.shift();
  const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (!lines.length) throw new Error('ألصق صفًا واحدًا على الأقل.');
  const used = new Set<string>();
  return lines.map((line, i) => {
    const columns = line.split('\t').map((column) => column.trim());
    const [username, full_name, grade, section, student_id] = columns;
    if ((columns.length !== 4 && columns.length !== 5) || !/^[a-z0-9][a-z0-9._-]{2,39}$/i.test(username)
        || !full_name || !grade || !section || student_id && !validId.test(student_id)) {
      throw new Error('راجع اسم المستخدم والاسم والصف والشعبة في السطر ' + (i + 1).toLocaleString('ar-SA') + '.');
    }
    const key = username.toLowerCase();
    if (key === 'test1') throw new Error('استبعد حساب الاختبار من كشف الطلاب.');
    if (used.has(key)) throw new Error('اسم المستخدم مكرر في السطر ' + (i + 1).toLocaleString('ar-SA') + '.');
    used.add(key);
    return { username: key, full_name, grade, section, student_id: student_id || null };
  });
}

export function QadisiyahAccountManager({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [roster, setRoster] = useState('');
  const preview = useMutation({
    gcTime: 0,
    mutationFn: async (file: File) => readQadisiyahStudents(await file.text()),
    onSuccess: (rows) => {
      setRoster(rows.map((row) => [row.username, row.full_name, row.grade, row.section].join('\t')).join('\n'));
    },
  });
  const query = useQuery({
    queryKey: ['qadisiyah-student-accounts', userId],
    queryFn: () => schoolRpc('school_qadisiyah_accounts', {}),
    enabled: open,
    retry: false,
  });
  const upload = useMutation({
    gcTime: 0,
    mutationFn: (data: string) => schoolRpc('school_qadisiyah_import_students', { p_rows: parseRoster(data) }),
    onSuccess: () => {
      setRoster('');
      preview.reset();
      void query.refetch();
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    upload.mutate(String(new FormData(event.currentTarget).get('roster')));
  };

  return (
    <details className="rounded-xl border bg-card p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer font-bold">حسابات طلاب القادسية</summary>
      {open && query.isPending && <p role="status" className="mt-3 text-sm">جارٍ تحميل الحسابات…</p>}
      {query.error && <p role="alert" className="mt-3 text-sm text-destructive">{query.error.message}</p>}
      {query.data && (
        <div className="mt-3 grid gap-3">
          <p className="text-sm">رمز المدرسة <bdi className="font-bold">{query.data.schoolCode}</bdi></p>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">معاينة طلاب حزمة القادسية لايف
            <Input type="file" accept=".json,application/json" disabled={preview.isPending || upload.isPending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                event.target.value = '';
                upload.reset();
                setRoster('');
                preview.mutate(file);
              }} />
          </label>
          {preview.isPending && <p role="status" className="text-sm">جارٍ قراءة الحزمة…</p>}
          {preview.error && <p role="alert" className="text-sm text-destructive">{preview.error.message}</p>}
          {preview.data && <p role="status" className="text-sm">
            عدد الطلاب في المعاينة {preview.data.length.toLocaleString('ar-SA')} بعد استبعاد الحساب التجريبي. راجع الكشف قبل الاستيراد.
          </p>}
          <p id="qadisiyah-roster-help" className="text-sm leading-7 text-muted-foreground">
            يمكنك أيضًا لصق اسم المستخدم والاسم والصف والشعبة في أربعة أعمدة، وإضافة معرّف الطالب الموجود في العمود الخامس للمطابقة.
            عيّن كلمات المرور من إدارة الطلاب بعد الاستيراد.
          </p>
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1 text-sm font-semibold">كشف الحسابات
              <Textarea name="roster" rows={4} className="font-mono" dir="auto" aria-describedby="qadisiyah-roster-help"
                value={roster} readOnly={preview.isPending || upload.isPending} required onChange={(event) => {
                  preview.reset();
                  upload.reset();
                  setRoster(event.target.value);
                }} />
            </label>
            <Button variant="outline" type="submit" className="w-fit" disabled={preview.isPending || upload.isPending || !roster.trim()}>استيراد الحسابات</Button>
          </form>
          {upload.error && <p role="alert" className="text-sm text-destructive">{upload.error.message}</p>}
          {upload.isSuccess && <p role="status" className="text-sm">عدد الحسابات الجديدة {upload.data.toLocaleString('ar-SA')}.</p>}
          <Link to="/principal-dashboard?tab=students" className="w-fit text-sm font-semibold text-primary underline">إدارة الطلاب وكلمات المرور</Link>
          {query.data.accounts.length > 0 && <details className="rounded-lg border p-3">
            <summary className="w-fit cursor-pointer text-sm font-semibold">عرض الحسابات المستوردة</summary>
            <ul className="mt-2 divide-y">
              {query.data.accounts.map((row) => <li key={row.username} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>{row.name} · {row.grade} · {row.section}</span>
                <span><bdi>{row.username}</bdi> · {row.active ? 'مفعّل' : 'بانتظار كلمة المرور'}</span>
              </li>)}
            </ul>
          </details>}
        </div>
      )}
    </details>
  );
}

export function QadisiyahStaffAccountManager({source, onCreated}: {source?: StaffSource; onCreated?: () => void}) {
  const register = useMutation({
    gcTime: 0,
    mutationFn: async (fields: FormData) => {
      const handle = String(fields.get('sourceHandle') ?? '').trim().toLowerCase();
      if (handle && !validHandle(handle)) throw new Error('راجع معرّف الموظف. لا يمكن استخدام حساب تجريبي.');
      const { data, error } = await supabase.functions.invoke('qadisiyah-staff-account', { body: {
        name: String(fields.get('name')),
        email: String(fields.get('email')),
        password: String(fields.get('password')),
        position: String(fields.get('position')),
        sourceHandle: handle,
      } });
      if (error) {
        const response = error.context;
        const details = response instanceof Response ? await response.json().catch(() => null) : null;
        throw new Error(typeof details?.error === 'string' ? details.error : 'تعذّر إنشاء حساب الموظف.');
      }
      if (!data?.teacherId && !data?.linked) throw new Error('تعذّر ربط حساب الموظف.');
    },
  });

  return (
    <details className="rounded-xl border bg-card p-4">
      <summary className="w-fit cursor-pointer font-bold">{source ? 'إنشاء حساب لهذا الموظف' : 'إضافة موظف للقادسية'}</summary>
      <form className="mt-3 grid gap-3" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        register.mutate(new FormData(form), { onSuccess: () => { form.reset(); onCreated?.(); } });
      }}>
        <p className="text-sm leading-6 text-muted-foreground">يستخدم الموظف البريد المدرسي وكلمة المرور الأولية للدخول إلى بوابة القادسية.</p>
        {source && <p className="text-sm leading-6">إنشاء الحساب يربط المعرّف فورًا. اختر المسمى بنفسك ثم راجع إسنادات الفصول قبل إضافتها.</p>}
        <label className="grid gap-1 text-sm">اسم الموظف<Input name="name" defaultValue={source?.name} maxLength={120} required /></label>
        <label className="grid gap-1 text-sm">البريد المدرسي<Input dir="ltr" name="email" type="email" maxLength={254} required /></label>
        <label className="grid gap-1 text-sm">المسمى
          <select name="position" required defaultValue={source ? '' : 'teacher'} className={controlClass}>
            {source && <option disabled value="">اختر المسمى</option>}
            {teacherPositions.map((position) => <option value={position.value} key={position.value}>{position.label}</option>)}</select>
        </label>
        <label className="grid gap-1 text-sm">معرّف القادسية السابق {source ? '' : '(اختياري)'}
          <Input dir="ltr" name="sourceHandle" readOnly={!!source} defaultValue={source?.handle} maxLength={40} autoComplete="off" />
        </label>
        <label className="grid gap-1 text-sm">كلمة مرور أولية<Input dir="ltr" name="password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required /></label>
        <Button variant="outline" className="w-fit" type="submit" disabled={register.isPending}>
          {register.isPending ? <StatusMark status="running" label="جارٍ إنشاء الحساب…" /> : 'إنشاء الحساب'}
        </Button>
        {register.error && <p role="alert" className="text-sm text-destructive">{register.error.message}</p>}
        {register.isSuccess && <p role="status" className="text-sm">أُنشئ الحساب. أكمل الإسناد من مطابقة الموظفين أو إدارة المعلمين.</p>}
      </form>
    </details>
  );
}
