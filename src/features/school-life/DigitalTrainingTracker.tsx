import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { schoolRpc, type DigitalTraining, type DigitalTrainingRecord } from './api';
import { controlClass } from './ScheduleEditor';

const number = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 2 });
const workshopDays = ['اليوم الأول', 'اليوم الثاني', 'اليوم الثالث'];
const evidenceTasks = [
  'خطة درس أُعدّت باستخدام Copilot', 'نشاط بثلاثة مستويات', 'أسئلة تشخيصية قبل الشرح', 'نشاط علاجي أو مسرّع',
  'تجربة وكيل تعليمي', 'مشاركة العمل مع زميل', 'نتيجة القياس القبلي والبعدي',
];
const accelerators = {
  reading: 'Reading Progress', math: 'Math Progress', search: 'Search Progress',
  speaking: 'Speaker Progress', copilot: 'مسرّع قصير باستخدام Copilot', agent: 'وكيل مشخّص',
};
const completion = (entry: DigitalTrainingRecord) => entry.evidence.every((status) => status === 2);

export function DigitalTrainingTracker({ data, loading, refresh }: {
  data: DigitalTraining;
  loading: boolean;
  refresh: () => Promise<void>;
}) {
  const [teacher, setTeacher] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const enroll = useMutation({
    mutationFn: ({ ids, enabled }: { ids: string[]; enabled: boolean }) =>
      schoolRpc('school_staff_digital_enroll', { p_teachers: ids, p_enabled: enabled }),
    onSuccess: async (_, { enabled }) => {
      setTeacher('');
      await refresh();
      setConfirmation(enabled ? 'أُضيف الاختيار إلى المتابعة.' : 'أُوقفت المتابعة لهذا المعلم.');
    },
  });
  const staff = data.staff.filter(({ id }) => !data.entries.some(({ teacherId }) => teacherId === id));
  const gains = data.entries.flatMap((entry) => entry.gain === null ? [] : [entry.gain]);
  const metrics = [
    ['المعلمون المسجلون', data.entries.length],
    ['أكملوا الحضور', data.entries.filter((entry) => entry.attendance.every(Boolean)).length],
    ['أكملوا الشواهد', data.entries.filter(completion).length],
    ['وثّقوا الشواهد', data.entries.filter((entry) => entry.documented).length],
    ['متوسط التحسّن المعياري', gains.length ? gains.reduce((a, b) => a + b, 0) / gains.length : null],
  ] as const;

  return (
    <section className="grid gap-4" aria-labelledby="training-tracking">
      <h2 id="training-tracking" className="text-2xl font-bold">متابعة المعلمين</h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {metrics.map(([label, value]) => (
          <div className="rounded-xl border bg-card p-3" key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-bold">{value === null ? '—' : number.format(value)}</dd>
          </div>
        ))}
      </dl>
      {staff.length > 0 && (
        <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={(event) => {
          event.preventDefault();
          if (teacher) enroll.mutate({ ids: [teacher], enabled: true });
        }}>
          <label className="grid max-w-sm gap-1 text-sm font-semibold">المعلم لإضافته إلى المتابعة
            <select className={controlClass} value={teacher} onChange={(event) => setTeacher(event.target.value)} required>
              <option value="">اختر المعلم</option>
              {staff.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={enroll.isPending || loading || !teacher}>إضافة المعلم</Button>
            <Button type="button" variant="outline" disabled={enroll.isPending || loading}
              onClick={() => enroll.mutate({ ids: staff.map(({ id }) => id), enabled: true })}>إضافة جميع المعلمين المتبقين</Button>
          </div>
        </form>
      )}
      {enroll.error && <p role="alert" className="text-sm text-destructive">{enroll.error.message}</p>}
      <p role="status" className="text-sm font-semibold empty:hidden">{confirmation}</p>
      {!data.entries.length && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">لا يوجد معلمون في قائمة المتابعة.</p>}
      {data.entries.map((entry) => (
        <TrainingCard key={entry.teacherId} entry={entry} refresh={refresh} saved={() => setConfirmation('حُفظت متابعة ' + entry.name + '.')}
          stop={() => enroll.mutate({ ids: [entry.teacherId], enabled: false })} busy={loading || enroll.isPending} />
      ))}
    </section>
  );
}

function TrainingCard({ entry, refresh, saved, stop, busy }: {
  entry: DigitalTrainingRecord;
  refresh: () => Promise<void>;
  saved: () => void;
  stop: () => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const save = useMutation({
    mutationFn: (fields: FormData) => {
      const pre = fields.get('pre');
      const post = fields.get('post');
      return schoolRpc('school_staff_digital_save', {
        p_teacher: entry.teacherId,
        p_revision: entry.revision,
        p_attendance: workshopDays.map((_, i) => fields.has('day-' + i)),
        p_evidence: evidenceTasks.map((_, i) => Number(fields.get('evidence-' + i))),
        p_pre: pre === '' ? null : Number(pre),
        p_post: post === '' ? null : Number(post),
        p_accelerator: String(fields.get('accelerator')),
        p_documented: fields.has('documented'),
        p_note: String(fields.get('note') ?? ''),
      });
    },
    onSuccess: async () => { await refresh(); saved(); },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate(new FormData(event.currentTarget));
  };
  const done = entry.evidence.filter((status) => status === 2).length;
  const partial = entry.evidence.filter((status) => status === 1).length;
  const attendance = entry.attendance.filter(Boolean).length;

  return (
    <details className="rounded-xl border bg-card p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer py-2">
        <span className="font-bold">{entry.name}</span>{' '}
        <span className="inline text-sm text-muted-foreground">
          · حضور {number.format(attendance)} من ٣ · شواهد مكتملة {number.format(done)} من ٧
          {partial > 0 && ' · جزئية ' + number.format(partial)}
          {entry.gain !== null && ' · التحسّن المعياري ' + number.format(entry.gain)}
        </span>
      </summary>
      {open && <form key={entry.revision} onSubmit={submit} className="mt-3 grid gap-4 border-t pt-4">
        <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
          <legend className="mb-1 font-semibold">حضور الورشة</legend>
          {workshopDays.map((day, i) => (
            <label key={day} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name={'day-' + i} defaultChecked={entry.attendance[i]} className="size-4 accent-primary" />{day}
            </label>
          ))}
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 font-semibold">حالة الشواهد</legend>
          {evidenceTasks.map((task, i) => (
            <label key={task} className="grid gap-1 text-sm">
              {task}
              <select name={'evidence-' + i} className={controlClass} defaultValue={entry.evidence[i]}>
                <option value={0}>لم يُسلّم</option><option value={1}>جزئي</option><option value={2}>مكتمل</option>
              </select>
            </label>
          ))}
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 font-semibold">متوسط الفصل بالنسبة المئوية</legend>
          <label className="grid gap-1 text-sm">القياس القبلي<Input dir="ltr" name="pre" type="number" min={0} max={100} step={0.01} defaultValue={entry.preScore ?? ''} /></label>
          <label className="grid gap-1 text-sm">القياس البعدي<Input dir="ltr" name="post" type="number" min={0} max={100} step={0.01} defaultValue={entry.postScore ?? ''} /></label>
        </fieldset>
        <label className="grid max-w-sm gap-1 text-sm">المسرّع المستخدم
          <select name="accelerator" className={controlClass} defaultValue={entry.accelerator}>
            <option value="">اختر المسرّع</option>
            {Object.entries(accelerators).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="documented" className="size-4 accent-primary" defaultChecked={entry.documented} /> وُثّقت الشواهد في ملف الإنجاز
        </label>
        <label className="grid gap-1 text-sm">ملاحظة عن متابعة المعلم
          <Textarea name="note" rows={2} maxLength={300} defaultValue={entry.note} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending || busy}>حفظ المتابعة</Button>
          <Button type="button" variant="outline" disabled={save.isPending || busy} onClick={stop}>إيقاف المتابعة</Button>
        </div>
        {save.error && <div className="grid justify-items-start gap-2">
          <p role="alert" className="text-sm text-destructive">{save.error.message}</p>
          <Button type="button" variant="outline" onClick={() => void refresh()}>تحديث السجل</Button>
        </div>}
      </form>}
    </details>
  );
}
