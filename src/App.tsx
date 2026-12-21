import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import StatusMark from "@/components/ui/StatusMark";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import React, { lazy, Suspense } from "react";
import { isQadisiyahProject, SchoolIdentityProvider } from "./features/school-life/SchoolIdentity";
import { IdentityIntro } from "./features/school-life/IdentityIntro";
import { isNativeApp } from "./lib/platform";

const Index = lazy(() => import("./pages/Index"));
const SecretSchoolRegister = lazy(() => import("./pages/SecretSchoolRegister"));
const PrincipalDashboard = lazy(() => import("./pages/PrincipalDashboard"));
const AuthLogin = lazy(() => import("./pages/AuthLogin"));
const StudentDashboardNew = lazy(() => import("./pages/StudentDashboardNew"));
const TeacherDashboardNew = lazy(() => import("./pages/TeacherDashboardNew"));
const TeacherRegisterByToken = lazy(() => import("./pages/TeacherRegisterByToken"));
const ToolsPage = lazy(() => import("./pages/ToolsPage"));
const ActivitiesPage = lazy(() => import("./pages/ActivitiesPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const AdminGate = lazy(() => import("./pages/AdminGate"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const HawsebatAlGhiyabPage = lazy(() => import("./pages/HawsebatAlGhiyabPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const StudentTrackingRecord = lazy(() => import("./pages/StudentTrackingRecord"));
const AppDownloadPage = lazy(() => import("./pages/AppDownloadPage"));
const MobileApp = lazy(() => import("./mobile/MobileApp"));

const SchoolLifePage = lazy(() => import("./features/school-life/SchoolLifePage"));
const QadisiyahHome = lazy(() => import("./features/school-life/SchoolLifePage").then((module) => ({ default: module.QadisiyahHome })));
const ParentPortal = lazy(() => import("./features/school-life/ParentPortal"));
const SchoolLearningPage = lazy(() => import("./features/school-life/SchoolLearningPage"));
const SchoolResourcesPage = lazy(() => import("./features/school-life/SchoolResourcesPage"));
const SchoolAcademicCalendar = lazy(() => import("./features/school-life/SchoolAcademicCalendar"));
const SchoolStaffPage = lazy(() => import("./features/school-life/SchoolStaffPage"));
const SchoolStaffDuties = lazy(() => import("./features/school-life/SchoolStaffDuties"));
const SchoolProfessionalDevelopment = lazy(() => import("./features/school-life/SchoolProfessionalDevelopment"));
const SchoolClassroomTools = lazy(() => import("./features/school-life/SchoolClassroomTools"));
const SchoolWeeklyPlan = lazy(() => import("./features/school-life/SchoolWeeklyPlan"));
const AcademicHistory = lazy(() => import("./features/school-life/AcademicHistory"));
const SchoolAttentionCenter = lazy(() => import("./features/school-life/SchoolAttentionCenter"));
const SchoolCommunityPage = lazy(() => import("./features/school-life/SchoolCommunityPage"));
const QadisiyahStudentLogin = lazy(() => import("./features/school-life/QadisiyahAccounts").then((module) => ({ default: module.QadisiyahStudentLogin })));
const QadisiyahLegacyStaffLogin = lazy(() => import("./features/school-life/QadisiyahAccounts").then((module) => ({ default: module.QadisiyahLegacyStaffLogin })));

const queryClient = new QueryClient();

// Automatically reload if a new deployment changes chunk hashes
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    window.location.reload();
  });
}

const SECRET_SCHOOL_PATH = "schoohlaslogin1287r6gThwwyEFuKu";
const ADMIN_GATE_PATH = "admin-login-199-system-root";

interface ErrorBoundaryProps { children: React.ReactNode; }
interface ErrorBoundaryState {
  hasError: boolean;
  error?: any;
}

class RouteErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  componentDidCatch(error: any, info: any) {
    console.error("Route error caught by ErrorBoundary:", error, info);
    const errText = String(error?.message || error || '');
    if (
      errText.includes('useState') ||
      errText.includes('useContext') ||
      errText.includes('null (reading') ||
      errText.includes('Loading chunk') ||
      errText.includes('Failed to fetch dynamically imported module')
    ) {
      const lastReload = sessionStorage.getItem('last_dispatcher_reload');
      const now = Date.now();
      if (!lastReload || now - Number(lastReload) > 8000) {
        sessionStorage.setItem('last_dispatcher_reload', String(now));
        window.location.reload();
      }
    }
  }
  render() {
    if (this.state.hasError) {
      const errMsg = this.state.error?.message || String(this.state.error || 'خطأ غير معروف');
      return (
        <div className="min-h-screen grid place-items-center p-6 text-center bg-background text-foreground">
          <div className="space-y-4 max-w-md border border-border/60 bg-card p-6 rounded-2xl shadow-md">
            <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive grid place-items-center mx-auto text-2xl">
              ⚠️
            </div>
            <h2 className="text-xl font-bold text-foreground">حدث خطأ أثناء تحميل الصفحة</h2>
            <p className="text-sm text-muted-foreground">
              حدث خطأ غير متوقع أثناء معالجة هذه الصفحة. يمكنك تحديث الصفحة أو العودة إلى الواجهة الرئيسية.
            </p>

            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
              <button
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-xs hover:bg-primary/90 transition-colors"
              >
                تحديث الصفحة 🔄
              </button>
              <button
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.href = '/';
                }}
                className="px-4 py-2 bg-muted hover:bg-muted/80 text-foreground rounded-xl text-sm font-semibold transition-colors"
              >
                الرئيسية 🏠
              </button>
            </div>

            <div className="pt-3 border-t border-border/40">
              <button
                onClick={() => {
                  try {
                    localStorage.clear();
                    sessionStorage.clear();
                  } catch {
                    // Continue to sign-in if the browser blocks storage access.
                  }
                  window.location.href = '/auth';
                }}
                className="text-xs text-muted-foreground hover:text-destructive underline transition-colors"
              >
                مسح الجلسة المؤقتة وتسجيل الدخول من جديد 🚪
              </button>
            </div>

            {errMsg && (
              <details className="mt-3 text-right bg-muted/40 p-2.5 rounded-lg text-xs text-muted-foreground font-mono">
                <summary className="cursor-pointer font-sans font-medium text-foreground/80 mb-1">تفاصيل الخطأ التقني</summary>
                <div className="overflow-x-auto text-left dir-ltr p-1 select-all">{errMsg}</div>
              </details>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const GamesPage = lazy(() => import('./features/school-life/games/GamesPage'));

const App = () => {
  const isNative = isNativeApp();
  const home = isQadisiyahProject ? <Navigate to="/qadisiyah" replace /> : isNative ? <MobileApp /> : <Index />;
  const studentLogin = isQadisiyahProject ? '/qadisiyah/login' : '/auth?type=student';

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="vite-ui-theme">
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <SchoolIdentityProvider>
              <RouteErrorBoundary>
                <Suspense fallback={<div className="grid min-h-[45vh] place-items-center text-primary">
                  <StatusMark status="running" size={26} label="جارٍ تحميل الصفحة…" />
                </div>}>
                  <Routes>
                    <Route path="/mobile" element={<MobileApp />} />
                    <Route path="/qadisiyah" element={<QadisiyahHome />} />
                    <Route path="/qadisiyah/login" element={<IdentityIntro><QadisiyahStudentLogin /></IdentityIntro>} />
                    <Route path="/qadisiyah/staff-login" element={<IdentityIntro><QadisiyahLegacyStaffLogin /></IdentityIntro>} />
                    <Route path="/qadisiyah/games" element={<GamesPage />} />
                    <Route path="/school-life" element={<SchoolLifePage />} />
                    <Route path="/school-life/learning" element={<SchoolLearningPage />} />
                    <Route path="/school-life/resources" element={<SchoolResourcesPage />} />
                    <Route path="/school-life/calendar" element={<SchoolAcademicCalendar />} />
                    <Route path="/school-life/history" element={<AcademicHistory />} />
                    <Route path="/school-life/alerts" element={<SchoolAttentionCenter />} />
                    <Route path="/school-life/community" element={<SchoolCommunityPage />} />
                    <Route path="/school-life/portfolio" element={<SchoolStaffPage space="portfolio" />} />
                    <Route path="/school-life/duties" element={<SchoolStaffDuties />} />
                    <Route path="/school-life/development" element={<SchoolProfessionalDevelopment />} />
                    <Route path="/school-life/classroom-tools" element={<SchoolClassroomTools />} />
                    <Route path="/school-life/weekly-plan" element={<SchoolWeeklyPlan />} />
                    <Route path="/school-life/care" element={<SchoolStaffPage space="care" />} />
                    <Route path="/parent" element={<ParentPortal />} />
                    <Route path="/" element={home} />
                    <Route path="/auth" element={isNative && !isQadisiyahProject ? <MobileApp /> : <AuthLogin />} />
                    <Route path="/student-tracking-record" element={<StudentTrackingRecord />} />
                    <Route path="/student-login" element={<Navigate to={studentLogin} replace />} />
                    <Route path="/teacher-login" element={<Navigate to="/auth?type=teacher" replace />} />
                    <Route path="/school-login" element={<Navigate to="/auth?type=principal" replace />} />
                    <Route path="/student-dashboard" element={isNative ? <MobileApp /> : <Navigate to="/student-dashboard-new" replace />} />
                    <Route path="/teacher-dashboard" element={<Navigate to="/teacher-dashboard-new" replace />} />
                    <Route path="/school-dashboard" element={<Navigate to="/principal-dashboard" replace />} />
                    <Route path="/student-dashboard-new" element={isNative ? <MobileApp /> : <StudentDashboardNew />} />
                    <Route path="/teacher-dashboard-new" element={<TeacherDashboardNew />} />
                    <Route path="/principal-dashboard" element={<PrincipalDashboard />} />
                    <Route path="/teacher-register/:token" element={<TeacherRegisterByToken />} />
                    <Route path="/tools" element={<ToolsPage />} />
                    <Route path="/activities" element={<ActivitiesPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path={`/${SECRET_SCHOOL_PATH}`} element={<SecretSchoolRegister />} />
                    <Route path={`/${ADMIN_GATE_PATH}`} element={<AdminGate />} />
                    <Route path="/admin" element={<Navigate to={`/${ADMIN_GATE_PATH}`} replace />} />
                    <Route path="/admin-login" element={<Navigate to={`/${ADMIN_GATE_PATH}`} replace />} />
                    <Route path="/admin-auth" element={<AdminLogin />} />
                    <Route path="/admin-dashboard" element={<AdminDashboard />} />
                    <Route path="/hawsebat-alghiyab" element={<HawsebatAlGhiyabPage />} />
                    <Route path="/student-absence" element={<Navigate to="/hawsebat-alghiyab" replace />} />
                    <Route path="/app" element={<AppDownloadPage />} />
                    <Route path="/download" element={<Navigate to="/app" replace />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </RouteErrorBoundary>
            </SchoolIdentityProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
  );
};

export default App;
