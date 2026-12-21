import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Trophy, ArrowRight, Zap, Brain, Shuffle } from 'lucide-react';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { SUBJECTS, subjectById, type Subject, type SubjectId } from './bank';
import {
  BADGES, BOTS, answerPoints, applyResult, botScore, levelFor, loadProgress, saveProgress, scramble, shuffle,
  type Notice, type Progress,
} from './engine';
import './games.css';

const num = new Intl.NumberFormat('ar-SA');
type Mode = 'race' | 'memory' | 'scramble';
const MODES: { id: Mode; name: string; desc: string; icon: typeof Zap }[] = [
  { id: 'race', name: 'سباق المعرفة', desc: 'أجب أسرع من الأبطال الآليين', icon: Zap },
  { id: 'memory', name: 'ذاكرة الأزواج', desc: 'طابق المصطلح مع معناه', icon: Brain },
  { id: 'scramble', name: 'فك الشفرة', desc: 'رتّب الحروف لتكوين الكلمة', icon: Shuffle },
];

function announce(notices: Notice[]) {
  notices.forEach((n, i) => setTimeout(() => toast(n.title, { description: n.body }), i * 450));
}

export interface FinishedGame { score: number; perfect: boolean; board: { name: string; emoji: string; score: number; me?: boolean }[] }

