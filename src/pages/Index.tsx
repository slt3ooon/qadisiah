import { useEffect, useState } from 'react';
import {
  GraduationCap, UserCircle, BookOpen, School,
  CheckCircle, FileText, Bell, ArrowLeft,
  Mail, ChevronLeft, Star, Shield, Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Header } from '@/components/Header';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import logoAsset from '@/assets/kashoufi-logo.png.asset.json';
import DotGrid from '@/components/DotGrid';
import { Seo } from '@/components/Seo';

const features = [
  {
    icon: CheckCircle,
    title: 'كشوف الحضور والغياب',
    description: 'متابعة دقيقة لحضور وغياب الطلاب مع تفاصيل يومية وسجل تاريخي كامل',
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/20',
  },
  {
    icon: FileText,
    title: 'كشوف الدرجات',
    description: 'تتبع الدرجات مع إمكانية الزيادة والنقصان وتوثيق الأسباب لكل تعديل',
    color: 'text-success',
    bg: 'bg-success/10',
    border: 'border-success/20',
  },
  {
    icon: Bell,
    title: 'الملاحظات والتنبيهات',
    description: 'إشعارات فورية لأداء الطلاب مع إمكانية التواصل المباشر',
    color: 'text-amber-500',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
  },
  {
    icon: School,
    title: 'إدارة المدارس',
    description: 'نظام متكامل لإدارة بيانات المدارس والطلاب والمعلمين',
    color: 'text-purple-500',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/20',
  },
];



const loginCards = [
  {
    title: 'الطالب',
    description: 'استعرض كشوف حضورك ودرجاتك بالتفاصيل الكاملة',
    icon: GraduationCap,
    path: '/auth?type=student',
    variant: 'default' as const,
    badge: 'الأكثر استخداماً',
    color: 'from-primary/5 to-primary/10',
    borderColor: 'border-primary/20 hover:border-primary/50',
    iconBg: 'bg-primary/10',
    iconColor: 'text-primary',
    btnVariant: 'default' as const,
  },
  {
    title: 'المعلم',
    description: 'إدارة كشوف الحضور والدرجات للطلاب بسهولة ودقة',
    icon: BookOpen,
    path: '/auth?type=teacher',
    variant: 'default' as const,
    badge: null,
    color: 'from-success/5 to-success/10',
    borderColor: 'border-success/20 hover:border-success/50',
    iconBg: 'bg-success/10',
    iconColor: 'text-success',
    btnVariant: 'success' as const,
  },
  {
    title: 'مدير المدرسة',
    description: 'إدارة شاملة للمدرسة والكادر التعليمي والطلاب',
    icon: Shield,
    path: '/auth?type=principal',
    variant: 'default' as const,
    badge: null,
    color: 'from-amber-500/5 to-amber-500/10',
    borderColor: 'border-amber-500/20 hover:border-amber-500/50',
    iconBg: 'bg-amber-500/10',
    iconColor: 'text-amber-500',
    btnVariant: 'gold' as const,
  },
];

