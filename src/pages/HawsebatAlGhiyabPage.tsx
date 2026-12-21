import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2, Clock, ShieldCheck, ArrowLeft, ArrowRight,
  Sparkles, FileText, Bell, Users, School, ChevronDown, Check,
  AlertTriangle, Laptop, BarChart3, HelpCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import DotGrid from '@/components/DotGrid';

// ─── FAQ Data for SEO & Structured Data ───────────────────────────────────────
const faqs = [
  {
    q: 'ما هو نظام حوسبة الغياب المدرسي من كشوفي؟',
    a: 'هو نظام إلكتروني سحابي متكامل يتيح للمعلمين والإدارة المدرسية رصد حضور وغياب الطلاب لحظياً لكل حصة دراسية، والاستغناء الكامل عن الكشوف الورقية، مع إرسال إشعارات فورية وإصدار تقارير دورية متوافقة مع لوائح السلوك والمواظبة.',
  },
  {
    q: 'كيف تساهم حوسبة الغياب في تقليل نسبة غياب الطلاب؟',
    a: 'من خلال التوثيق الفوري للحصص والإشعار التلقائي لأولياء الأمور وإدارة المدرسة فور تسجيل الغياب أو التأخر، مما يحد من ظاهرة الغياب غير المبرر ويعزز الانضباط المدرسي.',
  },
  {
    q: 'هل يتطلب النظام أجهزة مخصصة أو تركيب برامج؟',
    a: 'لا، يعمل نظام حوسبة الغياب في كشوفي على كافة الأجهزة (الهواتف الذكية، الأجهزة اللوحية، وأجهزة الكمبيوتر) مباشرة عبر المتصفح دون الحاجة إلى تثبيت أي برامج معقدة.',
  },
  {
    q: 'هل يمكن استخراج تقارير إحصائية للغياب وطباعتها؟',
    a: 'نعم، يوفر النظام إمكانية تصدير كشوف الغياب اليومية والأسبوعية والفصلية بصيغ جاهزة للطباعة والتسليم للإدارة المدرسية ولجان التوجيه الطلابي بنقرة زر واحدة.',
  },
];

// ─── Comparison Features ──────────────────────────────────────────────────────
const comparisonPoints = [
  {
    feature: 'سرعة التحضير ورصد الحصة',
    paper: 'يستغرق 7-10 دقائق من وقت الحصة أسبوعياً',
    khofi: 'أقل من 30 ثانية بنقرة واحدة عبر الجوال',
  },
  {
    feature: 'توثيق الأعذار والاستئذان',
    paper: 'أوراق معرّضة للفقدان وصعبة التتبع',
    khofi: 'سجل سحابي رقمي موثق بتاريخ وساعة التعديل',
  },
  {
    feature: 'إشعار الإدارة وولي الأمر',
    paper: 'تأخير قد يمتد لأيام حتى فرز الكشوف',
    khofi: 'تنبيه فوري لحظة رصد غياب الطالب',
  },
  {
    feature: 'دقة التقارير الإحصائية',
    paper: 'تتطلب ساعات من الجمع اليدوي والتدقيق',
    khofi: 'رسوم بيانية وإحصاءات دقيقة تصدر آلياً',
  },
];

