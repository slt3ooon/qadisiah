import { describe, expect, it } from 'vitest';
import { SUBJECTS } from './bank';
import { answerPoints, applyResult, botScore, BOTS, EMPTY_PROGRESS, levelFor, scramble, shuffle } from './engine';

describe('question banks', () => {
  it('has valid questions for every subject', () => {
    expect(SUBJECTS).toHaveLength(6);
    for (const s of SUBJECTS) {
      expect(s.questions.length).toBeGreaterThanOrEqual(8);
      for (const q of s.questions) {
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
        expect(new Set(q.options).size).toBe(q.options.length);
      }
      expect(s.pairs.length).toBeGreaterThanOrEqual(6);
      expect(s.words.length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('engine', () => {
  it('rewards speed and streak', () => {
    expect(answerPoints(15, 15, 1)).toBe(20);
    expect(answerPoints(0, 15, 1)).toBe(10);
    expect(answerPoints(15, 15, 6)).toBe(30);
  });
  it('shuffles without losing items and scrambles differently', () => {
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
    expect(scramble('school').join('')).not.toBe('school');
  });
  it('simulates bots within bounds', () => {
    for (const b of BOTS) expect(botScore(b, 8)).toBeLessThanOrEqual(8 * 30);
  });
  it('raises level, badges and notifies on a record', () => {
    const { next, notices } = applyResult({ ...EMPTY_PROGRESS, xp: 140 }, 'math', 200, true, 1);
    expect(next.xp).toBe(340);
    expect(levelFor(340).name).toBe('متعلّم');
    const titles = notices.map((n) => n.title).join('|');
    expect(titles).toContain('رقم قياسي');
    expect(titles).toContain('ارتقيت');
    expect(titles).toContain('المركز الأول');
    expect(next.badges).toEqual(expect.arrayContaining(['first', 'perfect', 'sprint']));
  });
});
