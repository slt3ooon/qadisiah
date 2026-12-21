import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { controlClass } from './ScheduleEditor';
import type { LearningAnswer, LearningQuestion, QuestionKind } from './api';

type EditorKind = QuestionKind | 'binary';
const number = new Intl.NumberFormat('ar-SA');
const questionKinds: Record<EditorKind, string> = {
  choice: 'اختيار من متعدد',
  binary: 'صح أو خطأ',
  fill: 'إكمال فراغ',
  order: 'ترتيب عناصر',
  match: 'مطابقة',
};

function lines(fields: FormData, id: string) {
  return String(fields.get(id) ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function readQuestion(fields: FormData, id: number): LearningQuestion {
  const kind = String(fields.get('type-' + id)) as EditorKind;
  const prompt = String(fields.get('prompt-' + id)).trim();
  const correct = String(fields.get('answer-' + id)).trim();
  if (kind === 'binary') return { kind: 'choice', prompt, answer: Number(correct), options: ['صح', 'خطأ'] };
  if (kind === 'fill') return { kind, prompt, answer: correct, options: [] };
  const options = lines(fields, 'choices-' + id);
  if (options.length < 2 || options.length > 6) throw new Error('أدخل من خيارين إلى ستة لكل سؤال.');
  if (kind === 'choice') {
    const answer = Number(correct) - 1;
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) throw new Error('رقم الإجابة الصحيحة خارج الخيارات.');
    return { kind, prompt, options, answer };
  }

  const normalised = correct.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) % 16));
  const order = normalised.split(/[,،]/).map((value) => Number(value.trim()) - 1);
  if (order.length !== options.length || new Set(order).size !== options.length
    || order.some((value) => !Number.isInteger(value) || value < 0 || value >= options.length)) {
    throw new Error('اكتب أرقام الخيارات بالترتيب الصحيح، واستخدم كل رقم مرة واحدة.');
  }
  const prompts = kind === 'match' ? lines(fields, 'matching-' + id) : undefined;
  if (prompts && prompts.length !== options.length) throw new Error('عدد عناصر المطابقة يجب أن يساوي عدد الخيارات.');
  return { kind, prompt, options, answer: order, prompts };
}

export function readStudentAnswer(fields: FormData, question: LearningQuestion, id: number): LearningAnswer {
  if (question.kind === 'fill') return String(fields.get('answer-' + id)).trim();
  if (question.kind === 'order' || question.kind === 'match') {
    const answer = question.options.map((_, i) => Number(fields.get('answer-' + id + '-' + i)));
    if (new Set(answer).size !== question.options.length) throw new Error('استخدم كل خيار مرة واحدة في الترتيب أو المطابقة.');
    return answer;
  }
  return Number(fields.get('answer-' + id));
}

export function showCorrectAnswer(question: LearningQuestion): string {
  const answer = question.answer;
  if (typeof answer === 'number') return question.options[answer] ?? '';
  if (typeof answer === 'string') return answer;
  return answer?.map((option, i) => question.prompts?.[i]
    ? question.prompts[i] + ' ← ' + question.options[option]
    : question.options[option]).join(' · ') ?? '';
}

export function QuestionFields({ id, index, initial, remove }: { id: number; index: number; initial?: LearningQuestion; remove?: () => void }) {
  const [kind, setKind] = useState<EditorKind>(initial?.kind ?? 'choice');
  const initialAnswer = initial?.answer;
  const answer = typeof initialAnswer === 'number' ? String(initialAnswer + 1)
    : typeof initialAnswer === 'string' ? initialAnswer : initialAnswer?.map((index) => index + 1).join(',');
  const order = kind === 'order' || kind === 'match';
  return (
    <fieldset className="grid gap-2 rounded-lg border p-3">
      <legend className="px-1 text-sm font-bold">السؤال {number.format(index + 1)}</legend>
      <label className="grid gap-1 text-sm">نوع السؤال
        <select className={controlClass} name={'type-' + id} value={kind} onChange={(event) => setKind(event.target.value as EditorKind)}>
          {Object.entries(questionKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">نص السؤال<Input name={'prompt-' + id} defaultValue={initial?.prompt} maxLength={500} required /></label>
      {kind === 'match' && <label className="grid gap-1 text-sm">عناصر المطابقة، كل عنصر في سطر<Textarea name={'matching-' + id} defaultValue={initial?.prompts?.join('\n')} rows={3} required /></label>}
      {kind !== 'fill' && kind !== 'binary' && <label className="grid gap-1 text-sm">الخيارات، كل خيار في سطر<Textarea name={'choices-' + id} defaultValue={initial?.options.join('\n')} rows={3} required /></label>}
      <label className="grid max-w-sm gap-1 text-sm">
        {order ? 'ترتيب أرقام الخيارات، مفصولة بفواصل' : kind === 'choice' ? 'رقم الإجابة الصحيحة' : 'الإجابة الصحيحة'}
        {kind === 'binary' ? <select className={controlClass} name={'answer-' + id}><option value={0}>صح</option><option value={1}>خطأ</option></select>
          : <Input key={kind} name={'answer-' + id} type={kind === 'choice' ? 'number' : 'text'} min={1} max={6}
            maxLength={kind === 'fill' ? 200 : 50} defaultValue={kind === (initial?.kind ?? 'choice') ? answer : ''} placeholder={order ? '٣،١،٢' : undefined} dir={order ? 'ltr' : undefined} required />}
      </label>
      {remove && <Button variant="ghost" type="button" className="w-fit" onClick={remove}>حذف السؤال</Button>}
    </fieldset>
  );
}

export function QuestionResponse({ question, index }: { question: LearningQuestion; index: number }) {
  return (
    <fieldset className="grid gap-2 rounded-lg border p-3">
      <legend className="px-1 text-sm font-bold">{number.format(index + 1)}. {question.prompt}</legend>
      {question.kind === 'fill' ? (
        <Input name={'answer-' + index} aria-label="إكمال الفراغ" maxLength={200} required />
      ) : question.kind === 'order' || question.kind === 'match' ? (
        question.options.map((_, i) => (
          <label key={i} className="grid gap-1 text-sm">
            {question.prompts?.[i] ?? 'الموضع ' + number.format(i + 1)}
            <select name={'answer-' + index + '-' + i} className={controlClass} defaultValue="" required>
              <option value="" disabled>اختر عنصرًا</option>
              {question.options.map((option, value) => <option key={value} value={value}>{option}</option>)}
            </select>
          </label>
        ))
      ) : question.options.map((option, optionIndex) => (
        <label key={optionIndex} className="flex min-h-9 items-center gap-2 text-sm">
          <input className="size-4 accent-primary" type="radio" name={'answer-' + index} value={optionIndex} required />{option}
        </label>
      ))}
    </fieldset>
  );
}
