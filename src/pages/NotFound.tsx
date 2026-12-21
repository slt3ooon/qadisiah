import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Seo } from "@/components/Seo";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-center" dir="rtl">
      <Seo
        title="الصفحة غير موجودة - كشوفي"
        description="الصفحة المطلوبة غير موجودة في نظام كشوفي."
        path={location.pathname}
        noindex
      />
      <div className="max-w-md w-full rounded-2xl border border-border/60 bg-card p-8 shadow-xl space-y-5 animate-fade-in">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20">
          <span className="text-2xl font-black">404</span>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-foreground">الصفحة غير موجودة</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            عذراً، الرابط الذي تحاول الوصول إليه غير موجود أو تم نقله.
          </p>
        </div>
        <div className="pt-2">
          <a
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground shadow-md hover:bg-primary/95 transition-all w-full sm:w-auto"
          >
            العودة إلى الرئيسية ←
          </a>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
