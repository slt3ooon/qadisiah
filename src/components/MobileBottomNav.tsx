import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  CalendarDays,
  DoorOpen,
  Users,
  FileText,
  Sparkles,
  MessageCircle,
  LayoutDashboard,
  ClipboardList,
  GraduationCap,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AppRole } from '@/components/AppSidebar';

interface MobileBottomNavProps {
  user?: { name: string; role: AppRole } | null;
}

interface NavItem {
  id: string;
  label: string;
  path: string;
  tab?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number | string;
}

export function MobileBottomNav({ user }: MobileBottomNavProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const currentPath = location.pathname;
  const searchParams = new URLSearchParams(location.search);
  const currentTab = searchParams.get('tab');

  const [activeTabOverride, setActiveTabOverride] = useState<string | null>(null);

  // Clear tab override on path changes
  useEffect(() => {
    setActiveTabOverride(null);
  }, [currentPath]);

  // Listen to tab events dispatched across the application
  useEffect(() => {
    const handleTabEvent = (e: Event) => {
      if (e instanceof CustomEvent && e.detail && typeof e.detail === 'string') {
        setActiveTabOverride(e.detail);
      }
    };
    window.addEventListener('khofi:set-tab', handleTabEvent);
    return () => window.removeEventListener('khofi:set-tab', handleTabEvent);
  }, []);

  if (!user) return null;

  const getItemsForRole = (role: AppRole): NavItem[] => {
    switch (role) {
      case 'teacher':
        return [
          {
            id: 'attendance',
            label: 'الفصول',
            path: '/teacher-dashboard-new',
            tab: 'attendance',
            icon: DoorOpen,
          },
          {
            id: 'students',
            label: 'الطلاب',
            path: '/teacher-dashboard-new',
            tab: 'students',
            icon: Users,
          },
          {
            id: 'grades',
            label: 'الدرجات',
            path: '/teacher-dashboard-new',
            tab: 'grades',
            icon: FileText,
          },
          {
            id: 'activities',
            label: 'الأنشطة',
            path: '/activities',
            icon: Sparkles,
          },
          {
            id: 'chat',
            label: 'المحادثات',
            path: '/chat',
            icon: MessageCircle,
          },
        ];

      case 'student':
        return [
          {
            id: 'overview',
            label: 'الرئيسية',
            path: '/student-dashboard-new',
            tab: 'overview',
            icon: LayoutDashboard,
          },
          {
            id: 'attendance',
            label: 'الحضور',
            path: '/student-dashboard-new',
            tab: 'attendance',
            icon: CalendarDays,
          },
          {
            id: 'grades',
            label: 'الدرجات',
            path: '/student-dashboard-new',
            tab: 'grades',
            icon: FileText,
          },
          {
            id: 'activities',
            label: 'الأنشطة',
            path: '/activities',
            icon: Sparkles,
          },
          {
            id: 'chat',
            label: 'المحادثات',
            path: '/chat',
            icon: MessageCircle,
          },
        ];

      case 'principal':
      case 'school':
        return [
          {
            id: 'students',
            label: 'الطلاب',
            path: '/principal-dashboard',
            tab: 'students',
            icon: Users,
          },
          {
            id: 'teachers',
            label: 'المعلمون',
            path: '/principal-dashboard',
            tab: 'teachers',
            icon: GraduationCap,
          },
          {
            id: 'records',
            label: 'السجلات',
            path: '/principal-dashboard',
            tab: 'records',
            icon: ClipboardList,
          },
          {
            id: 'activities',
            label: 'الأنشطة',
            path: '/activities',
            icon: Sparkles,
          },
          {
            id: 'chat',
            label: 'المحادثات',
            path: '/chat',
            icon: MessageCircle,
          },
        ];

      default:
        return [
          {
            id: 'home',
            label: 'الرئيسية',
            path: '/',
            icon: LayoutDashboard,
          },
          {
            id: 'activities',
            label: 'الأنشطة',
            path: '/activities',
            icon: Sparkles,
          },
          {
            id: 'chat',
            label: 'المحادثات',
            path: '/chat',
            icon: MessageCircle,
          },
          {
            id: 'tools',
            label: 'الأدوات',
            path: '/tools',
            icon: Wrench,
          },
        ];
    }
  };

  const navItems = getItemsForRole(user.role);

  const isItemActive = (item: NavItem) => {
    if (item.path !== currentPath) {
      // If navigating to other distinct pages like /activities or /chat
      return currentPath.startsWith(item.path);
    }

    const effectiveTab = activeTabOverride || currentTab;

    // On same dashboard path, check tab match
    if (item.tab) {
      if (item.id === 'attendance' && user.role === 'teacher') {
        return !effectiveTab || effectiveTab === 'attendance';
      }
      if (item.id === 'overview' && user.role === 'student') {
        return !effectiveTab || effectiveTab === 'overview';
      }
      if ((item.id === 'students' || item.tab === 'students') && (user.role === 'principal' || user.role === 'school')) {
        return !effectiveTab || effectiveTab === 'students';
      }
      return effectiveTab === item.tab;
    }

    return true;
  };

  const handleNavClick = (item: NavItem) => {
    if (item.tab) {
      setActiveTabOverride(item.tab);
      // Dispatch immediate in-page tab change event
      window.dispatchEvent(new CustomEvent('khofi:set-tab', { detail: item.tab }));
      // Perform routing / URL update
      navigate(`${item.path}?tab=${item.tab}`);
    } else {
      setActiveTabOverride(null);
      navigate(item.path);
    }
  };

  return (
    <nav
      aria-label="التنقل السفلي"
      className={cn(
        "sm:hidden fixed z-40 inset-x-0 bottom-0 pointer-events-none flex justify-center items-end px-3",
        "pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      )}
    >
      <div
        className={cn(
          "pointer-events-auto w-full max-w-md",
          "flex items-center justify-around",
          "rounded-full p-1.5",
          // Stitch glass styling tokens:
          "bg-background/85 dark:bg-slate-900/90",
          "backdrop-blur-2xl backdrop-saturate-180",
          "border border-border/70 dark:border-slate-800/80",
          "shadow-[0_12px_36px_-6px_rgba(15,23,42,0.18),0_4px_12px_rgba(15,23,42,0.08)]",
          "transition-all duration-300"
        )}
      >
        {navItems.map((item) => {
          const active = isItemActive(item);
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center py-1.5 px-1 rounded-full",
                "transition-all duration-200 ease-out select-none touch-manipulation",
                "active:scale-90 active:opacity-80",
                active
                  ? "text-primary dark:text-emerald-400 font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              )}
            >
              {/* Active pill glow effect */}
              {active && (
                <motion.span aria-hidden="true" layoutId="mobile-active-tab"
                  transition={{ type: 'spring', stiffness: 450, damping: 33 }}
                  className="nav-thumb absolute inset-0 rounded-full bg-primary/10" />
              )}

              <div className="relative flex items-center justify-center">
                <Icon
                  className={cn(
                    "h-5 w-5 transition-transform duration-200",
                    active ? "scale-110 stroke-[2.4]" : "stroke-[1.8]"
                  )}
                />
                {item.badge && (
                  <span className="absolute -top-1 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-black text-white shadow-xs">
                    {item.badge}
                  </span>
                )}
              </div>

              <span
                className={cn(
                  "text-[10px] tracking-tight transition-all duration-200 mt-0.5",
                  active ? "font-black" : "font-medium"
                )}
              >
                {item.label}
              </span>

              {/* Active dot indicator */}
              <span
                className={cn(
                  "h-1 w-1 rounded-full transition-all duration-300 mt-0.5",
                  active
                    ? "bg-primary dark:bg-emerald-400 opacity-100 scale-100"
                    : "opacity-0 scale-0"
                )}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
