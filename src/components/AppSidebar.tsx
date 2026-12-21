import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarDays,
  MessageCircle,
  Sparkles,
  Wrench,
  LogOut,
  Moon,
  Sun,
  GraduationCap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/components/ThemeProvider';
import { useSchoolIdentity } from '@/features/school-life/SchoolIdentity';

export type AppRole = 'student' | 'teacher' | 'school' | 'principal';

export const roleLabel = (role?: AppRole) =>
  role === 'student'
    ? 'طالب'
    : role === 'teacher'
    ? 'معلم'
    : role === 'principal'
    ? 'مدير مدرسة'
    : 'مدرسة';

const roleIcon: Record<AppRole, string> = {
  student:   '🎓',
  teacher:   '📚',
  principal: '🏫',
  school:    '🏢',
};

const dashboardPath: Record<AppRole, string> = {
  student:   '/student-dashboard-new',
  teacher:   '/teacher-dashboard-new',
  principal: '/principal-dashboard',
  school:    '/school-dashboard',
};

export function getNavItems(role?: AppRole) {
  const items = [
    { title: 'اللوحة الرئيسية', url: role ? dashboardPath[role] : '/', icon: LayoutDashboard },
    { title: 'المحادثات',       url: '/chat',       icon: MessageCircle },
    { title: 'الأنشطة',         url: '/activities', icon: Sparkles      },
  ];

  if (role) items.splice(1, 0, { title: 'اليوم الدراسي', url: '/school-life', icon: CalendarDays });

  if (role === 'teacher' || role === 'principal' || role === 'school') {
    items.push({ title: 'الأدوات', url: '/tools', icon: Wrench });
  }

  return items;
}

interface SidebarNavProps {
  user?: { name: string; role: AppRole } | null;
  onLogout?: () => void;
  onNavigate?: () => void;
}

export function SidebarNav({ user, onLogout, onNavigate }: SidebarNavProps) {
  const { pathname } = useLocation();
  const { identity, branded } = useSchoolIdentity();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const items = getNavItems(user?.role);

  return (
    <div className="flex h-full flex-col bg-sidebar">
      {/* Header / Brand */}
      <div className="px-5 pt-6 pb-4 border-b border-sidebar-border/50">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="absolute inset-0 rounded-xl bg-amber-500/20 blur-sm" />
            <img src={identity.mark} alt="" className={cn("relative h-10 w-10 object-contain", branded && "qadisiyah-mark")} />
          </div>
          <div>
            <p className="school-brand-title text-base font-extrabold text-white">{identity.name}</p>
            <p className="text-[11px] text-sidebar-foreground/50 mt-0.5">الكشوف الرقمية المدرسية</p>
          </div>
        </div>
      </div>

      {/* User info card */}
      {user && (
        <div className="mx-4 mt-4 rounded-xl bg-sidebar-accent/60 border border-sidebar-border/30 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">{roleIcon[user.role]}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-sidebar-foreground">{user.name}</p>
              <p className="text-xs text-sidebar-foreground/50">{roleLabel(user.role)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex flex-1 flex-col gap-1 px-3 py-4">
        <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/30">
          القائمة
        </p>
        {items.map((item) => {
          const active = pathname === item.url;
          return (
            <NavLink
              key={item.url}
              to={item.url}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                active
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-sm font-bold'
                  : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground'
              )}
            >
              <item.icon className={cn("h-[18px] w-[18px] shrink-0", active ? '' : 'opacity-70')} />
              <span>{item.title}</span>
              {active && (
                <div className="mr-auto h-1.5 w-1.5 rounded-full bg-sidebar-primary-foreground/40" />
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer actions */}
      <div className="px-3 pb-5 pt-2 border-t border-sidebar-border/50 space-y-1">

        <Button
          variant="ghost"
          className="w-full justify-start gap-3 rounded-xl text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground active:scale-[0.98] transition-all duration-300"
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          title={isDark ? 'التبديل إلى الوضع الصباحي' : 'التبديل إلى الوضع الليلي'}
        >
          <div className="relative h-5 w-5 flex items-center justify-center shrink-0">
            <Sun className={cn(
              "h-[18px] w-[18px] text-amber-400 absolute transition-all duration-500 ease-out",
              isDark ? "rotate-0 scale-100 opacity-100 drop-shadow-[0_0_6px_rgba(251,191,36,0.6)]" : "-rotate-90 scale-0 opacity-0"
            )} />
            <Moon className={cn(
              "h-[18px] w-[18px] text-sidebar-foreground absolute transition-all duration-500 ease-out",
              isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"
            )} />
          </div>
          <span className="text-sm font-semibold">{isDark ? 'الوضع الصباحي' : 'الوضع الليلي'}</span>
        </Button>

        {user && onLogout && (
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 rounded-xl text-red-400/80 hover:bg-red-500/10 hover:text-red-400"
            onClick={onLogout}
          >
            <LogOut className="h-[17px] w-[17px]" />
            <span className="text-sm">تسجيل الخروج</span>
          </Button>
        )}
      </div>
    </div>
  );
}

export function AppSidebar(_props: SidebarNavProps) {
  return null;
}
