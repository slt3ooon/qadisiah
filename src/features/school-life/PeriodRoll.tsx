import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { AttendanceChoices, StudentAvatar } from './AttendanceChoices';
import StatusMark from '@/components/ui/StatusMark';
import { schoolRpc, type Period, type PeriodStatus, type RollStudent } from './api';
import { Search } from 'lucide-react';

export function PeriodRoll({ period, day, userId, refreshTimetable }: { period: Period; day: string; userId: string; refreshTimetable: () => void }) {
  const args = { p_period_id: period.id, p_day: day };
  const query = useQuery({
    queryKey: ['school-live-roll', userId, period.id, day],
    queryFn: () => schoolRpc('school_live_roll', args),
    retry: false,
  });

  if (query.isPending) return <p role="status">جارٍ تحميل قائمة الفصل…</p>;
  if (query.error) return <p role="alert" className="text-destructive">{query.error.message}</p>;
  if (!query.data.length) return <p className="text-muted-foreground">لا يوجد طلاب في هذا الفصل.</p>;

  return <RollForm roster={query.data} args={args} onSaved={() => { void query.refetch(); refreshTimetable(); }} />;
}

function RollForm({ roster, args, onSaved }: {
  roster: RollStudent[];
  args: { p_period_id: string; p_day: string };
  onSaved: () => void;
}) {
  const [search, setSearch] = useState('');
  const visible = roster.filter(student => student.name.includes(search.trim()));
  const [changes, setChanges] = useState<Record<string, PeriodStatus>>({});
  const save = useMutation({
    mutationFn: () => schoolRpc('school_live_save_roll', {
      ...args,
      p_records: Object.entries(changes).map(([student_id, status]) => ({ student_id, status })),
    }),
    onSuccess: onSaved,
  });
  const pending = Object.keys(changes).length;
  const markAllPresent = () => {
    save.reset();
    setChanges(Object.fromEntries(roster.map((s) => [s.id, 'present'])));
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); save.mutate(); }} className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{roster.length.toLocaleString('ar-SA')} طالب</p>
        <Button type="button" variant="outline" onClick={markAllPresent} disabled={save.isPending || !!search.trim()}>تحديد الجميع حاضر</Button>
      </div>
      <label className="flex items-center gap-2 rounded-2xl bg-card px-3 shadow-sm focus-within:ring-2 focus-within:ring-ring">
        <Search className="size-4 text-muted-foreground" aria-hidden="true" />
        <input type="search" className="w-full min-w-0 bg-transparent focus-visible:!outline-none" aria-label="بحث في طلاب الحصة"
          placeholder="بحث باسم الطالب" value={search} onChange={e => setSearch(e.target.value)} />
      </label>
      {!visible.length && <p role="status">لم نجد طالبًا بهذا الاسم.</p>}
      <ul className="q-roster">
        {visible.map(student => (
          <li key={student.id}>
            <div className="mb-3 flex items-center gap-2">
              <StudentAvatar name={student.name} />
              <span className="break-words font-semibold">{student.name}</span>
            </div>
            <AttendanceChoices withExcuse name={student.name} value={changes[student.id] ?? student.status ?? null}
              disabled={save.isPending} onChange={status => {
                save.reset();
                setChanges(previous => ({ ...previous, [student.id]: status }));
              }} />
          </li>
        ))}
      </ul>
      {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
      {save.isSuccess && <p role="status" className="text-sm text-foreground">حُفظ التحضير لهذه الحصة.</p>}
      <Button type="submit" className="w-fit" disabled={!pending || save.isPending || save.isSuccess}>
        <span aria-hidden="true"><StatusMark status={save.isSuccess ? 'done' : save.isPending ? 'running' : save.isError ? 'failed' : 'pending'}
          doneColor="currentColor" errorColor="currentColor" /></span>
        {save.isPending ? 'جارٍ الحفظ…' : 'حفظ التحضير'}
      </Button>
    </form>
  );
}
