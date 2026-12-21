import type { SubjectId } from './bank';

export type Rng = () => number;

export function shuffle<T>(items: T[], rng: Rng = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Points for one correct answer: base 10, plus a speed bonus (up to 10) and a streak bonus (up to 10). */
export function answerPoints(secondsLeft: number, secondsTotal: number, streak: number): number {
  const speed = Math.round(Math.max(0, Math.min(1, secondsLeft / secondsTotal)) * 10);
  const combo = Math.min(10, Math.max(0, streak - 1) * 2);
  return 10 + speed + combo;
}

export const LEVELS = [
  { min: 0, name: 'مبتدئ', emoji: '🌱' },
  { min: 150, name: 'متعلّم', emoji: '📘' },
  { min: 400, name: 'متميّز', emoji: '⭐' },
  { min: 800, name: 'بطل', emoji: '🏅' },
  { min: 1400, name: 'نجم القادسية', emoji: '👑' },
] as const;

export function levelFor(xp: number) {
  let index = 0;
  LEVELS.forEach((l, i) => { if (xp >= l.min) index = i; });
  const next = LEVELS[index + 1];
  return { ...LEVELS[index], index, next, progress: next ? (xp - LEVELS[index].min) / (next.min - LEVELS[index].min) : 1 };
}

export interface BotProfile { id: string; name: string; emoji: string; accuracy: number; speed: number }
export const BOTS: BotProfile[] = [
  { id: 'saqr', name: 'صقر', emoji: '🦅', accuracy: 0.8, speed: 0.75 },
  { id: 'nour', name: 'نور', emoji: '🦉', accuracy: 0.9, speed: 0.55 },
  { id: 'barq', name: 'برق', emoji: '⚡', accuracy: 0.6, speed: 0.95 },
];

/** Simulate a bot's score for one race of `count` questions. */
export function botScore(bot: BotProfile, count: number, rng: Rng = Math.random): number {
  let total = 0, streak = 0;
  for (let i = 0; i < count; i++) {
    if (rng() < bot.accuracy) {
      streak++;
      total += answerPoints(Math.round(bot.speed * 10 * (0.6 + rng() * 0.4)), 10, streak);
    } else streak = 0;
  }
  return total;
}

export interface Progress {
  xp: number;
  best: Partial<Record<SubjectId, number>>;
  played: number;
  badges: string[];
  name: string;
}
export const EMPTY_PROGRESS: Progress = { xp: 0, best: {}, played: 0, badges: [], name: 'أنت' };

export interface Notice { title: string; body: string }

export const BADGES: Record<string, { name: string; emoji: string; test: (p: Progress, ctx: { score: number; perfect: boolean }) => boolean }> = {
  first: { name: 'البداية', emoji: '🚀', test: (p) => p.played >= 1 },
  perfect: { name: 'علامة كاملة', emoji: '💯', test: (_p, c) => c.perfect },
  sprint: { name: 'سريع البرق', emoji: '⚡', test: (_p, c) => c.score >= 180 },
  scholar: { name: 'موسوعة', emoji: '📚', test: (p) => Object.keys(p.best).length >= 4 },
};

/** Apply a finished game to the progress and return the new progress plus the notifications to show. */
export function applyResult(prev: Progress, subject: SubjectId, score: number, perfect: boolean, rank?: number) {
  const before = levelFor(prev.xp);
  const notices: Notice[] = [];
  const next: Progress = { ...prev, xp: prev.xp + score, played: prev.played + 1, best: { ...prev.best }, badges: [...prev.badges] };
  notices.push({ title: `+${score} نقطة`, body: 'أضيفت إلى رصيدك.' });
  if (score > (prev.best[subject] ?? 0)) {
    notices.push({ title: 'رقم قياسي جديد! 🎉', body: prev.best[subject] ? `تجاوزت أفضل نتيجة لك (${prev.best[subject]}).` : 'أول نتيجة لك في هذه المادة.' });
    next.best[subject] = score;
  }
  const after = levelFor(next.xp);
  if (after.index > before.index) notices.push({ title: `ارتقيت إلى مستوى ${after.name} ${after.emoji}`, body: 'استمر في التقدم!' });
  for (const [id, badge] of Object.entries(BADGES)) {
    if (!next.badges.includes(id) && badge.test(next, { score, perfect })) {
      next.badges.push(id);
      notices.push({ title: `وسام جديد: ${badge.name} ${badge.emoji}`, body: 'تمت إضافته إلى أوسمتك.' });
    }
  }
  if (rank === 1) notices.push({ title: 'المركز الأول 🥇', body: 'تفوقت على جميع المنافسين.' });
  return { next, notices };
}

export function loadProgress(storage: Pick<Storage, 'getItem'> = localStorage): Progress {
  try {
    const raw = storage.getItem('qadisiyah-games-progress');
    return raw ? { ...EMPTY_PROGRESS, ...JSON.parse(raw) } : { ...EMPTY_PROGRESS };
  } catch { return { ...EMPTY_PROGRESS }; }
}
export function saveProgress(p: Progress, storage: Pick<Storage, 'setItem'> = localStorage) {
  try { storage.setItem('qadisiyah-games-progress', JSON.stringify(p)); } catch { /* storage blocked */ }
}

export function scramble(word: string, rng: Rng = Math.random): string[] {
  const letters = Array.from(word);
  if (new Set(letters).size < 2) return letters;
  for (let i = 0; i < 8; i++) {
    const s = shuffle(letters, rng);
    if (s.join('') !== word) return s;
  }
  return [...letters].reverse();
}
