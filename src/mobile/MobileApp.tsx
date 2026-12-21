import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Moon, RefreshCw, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import StatusMark from '@/components/ui/StatusMark';
import { useTheme } from '@/components/ThemeProvider';
import { isQadisiyahProject, useSchoolIdentity } from '@/features/school-life/SchoolIdentity';
import { supabase } from '@/integrations/supabase/client';
import { calculateFullAcademicYearStats } from '@/lib/termConfig';
import { meanGrade } from '@/lib/studentRecords';
import { useToast } from '@/hooks/use-toast';
import { MobileAuth } from './MobileAuth';
import { MobileBottomBar, resolveMobileTab, type MobileTab } from './MobileBottomBar';
import { MobileAttendance, MobileStudentHome } from './MobileStudentHome';
import { MobileGradesTab } from './MobileGradesTab';
import { MobileNotificationsTab } from './MobileNotificationsTab';
import { MobileProfileTab } from './MobileProfileTab';
import { mobileRecords, studentAnnouncements, studentNotices } from './mobileRecords';

function Loading() {
  return <div className="grid min-h-[50vh] place-items-center text-primary"><StatusMark status="running" label="جارٍ تجهيز حسابك…" /></div>;
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return <div role="alert" className="mx-auto grid max-w-sm justify-items-center gap-4 px-4 py-12 text-center">
    <p>تعذّر تحميل بيانات حسابك المدرسي.</p>
    <Button onClick={onRetry}><RefreshCw aria-hidden="true" /> إعادة المحاولة</Button>
    <Button variant="outline" onClick={() => void supabase.auth.signOut()}>تسجيل الخروج</Button>
  </div>;
}

export default function MobileApp() {
  const { userId, profile, loading, reload, error } = useSchoolIdentity();
  if (loading) return <Loading />;
  if (!userId) return isQadisiyahProject ? <Navigate replace to="/qadisiyah" /> : <MobileAuth onSuccess={reload} />;
  if (error || !profile) return <Retry onRetry={reload} />;
  if (profile.role !== 'student') return <Navigate replace to={profile.role === 'principal' ? '/principal-dashboard' : '/teacher-dashboard-new'} />;
  if (!profile.studentId) return <Retry onRetry={reload} />;

  return <StudentWorkspace key={userId + profile.studentId} userId={userId} studentId={profile.studentId} schoolId={profile.schoolId} />;
}

function StudentWorkspace({ userId, studentId, schoolId }: { userId: string; studentId: string; schoolId: string }) {
  const { identity } = useSchoolIdentity();
  const { setTheme, resolvedTheme } = useTheme();
  const reduce = useReducedMotion();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const tab = resolveMobileTab(params.get('tab'));
  const go = (next: MobileTab) => {
    const updated = new URLSearchParams(params);
    updated.set('tab', next === 'alerts' ? 'announcements' : next === 'home' ? 'overview' : next);
    setParams(updated, { replace: tab !== 'home' });
  };
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [tab]);
  const records = useQuery({
    queryKey: ['mobile-records', userId, studentId, schoolId],
    queryFn: () => mobileRecords(userId, studentId, schoolId), retry: false, gcTime: 0,
  });
  const notices = useQuery({
    queryKey: ['mobile-notifications', studentId],
    queryFn: () => studentNotices(studentId), retry: false, gcTime: 0,
  });
  const announcements = useQuery({
    queryKey: ['mobile-announcements', userId, schoolId],
    queryFn: () => studentAnnouncements(schoolId), retry: false, gcTime: 0, enabled: tab === 'alerts',
  });
  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) toast({ title: 'تعذّر تسجيل الخروج', variant: 'destructive' });
    else navigate(identity.home, { replace: true });
  }

  if (records.isPending) return <Loading />;
  if (records.isError) return <Retry onRetry={() => void records.refetch()} />;
  const data = records.data;
  const stats = calculateFullAcademicYearStats(data.attendance, data.terms, data.holidays, data.student.created_at);
  const average = meanGrade(data.grades);
  const unread = notices.data?.filter(n => !n.is_read).length ?? 0;
  const dark = resolvedTheme === 'dark';
  return (
    <div dir="rtl" className="min-h-screen bg-background pt-[env(safe-area-inset-top)] text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <Link to={identity.home} className="flex min-w-0 items-center gap-2 font-extrabold">
            <img src={identity.mark} alt="" className="qadisiyah-mark size-10 object-contain"/>{identity.name}
          </Link>
          <Button variant="outline" size="icon" aria-label="تبديل مظهر الموقع" className="rounded-full" onClick={() => setTheme(dark ? 'light' : 'dark')}>
            {dark ? <Sun /> : <Moon />}
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl px-4 pt-5 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : .16 }}>
            {tab === 'home' && <MobileStudentHome records={data} stats={stats} average={average} unread={unread} onNavigate={go} />}
            {tab === 'attendance' && <MobileAttendance records={data} stats={stats} />}
            {tab === 'grades' && <MobileGradesTab grades={data.grades} />}
            {tab === 'alerts' && (notices.isError || announcements.isError
              ? <Retry onRetry={() => { void notices.refetch(); void announcements.refetch(); }} />
              : notices.isPending || announcements.isPending ? <Loading />
              : <MobileNotificationsTab notifications={notices.data} announcements={announcements.data} studentId={studentId} />)}
            {tab === 'profile' && <MobileProfileTab records={data} attendanceRate={stats.totalAcademicDays ? stats.attendanceRate : null}
              average={average} onLogout={signOut} />}
          </motion.div>
        </AnimatePresence>
      </main>
      <MobileBottomBar activeTab={tab} onChangeTab={go} unreadCount={unread} />
    </div>
  );
}
