import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, MonitorUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Header } from '@/components/Header';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/button';
import { SchoolServicesNav } from './SchoolServicesNav';
import { useSchoolIdentity } from './SchoolIdentity';
import { schoolRpc } from './api';
import { DigitalTrainingTracker } from './DigitalTrainingTracker';

const assets = '/qadisiyah/training/';
const documents = [
  ['copilot-quick-card.pdf', 'البطاقة السريعة', 'PDF · صفحة واحدة'],
  ['copilot-evidence-forms.pdf', 'بطاقة الشواهد وورقة النتيجة', 'PDF · نموذج للتعبئة والطباعة'],
  ['copilot-guide.pdf', 'دليل المعلم المبسّط', 'PDF · شرح وأمثلة'],
  ['copilot-tracker.xlsx', 'قالب متابعة الشواهد', 'Excel · ملف فارغ'],
];
const videos = [
  ['copilot.mp4', 'مدخل إلى Copilot', 'دقيقة و٢٨ ثانية'],
  ['accelerators-agent.mp4', 'مسرّعات التعلّم والوكلاء', 'دقيقة و٤٦ ثانية'],
  ['copilot-studio.mp4', 'Copilot Studio', 'دقيقة و٣٧ ثانية'],
  ['copilot-word.mp4', 'Copilot في Word', 'دقيقة و٤١ ثانية'],
];
const prompts = [
  {
    title: 'خطة درس',
    body: 'أنا معلم [المادة] للصف [الصف]. ضع خطة درس عن [عنوان الدرس] خلال ٤٥ دقيقة تتضمن هدفًا قابلًا للقياس، وتمهيدًا، ونشاطًا، وسؤالًا ختاميًا.',
  },
  {
    title: 'نشاط بثلاثة مستويات',
    body: 'اعتمد على نص الدرس الآتي [نص الدرس] لصياغة نشاط بثلاث درجات من الدعم والتحدي. حدّد هدفًا مشتركًا للنسخ الثلاث.',
  },
  {
    title: 'أسئلة تشخيصية قصيرة',
    body: 'أنشئ خمس أسئلة اختيار من متعدد عن مهارة [المهارة]. اذكر الإجابة الصحيحة والمفهوم الذي يكشفه كل اختيار خاطئ.',
  },
  {
    title: 'نشاط علاجي في خمس دقائق',
    body: 'ضع نشاطًا قصيرًا لمعالجة صعوبة [المهارة]، ثم أعطني سؤالًا جديدًا للتأكد من فهم الفكرة.',
  },
  {
    title: 'تحسين الطلب',
    body: 'حسّن صياغة هذا الطلب [نص الطلب]. اسألني عن أي معلومات تعليمية تحتاجها قبل الإجابة.',
  },
  {
    title: 'تعليمات مساعد الدرس',
    body: 'أنت مساعد تعليمي للصف [الصف] في درس [الدرس]. اطرح سؤالًا واحدًا كل مرة. إذا أخطأ الطالب، أعطه تلميحًا والتزم بموضوع الدرس.',
  },
];

