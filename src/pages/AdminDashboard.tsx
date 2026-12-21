import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { LogOut, ShieldCheck, Loader2, Building2, Layers, ListChecks, CalendarDays } from 'lucide-react';
import { GradeComponentsManager } from '@/components/admin/GradeComponentsManager';
import { SchoolsManager } from '@/components/admin/SchoolsManager';
import { TermsManager, HolidaysManager } from '@/components/admin/TermsManager';
import { MobileTabNav } from '@/components/MobileTabNav';
import RubberSegment from '@/components/ui/RubberSegment';
import { useTheme } from '@/components/ThemeProvider';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { resolvedTheme, theme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const [activeTab, setActiveTab] = useState('schools');
  const [checking, setChecking] = useState(true);
  const [name, setName] = useState('');

  useEffect(() => {
    let active = true;

    const check = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/', { replace: true }); return; }

      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const { data: roles, error: rolesError } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
      const isAdmin = !rolesError && roles?.some((role) => role.role === 'admin');

      if (!isAdmin) {
        await supabase.auth.signOut();
        navigate('/', { replace: true });
        return;
      }

      if (aal?.currentLevel !== 'aal2') {
        navigate('/admin-auth', { replace: true });
        return;
      }

      const { data: profile } = await supabase
        .from('profiles').select('full_name').eq('user_id', user.id).maybeSingle();

      if (!active) return;
      setName(profile?.full_name ?? 'مدير النظام');
      setChecking(false);
    };

    check();
    return () => { active = false; };
  }, [navigate]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/', { replace: true });
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const tabItems = [
    { value: 'schools', label: 'المدارس المسجلة', icon: <Building2 className="h-4 w-4" /> },
    { value: 'holidays', label: 'الإجازات الرسمية 🌴', icon: <CalendarDays className="h-4 w-4 text-emerald-500" /> },
    { value: 'terms', label: 'نظام الأترام', icon: <Layers className="h-4 w-4" /> },
    { value: 'grades', label: 'بنود الدرجات', icon: <ListChecks className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      <header className="border-b bg-card/95 backdrop-blur sticky top-0 z-40">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
              <ShieldCheck className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-bold leading-tight">لوحة المشرف العام</p>
              <p className="text-xs text-muted-foreground">{name}</p>
            </div>
            <Badge variant="secondary">Admin</Badge>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout} className="text-destructive hover:text-destructive hover:bg-destructive/10">
            <LogOut className="h-4 w-4 ml-2" />
            خروج
          </Button>
        </div>
      </header>

      <main className="container py-8 space-y-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          {/* Mobile Tab Navigation */}
          <div className="sm:hidden">
            <MobileTabNav
              items={tabItems}
              value={activeTab}
              onChange={setActiveTab}
              activeColorClass="bg-primary text-primary-foreground shadow-sm"
            />
          </div>

          {/* Desktop Tab Navigation */}
          <div className="hidden sm:block overflow-x-auto pb-1 max-w-full no-scrollbar">
            <RubberSegment
              className="border border-border/50 shadow-sm"
              items={tabItems}
              value={activeTab}
              onChange={(val) => setActiveTab(val)}
              size="md"
              radius={12}
              inset={3}
              equalSlots={false}
              stretch={100}
              squash={3}
              speed={1}
              glide={75}
              trackColor={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)'}
              thumbColor={isDark ? '#6366f1' : '#4f46e5'}
              textColor={isDark ? '#94a3b8' : '#64748b'}
              activeTextColor="#ffffff"
              draggable
            />
          </div>

          <TabsContent value="schools" className="space-y-4 focus-visible:outline-none">
            <SchoolsManager />
          </TabsContent>

          <TabsContent value="holidays" className="space-y-4 focus-visible:outline-none">
            <HolidaysManager />
          </TabsContent>

          <TabsContent value="terms" className="space-y-4 focus-visible:outline-none">
            <TermsManager />
          </TabsContent>

          <TabsContent value="grades" className="space-y-4 focus-visible:outline-none">
            <GradeComponentsManager />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
