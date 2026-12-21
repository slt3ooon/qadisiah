import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookOpen, Trophy } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { controlClass } from './ScheduleEditor';
import { LessonTutor, requestSchoolAi } from './LearningAssistant';
import VoicePractice from './VoicePractice';
import { CurriculumGuide } from './CurriculumGuide';
import { ClassworkPrint } from './ClassworkPrint';
import { QuestionFields, QuestionResponse, readQuestion, readStudentAnswer, showCorrectAnswer } from './LearningQuestions';
import { taskState } from './task-state';
import { formatSchoolDay, schoolRpc, schoolToday, type ClassworkItem, type ClassworkKind, type LearningResult, type LearningTarget } from './api';

const kinds: Record<ClassworkKind, string> = { assignment: 'واجب', quiz: 'اختبار', lesson: 'درس', plan: 'خطة تدريس' };
const count = new Intl.NumberFormat('ar-SA');
const taskStates = { any: 'الكل', todo: 'يحتاج إجراء', done: 'مكتمل' } as const;


const dueLabel = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' });

export default function SchoolLearningPage() {
  const { profile, loading, error, userId, reload } = useSchoolIdentity();

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="التعلّم | كشوفي" description="الدروس والواجبات والاختبارات المدرسية." path="/school-life/learning" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-xl bg-secondary text-primary"><BookOpen aria-hidden="true" className="size-6" /></span>
            <h1 className="text-3xl font-bold sm:text-4xl">التعلّم</h1>
          </div>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {profile?.brand === 'qadisiyah' && profile.role !== 'student' && (
          <div className="mb-5 flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link to="/school-life/weekly-plan">الخطة الأسبوعية</Link></Button>
            <Button asChild variant="outline"><Link to="/school-life/classroom-tools">أدوات التقويم الصفي</Link></Button>
          </div>
        )}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid gap-3"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/auth">سجّل الدخول إلى كشوفي</Link></Button>}
        {!loading && userId && !profile && !error && <p>لا توجد عضوية مدرسية مفعّلة لهذا الحساب.</p>}
        {profile && userId && <LearningContent key={userId} userId={userId} student={profile.role === 'student'} />}
      </main>
    </div>
  );
}

