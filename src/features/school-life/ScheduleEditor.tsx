import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { schoolRpc, schoolWeekday, type Period, type Schedule, type TeacherOption } from './api';
import { useTeacherAvailability } from './useTeacherAvailability';

export const controlClass = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function ScheduleEditor({ data, day, onSaved }: { data: Schedule; day: string; onSaved: () => void }) {
  const add = useMutation({
    mutationFn: (fields: FormData) => {
      const selectedClass = data.classes[Number(fields.get('class'))];
      if (!selectedClass) throw new Error('اختر الصف والفصل.');
      return schoolRpc('school_live_add_period', {
        p_weekday: schoolWeekday(day),
        p_period: Number(fields.get('period')),
        p_start: String(fields.get('start')),
        p_end: String(fields.get('end')),
        p_grade: selectedClass.grade,
        p_section: selectedClass.section,
        p_subject: String(fields.get('subject')).trim(),
        p_teacher: String(fields.get('teacher')),
      });
    },
    onSuccess: onSaved,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    add.mutate(new FormData(event.currentTarget));
  }

  if (!data.classes.length || !data.teachers.length) {
    return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">أضف طلابًا إلى فصل واعتمد معلّمًا من لوحة الإدارة أولًا.</p>;
  }
  if (schoolWeekday(day) > 4) return null;

  return (
    <details className="rounded-xl border bg-card p-4 sm:p-5">
      <summary className="w-fit cursor-pointer font-bold">إضافة حصة أسبوعية</summary>
      <form className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={submit}>
        <label className="grid gap-1.5 text-sm font-semibold">
          الفصل
          <select name="class" aria-label="الفصل" className={controlClass} required defaultValue="">
            <option value="" disabled>اختر الفصل</option>
            {data.classes.map(({ grade, section }, index) => <option key={grade + '|' + section} value={index}>{grade} · {section}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          المعلّم
          <select name="teacher" className={controlClass} required defaultValue="">
            <option value="" disabled>اختر المعلّم</option>
            {data.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">المادة<Input name="subject" required maxLength={100} /></label>
        <label className="grid gap-1.5 text-sm font-semibold">رقم الحصة<Input dir="ltr" name="period" type="number" min={1} max={10} required defaultValue={1} /></label>
        <label className="grid gap-1.5 text-sm font-semibold">تبدأ الساعة<Input dir="ltr" name="start" type="time" required /></label>
        <label className="grid gap-1.5 text-sm font-semibold">تنتهي الساعة<Input dir="ltr" name="end" type="time" required /></label>
        <div className="sm:col-span-2 lg:col-span-3">
          <Button type="submit" disabled={add.isPending}>{add.isPending ? 'جارٍ الحفظ…' : 'حفظ الحصة الأسبوعية'}</Button>
          {add.error && <p role="alert" className="mt-2 text-sm text-destructive">{add.error.message}</p>}
          {add.isSuccess && <p role="status" className="mt-2 text-sm text-foreground">أُضيفت الحصة إلى الجدول الأسبوعي.</p>}
        </div>
      </form>
    </details>
  );
}

export function SubstituteEditor({ period, userId, day, onSaved }: {
  period: Period;
  userId: string;
  day: string;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<{ previousCover: string | null; value: string }>();
  const availability = useTeacherAvailability(userId, day, open ? period.id : undefined);
  const available = availability.data?.filter((teacher) => teacher.status === 'available' && teacher.id !== period.coverId) ?? [];
  const selected = selection?.previousCover === period.coverId
    && (!selection.value || available.some(({ id }) => id === selection.value))
    ? selection.value : period.coverId ?? '';
  const cover = useMutation({
    mutationFn: () => schoolRpc('school_live_cover', { p_period_id: period.id, p_day: day, p_teacher: selected || null }),
    onSuccess: onSaved,
    onError: onSaved,
  });

  return (
    <details className="mt-3 rounded-lg bg-muted/50 p-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer text-sm font-semibold">إدارة التغطية</summary>
      {open && <div className="mt-3">
        {availability.isPending && <p role="status" className="text-sm">جارٍ التحقق من توفّر البدلاء…</p>}
        {availability.error && <div role="alert" className="grid justify-items-start gap-2">
          <p className="text-sm">{availability.error.message}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void availability.refetch()}>إعادة المحاولة</Button>
        </div>}
        {availability.data && !availability.error && (
          <form className="grid gap-2 border-t pt-3" onSubmit={(event) => { event.preventDefault(); cover.mutate(); }}>
            <label className="grid gap-1 text-sm">
              المعلّم البديل لهذا اليوم
              <select className={controlClass} value={selected} onChange={(event) => {
                setSelection({ previousCover: period.coverId, value: event.target.value });
              }}>
                <option value="">بدون تغطية</option>
                {period.coverId && <option value={period.coverId}>{period.coverName} · التغطية الحالية</option>}
                {available.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
              </select>
            </label>
            {!available.length && <p className="text-sm text-muted-foreground">لا يوجد بديل آخر متاح لهذه الحصة.</p>}
            <Button type="submit" size="sm" variant="outline" className="w-fit"
              disabled={availability.isFetching || cover.isPending || selected === (period.coverId ?? '')}>حفظ التغطية</Button>
            {cover.error && <p role="alert" className="text-sm text-destructive">{cover.error.message}</p>}
            {cover.isSuccess && <p role="status" className="text-sm text-muted-foreground">حُدّثت التغطية.</p>}
          </form>
        )}
      </div>}
    </details>
  );
}


export function StaffAbsences({ teachers, absent, day, onSaved }: {
  teachers: TeacherOption[];
  absent: string[];
  day: string;
  onSaved: () => void;
}) {
  const update = useMutation({
    mutationFn: ({ id, isAbsent }: { id: string; isAbsent: boolean }) => schoolRpc('school_live_staff_absence', {
      p_teacher: id, p_day: day, p_absent: isAbsent,
    }),
    onSuccess: onSaved,
  });
  if (schoolWeekday(day) > 4 || !teachers.length) return null;

  return <details className="rounded-xl border bg-card p-4">
    <summary className="w-fit cursor-pointer font-bold">غياب المعلمين</summary>
    <form className="mt-3 grid gap-2" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      update.mutate({ id: String(new FormData(form).get('teacher')), isAbsent: true }, { onSuccess: () => form.reset() });
    }}>
      <label className="grid gap-1 text-sm">معلم غائب في هذا اليوم
        <select name="teacher" className={controlClass} defaultValue="" required>
          <option value="" disabled>اختر المعلم</option>
          {teachers.filter((teacher) => !absent.includes(teacher.id)).map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
        </select>
      </label>
      <Button type="submit" className="w-fit" size="sm" variant="outline" disabled={update.isPending}>تسجيل الغياب</Button>
    </form>
    {teachers.some((teacher) => absent.includes(teacher.id)) && <ul className="mt-3 divide-y border-t">
      {teachers.filter((teacher) => absent.includes(teacher.id)).map((teacher) => (
        <li key={teacher.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span>{teacher.name}</span>
          <Button size="sm" type="button" variant="ghost" disabled={update.isPending}
            onClick={() => update.mutate({ id: teacher.id, isAbsent: false })}>إلغاء الغياب</Button>
        </li>
      ))}
    </ul>}
    {update.isSuccess && <p role="status" className="mt-2 text-sm">حُدّث غياب المعلمين.</p>}
    {update.error && <p role="alert" className="mt-2 text-sm text-destructive">{update.error.message}</p>}
  </details>;
}
