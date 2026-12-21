import { ExternalLink, LibraryBig } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CurriculumGuide } from './CurriculumGuide';
import { ResourcePractice } from './ResourcePractice';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { controlClass } from './ScheduleEditor';
import { books, practiceSubjects, type SchoolBook } from './qadisiyah-resources';

const path = '/school-life/resources';
const categories = ['الكل', 'أول متوسط', 'ثاني متوسط', 'ثالث متوسط', 'المكتبة'];
const grades: Record<string, number> = { 'أول متوسط': 1, 'ثاني متوسط': 2, 'ثالث متوسط': 3 };
const curriculumNames: Record<string, string> = {
  english: 'إنجليزي', math: 'رياضيات', science: 'علوم', arabic: 'عربي', digital: 'رقمية',
};

export default function SchoolResourcesPage() {
  const { profile, loading, error, userId, reload } = useSchoolIdentity();
  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="المصادر الدراسية | القادسية" description="مكتبة متوسطة القادسية ومراجعة المواد." path={path} noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
            <LibraryBig aria-hidden="true" className="size-6" />
          </span>
          <h1 className="text-3xl font-bold sm:text-4xl">المصادر الدراسية</h1>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-3"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/qadisiyah/login">الدخول إلى القادسية</Link></Button>}
        {!loading && userId && !error && profile?.brand !== 'qadisiyah' && <p>المكتبة متاحة لحسابات متوسطة القادسية.</p>}
        {profile?.brand === 'qadisiyah' && <Resources key={userId} />}
      </main>
    </div>
  );
}

function Resources() {
  const [params, setParams] = useSearchParams();
  const subjectId = params.get('practice');
  const subject = practiceSubjects.find((entry) => entry.id === subjectId) ?? practiceSubjects[0];
  const categoryParam = params.get('category') ?? '';
  const category = categories.includes(categoryParam) ? categoryParam : categories[0];
  const book = books.find((entry) => entry.id === params.get('book'));
  const catalog = category === 'الكل' ? books : books.filter((entry) => entry.category === category);
  const libraryParams = new URLSearchParams(params);
  libraryParams.delete('practice');
  const practiceParams = new URLSearchParams(params);
  practiceParams.set('practice', subject.id);
  const navigationClass = 'inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  const activeClass = 'bg-secondary text-foreground';

  return (
    <div className="grid gap-5">
      <nav aria-label="أقسام المصادر الدراسية" className="flex flex-wrap gap-2">
        <Link to={{ search: libraryParams.toString() }} aria-current={subjectId === null ? 'page' : undefined}
          className={cn(navigationClass, subjectId === null ? activeClass : 'hover:bg-secondary/50')}>
          الكتب والمكتبة
        </Link>
        <Link to={{ search: practiceParams.toString() }} aria-current={subjectId !== null ? 'page' : undefined}
          className={cn(navigationClass, subjectId !== null ? activeClass : 'hover:bg-secondary/50')}>
          التعلّم باللعب
        </Link>
      </nav>
      {subjectId !== null ? (
        <section aria-labelledby="resource-review" className="grid gap-4">
          <h2 id="resource-review" className="text-2xl font-bold">التعلّم باللعب</h2>
          <label className="grid max-w-sm gap-1 text-sm font-semibold">
            المادة
            <select className={controlClass} value={subject.id} onChange={(event) => {
              practiceParams.set('practice', event.target.value);
              setParams(practiceParams, { replace: true });
            }}>
              {practiceSubjects.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <ResourcePractice key={subject.id} subject={subject} />
        </section>
      ) : book ? (
        <BookDetails key={book.id} book={book} />
      ) : (
        <section aria-labelledby="resource-catalog" className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="resource-catalog" className="text-2xl font-bold">الكتب والمكتبة</h2>
            <AinLink />
          </div>
          <label className="grid max-w-sm gap-1 text-sm font-semibold">
            الصف أو المجموعة
            <select className={controlClass} value={category} onChange={(event) => {
              setParams({ category: event.target.value }, { replace: true });
            }}>
              {categories.map((entry) => <option key={entry}>{entry}</option>)}
            </select>
          </label>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.map((entry) => (
              <li key={entry.id} className="min-w-0">
                <Link to={{ search: new URLSearchParams({ category, book: entry.id }).toString() }}
                  className="group flex h-full flex-col gap-2 rounded-xl border bg-card p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:border-primary">
                  <span className="text-sm text-muted-foreground">{entry.category}</span>
                  <span className="font-bold group-hover:text-primary" dir="auto">{entry.title}</span>
                  <span className="text-sm leading-relaxed text-muted-foreground">{entry.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function BookDetails({ book }: { book: SchoolBook }) {
  const [params] = useSearchParams();
  const back = new URLSearchParams(params);
  back.delete('book');
  const practice = new URLSearchParams(params);
  practice.set('practice', book.subject);
  const grade = grades[book.category];
  const subject = curriculumNames[book.subject];

  return (
    <section aria-labelledby="resource-book" className="grid gap-4">
      <Link to={{ search: back.toString() }} className="inline-flex min-h-11 w-fit items-center underline underline-offset-4">
        العودة إلى قائمة الكتب
      </Link>
      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <h2 id="resource-book" className="text-2xl font-bold" dir="auto">{book.title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{book.description}</p>
        <h3 className="font-bold">أبرز الوحدات</h3>
        <ul className="grid list-inside list-disc gap-1 text-sm">
          {book.units.map((unit) => <li key={unit}><bdi>{unit}</bdi></li>)}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild><Link to={{ search: practice.toString() }}>ابدأ مراجعة المادة</Link></Button>
          {grade && <AinLink />}
        </div>
      </div>
      {grade && subject && <CurriculumGuide book={{ grade, subject }} />}
    </section>
  );
}

function AinLink() {
  return (
    <Button asChild variant="outline">
      <a href="https://ien.edu.sa">الكتب الرقمية في بوابة عين <ExternalLink aria-hidden="true" className="size-4" /></a>
    </Button>
  );
}
