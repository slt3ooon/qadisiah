import { motion } from 'motion/react';
import { Bell, CalendarCheck, FileSpreadsheet, Home, User } from 'lucide-react';

const tabs = [
  { id: 'home', label: 'الرئيسية', Icon: Home },
  { id: 'attendance', label: 'الحضور', Icon: CalendarCheck },
  { id: 'grades', label: 'الدرجات', Icon: FileSpreadsheet },
  { id: 'alerts', label: 'التنبيهات', Icon: Bell },
  { id: 'profile', label: 'حسابي', Icon: User },
] as const;

export type MobileTab = typeof tabs[number]['id'];

export function resolveMobileTab(value: string | null): MobileTab {
  return value === 'announcements' ? 'alerts' : tabs.find(tab => tab.id === value)?.id ?? 'home';
}

interface Props {
  activeTab: MobileTab;
  onChangeTab: (tab: MobileTab) => void;
  unreadCount: number;
}

export function MobileBottomBar({ activeTab, onChangeTab, unreadCount }: Props) {
  return (
    <nav aria-label="التنقل السفلي" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2 pb-[max(.7rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto flex w-full max-w-md rounded-full border bg-card/95 p-1.5 shadow-xl">
        {tabs.map(({ id, Icon, label }) => (
          <button key={id} type="button" aria-current={activeTab === id ? 'page' : undefined}
            className="relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-full text-[11px] font-bold text-muted-foreground aria-[current=page]:text-primary"
            onClick={() => onChangeTab(id)}>
            {activeTab === id && <motion.span className="nav-thumb absolute inset-0 rounded-full bg-primary/10" aria-hidden="true"
              layoutId="student-nav" transition={{ type: 'spring', stiffness: 410, damping: 31 }} />}
            <Icon aria-hidden="true" className="size-5" />
            {label}
            {id === 'alerts' && unreadCount > 0 && <span className="absolute end-1 top-0 rounded-full bg-destructive px-1.5 text-[10px] text-destructive-foreground">{unreadCount}</span>}
          </button>
        ))}
      </div>
    </nav>
  );
}
