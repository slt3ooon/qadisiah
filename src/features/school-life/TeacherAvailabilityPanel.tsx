import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { controlClass } from './ScheduleEditor';
import { schoolToday, type Period, type TeacherAvailability } from './api';
import { useTeacherAvailability } from './useTeacherAvailability';

const number = new Intl.NumberFormat('ar-SA');
const riyadhTime = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Riyadh',
});
const statuses: Record<TeacherAvailability['status'], string> = {
  available: 'متاح', teaching: 'لديه حصة', covering: 'مكلّف بتغطية', absent: 'غائب اليوم',
};

function activeSlot(periods: Period[], day: string) {
  const now = new Date();
  if (day !== schoolToday(now)) return;
  const time = riyadhTime.format(now);
  return periods.find((slot) => slot.startsAt <= time && time < slot.endsAt);
}

export function TeacherAvailabilityPanel({ userId, day, periods }: {
  userId: string;
  day: string;
  periods: Period[];
}) {
  const [open, setOpen] = useState(false);
  if (periods.length === 0) return null;

  return (
    <details className="rounded-xl border bg-card p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer font-bold">المعلمون المتاحون</summary>
      {open && <AvailabilityDetails userId={userId} day={day} periods={periods} />}
    </details>
  );
}

function AvailabilityDetails({ userId, day, periods }: {
  userId: string;
  day: string;
  periods: Period[];
}) {
  const slots = [...new Map(periods.map((p) => [p.period + '|' + p.startsAt + '|' + p.endsAt, p])).values()]
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.period - b.period);
  const [selectedId, selectSlot] = useState(() => activeSlot(slots, day)?.id ?? slots[0]?.id);
  const [filter, setFilter] = useState<'free' | 'unavailable'>('free');
  const selected = slots.find((slot) => slot.id === selectedId) ?? slots[0];
  const query = useTeacherAvailability(userId, day, selected?.id);
  const current = activeSlot(slots, day);
  const free = query.data?.filter((teacher) => teacher.status === 'available') ?? [];
  const unavailable = query.data?.filter((teacher) => teacher.status !== 'available') ?? [];
  const visible = filter === 'free' ? free : unavailable;

  return (
    <div className="mt-3 grid gap-3">
      <label className="grid gap-1 text-sm font-semibold">
        الحصة لفحص التوفّر
        <select className={controlClass} value={selected?.id ?? ''} onChange={(event) => selectSlot(event.target.value)}>
          {slots.map((slot) => <option key={slot.id} value={slot.id}>
            الحصة {number.format(slot.period)} · {'\u2066' + slot.startsAt + ' – ' + slot.endsAt + '\u2069'}
          </option>)}
        </select>
      </label>
      {current && current.id !== selected?.id && <Button type="button" variant="outline" className="w-fit" onClick={() => selectSlot(current.id)}>
        الحصة الجارية
      </Button>}
      {query.isPending && <p role="status" className="text-sm">جارٍ التحقق من توفّر المعلمين…</p>}
      {query.error && <div role="alert" className="grid justify-items-start gap-2">
        <p className="text-sm">{query.error.message}</p>
        <Button type="button" variant="outline" onClick={() => void query.refetch()}>إعادة المحاولة</Button>
      </div>}
      {query.data && !query.error && <>
        <div role="group" aria-label="تصفية المعلّمين حسب التوفّر" className="flex flex-wrap gap-2">
          <Button type="button" variant={filter === 'free' ? 'secondary' : 'outline'} aria-pressed={filter === 'free'} onClick={() => setFilter('free')}>
            المتاحون · {number.format(free.length)}
          </Button>
          <Button type="button" variant={filter === 'unavailable' ? 'secondary' : 'outline'} aria-pressed={filter === 'unavailable'} onClick={() => setFilter('unavailable')}>
            غير المتاحين · {number.format(unavailable.length)}
          </Button>
        </div>
        {visible.length ? <ul className="divide-y" aria-label={filter === 'free' ? 'قائمة المعلمين المتاحين' : 'قائمة المعلمين غير المتاحين'}>
          {visible.map((teacher) => (
            <li key={teacher.id} className="grid gap-1 py-2 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <span className="break-words font-semibold">{teacher.name}</span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold">{statuses[teacher.status]}</span>
              </div>
              <span className="text-muted-foreground">حصص التدريس {number.format(teacher.teachingCount)} · التغطية {number.format(teacher.coverCount)}</span>
            </li>
          ))}
        </ul> : <p role="status" className="text-sm text-muted-foreground">لا يوجد معلمون في هذه القائمة.</p>}
      </>}
    </div>
  );
}
