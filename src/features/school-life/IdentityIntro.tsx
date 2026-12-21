import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { MARK_PARTS, MARK_VIEWBOX } from './identity-intro-paths';
import './identity-intro.css';

const SEEN_KEY = 'qadisiyah-identity-intro-seen';

/** مدة كل مشهد بالمللي ثانية. بطيئة عمدًا ليتسع الوقت للقراءة. */
const SCENES = [
  { ms: 4200, caption: 'مركز إثراء في الظهران', detail: 'صخور وطبقات متراكمة، منها اشتُقّ أصل الشعار.' },
  { ms: 6200, caption: 'الصخرتان تنزلان ثم ترتفعان', detail: 'لتصيرا نقطتَي التاء المربوطة «ة» التي يُختم بها اسم «القادسية».' },
  { ms: 5000, caption: 'خطوط إثراء', detail: 'شقوق رفيعة تقطع الكتلة، رمزًا للمعرفة المتراكمة طبقةً فوق طبقة.' },
  { ms: 5200, caption: 'برج الخبر', detail: 'يرتفع من قلب الشكل عمودًا قائمًا يرمز للمدينة والانطلاق.' },
  { ms: 3800, caption: 'متوسطة القادسية', detail: 'الخبر • المنطقة الشرقية — من الخبر إلى آفاق أوسع' },
] as const;

const FADE_OUT_MS = 700;

function alreadySeen() {
  try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** مقدمة تعريفية بالهوية تسبق شاشات دخول القادسية: تُعرض مرة واحدة لكل جلسة، ويمكن تخطيها. */
export function IdentityIntro({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(() => !alreadySeen() && !prefersReducedMotion());
  const [scene, setScene] = useState(0);
  const [leaving, setLeaving] = useState(false);

  const finish = useCallback(() => {
    setLeaving(true);
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* التخزين غير متاح */ }
    window.setTimeout(() => setActive(false), FADE_OUT_MS);
  }, []);

  useEffect(() => {
    if (!active || leaving) return;
    const timer = window.setTimeout(() => {
      if (scene >= SCENES.length - 1) finish();
      else setScene(scene + 1);
    }, SCENES[scene].ms);
    return () => window.clearTimeout(timer);
  }, [active, leaving, scene, finish]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') finish(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, finish]);

  const P = MARK_PARTS;
  const current = SCENES[scene];
  const wide = (key: keyof typeof P) => ({ '--cx': `${P[key].cx - 656}px`, '--cy': `${P[key].cy - 940}px` }) as React.CSSProperties;

  return (
    <>
      {children}
      {active && (
        <div className="qii-root" dir="rtl" data-scene={scene} data-leaving={leaving || undefined}
          role="dialog" aria-modal="true" aria-label="مقدمة تعريفية بهوية متوسطة القادسية">
          <button type="button" className="qii-skip" onClick={finish}>تخطي المقدمة</button>
          <svg className="qii-stage" viewBox={MARK_VIEWBOX} aria-hidden="true" focusable="false">
            {/* مشهد ١: مركز إثراء: طبقات صخرية متراكمة */}
            <g className="qii-ithra">
              {[0, 1, 2, 3, 4].map((i) => (
                <rect key={i} className="qii-slab" style={{ '--i': i } as React.CSSProperties}
                  x={150 + i * 34} y={1370 - i * 80} width={1000 - i * 68} height={70} rx={34} />
              ))}
            </g>

            {/* الصخرتان: تتحولان إلى نقطتَي الشعار */}
            <path className="qii-rock qii-rock-l" d={P.dotL.d} />
            <path className="qii-rock qii-rock-r" d={P.dotR.d} />

            {/* جسم الحرف: تنفتح بين أجزائه خطوط إثراء */}
            <g className="qii-body">
              <path d={P.bl.d} style={wide('bl')} />
              <path d={P.bm.d} style={wide('bm')} />
              <path d={P.curve.d} style={wide('curve')} />
              <path d={P.bar.d} style={wide('bar')} />
              <path d={P.tr.d} style={wide('tr')} />
            </g>

            {/* برج الخبر: رسم مبسّط يتحول إلى العمود القائم */}
            <g className="qii-tower">
              <path d="M1030 700 L1070 700 L1085 1440 L1015 1440 Z" />
              <rect x={985} y={640} width={140} height={46} rx={20} />
              <rect x={1040} y={560} width={30} height={90} rx={10} />
            </g>
            <path className="qii-column" d={P.col.d + P.colLine.d} fillRule="nonzero" />
          </svg>

          <div className="qii-caption" aria-live="polite" key={scene}>
            <h2>{current.caption}</h2>
            <p>{current.detail}</p>
          </div>
          <ol className="qii-dots" aria-hidden="true">
            {SCENES.map((_, i) => <li key={i} data-on={i <= scene || undefined} />)}
          </ol>
        </div>
      )}
    </>
  );
}
