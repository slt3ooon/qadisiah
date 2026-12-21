import { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSchoolIdentity } from './SchoolIdentity';
import { showCorrectAnswer } from './LearningQuestions';
import type { ClassworkItem, LearningQuestion } from './api';
import './classwork-print.css';

const number = new Intl.NumberFormat('ar-SA');

export function ClassworkPrint({ item }: { item: ClassworkItem }) {
  const { identity, profile } = useSchoolIdentity();
  const [edition, setEdition] = useState<'worksheet' | 'key'>();
  useEffect(() => {
    if (!edition) return;
    const clear = () => setEdition(undefined);
    window.addEventListener('afterprint', clear, { once: true });
    return () => window.removeEventListener('afterprint', clear);
  }, [edition]);

  const print = (next: 'worksheet' | 'key') => {
    flushSync(() => setEdition(next));
    try {
      window.print();
    } catch {
      setEdition(undefined);
    }
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="طباعة النشاط">
      <Button type="button" variant="outline" className="min-h-11" disabled={Boolean(edition)} onClick={() => print('worksheet')}>
        <Printer aria-hidden="true" className="size-4" /> طباعة ورقة العمل
      </Button>
      {item.questions.length > 0 && <Button type="button" variant="outline" className="min-h-11" disabled={Boolean(edition)} onClick={() => print('key')}>
        طباعة نموذج الإجابة
      </Button>}
      {edition && createPortal(
        <PrintSheet item={item} answerKey={edition === 'key'} school={profile?.schoolName ?? identity.name} mark={identity.mark} />,
        document.body,
      )}
    </div>
  );
}

function PrintSheet({ item, answerKey, school, mark }: {
  item: ClassworkItem;
  answerKey: boolean;
  school: string;
  mark: string;
}) {
  const title = answerKey ? 'نموذج الإجابة' : 'ورقة العمل';
  return (
    <article className="classwork-print-sheet" dir="rtl" lang="ar" aria-labelledby="classwork-print-title">
      <header>
        <img src={mark} alt="" width={46} height={46} />
        <div>
          <p>{school}</p>
          <h1 id="classwork-print-title">{title}</h1>
          <h2>{item.title}</h2>
          <p>{item.subject} · {item.grade} · فصل {item.section}</p>
        </div>
      </header>
      {!answerKey && <>
        <div className="classwork-print-fields">
          <span>اسم الطالب</span><span aria-hidden="true" />
          <span>التاريخ</span><span aria-hidden="true" />
        </div>
        <p className="classwork-print-instructions" dir="auto">{item.instructions}</p>
      </>}
      {item.questions.length > 0 ? (
        <ol className="classwork-print-questions">
          {item.questions.map((question, index) => <li key={index}>
            <h3><bdi>{number.format(index + 1)}.</bdi> <bdi>{question.prompt}</bdi></h3>
            {answerKey ? <p dir="auto">{showCorrectAnswer(question)}</p> : <PrintQuestion question={question} />}
          </li>)}
        </ol>
      ) : <WritingLines count={6} />}
    </article>
  );
}

function PrintQuestion({ question }: { question: LearningQuestion }) {
  if (question.kind === 'fill') return <WritingLines count={1} />;
  const numbered = question.kind === 'match' || question.kind === 'order';
  return (
    <>
      <ul className="classwork-print-options">
        {question.options.map((option, index) => <li key={index}>
          {numbered ? '(' + number.format(index + 1) + ')' : '□'} <bdi>{option}</bdi>
        </li>)}
      </ul>
      {question.kind === 'match' && <ul className="classwork-print-matching">
        {question.prompts?.map((prompt, index) => <li key={index}><bdi>{prompt}</bdi><span aria-hidden="true" /></li>)}
      </ul>}
      {question.kind === 'order' && <WritingLines count={1} />}
    </>
  );
}

function WritingLines({ count }: { count: number }) {
  return <div aria-hidden="true">{Array.from({ length: count }, (_, index) => <div className="classwork-print-line" key={index} />)}</div>;
}
