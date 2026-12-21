import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import type { LearningTarget } from './api';

interface TutorTurn {
  role: 'user' | 'assistant';
  content: string;
}
type AiRequest = { mode: 'tutor'; lessonId: string; turns: TutorTurn[] }
  | ({ mode: 'plan'; title: string } & LearningTarget);

export async function requestSchoolAi(body: AiRequest): Promise<string> {
  const { data, error } = await supabase.functions.invoke('school-learning-ai', { body });
  if (error) {
    const response = error.context;
    const detail = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(typeof detail?.error === 'string' ? detail.error : 'المساعد غير متاح حاليًا.');
  }
  if (typeof data?.text !== 'string') throw new Error('تعذّر الحصول على رد من المساعد.');
  return data.text;
}

export function LessonTutor({ lessonId }: { lessonId: string }) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<TutorTurn[]>([]);
  const ask = useMutation({
    gcTime: 0,
    mutationFn: ({ content, history }: { content: string; history: TutorTurn[] }) =>
      requestSchoolAi({ mode: 'tutor', lessonId, turns: [...history, { role: 'user', content }] }),
    onSuccess: (answer, { content }) => {
      setTurns((history) => [...history, { role: 'user', content }, { role: 'assistant', content: answer }]);
      setQuestion('');
    },
  });
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (question.trim() && !ask.isPending) ask.mutate({ content: question.trim(), history: turns.slice(-8) });
  };

  return (
    <details className="rounded-xl border bg-muted p-3">
      <summary className="w-fit cursor-pointer text-sm font-bold"><Sparkles aria-hidden="true" className="ms-1 inline size-4" /> مساعد الدرس</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-sm text-muted-foreground">اطلب شرحًا أو مثالًا مشابهًا من الدرس.</p>
        {turns.length > 0 && <ol aria-live="polite" className="grid gap-2">
          {turns.map((turn, i) => <li className="grid gap-1 rounded-lg bg-card p-3 text-sm" key={i}>
            <span className="font-bold">{turn.role === 'user' ? 'أنت' : 'مساعد الدرس'}</span>
            <span className="whitespace-pre-wrap break-words leading-7">{turn.content}</span>
          </li>)}
        </ol>}
        <form onSubmit={send} className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Input aria-label="السؤال عن الدرس" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={650} required />
          <Button type="submit" size="sm" disabled={ask.isPending || !question.trim()}>{ask.isPending ? 'جارٍ إعداد الشرح…' : 'اسأل المساعد'}</Button>
        </form>
        {ask.error && <p role="alert" className="text-sm text-destructive">{ask.error.message}</p>}
        {turns.length > 0 && <Button type="button" variant="ghost" size="sm" className="w-fit" disabled={ask.isPending} onClick={() => {
          setTurns([]);
          ask.reset();
        }}>محادثة جديدة</Button>}
      </div>
    </details>
  );
}