export default function Index() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data: roleData } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id);

        const roles = new Set((roleData || []).map(({ role }) => role));
        if (roles.has('admin')) {
          const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          navigate(aal?.currentLevel === 'aal2' ? '/admin-dashboard' : '/admin-auth');
          return;
        }
        if (roles.has('principal')) { navigate('/principal-dashboard'); return; }
        if (roles.has('teacher')) { navigate('/teacher-dashboard-new'); return; }
        if (roles.has('student')) { navigate('/student-dashboard-new'); return; }
      }
      setChecking(false);
    };
    checkSession();
  }, [navigate]);

  if (checking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full" />
            <div className="absolute inset-0 animate-ping h-10 w-10 border-2 border-primary/20 rounded-full" />
          </div>
          <p className="text-sm text-muted-foreground animate-pulse">جاري التحقق...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Seo
        title="كشوفي - نظام الكشوف المدرسية وحوسبة الغياب الذكي"
        description="منصة كشوفي - الحل الشامل لإدارة الكشوف المدرسية وحوسبة غياب وحضور الطلاب ورصد الدرجات لحظياً للطلاب والمعلمين والمدارس."
        path="/"
      />
      <Header />

      {/* ====== HERO ====== */}
      <section className="relative overflow-hidden">
        {/* Dark gradient background */}
        <div className="absolute inset-0 gradient-hero" />

        {/* Interactive DotGrid Background Effect */}
        <DotGrid
          dotSize={8}
          gap={22}
          baseColor="#3f3f54"
          activeColor="#5227FF"
          proximity={140}
          speedTrigger={80}
          shockRadius={220}
          shockStrength={3}
          resistance={750}
          returnDuration={1.2}
        />

        {/* Glow blobs */}
        <div className="pointer-events-none absolute -top-40 right-1/3 h-96 w-96 rounded-full bg-primary/30 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-72 w-72 rounded-full bg-amber-500/20 blur-[80px]" />
        <div className="pointer-events-none absolute top-1/2 left-10 h-64 w-64 rounded-full bg-cyan-500/10 blur-[80px]" />

        <div className="container relative z-10 pt-16 pb-20 sm:pt-24 sm:pb-32 lg:pt-32 lg:pb-44 px-4 sm:px-8">
          <div className="mx-auto max-w-3xl text-center">

            {/* Heading */}
            <h1
              className="mb-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl animate-fade-in"
              style={{ animationDelay: '0.15s' }}
            >
              إدارة{' '}
              <span className="text-gradient-gold">الكشوف المدرسية</span>
            </h1>

            {/* Sub heading */}
            <p
              className="mb-10 text-lg text-white/70 sm:text-xl leading-relaxed animate-fade-in"
              style={{ animationDelay: '0.25s' }}
            >
              منصة رقمية متكاملة لإدارة كشوف الحضور والغياب والدرجات
              <br className="hidden sm:block" />
              للطلاب والمعلمين والمدارس — في مكان واحد
            </p>

            {/* CTAs */}
            <div
              className="flex flex-col gap-4 sm:flex-row sm:justify-center animate-fade-in"
              style={{ animationDelay: '0.35s' }}
            >
              <Button
                variant="gold"
                size="xl"
                onClick={() => navigate('/auth?type=student')}
                className="gap-3 shadow-glow-gold hover:scale-105 transition-all duration-300 font-bold"
              >
                <UserCircle className="h-5 w-5" />
                دخول الطالب
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="glass"
                size="xl"
                onClick={() => navigate('/auth?type=teacher')}
                className="gap-3 text-white border-white/25 bg-white/10 hover:bg-white/20 hover:scale-105 transition-all duration-300 font-bold backdrop-blur-md"
              >
                <BookOpen className="h-5 w-5" />
                دخول المعلم
              </Button>
            </div>
          </div>
        </div>

        {/* Bottom wave */}
        <div className="absolute bottom-0 inset-x-0">
          <svg viewBox="0 0 1440 80" className="w-full fill-background" preserveAspectRatio="none">
            <path d="M0,80 L0,40 Q360,0 720,40 Q1080,80 1440,40 L1440,80 Z" />
          </svg>
        </div>
      </section>

      {/* ====== FEATURES ====== */}
      <section className="py-14 sm:py-24 lg:py-32 bg-muted/20 relative">
        <div className="absolute inset-0 dot-pattern opacity-15 pointer-events-none" />
        <div className="container relative">
          <div className="mb-16 text-center">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/20 px-4 py-1.5 text-xs font-bold text-primary shadow-xs">
              <Star className="h-3.5 w-3.5 fill-primary" />
              مميزات المنصة الذكية
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-3">
              كل ما تحتاجه المدرسة في مكان واحد
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto text-base">
              نظام شامل ومتكامل يوفر كل الأدوات اللازمة لإدارة الكشوف والدرجات والحضور بكفاءة واحترافية
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature, index) => (
              <Card
                key={index}
                className={`border rounded-2xl animate-fade-in hover-lift transition-all duration-300 bg-card/80 backdrop-blur-sm shadow-sm hover:shadow-md ${feature.border}`}
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                <CardHeader className="pb-3">
                  <div className={`mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl shadow-inner ${feature.bg}`}>
                    <feature.icon className={`h-7 w-7 ${feature.color}`} />
                  </div>
                  <CardTitle className="text-lg font-bold">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <CardDescription className="text-sm leading-relaxed text-muted-foreground">{feature.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="mt-10 text-center">
            <a href="/student-tracking-record" className="font-bold text-primary underline-offset-4 hover:underline">
              تعرّف على سجل متابعة الطلاب الإلكتروني ←
            </a>
          </div>
        </div>
      </section>

      {/* ====== LOGIN CARDS ====== */}
      <section className="py-14 sm:py-24 bg-background relative">
        <div className="container">
          <div className="mb-16 text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/25 px-4 py-1.5 text-xs font-bold text-primary dark:bg-primary/20 dark:border-primary/40 dark:text-primary-foreground shadow-xs">
              بوابة الدخول الموحدة
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-3">اختر نوع حسابك</h2>
            <p className="text-muted-foreground text-base">سجل دخولك حسب صلاحياتك للوصول إلى لوحة التحكم الخاصة بك</p>
          </div>

          <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-3">
            {loginCards.map((card, i) => (
              <div
                key={i}
                onClick={() => navigate(card.path)}
                className={`
                  relative cursor-pointer rounded-2xl border-2 transition-all duration-300
                  bg-gradient-to-br ${card.color} ${card.borderColor}
                  hover:-translate-y-2 hover:shadow-xl
                  animate-fade-in p-7 flex flex-col items-center text-center group bg-card
                `}
                style={{ animationDelay: `${i * 0.12}s` }}
              >
                {/* Badge */}
                {card.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3.5 py-0.5 text-xs font-extrabold text-white shadow-md whitespace-nowrap">
                    {card.badge}
                  </div>
                )}

                {/* Icon */}
                <div className={`mb-6 flex h-20 w-20 items-center justify-center rounded-2xl ${card.iconBg} group-hover:scale-110 shadow-sm transition-transform duration-300`}>
                  <card.icon className={`h-10 w-10 ${card.iconColor}`} />
                </div>

                <h3 className="text-2xl font-bold text-foreground mb-2">{card.title}</h3>
                <p className="text-sm text-muted-foreground mb-6 leading-relaxed min-h-[40px]">{card.description}</p>

                <Button
                  variant={card.btnVariant}
                  className="w-full gap-2 font-bold shadow-sm group-hover:shadow-md"
                  onClick={(e) => { e.stopPropagation(); navigate(card.path); }}
                >
                  تسجيل الدخول
                  <ChevronLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====== FOOTER ====== */}
      <footer className="border-t border-border/60 bg-card">
        <div className="container py-10">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt="شعار كشوفي" onError={(e) => { (e.target as HTMLImageElement).src = "/favicon.png"; }} className="h-9 w-9 object-contain" />
              <span className="text-lg font-extrabold text-foreground">كشوفي</span>
            </div>
            <p className="text-sm text-muted-foreground">
              نظام الكشوف الرقمية المدرسية وحوسبة الغياب — جميع الحقوق محفوظة © 2025
            </p>

            {/* SEO Internal Links */}
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs font-semibold text-primary pt-1">
              <button onClick={() => navigate('/hawsebat-alghiyab')} className="hover:underline">
                حوسبة الغياب المدرسي
              </button>
              <span className="text-muted-foreground/40">•</span>
              <button onClick={() => navigate('/auth?type=teacher')} className="hover:underline">
                بوابة المعلم
              </button>
              <span className="text-muted-foreground/40">•</span>
              <button onClick={() => navigate('/auth?type=student')} className="hover:underline">
                بوابة الطالب
              </button>
              <span className="text-muted-foreground/40">•</span>
              <button onClick={() => navigate('/auth?type=principal')} className="hover:underline">
                إدارة المدرسة
              </button>
            </div>

            <a
              href="mailto:Wkroh@proton.me"
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors font-mono pt-1"
            >
              <Mail className="h-3.5 w-3.5" />
              Wkroh@proton.me
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
