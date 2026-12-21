import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CircleHelp, Grid2X2, Headset, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

type Panel = 'sections' | 'support' | 'about' | 'faq' | 'intro';
const originalPath = '/qadisiyah/original';
const introSeenKey = 'qadisiya_intro_seen_v3';
const supportUrl = 'https://wa.me/qr/7PCVZ4GGQWULE1';
const options = [
  { id: 'sections', title: 'الأقسام', icon: Grid2X2 },
  { id: 'support', title: 'الدعم', icon: Headset },
  { id: 'about', title: 'عن المنصة', icon: CircleHelp },
  { id: 'intro', title: 'المقدمة', icon: Play },
] as const;

export function QadisiyahPortalActions() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const original = panel === 'intro' || panel === 'about' || panel === 'faq' ? panel : null;
  const originalTitle = panel === 'intro' ? 'المقدمة التعريفية لمتوسطة القادسية' : 'عن متوسطة القادسية والأسئلة الشائعة';

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (sessionStorage.getItem(introSeenKey) === '1') return;
      sessionStorage.setItem(introSeenKey, '1');
      setPanel('intro');
    } catch {
      // The replay button still works when storage is unavailable.
    }
  }, []);

  useEffect(() => {
    function closeOriginal(event: MessageEvent) {
      if (event.origin === window.location.origin &&
          event.source === frame.current?.contentWindow &&
          event.data === 'qadisiyah:close-original-panel') {
        setPanel(null);
      }
    }

    window.addEventListener('message', closeOriginal);
    return () => window.removeEventListener('message', closeOriginal);
  }, []);

  return <>
    <nav aria-label="اختصارات القادسية" className="mx-auto mb-5 flex max-w-6xl flex-wrap items-center justify-between gap-2">
      <Button asChild size="sm" className="min-h-11 rounded-full px-4">
        <Link to="/qadisiyah/staff-login">دخول الموظفين <ArrowLeft aria-hidden="true" /></Link>
      </Button>
      <div className="flex flex-wrap gap-1">
        <Button asChild size="sm" variant="ghost" className="min-h-11 rounded-full"><Link to="/parent">ولي الأمر</Link></Button>
        <Button asChild size="sm" variant="ghost" className="min-h-11 rounded-full">
          <a href={originalPath + '/guide.html'} target="_blank" rel="noopener">دليل الموقع</a>
        </Button>
        <Button size="sm" variant="ghost" className="min-h-11 rounded-full" onClick={() => setPanel('support')}>تواصل معنا</Button>
      </div>
    </nav>
    <nav aria-label="شريط القادسية السفلي" className="fixed inset-x-0 bottom-0 z-30 bg-background/90 px-3 pb-[max(.6rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-sm">
      <div className="mx-auto grid max-w-md grid-cols-4 gap-1 rounded-3xl border bg-card p-1 shadow-lg">
        {options.map(({id,title,icon:Icon}) => (
          <button key={id} type="button" className="grid min-h-12 place-content-center justify-items-center gap-1 rounded-2xl px-1 py-2 text-xs font-semibold text-primary hover:bg-secondary focus-visible:outline focus-visible:outline-ring"
            onClick={() => setPanel(id)}>
            <Icon className="size-5" aria-hidden="true" />{title}
          </button>
        ))}
      </div>
    </nav>
    <Dialog open={original !== null} onOpenChange={open => { if (!open) setPanel(null); }}>
      {original && (
        <DialogContent className="!inset-0 !flex !h-[100dvh] !w-screen !max-w-none !translate-x-0 !translate-y-0 !rounded-none !border-0 !bg-transparent !p-0 !shadow-none [&>button]:hidden">
          <DialogTitle className="sr-only">{originalTitle}</DialogTitle>
          <DialogDescription className="sr-only">القادسية لايف</DialogDescription>
          <iframe key={original} ref={frame} title={originalTitle} className="size-full border-0"
            src={originalPath + '/panels.html?panel=' + original} />
        </DialogContent>
      )}
    </Dialog>
    <Dialog open={panel === 'sections' || panel === 'support'} onOpenChange={open => {if (!open) setPanel(null);}}>
      <DialogContent dir="rtl" className="q-class-dialog max-w-[calc(100%-1.5rem)]">
        <div className="pr-8">
          <DialogTitle>{options.find(option => option.id === panel)?.title}</DialogTitle>
          <DialogDescription className="mt-1">متوسطة القادسية بالخبر</DialogDescription>
        </div>
        {panel === 'sections' && <div className="grid gap-2">
          {[
            ['/qadisiyah/login','دخول الطلاب'],
            ['/qadisiyah/staff-login','دخول المعلمين'],
            ['/qadisiyah/staff-login?group=administration','دخول الإدارة'],
            ['/parent','متابعة ولي الأمر'],
            ['/school-life/calendar','التقويم الدراسي'],
          ].map(([href,title]) => <Button key={href} asChild variant="outline" className="min-h-11 justify-between">
            <Link to={href} onClick={() => setPanel(null)}>{title}<ArrowLeft aria-hidden="true" /></Link>
          </Button>)}
          <Button variant="outline" className="min-h-11 justify-between" onClick={() => setPanel('faq')}>
            الأسئلة الشائعة <CircleHelp aria-hidden="true" />
          </Button>
        </div>}
        {panel === 'support' && <div className="grid gap-3">
          <p className="leading-7">للمساعدة في تسجيل الدخول أو استعادة الرمز تواصل مع الدعم الفني للمدرسة.</p>
          <Button asChild><a href={supportUrl} target="_blank" rel="noopener noreferrer">واتساب الدعم الفني</a></Button>
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}
