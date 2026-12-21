import { Badge } from '@/components/ui/badge';

type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

interface StatusBadgeProps {
  status: AttendanceStatus;
}

const statusConfig: Record<AttendanceStatus, { label: string; variant: 'present' | 'absent' | 'late' | 'excused' }> = {
  present: { label: 'حاضر', variant: 'present' },
  absent: { label: 'غائب', variant: 'absent' },
  late: { label: 'متأخر', variant: 'late' },
  excused: { label: 'معذور', variant: 'excused' },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status];
  
  return (
    <Badge variant={config.variant}>
      {config.label}
    </Badge>
  );
}