export default function HawsebatAlGhiyabPage() {
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // صفحة تعريفية لمحركات البحث — توجّه الزائر البشري للصفحة الرئيسية
  useEffect(() => {
    const isBot = /bot|crawler|spider|crawling|googlebot|bingbot/i.test(navigator.userAgent);
    if (!isBot) {
      const t = setTimeout(() => navigate('/', { replace: true }), 1500);
      return () => clearTimeout(t);
    }
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground relative selection:bg-primary/25" dir="rtl">
      {/* Dynamic SEO Meta & Structured Data */}
      <Seo
        title="حوسبة الغياب المدرسي للطلاب | نظام كشوفي الرقمي"
        description="نظام حوسبة الغياب المدرسي المعتمد من كشوفي - الحل التقني المبتكر لرصد غياب الطلاب والحصص يومياً وإرسال إشعارات فورية وتقارير حضور دقيقة بلا أوراق."
        path="/hawsebat-alghiyab"
      />

      {/* Structured Data: FAQPage & WebApplication */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": faqs.map((f) => ({
          "@type": "Question",
          "name": f.q,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": f.a
          }
        }))
      }) }} />

      {/* Official Top Header */}
      <Header />

      {/* ====== HERO SECTION ====== */}
      <section className="relative overflow-hidden border-b border-border/40">
        <div className="absolute inset-0 gradient-hero" />

        {/* Interactive DotGrid Effect */}
        <DotGrid
          dotSize={7}
          gap={24}
          baseColor="#3f3f54"
          activeColor="#3b82f6"
          proximity={130}
          speedTrigger={75}
          shockRadius={200}
          shockStrength={2.5}
        />

        <div className="pointer-events-none absolute -top-40 right-1/4 h-96 w-96 rounded-full bg-primary/25 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-80 w-80 rounded-full bg-emerald-500/15 blur-[100px]" />

        <div className="container relative z-10 pt-12 pb-16 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-32 px-4 sm:px-8">
          <div className="mx-auto max-w-4xl text-center">

            {/* Keyword Pill */}
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white/90 backdrop-blur-xl shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              الحل التقني الشامل للغياب المدرسي
            </div>

            {/* Target H1 for SEO */}
            <h1 className="mb-5 text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.2]">
              نظام{' '}
              <span className="text-gradient-gold drop-shadow-sm">حوسبة الغياب</span>{' '}
              المدرسي
              <br />
              <span className="text-2xl sm:text-3xl lg:text-4xl text-white/95 font-bold mt-2 inline-block">
                رصد فوري للطلاب وتوثيق ذكي للحصص
              </span>
            </h1>

            {/* Lead paragraph incorporating search terms */}
            <p className="mb-8 text-base sm:text-lg lg:text-xl text-white/80 leading-relaxed max-w-2xl mx-auto font-normal">
              ودّع الكشوف الورقية وفوضى حصر الغياب اليومي. يوفر لك نظام كشوفي أسرع طريقة لحوسبة غياب وحضور الطلاب في المدارس بضغطة زر مع حفظ السجلات السحابية المعتمدة.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-10">
              <Button
                variant="gold"
                size="xl"
                onClick={() => navigate('/auth?type=teacher')}
                className="w-full sm:w-auto gap-3 shadow-glow-gold hover:scale-[1.03] active:scale-[0.98] transition-all duration-300 font-bold px-8 py-6 text-base"
              >
                <Clock className="h-5 w-5" />
                تحضير الطلاب الآن
                <ArrowLeft className="h-4 w-4" />
              </Button>

              <Button
                variant="glass"
                size="xl"
                onClick={() => navigate('/auth?type=principal')}
                className="w-full sm:w-auto gap-3 text-white border-white/25 bg-white/10 hover:bg-white/20 hover:scale-[1.03] active:scale-[0.98] transition-all duration-300 font-bold backdrop-blur-md px-8 py-6 text-base"
              >
                <School className="h-5 w-5 text-amber-300" />
                لوحة الإدارة المدرسية
              </Button>
            </div>

            {/* Fast Trust Indicators */}
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-white/60">
              <div className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-400" />
                <span>رصد الحصة في 30 ثانية</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-400" />
                <span>متوافق مع الهواتف الذكية</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-400" />
                <span>إشعارات فورية وتقارير معتمدة</span>
              </div>
            </div>

          </div>
        </div>

        {/* Bottom smooth SVG curve */}
        <div className="absolute bottom-0 inset-x-0">
          <svg viewBox="0 0 1440 60" className="w-full fill-background" preserveAspectRatio="none">
            <path d="M0,60 L0,20 Q360,0 720,20 Q1080,40 1440,20 L1440,60 Z" />
          </svg>
        </div>
      </section>

      {/* ====== HOW ABSENCE COMPUTING WORKS (3-STEP PIPELINE) ====== */}
      <section className="py-16 sm:py-24 bg-background border-b border-border/50 relative">
        <div className="container px-4 sm:px-8">
          <div className="mb-14 text-center">
            <span className="text-xs font-bold text-primary px-3 py-1 rounded-full bg-primary/10 border border-primary/20 mb-3 inline-block">
              آلية العمل الذكية
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-foreground mb-3">
              كيف تتم حوسبة غياب الطلاب في كشوفي؟
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base max-w-xl mx-auto">
              خطوات مبسطة تجعل مهمة متابعة الانضباط المدرسي أسرع وأدق بنسبة 100%.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3 max-w-5xl mx-auto">
            <div className="p-6 rounded-2xl bg-card border border-border/60 shadow-xs relative">
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary font-black flex items-center justify-center mb-4 text-lg">
                1
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">اختيار الفصل والحصة</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                يفتح المعلم أو الوكيل حسابه ويحدد الفصل والمادة الدراسية لتظهر قائمة الطلاب تلقائياً مرتبة ومحدثة.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-card border border-border/60 shadow-xs relative">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 font-black flex items-center justify-center mb-4 text-lg">
                2
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">الرصد الفوري بلمسة واحدة</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                تحديد سريع لحالة الطالب: (حاضر، غائب، متأخر، أو مستأذن) مع خيار تسجيل سبب الغياب أو العذر المقبول مباشرة.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-card border border-border/60 shadow-xs relative">
              <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 font-black flex items-center justify-center mb-4 text-lg">
                3
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">إصدار التقارير والإشعارات</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                تُرحل البيانات لحظياً إلى لوحة إدارة المدرسة مع إمكانية طباعة كشف الغياب المعتمد وإرسال التنبيهات اللازمة.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ====== COMPARISON TABLE: PAPER VS KHOFI ====== */}
      <section className="py-16 sm:py-24 bg-muted/20 relative">
        <div className="container px-4 sm:px-8">
          <div className="mb-12 text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-3">
              الفرق بين الكشوف الورقية التقليدية وحوسبة الغياب في كشوفي
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base max-w-lg mx-auto">
              مقارنة واقعية توضح سبب انتقال المدارس الحديثة إلى الحل الرقمي الكامل
            </p>
          </div>

          <div className="max-w-4xl mx-auto overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border/70 bg-muted/50 text-foreground font-bold">
                    <th className="p-3.5 sm:p-4">المعيار</th>
                    <th className="p-3.5 sm:p-4 text-destructive/90">الكشوف الورقية التقليدية</th>
                    <th className="p-3.5 sm:p-4 text-emerald-600 dark:text-emerald-400">حوسبة الغياب في كشوفي ✨</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {comparisonPoints.map((row, idx) => (
                    <tr key={idx} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3.5 sm:p-4 font-bold text-foreground">{row.feature}</td>
                      <td className="p-3.5 sm:p-4 text-muted-foreground">{row.paper}</td>
                      <td className="p-3.5 sm:p-4 font-semibold text-emerald-600 dark:text-emerald-400">
                        {row.khofi}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ====== FAQ ACCORDION SECTION (FOR GOOGLE RICH SNIPPETS) ====== */}
      <section className="py-16 sm:py-24 bg-background relative">
        <div className="container px-4 sm:px-8 max-w-4xl mx-auto">
          <div className="mb-12 text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/25 px-4 py-1.5 text-xs font-bold text-primary mb-3">
              <HelpCircle className="h-3.5 w-3.5" />
              الأسئلة الأكثر شيوعاً
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-foreground mb-3">
              كل ما تريد معرفته عن حوسبة الغياب
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base">
              إجابات شاملة لأسئلة المعلمين والإداريين حول تطبيق النظام
            </p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, i) => (
              <div
                key={i}
                className="rounded-2xl border border-border/60 bg-card overflow-hidden transition-all shadow-xs"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-center justify-between p-4 sm:p-5 text-right font-bold text-sm sm:text-base text-foreground hover:bg-muted/40 transition-colors"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform duration-200 ${
                      openFaq === i ? 'rotate-180 text-primary' : ''
                    }`}
                  />
                </button>
                {openFaq === i && (
                  <div className="p-4 sm:p-5 pt-0 text-xs sm:text-sm text-muted-foreground leading-relaxed border-t border-border/40 bg-muted/10">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Bottom Conversion CTA */}
          <div className="mt-14 p-8 rounded-3xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/25 text-center">
            <h3 className="text-xl sm:text-2xl font-black text-foreground mb-2">
              ابدأ حوسبة غياب طلابك اليوم مع كشوفي
            </h3>
            <p className="text-muted-foreground text-sm mb-6 max-w-md mx-auto">
              انضم إلى الكادر التعليمي الذي يعتمد على كشوفي لتحقيق أقصى درجات الانضباط المدرسي.
            </p>
            <Button
              variant="default"
              size="lg"
              onClick={() => navigate('/auth')}
              className="gap-2 font-bold px-8 shadow-md hover:scale-105 transition-all"
            >
              تسجيل الدخول للنظام
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* ====== FOOTER WITH INTERNAL LINKS ====== */}
      <footer className="border-t border-border/60 bg-card/60 backdrop-blur-sm relative z-10">
        <div className="container py-10 px-4 sm:px-8">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="شعار كشوفي"
                onError={(e) => { (e.target as HTMLImageElement).src = "/favicon.png"; }}
                className="h-9 w-9 object-contain"
              />
              <span className="text-lg font-extrabold text-foreground">كشوفي</span>
            </div>
            <p className="text-sm text-muted-foreground">
              نظام الكشوف الرقمية المدرسية وحوسبة الغياب — جميع الحقوق محفوظة © 2025
            </p>

            {/* Internal Links for SEO */}
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-primary pt-2">
              <button onClick={() => navigate('/')} className="hover:underline">
                الرئيسية
              </button>
              <span>•</span>
              <button onClick={() => navigate('/hawsebat-alghiyab')} className="hover:underline">
                حوسبة الغياب المدرسي
              </button>
              <span>•</span>
              <button onClick={() => navigate('/auth?type=teacher')} className="hover:underline">
                بوابة المعلم
              </button>
              <span>•</span>
              <button onClick={() => navigate('/auth?type=student')} className="hover:underline">
                بوابة الطالب
              </button>
            </div>

            <a
              href="mailto:Wkroh@proton.me"
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors font-mono pt-2"
            >
              Wkroh@proton.me
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
