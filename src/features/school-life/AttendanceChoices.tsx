import { Check, Clock3, FileCheck2, X } from 'lucide-react';
import { attendanceLabels, type PeriodStatus } from './api';

const icons = { present: Check, late: Clock3, absent: X, excused: FileCheck2 };
const daily = ['present','late','absent'] as const;
const period = [...daily, 'excused'] as const;

export function StudentAvatar({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/);
  return <span className="q-avatar" aria-hidden="true">{parts[0][0]} {parts.length > 1 && parts[parts.length - 1][0]}</span>;
}

type DailyStatus = typeof daily[number];
type ChoiceProps = { name: string; disabled: boolean } & (
  | { withExcuse: true; value: PeriodStatus | null; onChange: (status: PeriodStatus) => void }
  | { withExcuse?: false; value: DailyStatus; onChange: (status: DailyStatus) => void }
);

export function AttendanceChoices(props: ChoiceProps) {
  const { name, value, disabled, withExcuse } = props;
  return (
    <div role="group" aria-label={'حضور ' + name} className="q-choices">
      {(withExcuse ? period : daily).map(status => {
        const Icon = icons[status];
        return (
          <button key={status} type="button" className="q-choice" data-mark={status}
            aria-pressed={value === status} disabled={disabled} onClick={() => {
              if (props.withExcuse) props.onChange(status);
              else if (status !== 'excused') props.onChange(status);
            }}>
            <span className="q-choice-icon"><Icon aria-hidden="true" size={22} strokeWidth={2.7}/></span>
            {attendanceLabels[status]}
          </button>
        );
      })}
    </div>
  );
}
