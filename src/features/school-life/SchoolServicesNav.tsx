import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Archive, BellRing, LayoutGrid, ChevronUp, BookOpen, BriefcaseBusiness, CalendarDays, CalendarRange, HeartHandshake, LibraryBig, ListChecks, Mail, Gamepad2 } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { SchoolLiveProfile } from './api';

export function SchoolServicesNav({ role, brand }: Pick<SchoolLiveProfile, 'role' | 'brand'>) {
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useLayoutEffect(() => {
    const strip = menu.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current]');
    if (!strip || !active || expanded || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollLeft += active.getBoundingClientRect().right - strip.getBoundingClientRect().right;
  }, [expanded, role, brand]);
  const services = [
    { path: '/school-life', name: 'الجدول والحضور', icon: CalendarDays },
    ...(role !== 'student' ? [{ path: '/school-life/alerts', name: 'مركز المتابعة', icon: BellRing }] : []),
    { path: '/school-life/learning', name: 'التعلّم والواجبات', icon: BookOpen },
    ...(brand === 'qadisiyah' ? [
      { path: '/school-life/resources', name: 'المصادر الدراسية', icon: LibraryBig },
      { path: '/school-life/calendar', name: 'التقويم الدراسي', icon: CalendarRange },
      { path: '/school-life/history', name: 'السجل الدراسي', icon: Archive },
      { path: '/qadisiyah/games', name: 'ألعاب القادسية', icon: Gamepad2 },
    ] : []),
    { path: '/school-life/community', name: role === 'student' ? 'التعاميم' : 'التعاميم والبريد', icon: Mail },
    { path: '/school-life/care', name: role === 'student' ? 'تواصل مع المرشد' : 'الرعاية الطلابية', icon: HeartHandshake },
    ...(role !== 'student' && brand === 'qadisiyah' ? [{ path: '/school-life/duties', name: 'مهامي الوظيفية', icon: ListChecks }] : []),
    ...(role === 'student' ? [] : [{ path: '/school-life/portfolio', name: 'ملف الإنجاز', icon: BriefcaseBusiness }]),
  ];

  return (
    <nav aria-label="خدمات المدرسة" className="mb-4 flex min-w-0 items-start print:hidden">
      <div id={menuId} ref={menu} className={cn('min-w-0 flex-1 gap-2 px-0.5 py-2 sm:flex sm:flex-wrap xl:grid xl:auto-cols-fr xl:grid-flow-col xl:grid-rows-1',
        expanded ? 'grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-none' : 'flex snap-x overflow-x-auto overscroll-x-contain [scrollbar-width:thin]')}>
      {services.map(({ path, name, icon: Icon }) => (
        <NavLink end to={path} key={path} className={({ isActive }) => cn(
          'inline-flex min-h-11 min-w-0 shrink-0 snap-start items-center gap-1.5 rounded-xl border px-2 py-1 text-sm font-semibold sm:gap-2 sm:px-3 xl:flex-col xl:justify-center xl:gap-1 xl:!px-1 xl:text-[.84rem]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          isActive ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card text-foreground hover:border-primary hover:text-primary',
        )}>
          <Icon aria-hidden="true" className="size-4 shrink-0 xl:size-5" />
          <span>{name}</span>
        </NavLink>
      ))}
      </div>
      <button type="button" aria-label={expanded ? 'طي قائمة الخدمات' : 'عرض جميع الخدمات'}
        aria-expanded={expanded} aria-controls={menuId} onClick={() => setExpanded(value => !value)}
        className="mt-2 grid size-11 shrink-0 place-items-center rounded-2xl border bg-card text-primary shadow-sm sm:hidden">
        {expanded ? <ChevronUp aria-hidden="true" /> : <LayoutGrid aria-hidden="true" className="size-5" />}
      </button>
    </nav>
  );
}
