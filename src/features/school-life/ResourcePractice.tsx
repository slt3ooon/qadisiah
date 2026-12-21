import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { controlClass } from './ScheduleEditor';
import type { PracticeQuestion, PracticeSubject } from './qadisiyah-resources';

const number = new Intl.NumberFormat('ar-SA');
const modes = { quiz: 'اختيار من متعدد', match: 'مطابقة المفاهيم', random: 'سؤال عشوائي' } as const;
type Mode = keyof typeof modes;

function shuffle<T>(values: T[]) {
  const shuffled = [...values];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const other = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[other]] = [shuffled[other], shuffled[i]];
  }
  return shuffled;
}

export function ResourcePractice({ subject }: { subject: PracticeSubject }) {
  const [mode, setMode] = useState<Mode>('quiz');
  return (
    <div className="grid gap-4">
      <div role="group" aria-label="طريقة المراجعة" className="flex flex-wrap gap-2">
        {Object.entries(modes).map(([id, label]) => (
          <Button key={id} type="button" className="min-h-11" variant={mode === id ? 'default' : 'outline'}
            aria-pressed={mode === id} onClick={() => setMode(id as Mode)}>{label}</Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">نتيجة التدريب تظهر في الجلسة الحالية.</p>
      {mode === 'quiz' && <PracticeQuiz questions={subject.questions} />}
      {mode === 'match' && <MatchingPractice pairs={subject.pairs} />}
      {mode === 'random' && <PracticeQuiz questions={subject.questions} random />}
    </div>
  );
}

function PracticeQuiz({ questions, random = false }: { questions: PracticeQuestion[]; random?: boolean }) {
  const [deck, setDeck] = useState<PracticeQuestion[]>(() => random ? shuffle(questions) : questions);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const current = deck[index];

  useEffect(() => {
    if (moveFocus.current) heading.current?.focus();
    moveFocus.current = false;
  }, [index, deck]);

  const restart = () => {
    moveFocus.current = true;
    if (random) setDeck(shuffle(questions));
    setIndex(0);
    setScore(0);
    setChoice(null);
    setChecked(false);
  };
  const check = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (choice === null || checked) return;
    setChecked(true);
    if (choice === current.correct) setScore(score + 1);
  };

  if (!current) {
    return (
      <div className="grid justify-items-start gap-3 rounded-xl border bg-card p-4">
        <h3 ref={heading} tabIndex={-1} className="text-xl font-bold">نتيجة المراجعة</h3>
        <p>{number.format(score)} إجابات صحيحة من {number.format(deck.length)}</p>
        <Button type="button" variant="outline" onClick={restart}>أعد المراجعة</Button>
      </div>
    );
  }

  return (
    <form className="grid justify-items-start gap-3 rounded-xl border bg-card p-4" onSubmit={check}>
      <p className="text-sm text-muted-foreground">السؤال {number.format(index + 1)} من {number.format(deck.length)}</p>
      <h3 id="resource-practice-question" className="font-bold" ref={heading} tabIndex={-1} dir="auto">{current.prompt}</h3>
      <fieldset aria-labelledby="resource-practice-question" disabled={checked} className="grid w-full min-w-0 gap-2">
        {current.options.map((option, i) => (
          <label key={option} className="flex min-h-11 items-center gap-2 break-words rounded-lg border px-3 text-sm">
            <input type="radio" name="practice-answer" required checked={choice === i} onChange={() => setChoice(i)}
              className="size-4 shrink-0 accent-primary" />
            <span dir="auto">{option}</span>
          </label>
        ))}
      </fieldset>
      <div role="status" className="text-sm font-semibold">
        {checked && (choice === current.correct ? 'إجابة صحيحة.' : <>الإجابة الصحيحة <bdi>{current.options[current.correct]}</bdi></>)}
      </div>
      {checked
        ? <Button type="button" onClick={() => { moveFocus.current = true; setChoice(null); setChecked(false); setIndex(index + 1); }}>
          {index + 1 === deck.length ? 'عرض النتيجة' : random ? 'اسحب سؤالًا آخر' : 'السؤال التالي'}
        </Button>
        : <Button type="submit">تحقق من الإجابة</Button>}
    </form>
  );
}

function MatchingPractice({ pairs }: { pairs: PracticeSubject['pairs'] }) {
  const [options, setOptions] = useState(() => shuffle(pairs.map(([, definition]) => definition)));
  const [result, setResult] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const answers = pairs.map(([term]) => fields.get(term));
    if (new Set(answers).size !== pairs.length) {
      setResult('اختر تعريفًا مختلفًا لكل مفهوم.');
      return;
    }
    const score = pairs.filter(([, definition], i) => definition === answers[i]).length;
    setResult(number.format(score) + ' مطابقات صحيحة من ' + number.format(pairs.length));
  };

  return (
    <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={submit}
      onChange={() => setResult('')} onReset={() => { setResult(''); setOptions(shuffle(options)); }}>
      <h3 className="font-bold">صل كل مفهوم بتعريفه</h3>
      {pairs.map(([term]) => (
        <label key={term} className="grid min-w-0 gap-1 text-sm font-semibold">
          <bdi className="justify-self-start">{term}</bdi>
          <select name={term} className={controlClass + ' w-full min-w-0'} defaultValue="" required>
            <option value="" disabled>اختر التعريف</option>
            {options.map((definition) => <option key={definition}>{definition}</option>)}
          </select>
        </label>
      ))}
      <p role="status" className="text-sm font-semibold">{result}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">تحقق من المطابقة</Button>
        <Button type="reset" variant="outline">أعد المحاولة</Button>
      </div>
    </form>
  );
}