function LearningContent({ userId, student }: { userId: string; student: boolean }) {
  const [params] = useSearchParams();
  const focusedWork = params.get('work');
  const [filter, setFilter] = useState<ClassworkKind | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<keyof typeof taskStates>('any');
  const query = useQuery({
    queryKey: ['school-learning', userId],
    queryFn: () => schoolRpc('school_learning_list', {}),
    retry: false,
  });
  const refresh = () => { void query.refetch(); };
  if (query.isPending) return <p role="status">جارٍ تحميل الواجبات والدروس…</p>;
  if (query.error) return <div role="alert" className="grid justify-items-start gap-3"><p>{query.error.message}</p><Button onClick={refresh}>إعادة المحاولة</Button></div>;

  const { points, items, targets, leaders } = query.data;
  const visible = items.filter((item) => {
    if (filter !== 'all' && item.kind !== filter) return false;
    const state = taskState(item, student);
    return statusFilter === 'any' || (statusFilter === 'todo' ? state.required : state.done);
  });

  return (
    <div className="grid gap-5">
      {!student && (
        <details className="rounded-xl border bg-card p-4 sm:p-5">
          <summary className="w-fit cursor-pointer font-bold">إعداد درس أو واجب أو اختبار</summary>
          {targets.length ? <ClassworkEditor targets={targets} items={items} refresh={refresh} />
            : <p className="mt-3 text-sm text-muted-foreground">أسند المادة والفصل من الجدول أو لوحة المعلمين أولًا.</p>}
        </details>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{student ? 'أنشطة فصلي' : 'المحتوى التعليمي'}</h2>
        <label className="flex items-center gap-2 text-sm">
          النوع
          <select className={controlClass} value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
            <option value="all">الكل</option>
            {Object.entries(kinds).filter(([key]) => !student || key !== 'plan').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="تصفية المحتوى حسب الحالة">
        {Object.entries(taskStates).map(([value, label]) => <Button key={value} size="sm"
          variant={statusFilter === value ? 'default' : 'outline'} aria-pressed={statusFilter === value}
          onClick={() => setStatusFilter(value as keyof typeof taskStates)}>{label}</Button>)}
      </div>
      {visible.length === 0 && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">لا يظهر محتوى لهذه التصفية.</p>}
      {visible.map((item) => <ClassworkCard key={item.id + '|' + (item.id === focusedWork)} item={item} student={student} userId={userId}
        refresh={refresh} items={items} targets={targets} initiallyOpen={item.id === focusedWork} />)}
      {student && (
        <section className="grid gap-4 sm:grid-cols-2" aria-label="الإنجازات">
          <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
            <Trophy aria-hidden="true" className="size-7 text-primary" />
            <div><h2 className="font-bold">نقاطي</h2><p>{count.format(points)} نقطة · المستوى {count.format(1 + Math.floor(points / 100))}</p></div>
          </div>
          <details className="rounded-xl border bg-card p-4">
            <summary className="w-fit cursor-pointer font-bold">متصدّرو الفصل هذا الأسبوع</summary>
            {leaders.length ? (
              <ol className="mt-2 grid gap-2">
                {leaders.map((person, i) => <li className="flex justify-between gap-3 text-sm" key={person.name + '|' + i}><span>{person.name}</span><span>{count.format(person.points)} نقطة</span></li>)}
              </ol>
            ) : <p className="mt-2 text-sm text-muted-foreground">لم تُرصد نقاط في هذا الأسبوع.</p>}
          </details>
        </section>
      )}
      <CurriculumGuide />
      {student && <VoicePractice />}
    </div>
  );
}

function ClassworkEditor({ targets, items, refresh, draft }: {
  targets: LearningTarget[]; items: ClassworkItem[]; refresh: () => void; draft?: ClassworkItem;
}) {
  const [kind, setKind] = useState<ClassworkKind>(draft?.kind ?? 'assignment');
  const [target, setTarget] = useState(Math.max(0, targets.findIndex((t) =>
    t.grade === draft?.grade && t.section === draft?.section && t.subject === draft?.subject)));
  const [questions, setQuestions] = useState(draft?.questions.length ? draft.questions.map((_, i) => i) : [0]);
  const [nextQuestion, setNextQuestion] = useState(questions.length);
  const [title, setTitle] = useState(draft?.title ?? '');
  const [instructions, setInstructions] = useState(draft?.instructions ?? '');
  const localDueTime = draft?.dueAt
    ? new Date(Date.parse(draft.dueAt) + 3 * 60 * 60 * 1000).toISOString().slice(0, 16)
    : '';
  const selected = targets[target] ?? targets[0];
  const plan = useMutation({
    gcTime: 0,
    mutationFn: () => requestSchoolAi({ mode: 'plan', title: title.trim(), ...selected }),
    onSuccess: (text) => setInstructions(text),
  });
  const create = useMutation({
    mutationFn: (fields: FormData) => {
      const deadline = String(fields.get('due') ?? '');
      const localDateTime = deadline.length === 10 ? deadline + 'T00:00' : deadline;
      const problemSet = kind === 'quiz' || kind === 'lesson' ? questions.map((id) => readQuestion(fields, id)) : [];

      return schoolRpc('school_learning_create', {
        p_kind: kind, p_grade: selected.grade, p_section: selected.section, p_subject: selected.subject,
        p_title: String(fields.get('title')).trim(), p_instructions: String(fields.get('instructions')).trim(),
        p_due: deadline ? new Date(localDateTime + ':00+03:00').toISOString() : null,
        p_prerequisite: String(fields.get('prerequisite') ?? '') || null,
        p_questions: problemSet, p_draft: draft?.id,
      });
    },
    onSuccess: refresh,
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    create.mutate(new FormData(form), { onSuccess: () => { if (!draft) { form.reset(); setTitle(''); setInstructions(''); plan.reset(); } } });
  };

  return (
    <form onSubmit={submit} className="mt-4 grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">
          النوع
          <select className={controlClass} value={kind} onChange={(event) => setKind(event.target.value as ClassworkKind)}>
            {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          الفصل والمادة
          <select className={controlClass} value={target} onChange={(event) => setTarget(Number(event.target.value))}>
            {targets.map((t, i) => <option key={t.grade + '|' + t.section + '|' + t.subject} value={i}>{t.grade} · {t.section} · {t.subject}</option>)}
          </select>
        </label>
      </div>
      <label className="grid gap-1 text-sm font-semibold">العنوان<Input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required /></label>
      {kind === 'plan' && <div className="grid justify-items-start gap-2">
        <Button type="button" variant="outline" disabled={!title.trim() || plan.isPending} onClick={() => plan.mutate()}>{plan.isPending ? 'جارٍ إعداد المسودة…' : 'اقتراح مسودة الخطة'}</Button>
        {plan.error && <p role="alert" className="text-sm text-destructive">{plan.error.message}</p>}
      </div>}
      <label className="grid gap-1 text-sm font-semibold">
        {kind === 'plan' ? 'خطة الحصة' : 'المحتوى والتعليمات'}
        <Textarea name="instructions" maxLength={8000} required rows={4} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
      </label>
      <label className="grid max-w-xs gap-1 text-sm font-semibold">
        {kind === 'plan' || kind === 'lesson' ? 'تاريخ الحصة في الخطة الأسبوعية' : 'موعد التسليم بتوقيت الرياض'}
        <Input key={kind} type={kind === 'plan' || kind === 'lesson' ? 'date' : 'datetime-local'} name="due" dir="ltr"
          defaultValue={kind === 'plan' || kind === 'lesson' ? localDueTime.slice(0, 10) : localDueTime} />
      </label>
      {kind === 'lesson' && <label className="grid gap-1 text-sm font-semibold">الدرس المطلوب إكماله أولًا
        <select className={controlClass} name="prerequisite" key={target} defaultValue={draft?.prerequisiteId ?? ""}>
          <option value="">بدون درس سابق</option>
          {items.filter((item) => item.kind === 'lesson' && item.publishedAt && item.grade === selected.grade
            && item.section === selected.section && item.subject === selected.subject).map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
        </select>
      </label>}

      {(kind === 'quiz' || kind === 'lesson') && <div className="grid gap-3">
        {questions.map((id, i) => (
          <QuestionFields key={id} id={id} index={i} initial={draft?.questions[id]}
            remove={questions.length > 1 ? () => setQuestions(questions.filter((q) => q !== id)) : undefined} />
        ))}
        <Button type="button" variant="outline" className="w-fit" disabled={questions.length >= 20} onClick={() => {
          setQuestions([...questions, nextQuestion]);
          setNextQuestion(nextQuestion + 1);
        }}>إضافة سؤال</Button>
      </div>}
      {create.error && <p role="alert" className="text-sm text-destructive">{create.error.message}</p>}
      {create.isSuccess && <p role="status" className="text-sm text-muted-foreground">حُفظ المحتوى كمسودة. راجعه ثم اعتمده من القائمة.</p>}
      <Button type="submit" disabled={create.isPending} className="w-fit">{draft ? "حفظ تعديلات المسودة" : "حفظ المسودة"}</Button>
    </form>
  );
}

function ClassworkCard({ item, student, refresh, userId, targets, items, initiallyOpen }: {
  item: ClassworkItem; student: boolean; refresh: () => void; userId: string; initiallyOpen: boolean;
  targets: LearningTarget[]; items: ClassworkItem[];
}) {
  const [open, setOpen] = useState(initiallyOpen && !item.locked);
  const publish = useMutation({
    mutationFn: () => schoolRpc('school_learning_publish', { p_work_id: item.id }),
    onSuccess: refresh,
  });
  const lessonDate = item.kind === 'plan' || item.kind === 'lesson';
  const due = item.dueAt && (lessonDate ? formatSchoolDay(schoolToday(new Date(item.dueAt))) : dueLabel.format(new Date(item.dueAt)));
  const state = taskState(item, student);

  return (
    <article className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-primary">{kinds[item.kind]} · {item.subject}</p>
          <h3 className="mt-1 break-words text-xl font-bold">{item.title}</h3>
          {!student && <p className="mt-1 text-sm text-muted-foreground">{item.grade} · فصل {item.section}</p>}
          <p className="mt-2 text-sm font-semibold">{state.label}</p>
          {due && <p className="mt-1 text-sm text-muted-foreground">{lessonDate ? 'تاريخ الحصة' : 'التسليم حتى'} {due}</p>}
        </div>
        <Button variant="outline" size="sm" disabled={item.locked} onClick={() => setOpen(!open)} aria-expanded={open}>
          {item.locked ? 'بانتظار إكمال الدرس السابق' : open ? 'إغلاق التفاصيل' : 'عرض التفاصيل'}
        </Button>
      </div>
      {student && item.score !== null && <p className="mt-2 text-sm font-semibold">النتيجة {count.format(item.score)}٪</p>}
      {open && <div className="mt-3 grid gap-3 border-t pt-3">
        <p className="whitespace-pre-wrap break-words text-sm leading-7">{item.instructions}</p>
        {student ? <>
          <Submission item={item} refresh={refresh} />
          {item.kind === 'lesson' && <LessonTutor lessonId={item.id} />}
        </> : (
          <>
            {item.kind !== 'plan' && <ClassworkPrint item={item} />}
            {item.questions.length > 0 && <ol className="space-y-2 text-sm">
              {item.questions.map((q, i) => <li key={i} className="grid gap-1"><span>{count.format(i + 1)}. {q.prompt}</span><span className="text-muted-foreground">الإجابة الصحيحة · {showCorrectAnswer(q)}</span></li>)}
            </ol>}
            {!item.publishedAt ? (
              <div className="grid gap-3">
                {targets.length > 0 && <details className="rounded-lg border p-3">
                  <summary className="w-fit cursor-pointer text-sm font-bold">تعديل المسودة</summary>
                  <ClassworkEditor draft={item} targets={targets} items={items} refresh={refresh} />
                </details>}
                <Button className="w-fit" disabled={publish.isPending} onClick={() => publish.mutate()}>{item.kind === 'plan' ? 'اعتماد الخطة' : 'اعتماد ونشر'}</Button>
              </div>
            ) : item.kind !== 'plan' && <Results item={item} userId={userId} />}
            {publish.error && <p role="alert" className="text-sm text-destructive">{publish.error.message}</p>}
          </>
        )}
      </div>}
    </article>
  );
}

function Submission({ item, refresh }: { item: ClassworkItem; refresh: () => void }) {
  const turnIn = useMutation({
    mutationFn: (fields: FormData) => schoolRpc('school_learning_submit', {
      p_work_id: item.id,
      p_response: item.kind === 'assignment' ? String(fields.get('response')).trim() : null,
      p_answers: item.kind === 'assignment' ? null : item.questions.map((question, i) => readStudentAnswer(fields, question, i)),
    }),
    onSuccess: refresh,
  });
  if (item.submittedAt && (item.kind !== 'lesson' || (item.score ?? 0) >= 70)) {
    return item.response && <div className="rounded-lg bg-muted p-3 text-sm"><p className="font-bold">إجابتك</p><p className="mt-1 whitespace-pre-wrap break-words">{item.response}</p></div>;
  }
  if (item.kind !== 'lesson' && item.dueAt && Date.parse(item.dueAt) < Date.now()) return <p className="text-sm text-muted-foreground">انتهى موعد التسليم.</p>;

  return (
    <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); turnIn.mutate(new FormData(event.currentTarget)); }}>
      {item.kind === 'assignment' ? (
        <label className="grid gap-1 text-sm font-semibold">إجابتك<Textarea name="response" maxLength={5000} rows={4} required /></label>
      ) : item.questions.map((question, i) => <QuestionResponse key={i} question={question} index={i} />)}
      {turnIn.error && <p role="alert" className="text-sm text-destructive">{turnIn.error.message}</p>}
      {turnIn.isSuccess && <p role="status" className="text-sm">{turnIn.data === null ? 'تم التسليم.' : 'النتيجة ' + count.format(turnIn.data) + '٪.'}</p>}
      <Button className="w-fit" type="submit" disabled={turnIn.isPending}>{item.kind === 'lesson' ? 'تحقق من الإجابات' : 'تسليم'}</Button>
    </form>
  );
}

function Results({ item, userId }: { item: ClassworkItem; userId: string }) {
  const results = useQuery({
    queryKey: ['school-learning-results', userId, item.id],
    queryFn: () => schoolRpc('school_learning_results', { p_work_id: item.id }),
    retry: false,
  });
  if (results.isPending) return <p role="status" className="text-sm">جارٍ تحميل تسليمات الفصل…</p>;
  if (results.error) return <p role="alert" className="text-sm text-destructive">{results.error.message}</p>;
  return (
    <ul className="divide-y rounded-lg border px-3" aria-label="نتائج الفصل">
      {results.data.map((row) => <li key={row.studentId} className="py-3"><ResultLine item={item} row={row} refresh={() => { void results.refetch(); }} /></li>)}
    </ul>
  );
}

function ResultLine({ item, row, refresh }: { item: ClassworkItem; row: LearningResult; refresh: () => void }) {
  const mark = useMutation({
    mutationFn: (score: number) => schoolRpc('school_learning_mark', { p_work_id: item.id, p_student_id: row.studentId, p_score: score }),
    onSuccess: refresh,
  });
  return (
    <div className="grid gap-2 text-sm">
      <p className="font-bold">{row.name}</p>
      <p className="text-muted-foreground">{row.score !== null ? count.format(row.score) + '٪' : row.submittedAt ? 'سُلّم' : 'لم يسلّم'}</p>
      {row.response && <p className="whitespace-pre-wrap break-words">{row.response}</p>}
      {item.kind === 'assignment' && row.submittedAt && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
          event.preventDefault();
          mark.mutate(Number(new FormData(event.currentTarget).get('score')));
        }}>
          <Input aria-label={'درجة ' + row.name} className="w-24" type="number" name="score" min={0} max={100} defaultValue={row.score ?? ''} required />
          <Button variant="outline" size="sm" type="submit" disabled={mark.isPending}>حفظ الدرجة</Button>
          {mark.error && <p role="alert" className="text-destructive">{mark.error.message}</p>}
        </form>
      )}
    </div>
  );
}