/* ----------------------------- سباق المعرفة ----------------------------- */
const SECONDS = 15;
export function RaceGame({ subject, onDone }: { subject: Subject; onDone: (g: FinishedGame) => void }) {
  const questions = useMemo(() => shuffle(subject.questions).slice(0, 8).map((q) => {
    const correct = q.options[q.answer];
    const options = shuffle(q.options);
    return { ...q, options, answer: options.indexOf(correct) };
  }), [subject]);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [right, setRight] = useState(0);
  const bots = useMemo(() => BOTS.map((b) => ({ b, final: botScore(b, questions.length) })), [questions]);
  const doneRef = useRef(false);

  useEffect(() => {
    if (picked !== null) return;
    if (left <= 0) { settle(-1); return; }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left, picked]);

  function settle(choice: number) {
    if (picked !== null) return;
    const ok = choice === questions[i].answer;
    const s = ok ? streak + 1 : 0;
    const gained = ok ? answerPoints(left, SECONDS, s) : 0;
    setPicked(choice); setStreak(s); setScore((v) => v + gained); setRight((v) => v + (ok ? 1 : 0));
    setTimeout(() => {
      if (i + 1 < questions.length) { setI(i + 1); setPicked(null); setLeft(SECONDS); return; }
      if (doneRef.current) return;
      doneRef.current = true;
      const total = score + gained;
      onDone({
        score: total, perfect: right + (ok ? 1 : 0) === questions.length,
        board: [{ name: 'أنت', emoji: '🧑‍🎓', score: total, me: true }, ...bots.map(({ b, final }) => ({ name: b.name, emoji: b.emoji, score: final }))],
      });
    }, 1100);
  }

  const q = questions[i];
  const pos = (part: number) => `${Math.min(92, (part / questions.length) * 92)}%`;
  return (
    <section aria-label="سباق المعرفة" className="space-y-4">
      <div className="space-y-2 rounded-2xl border bg-card p-3">
        {[{ name: 'أنت', emoji: '🧑‍🎓', frac: i + (picked !== null ? 1 : 0) },
          ...bots.map(({ b }) => ({ name: b.name, emoji: b.emoji, frac: Math.min(questions.length, Math.round((i + (picked !== null ? 1 : 0)) * (0.7 + b.speed * 0.4))) }))].map((r) => (
          <div key={r.name} className="flex items-center gap-2">
            <span className="w-12 text-sm font-semibold">{r.name}</span>
            <div className="qg-track flex-1"><i style={{ width: pos(r.frac) }} /><span className="qg-runner" style={{ right: pos(r.frac) }}>{r.emoji}</span></div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-sm font-semibold">
        <span>السؤال {num.format(i + 1)} / {num.format(questions.length)}</span>
        <span>🔥 {num.format(streak)} · ⭐ {num.format(score)}</span>
      </div>
      <div className="qg-timer" role="timer" aria-label={`متبقي ${left} ثانية`}><i style={{ width: `${(left / SECONDS) * 100}%`, transition: 'width 1s linear' }} /></div>
      <h2 className="text-xl font-bold leading-relaxed" dir="auto">{q.q}</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {q.options.map((o, k) => (
          <button key={o} type="button" disabled={picked !== null} onClick={() => settle(k)} dir="auto"
            className={'qg-opt ' + (picked === null ? '' : k === q.answer ? 'ok' : k === picked ? 'bad' : '')}>{o}</button>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------- ذاكرة الأزواج ----------------------------- */
export function MemoryGame({ subject, onDone }: { subject: Subject; onDone: (g: FinishedGame) => void }) {
  const cards = useMemo(() => shuffle(subject.pairs.flatMap((p, n) => [
    { key: `t${n}`, pair: n, text: p.term }, { key: `m${n}`, pair: n, text: p.meaning },
  ])), [subject]);
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [bad, setBad] = useState(0);

  function flip(index: number) {
    if (open.length === 2 || open.includes(index) || done.includes(cards[index].pair)) return;
    const now = [...open, index];
    setOpen(now);
    if (now.length < 2) return;
    setMoves((m) => m + 1);
    const [a, b] = now;
    if (cards[a].pair === cards[b].pair) {
      const nextDone = [...done, cards[a].pair];
      setTimeout(() => { setDone(nextDone); setOpen([]); }, 450);
      if (nextDone.length === subject.pairs.length) {
        setTimeout(() => {
          const score = Math.max(30, 120 - bad * 12);
          onDone({ score, perfect: bad === 0, board: [{ name: 'أنت', emoji: '🧑‍🎓', score, me: true },
            ...BOTS.map((bot) => ({ name: bot.name, emoji: bot.emoji, score: Math.round(60 + bot.accuracy * 50) }))] });
        }, 900);
      }
    } else { setBad((v) => v + 1); setTimeout(() => setOpen([]), 800); }
  }

  return (
    <section aria-label="ذاكرة الأزواج" className="space-y-3">
      <p className="text-sm font-semibold">المحاولات: {num.format(moves)} · الأخطاء: {num.format(bad)}</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {cards.map((c, k) => (
          <button key={c.key} type="button" aria-label={open.includes(k) || done.includes(c.pair) ? c.text : 'بطاقة مقلوبة'}
            className={'qg-card ' + (open.includes(k) ? 'open ' : '') + (done.includes(c.pair) ? 'done' : '')} onClick={() => flip(k)}>
            <span className={open.includes(k) || done.includes(c.pair) ? 'front' : 'back'} dir="auto">
              {open.includes(k) || done.includes(c.pair) ? c.text : '؟'}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------- فك الشفرة ----------------------------- */
export function ScrambleGame({ subject, onDone }: { subject: Subject; onDone: (g: FinishedGame) => void }) {
  const words = useMemo(() => shuffle(subject.words).slice(0, 5), [subject]);
  const [w, setW] = useState(0);
  const tilesFor = (word: string) => scramble(word).map((ch, id) => ({ ch, id }));
  const [tiles, setTiles] = useState(() => tilesFor(words[0]));
  const [chosen, setChosen] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [hints, setHints] = useState(0);
  const [msg, setMsg] = useState('');
  const word = words[w];
  const letters = Array.from(word);

  function choose(id: number) {
    if (chosen.includes(id)) return;
    const now = [...chosen, id];
    setChosen(now);
    if (now.length < letters.length) return;
    const attempt = now.map((x) => tiles.find((t) => t.id === x)!.ch).join('');
    if (attempt === word) {
      const gained = Math.max(10, 30 - hints * 8);
      const total = score + gained;
      setScore(total); setMsg('✅ أحسنت!');
      setTimeout(() => {
        setMsg('');
        if (w + 1 >= words.length) {
          onDone({ score: total, perfect: hints === 0, board: [{ name: 'أنت', emoji: '🧑‍🎓', score: total, me: true },
            ...BOTS.map((b) => ({ name: b.name, emoji: b.emoji, score: Math.round(words.length * 30 * b.accuracy) }))] });
          return;
        }
        setW(w + 1); setTiles(tilesFor(words[w + 1])); setChosen([]);
      }, 700);
    } else { setMsg('❌ جرّب ترتيبًا آخر'); setTimeout(() => { setChosen([]); setMsg(''); }, 700); }
  }

  return (
    <section aria-label="فك الشفرة" className="space-y-4 text-center">
      <p className="text-sm font-semibold">الكلمة {num.format(w + 1)} / {num.format(words.length)} · ⭐ {num.format(score)}</p>
      <div className="flex flex-wrap justify-center gap-2" dir="rtl" aria-label="الكلمة">
        {letters.map((_, k) => <span key={k} className={'qg-slot ' + (chosen[k] !== undefined ? 'full' : '')}>{chosen[k] !== undefined ? tiles.find((t) => t.id === chosen[k])!.ch : ''}</span>)}
      </div>
      <div className="flex flex-wrap justify-center gap-2" dir="rtl">
        {tiles.map((t) => <button key={t.id} type="button" className="qg-tile" disabled={chosen.includes(t.id)} onClick={() => choose(t.id)}>{t.ch}</button>)}
      </div>
      <div className="flex justify-center gap-2">
        <button type="button" className="rounded-xl border px-3 py-2 text-sm font-semibold" onClick={() => setChosen([])}>مسح</button>
        <button type="button" className="rounded-xl border px-3 py-2 text-sm font-semibold"
          onClick={() => { setHints((h) => h + 1); setMsg(`تبدأ بالحرف «${letters[0]}»`); }}>💡 تلميح</button>
      </div>
      <p aria-live="polite" className="min-h-6 font-semibold">{msg}</p>
    </section>
  );
}

/* ----------------------------- الصفحة ----------------------------- */
export default function GamesPage() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const [subjectId, setSubjectId] = useState<SubjectId | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [result, setResult] = useState<FinishedGame | null>(null);
  const [round, setRound] = useState(0);
  const lvl = levelFor(progress.xp);
  const subject = subjectId ? subjectById(subjectId) : null;

  function finish(g: FinishedGame) {
    const rank = 1 + g.board.filter((r) => !r.me && r.score > g.score).length;
    const { next, notices } = applyResult(progress, subjectId!, g.score, g.perfect, rank);
    setProgress(next); saveProgress(next); setResult(g); announce(notices);
  }
  function reset() { setSubjectId(null); setMode(null); setResult(null); }
  function again() { setResult(null); setRound((r) => r + 1); }

  const leaders = useMemo(() => {
    const base: { name: string; emoji: string; xp: number; me?: boolean }[] = BOTS.map((b) => ({ name: b.name, emoji: b.emoji, xp: Math.round(300 + b.accuracy * 700 + b.speed * 200) }));
    return [...base, { name: progress.name, emoji: '🧑‍🎓', xp: progress.xp, me: true }].sort((a, b) => b.xp - a.xp);
  }, [progress]);

  return (
    <div dir="rtl" className="qg min-h-screen bg-background text-foreground">
      <Seo title="ألعاب القادسية" description="ألعاب تعليمية لكل مادة مع نقاط ومنافسة." path="/qadisiyah/games" noindex />
      <Header />
      <main id="school-main" tabIndex={-1} className="mx-auto w-full max-w-5xl space-y-6 px-4 pb-24 pt-6 sm:px-8">
        <div className="qg-hero">
          <span className="qg-float text-4xl" aria-hidden="true">{lvl.emoji}</span>
          <h1>ألعاب القادسية</h1>
          <p className="mb-3 opacity-90">مستواك: {lvl.name} · {num.format(progress.xp)} نقطة{lvl.next ? ` · التالي ${lvl.next.name} عند ${num.format(lvl.next.min)}` : ''}</p>
          <div className="qg-xp" role="progressbar" aria-valuenow={Math.round(lvl.progress * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${lvl.progress * 100}%` }} /></div>
          {progress.badges.length > 0 && <p className="mt-3 text-sm">{progress.badges.map((b) => `${BADGES[b]?.emoji ?? ''} ${BADGES[b]?.name ?? ''}`).join('  ·  ')}</p>}
        </div>

        {!subject && (
          <section aria-label="اختر المادة" className="space-y-3">
            <h2 className="text-2xl font-bold">اختر مادتك</h2>
            <div className="qg-grid">
              {SUBJECTS.map((s) => (
                <button key={s.id} type="button" className="qg-subject" style={{ background: s.tint, color: s.tint === '#382F42' ? '#F2E2D1' : '#382F42' }} onClick={() => setSubjectId(s.id)}>
                  <span className="qg-emoji" aria-hidden="true">{s.emoji}</span>
                  <b className="block text-lg">{s.name}</b>
                  <small>{progress.best[s.id] ? `أفضل نتيجة ${num.format(progress.best[s.id]!)}` : 'لم تلعب بعد'}</small>
                </button>
              ))}
            </div>
          </section>
        )}

        {subject && !mode && (
          <section aria-label="اختر اللعبة" className="space-y-3">
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowRight className="size-4" />المواد</button>
            <h2 className="text-2xl font-bold">{subject.emoji} {subject.name}</h2>
            <div className="qg-modes">
              {MODES.map(({ id, name, desc, icon: Icon }) => (
                <button key={id} type="button" className="qg-mode" onClick={() => setMode(id)}>
                  <Icon aria-hidden="true" className="mb-2 size-7 text-primary" /><b className="block">{name}</b><small className="text-muted-foreground">{desc}</small>
                </button>
              ))}
            </div>
          </section>
        )}

        {subject && mode && !result && (
          <div key={round} className="space-y-3">
            <button type="button" onClick={() => setMode(null)} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowRight className="size-4" />الألعاب</button>
            {mode === 'race' && <RaceGame subject={subject} onDone={finish} />}
            {mode === 'memory' && <MemoryGame subject={subject} onDone={finish} />}
            {mode === 'scramble' && <ScrambleGame subject={subject} onDone={finish} />}
          </div>
        )}

        {result && (
          <section aria-label="النتيجة" className="space-y-3 rounded-2xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-2xl font-bold"><Trophy className="size-6 text-primary" />النتيجة: {num.format(result.score)} نقطة</h2>
            <div className="space-y-2">
              {[...result.board].sort((a, b) => b.score - a.score).map((r, k) => (
                <div key={r.name} className={'qg-board-row ' + (r.me ? 'me' : '')}>
                  <b>{['🥇', '🥈', '🥉'][k] ?? num.format(k + 1)}</b><span>{r.emoji}</span><span className="flex-1 font-semibold">{r.name}</span><b>{num.format(r.score)}</b>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={again} className="rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground">العب مرة أخرى</button>
              <button type="button" onClick={() => { setResult(null); setMode(null); }} className="rounded-xl border px-4 py-2 font-bold">لعبة أخرى</button>
              <button type="button" onClick={reset} className="rounded-xl border px-4 py-2 font-bold">مادة أخرى</button>
            </div>
          </section>
        )}

        <section aria-label="لوحة الصدارة" className="space-y-2">
          <h2 className="flex items-center gap-2 text-xl font-bold"><Trophy className="size-5 text-primary" />لوحة الصدارة</h2>
          {leaders.map((r, k) => (
            <div key={r.name} className={'qg-board-row ' + (r.me ? 'me' : '')}>
              <b>{['🥇', '🥈', '🥉'][k] ?? num.format(k + 1)}</b><span>{r.emoji}</span><span className="flex-1 font-semibold">{r.name}</span><b>{num.format(r.xp)}</b>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">المنافسون الآليون يحاكون مستويات مختلفة لتدريبك.</p>
          <Link to="/qadisiyah" className="text-sm font-semibold text-primary">العودة إلى الرئيسية</Link>
        </section>
      </main>
    </div>
  );
}
