import { useState, useEffect } from 'react';
import { CalendarDays, Menu, Moon, Sun, ChevronDown, WifiOff, RefreshCw, LogOut, MessageCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTheme } from '@/components/ThemeProvider';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { AppSidebar, SidebarNav, roleLabel, type AppRole } from '@/components/AppSidebar';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { useSchoolIdentity } from '@/features/school-life/SchoolIdentity';
import { cn } from '@/lib/utils';
import { subscribeToOfflineSync, syncOfflineQueue } from '@/lib/offlineSync';

interface HeaderProps {
  user?: {
    name: string;
    role: AppRole;
  } | null;
  onLogout?: () => void;
  showDashboardQuickNav?: boolean;
}

const roleColors: Record<AppRole, string> = {
  student:   'bg-primary/10 text-primary border-primary/20',
  teacher:   'bg-emerald-500/10 text-emerald-800 border-emerald-500/25 dark:text-emerald-300',
  principal: 'bg-amber-500/10 text-amber-800 border-amber-500/20 dark:text-amber-300',
  school:    'bg-purple-500/10 text-purple-600 border-purple-500/20 dark:text-purple-400',
};

export function Header({ user, onLogout, showDashboardQuickNav: showDashboardQuickNavProp }: HeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { identity, branded } = useSchoolIdentity();
  const isHome = location.pathname === identity.home;
  const schoolPage = location.pathname.startsWith('/school-life')
    || location.pathname.startsWith('/qadisiyah') || location.pathname === '/parent';
  const { theme, setTheme, resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const [open, setOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pendingCount, setPendingCount] = useState<number>(0);

  const isDashboardRoute = [
    '/student-dashboard-new',
    '/student-dashboard',
    '/teacher-dashboard-new',
    '/teacher-dashboard',
    '/principal-dashboard',
    '/school-dashboard',
    '/activities',
    '/school-life',
    '/chat',
  ].includes(location.pathname);

  const isDashboardUser = Boolean(
    user && ['teacher', 'principal', 'school', 'student'].includes(user.role)
  );

  const shouldShowQuickNav = showDashboardQuickNavProp !== undefined
    ? showDashboardQuickNavProp
    : (!isHome && (isDashboardUser || isDashboardRoute));

  useEffect(() => {
    const unsubscribe = subscribeToOfflineSync((queue, online) => {
      setIsOnline(online);
      setPendingCount(queue.length);
    });
    return unsubscribe;
  }, []);

  return (
    <>
      {schoolPage && <a href="#school-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:font-semibold focus:text-primary-foreground">انتقل إلى المحتوى</a>}
      <header className="sticky top-0 z-30 w-full">
        {/* Top border glow line */}
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

        <div className="border-b border-border/60 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70 shadow-sm">
          <div className="flex h-16 items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-4 md:px-8">

            {/* LEFT: logo + menu */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
              {user && (
                <Sheet open={open} onOpenChange={setOpen}>
                  <SheetTrigger asChild>
                    <Button variant="ghost" size="sm" className="hidden sm:flex h-9 px-2.5 sm:px-3 gap-1.5 sm:gap-2 rounded-xl text-foreground font-semibold border border-border/40 hover:bg-muted/50 touch-manipulation" aria-label="القائمة">
                      <Menu className="h-5 w-5 text-primary" />
                      <span className="hidden sm:inline text-xs font-bold">القائمة</span>
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-72 p-0 border-l border-sidebar-border">
                    <SidebarNav user={user} onLogout={onLogout} onNavigate={() => setOpen(false)} />
                  </SheetContent>
                </Sheet>
              )}

              <Link
                className="group flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                to={identity.home}
              >
                <div className="relative flex shrink-0 items-center justify-center">
                  <div className="absolute inset-0 rounded-xl bg-primary/20 blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <img
                    src={identity.mark}
                    alt=""
                    onError={(e) => { (e.target as HTMLImageElement).src = "/favicon.png"; }}
                    className={cn("relative h-10 w-10 object-contain transition-transform duration-300 group-hover:scale-105", branded && "qadisiyah-mark")}
                  />
                </div>
                <span className="school-brand-title min-w-0 truncate font-extrabold text-foreground sm:text-lg">
                  {identity.name}
                </span>
              </Link>
            </div>

            {/* RIGHT: controls */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              {/* Offline / Online Sync Status Pill */}
              {(!isOnline || pendingCount > 0) && (
                <button
                  type="button"
                  onClick={() => isOnline && syncOfflineQueue()}
                  title={isOnline ? 'انقر للمزامنة الفورية مع السيرفر' : 'أنت تعمل بدون اتصال بالإنترنت'}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-all animate-fade-in shadow-sm",
                    !isOnline
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      : "border-primary/40 bg-primary/10 text-primary"
                  )}
                >
                  {!isOnline ? (
                    <>
                      <WifiOff className="h-3.5 w-3.5 text-amber-500 animate-pulse" />
                      <span>أوفلاين {pendingCount > 0 && `(${pendingCount})`}</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 text-primary animate-spin" />
                      <span>جاري مزامنة ({pendingCount})</span>
                    </>
                  )}
                </button>
              )}

              {user && (
                <Button asChild variant="ghost" size="icon-sm" className={cn("h-9 w-9 rounded-xl border border-border/50", location.pathname.startsWith("/school-life") && "bg-primary/10 text-primary")}>
                  <Link to="/school-life" title="اليوم الدراسي" aria-label="اليوم الدراسي" aria-current={location.pathname === "/school-life" ? "page" : undefined}>
                    <CalendarDays aria-hidden="true" className="size-[18px]" />
                  </Link>
                </Button>
              )}

              {/* Activities & Chat Quick Buttons - Only in Dashboards (Teacher, Principal, Student) */}
              {shouldShowQuickNav && (
                <>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => navigate('/activities')}
                    className={cn(
                      "relative h-9 w-9 rounded-xl border transition-all duration-300 active:scale-90 shadow-xs",
                      isDashboardUser && "hidden sm:inline-flex",
                      location.pathname === '/activities'
                        ? "bg-primary/10 text-primary border-primary/30"
                        : "border-border/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 hover:border-primary/30"
                    )}
                    title="الأنشطة"
                    aria-label="الأنشطة"
                  >
                    <Sparkles className="h-[18px] w-[18px]" />
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => navigate('/chat')}
                    className={cn(
                      "relative h-9 w-9 rounded-xl border transition-all duration-300 active:scale-90 shadow-xs",
                      isDashboardUser && "hidden sm:inline-flex",
                      location.pathname === '/chat'
                        ? "bg-primary/10 text-primary border-primary/30"
                        : "border-border/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 hover:border-primary/30"
                    )}
                    title="المحادثات"
                    aria-label="المحادثات"
                  >
                    <MessageCircle className="h-[18px] w-[18px]" />
                  </Button>
                </>
              )}



              {/* Theme toggle with fluid icon animation & micro-feedback */}
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className="relative h-9 w-9 rounded-xl border border-border/40 hover:bg-muted/70 active:scale-90 transition-all duration-300 overflow-hidden shadow-xs hover:border-primary/30"
                title={isDark ? 'التبديل إلى الوضع الصباحي' : 'التبديل إلى الوضع الليلي'}
                aria-label="تبديل مظهر الموقع"
              >
                <Sun className={cn(
                  "h-[18px] w-[18px] text-amber-400 absolute transition-all duration-500 ease-out",
                  isDark ? "rotate-0 scale-100 opacity-100 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]" : "-rotate-90 scale-0 opacity-0"
                )} />
                <Moon className={cn(
                  "h-[18px] w-[18px] text-foreground absolute transition-all duration-500 ease-out",
                  isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"
                )} />
              </Button>

              {/* Mobile Logout Quick Button */}
              {user && onLogout && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={onLogout}
                  className="h-9 w-9 rounded-lg sm:hidden text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  title="تسجيل الخروج"
                  aria-label="تسجيل الخروج"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              )}

              {/* User badge (logged in) */}
              {user ? (
                <div className={cn(
                  "hidden items-center gap-2 rounded-xl border px-3 py-1.5 text-sm sm:flex",
                  roleColors[user.role]
                )}>
                  <span className="font-bold">{user.name}</span>
                  <span className="text-xs">· {roleLabel(user.role)}</span>
                </div>
              ) : (
                !isHome && (
                  <Button variant="outline" size="sm" onClick={() => navigate(identity.home)}>
                    الرئيسية
                  </Button>
                )
              )}
            </div>

          </div>
        </div>
      </header>

      {/* Stitch Executive Floating Mobile Bottom Navigation */}
      {user && <MobileBottomNav user={user} />}
    </>
  );
}
