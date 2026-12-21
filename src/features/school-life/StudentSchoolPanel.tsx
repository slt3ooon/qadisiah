import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarDays, ChevronLeft, LibraryBig, Megaphone, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { useSchoolIdentity } from './SchoolIdentity';
import { schoolRpc } from './api';
import { taskState } from './task-state';

export function StudentSchoolPanel() {
  const { userId, profile } = useSchoolIdentity();
  const active = !!userId && profile?.role === 'student' && profile.brand === 'qadisiyah';
  const learning = useQuery({
    queryKey: ['school-learning', userId], queryFn: () => schoolRpc('school_learning_list', {}),
    enabled: active, retry: false,
  });
  if (!active) return null;
  const todo = learning.data?.items.filter(item => taskState(item, true).required)
    .sort((a, b) => (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity));
  const next = todo?.[0];

  return (
    <section aria-label="خدمات الطالب" className="grid min-w-0 gap-3">
      <nav aria-label="روابط الطالب" className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[
          { icon: CalendarDays, title: 'جدول الحصص', url: '/school-life' },
          { icon: BookOpen, title: 'التعلّم والواجبات', url: '/school-life/learning' },
          { icon: LibraryBig, title: 'المصادر الدراسية', url: '/school-life/resources' },
          { icon: Megaphone, title: 'التعاميم', url: '/school-life/community' },
        ].map(({ icon: Icon, title, url }) => (
          <Link key={url} to={url} className="portal-link !flex-row !items-center !gap-2 !rounded-2xl !p-2 text-sm font-semibold sm:!p-3">
            <span className="portal-badge !size-9 shrink-0 !rounded-xl"><Icon aria-hidden="true" className="!size-5"/></span>
            {title}
          </Link>
        ))}
      </nav>
      <Card className="grid gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">مهامي الدراسية</h2>
          {learning.data && <span className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-secondary-foreground">
            <Trophy className="size-4" aria-hidden="true"/>{learning.data.points} نقطة
          </span>}
        </div>
        {learning.isPending && <p role="status">جارٍ تحميل المهام…</p>}
        {learning.isError && <button className="text-start font-bold text-primary" onClick={() => void learning.refetch()}>تعذّر تحميل المهام. إعادة المحاولة</button>}
        {next ? <Link to={'/school-life/learning?work=' + encodeURIComponent(next.id)}
          className="flex items-center justify-between gap-2 rounded-2xl bg-muted p-3">
          <span className="grid gap-1">
            <span className="font-semibold">{next.title}</span>
            <span className="text-sm text-muted-foreground">{next.subject} · {taskState(next, true).label}</span>
          </span>
          <ChevronLeft aria-hidden="true" className="size-5 shrink-0 text-primary" />
        </Link> : todo && <p className="text-sm text-muted-foreground">لا توجد مهام بانتظارك الآن.</p>}
        {todo && todo.length > 1 && <Link className="w-fit text-sm font-semibold text-primary underline" to="/school-life/learning">جميع الأنشطة ({todo.length} بانتظارك)</Link>}
      </Card>
    </section>
  );
}
