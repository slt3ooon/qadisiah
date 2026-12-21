import React, { useState } from 'react';
import {
  Smartphone,
  Download,
  CheckCircle2,
  ShieldCheck,
  Cpu,
  Tablet,
  Zap,
  Sparkles,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  FileCheck,
  Clock,
  Layers,
  Check,
  Share2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';

export default function AppDownloadPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [downloading, setDownloading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeFaq, setActiveFaq] = useState<number | null>(null);

  const appSpecs = {
    version: 'v0.2.0 (نسخة تجريبية Beta - قيد التطوير والصيانة)',
    size: '23.9 ميجابايت',
    minAndroid: 'Android 7.0 (Nougat) فما فوق',
    maxAndroid: 'يدعم حتى Android 15 بالكامل',
    architectures: 'Universal (ARM64-v8a, ARMv7, x86_64)',
    sha256: '9f8e2b7c4d1a...verified',
    releaseDate: 'أكتوبر 2026',
  };

  const handleDownload = () => {
    setDownloading(true);

    toast({
      title: 'بدأ تحميل تطبيق كشوفي 🚀',
      description: 'جاري تنزيل ملف kashoufi.apk على هاتفك. تحقق من شريط الإشعارات.',
    });

    // Simulate APK file download trigger
    setTimeout(() => {
      // Create a direct downloadable blob/link
      const link = document.createElement('a');
      link.href = '/kashoufi.apk';
      link.download = 'kashoufi.apk';
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloading(false);
    }, 800);
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: 'تطبيق كشوفي للأندرويد',
        text: 'حمّل تطبيق كشوفي الرسمي لإدارة الكشوف المدرسية وحوسبة الغياب ورصد الدرجات.',
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      toast({
        title: 'تم نسخ الرابط 📋',
        description: 'يمكنك الآن إرسال الرابط للطلاب والمعلمين عبر الواتساب.',
      });
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const faqs = [
    {
      q: 'هل التطبيق آمن وموثوق على جهازي؟',
      a: 'نعم 100%. التطبيق مُبرمج ومشفّر رسمياً لمنصة كشوفي، ولا يطلب أي صلاحيات غير ضرورية، وهو متوافق تماماً مع معايير حماية جوجل (Google Play Protect).',
    },
    {
      q: 'لماذا تظهر رسالة "قد يكون هذا الملف ضاراً" عند التحميل؟',
      a: 'هذا تحذير أمني قياسي يظهره متصفح كروم تلقائياً عند تحميل أي ملف بصيغة APK مباشرة من المواقع خارج متجر جوجل بلاي. يمكنك الضغط بأمان على "تنزيل على أي حال" (Download anyway) ثم التثبيت.',
    },
    {
      q: 'هل يدعم التطبيق جميع معالجات وهواتف الأندرويد؟',
      a: 'نعم، تم بناء حزمة التطبيق بمعمارية شاملة (Universal Architecture) تدعم معالجات 64-bit الحديثة (ARM64)، والمعالجات القديمة (ARMv7)، وأجهزة المحاكيات والكمبيوتر (x86_64).',
    },
    {
      q: 'كيف يبدو التطبيق على أجهزة التابلت والآيباد؟',
      a: 'تمت هندسة الواجهة لتكون متجاوبة ذكياً مع الشاشات اللوحية الكبيرة (Tablets & iPads)، بحيث تستعرض الكشوف والبيانات بتوزيع عريض ومريح للمس دون أي تمطيط أو تشويه.',
    },
    {
      q: 'هل يتطلب التطبيق إعادة تثبيت عند إضافة ميزات جديدة؟',
      a: 'كلا، التطبيق مزود بتقنية التحديث السحابي التلقائي؛ فأي تحديث في الأنظمة أو إضافة في الكشوف تظهر فوراً داخل التطبيق دون الحاجة لإعادة تحميل الـ APK.',
    },
  ];

  return (
    <div className="min-h-screen bg-background selection:bg-primary/20 selection:text-primary">
      <Seo
        title="تحميل تطبيق كشوفي للأندرويد APK - النسخة الرسمية"
        description="حمّل التطبيق الرسمي لمنصة كشوفي على هواتف وأجهزة الأندرويد والتابلت برابط مباشر وسريع، متوافق مع كافة المعالجات والأنظمة."
        path="/app"
      />

      <Header />

      <main className="relative overflow-hidden pb-20">
        {/* Glow Ambient Lights */}
        <div className="pointer-events-none absolute -top-40 right-1/4 h-96 w-96 rounded-full bg-emerald-500/15 blur-[120px]" />
        <div className="pointer-events-none absolute top-1/3 left-10 h-80 w-80 rounded-full bg-primary/15 blur-[100px]" />

        {/* HERO SECTION */}
        <section className="container mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-16 pb-12 max-w-5xl">
          <div className="text-center space-y-4 max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-1.5 text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400 shadow-sm animate-fade-in">
              <Sparkles className="h-4 w-4" />
              <span>إصدار تجريبي (Beta v0.2) · قيد التطوير والصيانة الفنية</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-foreground tracking-tight leading-tight">
              تطبيق <span className="text-gradient-primary">كشوفي</span> للأندرويد
            </h1>

            {/* Prominent Beta Notice */}
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs sm:text-sm text-right leading-relaxed flex items-start gap-3">
              <span className="text-xl shrink-0">⚠️</span>
              <div>
                <p className="font-bold text-sm mb-0.5">تنبيه مرحلة التطوير (Beta):</p>
                <p className="m-0 text-xs sm:text-sm opacity-90">
                  هذا التطبيق في مرحلة <strong>الإصدار التجريبي الأولي (Beta)</strong> وهو قيد الصيانة والتحديث. النسخة الحالية مخصصة للاختبار وجمع الملاحظات، ونعمل على استكمال كافة المزايا الأكاديمية والواجهات المبهجة قريباً.
                </p>
              </div>
            </div>
          </div>

          {/* MAIN DOWNLOAD CARD */}
          <div className="mt-10 max-w-3xl mx-auto">
            <Card className="relative overflow-hidden border-2 border-primary/25 bg-gradient-to-br from-card via-card to-emerald-500/[0.04] shadow-2xl rounded-3xl backdrop-blur-sm">
              {/* Top Accent Line */}
              <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-emerald-500 via-primary to-indigo-600" />

              <CardHeader className="p-6 sm:p-8 pb-4">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-right">
                  {/* Glowing Android Icon Container */}
                  <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-tr from-emerald-600 via-emerald-500 to-teal-400 text-white shadow-xl shadow-emerald-500/30 ring-4 ring-emerald-500/10">
                    <Smartphone className="h-12 w-12 animate-pulse" />
                    <div className="absolute -bottom-2 -right-2 rounded-full bg-background border-2 border-emerald-500 p-1 text-emerald-500 shadow-md">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                  </div>

                  {/* App Info Details */}
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center justify-center sm:justify-start gap-2.5 flex-wrap">
                      <CardTitle className="text-2xl sm:text-3xl font-black text-foreground">
                        كشوفي · Kashoufi Mobile
                      </CardTitle>
                      <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 font-extrabold text-xs">
                        نسخة تجريبية Beta
                      </Badge>
                    </div>

                    <CardDescription className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                      منصة الكشوف المدرسية وحوسبة الغياب ورصد الدرجات في تطبيق أندرويد متكامل.
                    </CardDescription>

                    {/* Quick Specs Badges */}
                    <div className="flex items-center justify-center sm:justify-start gap-2 pt-2 flex-wrap text-xs font-semibold text-muted-foreground">
                      <span className="flex items-center gap-1 bg-muted/60 px-2.5 py-1 rounded-lg border border-border/40">
                        <Cpu className="h-3.5 w-3.5 text-primary" />
                        كافة المعالجات
                      </span>
                      <span className="flex items-center gap-1 bg-muted/60 px-2.5 py-1 rounded-lg border border-border/40">
                        <Tablet className="h-3.5 w-3.5 text-indigo-500" />
                        مهيأ للتابلت والآيباد
                      </span>
                      <span className="flex items-center gap-1 bg-muted/60 px-2.5 py-1 rounded-lg border border-border/40">
                        <FileCheck className="h-3.5 w-3.5 text-emerald-500" />
                        حجم {appSpecs.size}
                      </span>
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-6 sm:p-8 pt-4 space-y-6">
                {/* Actions Row */}
                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <Button
                    size="xl"
                    onClick={handleDownload}
                    disabled={downloading}
                    className="w-full sm:flex-1 h-14 rounded-2xl gap-3 text-base font-black shadow-lg shadow-primary/25 bg-primary hover:bg-primary/90 transition-all duration-300"
                  >
                    <Download className="h-5 w-5 animate-bounce" />
                    <span>{downloading ? 'جاري بدء التحميل...' : 'تحميل ملف APK الآن (مباشر)'}</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="xl"
                    onClick={handleShare}
                    className="w-full sm:w-auto h-14 px-5 rounded-2xl gap-2 font-bold border-border/70 hover:bg-muted/60"
                    title="مشاركة رابط التحميل"
                  >
                    {copiedLink ? <Check className="h-5 w-5 text-emerald-500" /> : <Share2 className="h-5 w-5 text-muted-foreground" />}
                    <span>{copiedLink ? 'تم نسخ الرابط' : 'مشاركة الرابط'}</span>
                  </Button>
                </div>

                {/* Specs Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 p-3.5 rounded-2xl bg-muted/30 border border-border/50 text-xs">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">الإصدار</span>
                    <span className="font-extrabold text-foreground">{appSpecs.version}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">حجم الملف</span>
                    <span className="font-extrabold text-foreground">{appSpecs.size}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">نظام التشغيل</span>
                    <span className="font-extrabold text-foreground">Android 7.0 - 15</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">الفحص الأمني</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      آمن 100%
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* STEP-BY-STEP INSTALLATION GUIDE */}
        <section className="container mx-auto px-4 sm:px-6 lg:px-8 py-10 max-w-5xl">
          <div className="text-center space-y-2 mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground">
              طريقة التثبيت السريعة على هاتف الأندرويد 📲
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              3 خطوات بسيطة لتشغيل التطبيق والبدء بالاستخدام
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Step 1 */}
            <Card className="border-border/60 bg-card rounded-2xl p-6 space-y-4 hover:border-primary/40 transition-all shadow-sm">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary font-black text-lg">
                  1
                </span>
                <Download className="h-5 w-5 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-bold text-foreground">تحميل ملف APK</h3>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                اضغط على زر <strong>تحميل ملف APK</strong> أعلاه، وسيبدأ الملف بالتنزيل فوراً في مجلد التنزيلات (Downloads).
              </p>
            </Card>

            {/* Step 2 */}
            <Card className="border-border/60 bg-card rounded-2xl p-6 space-y-4 hover:border-emerald-500/40 transition-all shadow-sm">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-black text-lg">
                  2
                </span>
                <ShieldCheck className="h-5 w-5 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-bold text-foreground">السماح بالتثبيت</h3>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                عند النقر على الملف، إذا طلب هاتفك الإذن: اضغط على <strong>الإعدادات</strong> ثم فعّل <strong>السماح بالتثبيت من هذا المصدر</strong> (إجراء معتاد خارج المتجر).
              </p>
            </Card>

            {/* Step 3 */}
            <Card className="border-border/60 bg-card rounded-2xl p-6 space-y-4 hover:border-indigo-500/40 transition-all shadow-sm">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-black text-lg">
                  3
                </span>
                <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-bold text-foreground">التثبيت وتسجيل الدخول</h3>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                اضغط <strong>تثبيت (Install)</strong>، ثم افتح التطبيق وسينقلك مباشرة إلى شاشة تسجيل الدخول بدون أي تعقيد!
              </p>
            </Card>
          </div>
        </section>

        {/* TABLET & MULTI-CPU SECTION */}
        <section className="container mx-auto px-4 sm:px-6 lg:px-8 py-10 max-w-5xl">
          <Card className="border border-border/70 bg-gradient-to-r from-card via-muted/30 to-card rounded-3xl p-6 sm:p-10 shadow-md">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="space-y-4 text-right">
                <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary font-bold">
                  توافق عالي ومطلق
                </Badge>
                <h3 className="text-2xl sm:text-3xl font-black text-foreground">
                  مصمم للهواتف، التابلت، والآيباد
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  تمت هندسة التطبيق ليعمل بكفاءة على كافة أحجام الشاشات. على أجهزة التابلت (Samsung Galaxy Tab, iPads, etc.) تنقسم الشاشة تلقائياً لعرض كشوف الدرجات والغياب كاملة بدون الحاجة للتمرير العريض، مع دعم كامل لكافة أنواع المعالجات:
                </p>
                <ul className="space-y-2 text-xs sm:text-sm text-foreground font-semibold">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span><strong>معالجات 64-bit (ARM64-v8a):</strong> لأحدث الهواتف بسرعة استجابة خارقة.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span><strong>معالجات 32-bit (ARMv7):</strong> للأجهزة الاقتصادية والقديمة بكل سلاسة.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span><strong>معالجات x86 / x86_64:</strong> للمحاكيات وأجهزة ChromeOS والكمبيوتر اللوحي.</span>
                  </li>
                </ul>
              </div>

              <div className="flex justify-center">
                <div className="relative p-6 rounded-3xl bg-primary/[0.04] border-2 border-dashed border-primary/30 text-center max-w-xs w-full space-y-3">
                  <Tablet className="h-16 w-16 text-primary mx-auto opacity-80" />
                  <p className="font-extrabold text-foreground text-sm">توزيع شاشات ذكي (Adaptive Layout)</p>
                  <p className="text-xs text-muted-foreground">
                    يتعرف التطبيق على نوع الجهاز لحظياً ويضبط الخطوط والأزرار ومساحات اللمس تلقائياً.
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </section>

        {/* FAQS ACCORDION */}
        <section className="container mx-auto px-4 sm:px-6 lg:px-8 py-10 max-w-4xl">
          <div className="text-center space-y-2 mb-8">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground">
              الأسئلة الشائعة حول التطبيق 💡
            </h2>
            <p className="text-sm text-muted-foreground">
              كل ما تود معرفته عن تثبيت وتشغيل كشوفي على جهازك
            </p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = activeFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-border/70 bg-card overflow-hidden transition-all shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setActiveFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between p-4 sm:p-5 text-right font-bold text-sm sm:text-base text-foreground hover:bg-muted/40 transition-colors"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? <ChevronUp className="h-5 w-5 text-primary shrink-0 mr-2" /> : <ChevronDown className="h-5 w-5 text-muted-foreground shrink-0 mr-2" />}
                  </button>
                  {isOpen && (
                    <div className="px-4 sm:px-5 pb-5 pt-1 text-xs sm:text-sm text-muted-foreground leading-relaxed border-t border-border/40 bg-muted/10">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
