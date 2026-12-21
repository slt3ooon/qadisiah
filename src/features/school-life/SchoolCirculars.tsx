import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatSchoolDay, schoolRpc, schoolToday, type Circular, type CircularAcknowledgment, type CircularAudience, type ClassOption } from './api';
import { controlClass } from './ScheduleEditor';

const audiences: Record<CircularAudience, string> = { staff: 'المعلمون والإدارة', students: 'الطلاب', all: 'الجميع' };
const states = { active: 'منشور', expired: 'منتهي', withdrawn: 'مسحوب' };
const stamp = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' });
const classKey = (grade: string, section: string) => JSON.stringify([grade, section]);
const count = (value: number) => value.toLocaleString('ar-SA');

export function SchoolCirculars({ userId }: { userId: string }) {
  const [notice, setNotice] = useState('');
  const [created, setCreated] = useState(0);
  const query = useQuery({
    queryKey: ['school-circulars', userId],
    queryFn: () => schoolRpc('school_circulars_list', {}),
    retry: false,
  });
  const items = query.data?.items ?? [];
  const pending = items.filter((item) => item.needsAck && !item.readAt);
  const active = items.filter((item) => item.state === 'active');
  const archived = items.filter((item) => item.state !== 'active');
  const classes = query.data?.classes ?? [];
  const refresh = () => { void query.refetch(); };
  const onChange = (message: string) => {
    setNotice(message);
    refresh();
  };
  const entry = (item: Circular) => (
    <CircularEntry key={`${item.id}-${item.revision}`} item={item} userId={userId} classes={classes} canPublish={!!query.data?.canPublish}
      refresh={refresh} onChange={onChange} />
  );

  return (
    <section aria-labelledby="school-circulars-heading" className="grid gap-3">
      <h2 id="school-circulars-heading" className="text-2xl font-bold">التعاميم</h2>
      {query.isPending && <p role="status" className="text-sm">جارٍ تحميل التعاميم…</p>}
      {query.error && (
        <div role="alert" className="grid justify-items-start gap-2">
          <p>{query.error.message}</p><Button onClick={refresh}>تحديث قائمة التعاميم</Button>
        </div>
      )}
      {notice && <p role="status" className="rounded-lg border bg-secondary px-3 py-2 text-sm">{notice}</p>}
      {pending.length > 0 && (
        <p className="rounded-lg border bg-secondary px-3 py-2 text-sm font-semibold">التعاميم التي بانتظار تأكيد اطلاعك {count(pending.length)}</p>
      )}
      {query.data?.canPublish && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="w-fit cursor-pointer font-bold">إنشاء تعميم</summary>
          <CircularForm key={created} classes={classes} onSave={() => {
            setCreated((value) => value + 1);
            onChange('نُشر التعميم للفئة المختارة.');
          }} />
        </details>
      )}
      {query.data && !active.length && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">لا توجد تعاميم منشورة حاليًا.</p>}
      {active.map(entry)}
      {archived.length > 0 && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="w-fit cursor-pointer font-bold">أرشيف التعاميم ({count(archived.length)})</summary>
          <div className="mt-3 grid gap-3">{archived.map(entry)}</div>
        </details>
      )}
    </section>
  );
}