export default function SchoolProfessionalDevelopment() {
  const { profile, userId, loading, error, reload } = useSchoolIdentity();
  const staff = profile?.brand === 'qadisiyah' && profile.role !== 'student';
  const query = useQuery({
    queryKey: ['school-digital-training', userId, profile?.schoolId],
    queryFn: () => schoolRpc('school_staff_digital_training', {}),
    enabled: Boolean(staff && userId),
    retry: false,
  });
  const [section, setSection] = useState<'kit' | 'tracking'>('kit');
  const tracking = section === 'tracking' && query.data?.canTrack;

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Seo title="برنامج الخبير الرقمي | القادسية" description="أدلة Copilot ومتابعة شواهد التدريب في متوسطة القادسية." path="/school-life/development" noindex />
      <Header user={profile && { name: profile.name, role: profile.role }} />
      <main id="school-main" tabIndex={-1} className="school-life-main mx-auto w-full max-w-6xl px-4 pt-8 sm:px-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
            <MonitorUp aria-hidden="true" className="size-6" />
          </span>
          <h1 className="text-3xl font-bold sm:text-4xl">برنامج الخبير الرقمي</h1>
        </div>
        {profile && <SchoolServicesNav role={profile.role} brand={profile.brand} />}
        {loading && <p role="status">جارٍ تحميل حساب المدرسة…</p>}
        {error && <div role="alert" className="grid justify-items-start gap-3"><p>{error.message}</p><Button onClick={reload}>إعادة المحاولة</Button></div>}
        {!loading && !userId && <Button asChild><Link to="/auth?school=qadisiyah">الدخول إلى كشوفي</Link></Button>}
        {!loading && userId && !error && !staff && <p>هذه الموارد متاحة لمنسوبي متوسطة القادسية.</p>}
        {staff && userId && (
          <div className="grid gap-5">
            {query.data?.canTrack && <div role="group" aria-label="أقسام برنامج الخبير الرقمي" className="flex flex-wrap gap-2">
              <Button type="button" variant={tracking ? 'outline' : 'secondary'} aria-pressed={!tracking} onClick={() => setSection('kit')}>أدلة وأدوات التدريب</Button>
              <Button type="button" variant={tracking ? 'secondary' : 'outline'} aria-pressed={Boolean(tracking)} onClick={() => setSection('tracking')}>متابعة المعلمين</Button>
            </div>}
            {query.error && <div role="alert" className="grid justify-items-start gap-2">
              <p>تعذّر التحقق من صلاحية متابعة المعلمين.</p><Button onClick={() => void query.refetch()}>إعادة المحاولة</Button>
            </div>}
            {tracking && query.data
              ? <DigitalTrainingTracker data={query.data} loading={query.isFetching} refresh={() => query.refetch().then(() => undefined)} />
              : <TrainingKit teacher={profile.role === 'teacher'} />}
          </div>
        )}
      </main>
    </div>
  );
}

function TrainingKit({ teacher }: { teacher: boolean }) {
  const [copyStatus, setCopyStatus] = useState('');
  const copy = async (title: string, body: string) => {
    try {
      await navigator.clipboard.writeText(body);
      setCopyStatus('نُسخ أمر ' + title + '.');
    } catch {
      setCopyStatus('تعذّر النسخ. يمكنك تحديد نص الأمر ونسخه.');
    }
  };

  return (
    <>
      <section aria-labelledby="training-toolkit" className="grid gap-3">
        <h2 id="training-toolkit" className="text-2xl font-bold">أدلة وأدوات التدريب</h2>
        <div className="flex flex-wrap gap-2">
          {teacher && <Button asChild><Link to="/school-life/portfolio?criterion=3">أضف شاهد التطبيق إلى ملف الإنجاز</Link></Button>}
          <Button asChild variant="outline"><a href="https://learn.microsoft.com/training/paths/learning-accelerators-for-educators/">
            مسرّعات التعلّم في Microsoft Learn <ExternalLink aria-hidden="true" className="size-4" />
          </a></Button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {documents.map(([file, title, format]) => (
            <li key={file} className="min-w-0">
              <a href={assets + file} download className="flex h-full min-h-14 items-center gap-3 rounded-xl border bg-card p-3 hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">
                <Download aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="grid gap-0.5">
                  <span className="font-semibold">{title}</span><span className="text-sm text-muted-foreground">{format}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="training-videos" className="grid gap-3">
        <h2 id="training-videos" className="text-xl font-bold">الشروحات المصوّرة</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {videos.map(([file, title, duration]) => (
            <li key={file}>
              <a href={assets + file} target="_blank" rel="noopener noreferrer"
                className="flex h-full min-h-14 items-center justify-between gap-3 rounded-xl border bg-card p-3 hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">
                <span className="grid gap-0.5">
                  <span className="font-semibold">{title}</span><span className="text-sm text-muted-foreground">{duration} · فيديو يفتح في تبويب جديد</span>
                </span>
                <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-primary" />
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="training-prompts" className="grid gap-3">
        <h2 id="training-prompts" className="text-xl font-bold">أوامر جاهزة للمعلم</h2>
        <p className="text-sm text-muted-foreground">استبدل ما بين الأقواس بتفاصيل الدرس.</p>
        <p role="status" className="text-sm font-semibold text-primary empty:hidden">{copyStatus}</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {prompts.map(({ title, body }) => (
            <li key={title} className="grid justify-items-start gap-3 rounded-xl border bg-card p-4">
              <h3 className="font-bold">{title}</h3>
              <p className="text-sm leading-relaxed">{body}</p>
              <Button type="button" variant="outline" aria-label={'نسخ أمر ' + title} onClick={() => void copy(title, body)}>نسخ الأمر</Button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
