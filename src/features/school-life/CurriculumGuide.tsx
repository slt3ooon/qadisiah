import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { controlClass } from './ScheduleEditor';

interface CurriculumTopic {
  grade: number;
  term: number;
  subject: string;
  items: Array<{ unit: string; title: string; week: string }>;
}

export function CurriculumGuide({ book }: { book?: { grade: number; subject: string } }) {
  const [open, setOpen] = useState(false);
  const [grade, setGrade] = useState(book?.grade ?? 1);
  const [term, setTerm] = useState(1);
  const [subject, setSubject] = useState(book?.subject ?? '');
  const query = useQuery({
    queryKey: ['qadisiyah-curriculum-titles'],
    enabled: open,
    staleTime: Infinity,
    queryFn: async (): Promise<CurriculumTopic[]> => {
      const response = await fetch('/qadisiyah/curriculum-map.json');
      if (!response.ok) throw new Error('تعذّر تحميل خريطة المنهج.');
      return response.json();
    },
  });
  const subjects = query.data?.filter((group) => group.grade === grade && group.term === term) ?? [];
  const matchingSubject = subjects.find((group) => group.subject === subject);
  const current = book ? matchingSubject : matchingSubject ?? subjects[0];

  return (
    <details className="rounded-xl border bg-card p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer font-bold"><GraduationCap aria-hidden="true" className="ms-1 inline size-4" /> {book ? 'عرض الدروس حسب الأسبوع' : 'خريطة المنهج'}</summary>
      {query.error && <p role="alert" className="mt-2 text-sm text-destructive">{query.error.message}</p>}
      {open && query.isPending && <p role="status" className="mt-2 text-sm">جارٍ تحميل الخريطة…</p>}
      {query.data && (
        <div className="mt-3 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {!book && <label className="grid gap-1 text-sm">الصف<select className={controlClass} value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
              <option value={1}>أول متوسط</option><option value={2}>ثاني متوسط</option><option value={3}>ثالث متوسط</option>
            </select></label>}
            <label className="grid gap-1 text-sm">الفصل الدراسي<select className={controlClass} value={term} onChange={(e) => setTerm(Number(e.target.value))}>
              <option value={1}>الأول</option><option value={2}>الثاني</option>
            </select></label>
            {!book && <label className="grid gap-1 text-sm">المادة<select className={controlClass} value={current?.subject ?? ''} onChange={(e) => setSubject(e.target.value)}>
              {subjects.map((group) => <option key={group.subject}>{group.subject}</option>)}
            </select></label>}
          </div>
          <ol className="divide-y">
            {current?.items.map((topic, i) => <li className="grid gap-1 py-2 text-sm" key={i}><span className="font-semibold">{topic.title}</span><span className="text-muted-foreground">{topic.unit} · الأسبوع {topic.week}</span></li>)}
          </ol>
          {!current && <p className="text-sm text-muted-foreground">لا توجد دروس لهذا الاختيار في خريطة المنهج.</p>}
        </div>
      )}
    </details>
  );
}