function CircularForm({ item, classes, onSave }: { item?: Circular; classes: ClassOption[]; onSave: () => void }) {
  const audienceId = useId();
  const classId = useId();
  const bodyId = useId();
  const [audience, setAudience] = useState<CircularAudience>(item?.audience ?? 'staff');
  const [selectedClass, setSelectedClass] = useState(item?.grade && item.section ? classKey(item.grade, item.section) : '');
  const [acknowledgment, setAcknowledgment] = useState<CircularAcknowledgment>(item?.acknowledgment ?? 'staff');
  const save = useMutation({
    mutationFn: (fields: FormData) => {
      const target = audience !== 'staff' && classes.find(({ grade, section }) => classKey(grade, section) === selectedClass);
      if (audience !== 'staff' && selectedClass && !target) throw new Error('اختر فصلًا متاحًا.');
      return schoolRpc('school_circular_save', {
        p_id: item?.id ?? null,
        p_revision: item?.revision ?? null,
        p_audience: audience,
        p_title: String(fields.get('title')).trim(),
        p_body: String(fields.get('body')).trim(),
        p_grade: target ? target.grade : null,
        p_section: target ? target.section : null,
        p_expires_on: String(fields.get('expires') ?? '') || null,
        p_acknowledgment: acknowledgment,
      });
    },
    onSuccess: onSave,
  });
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate(new FormData(event.currentTarget));
  };
  const today = schoolToday();
  const hasSelectedClass = classes.some(({ grade, section }) => classKey(grade, section) === selectedClass);

  return (
    <form className="mt-3" onSubmit={send}>
      <fieldset disabled={save.isPending} className="grid min-w-0 gap-3">
        <label className="grid gap-1 text-sm">العنوان<Input name="title" defaultValue={item?.title} maxLength={140} required /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1 text-sm">
            <label htmlFor={audienceId}>يصل إلى</label>
            <select id={audienceId} className={controlClass} value={audience} onChange={(event) => {
              const selected = event.target.value as CircularAudience;
              setAudience(selected);
              if (selected === 'students' && acknowledgment === 'staff') setAcknowledgment('none');
            }}>
              {Object.entries(audiences).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          {audience !== 'staff' && (
            <div className="grid gap-1 text-sm">
              <label htmlFor={classId}>فصل الطلاب</label>
              <select id={classId} className={controlClass} value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)}>
                {selectedClass && !hasSelectedClass && <option value={selectedClass} disabled>الفصل السابق غير متاح، اختر فصلًا</option>}
                <option value="">جميع الفصول</option>
                {classes.map(({ grade, section }) => <option key={classKey(grade, section)} value={classKey(grade, section)}>{grade} · {section}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor={bodyId}>نص التعميم</label>
          <Textarea id={bodyId} name="body" defaultValue={item?.body} rows={4} maxLength={6000} required />
        </div>
        <label className="grid max-w-xs gap-1 text-sm">آخر يوم للعرض (اختياري)
          <Input name="expires" type="date" min={item?.expiresOn && item.expiresOn < today ? item.expiresOn : today}
            defaultValue={item?.expiresOn ?? undefined} />
        </label>
        {(audience !== 'students' || item?.acknowledgment === 'audience') && (
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" checked={acknowledgment !== 'none'} onChange={(event) =>
              setAcknowledgment(event.target.checked ? (item?.acknowledgment === 'audience' ? 'audience' : 'staff') : 'none')}
              className="size-4 shrink-0 accent-primary" />
            {item?.acknowledgment === 'audience' ? 'يطلب تأكيد الاطلاع من المستلمين' : 'يطلب تأكيد الاطلاع من المعلمين والإدارة'}
          </label>
        )}
        {item && item.acknowledgment !== 'none' && (
          <p className="text-sm text-muted-foreground">تغيير النص أو المستلمين أو طلب التأكيد يستلزم تأكيد الاطلاع مرة أخرى.</p>
        )}
        <Button className="w-fit" type="submit">{item ? 'حفظ التعديل' : 'نشر التعميم'}</Button>
      </fieldset>
      {save.error && <p role="alert" className="mt-2 text-sm text-destructive">{save.error.message}</p>}
    </form>
  );
}

function CircularEntry({ item, userId, classes, canPublish, refresh, onChange }: {
  item: Circular; userId: string; classes: ClassOption[]; canPublish: boolean; refresh: () => void; onChange: (message: string) => void;
}) {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const ack = useMutation({
    mutationFn: () => schoolRpc('school_circular_ack', { p_id: item.id, p_revision: item.revision }),
    onSuccess: refresh,
  });
  const withdraw = useMutation({
    mutationFn: () => schoolRpc('school_circular_withdraw', { p_id: item.id, p_revision: item.revision }),
    onSuccess: () => {
      setWithdrawOpen(false);
      onChange('سُحب التعميم من قائمة المستلمين.');
    },
  });

  return (
    <article className="min-w-0 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-xl font-bold">{item.title}</h3>
        {(canPublish || (item.needsAck && !item.readAt)) && (
          <span className="rounded-md bg-secondary px-2 py-1 text-sm font-semibold text-secondary-foreground">
            {item.needsAck && !item.readAt ? 'بانتظار تأكيدك' : states[item.state]}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {audiences[item.audience]}{item.grade && item.section && ` · فصل الطلاب ${item.grade} / ${item.section}`}
        {' · '}{stamp.format(new Date(item.createdAt))}
      </p>
      {item.expiresOn && <p className="mt-1 text-sm text-muted-foreground">يظهر حتى {formatSchoolDay(item.expiresOn)}</p>}
      <p className="my-3 whitespace-pre-wrap break-words text-sm leading-7">{item.body}</p>
      {item.readAt && <p className="text-sm font-semibold text-primary" role="status">تم الاطلاع · {stamp.format(new Date(item.readAt))}</p>}
      {item.needsAck && !item.readAt && (
        <Button variant="outline" onClick={() => ack.mutate()} disabled={ack.isPending || ack.isSuccess}>تأكيد الاطلاع</Button>
      )}
      {ack.error && (
        <div className="mt-2 grid justify-items-start gap-1" role="alert">
          <p className="text-sm text-destructive">{ack.error.message}</p>
          <Button size="sm" variant="ghost" onClick={() => { ack.reset(); refresh(); }}>تحديث التعميم</Button>
        </div>
      )}
      {item.readCount !== null && <p className="text-sm text-muted-foreground">عدد من أكدوا الاطلاع {count(item.readCount)}</p>}
      {canPublish && item.acknowledgment === 'staff' && <StaffReadStatus item={item} userId={userId} />}
      {item.canEdit && (
        <div className="mt-3 flex flex-wrap items-start gap-3 border-t pt-3">
          <details className="min-w-0 flex-1 basis-48">
            <summary className="w-fit cursor-pointer py-2 text-sm font-semibold">تعديل التعميم</summary>
            <CircularForm item={item} classes={classes} onSave={() => onChange('حُفظ تعديل التعميم.')} />
          </details>
          <AlertDialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
            <AlertDialogTrigger asChild><Button size="sm" variant="outline">سحب التعميم</Button></AlertDialogTrigger>
            <AlertDialogContent dir="rtl">
              <AlertDialogTitle>سحب التعميم</AlertDialogTitle>
              <AlertDialogDescription className="break-words">يختفي «{item.title}» من قوائم المستلمين وتبقى نسخة منه في أرشيف الإدارة.</AlertDialogDescription>
              {withdraw.error && <p role="alert" className="text-sm text-destructive">{withdraw.error.message}</p>}
              <AlertDialogFooter className="gap-2 sm:space-x-0">
                <AlertDialogCancel disabled={withdraw.isPending}>إلغاء</AlertDialogCancel>
                <Button variant="destructive" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>تأكيد السحب</Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
    </article>
  );
}

function StaffReadStatus({ item, userId }: { item: Circular; userId: string }) {
  const [open, setOpen] = useState(false);
  const status = useQuery({
    queryKey: ['school-circular-staff', userId, item.id, item.revision],
    queryFn: () => schoolRpc('school_circular_staff_status', { p_id: item.id }),
    enabled: open,
    retry: false,
  });
  const confirmed = status.data?.filter((staff) => staff.readAt).length ?? 0;
  return (
    <details className="mt-3 rounded-lg border p-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer text-sm font-semibold">متابعة تأكيد الاطلاع</summary>
      {open && status.isPending && <p role="status" className="mt-2 text-sm">جارٍ تحميل حالة الاطلاع…</p>}
      {status.error && <p role="alert" className="mt-2 text-sm text-destructive">{status.error.message}</p>}
      {status.data && (
        <div className="mt-2 grid gap-2 text-sm">
          <p>{status.data.length ? `أكّد الاطلاع ${count(confirmed)} من ${count(status.data.length)}` : 'لا يوجد موظفون مطلوب منهم تأكيد الاطلاع.'}</p>
          <ul className="divide-y">
            {status.data.map((staff) => (
              <li key={staff.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2">
                <span>{staff.name}</span>
                <span className="text-muted-foreground">{staff.readAt ? 'تم الاطلاع' : 'بانتظار التأكيد'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
