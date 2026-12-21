import { useState } from 'react';
import { ArrowLeft, ChevronRight, Search, UsersRound } from 'lucide-react';
import { matchesTeacherClass, type getTeacherClassGroups } from '@/lib/schoolConfig';

type Props = {
  groups: ReturnType<typeof getTeacherClassGroups>;
  students: { grade: string; class: string; user_id?: string | null }[];
  selected: string | null;
  onSelect: (key: string | null) => void;
};

export function ClassDirectory({ groups, students, selected, onSelect }: Props) {
  const [search, setSearch] = useState('');
  const group = groups.find(g => g.key === selected);
  const query = search.trim().replace(/[أإآ]/g, 'ا');
  const visible = groups.filter(g => (g.grade + ' ' + g.section).replace(/[أإآ]/g, 'ا').includes(query));
  if (selected !== null) return (
    <div className="q-arrive mb-4 flex items-center gap-3">
      <button type="button" onClick={() => onSelect(null)} className="grid size-11 shrink-0 place-items-center rounded-full bg-card shadow-sm" aria-label="العودة إلى الفصول">
        <ChevronRight aria-hidden="true" />
      </button>
      <h2 className="text-xl font-bold">{group ? [group.grade,group.section].filter(Boolean).join(' / ') : 'جميع الفصول'}</h2>
    </div>
  );
  return (
    <section className="q-arrive" aria-label="اختيار الفصل">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-3xl font-extrabold">الفصول</h2>
          <p className="text-sm text-muted-foreground">اختر فصلًا لمتابعة طلابه</p>
        </div>
        <button type="button" onClick={() => onSelect('all')} className="flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold text-primary shadow-sm">
          جميع الطلاب <ArrowLeft className="size-4" aria-hidden="true"/>
        </button>
      </div>
      <label className="mb-4 flex items-center gap-2 rounded-2xl bg-card px-4 shadow-sm focus-within:ring-2 focus-within:ring-ring">
        <Search className="size-5 text-muted-foreground" aria-hidden="true"/>
        <input type="search" aria-label="بحث في الفصول" placeholder="ابحث بالصف أو الشعبة" className="h-12 w-full min-w-0 bg-transparent focus-visible:!outline-none"
          value={search} onChange={e => setSearch(e.target.value)} />
      </label>
      <div className="q-classes">
        {visible.map(({ grade, section, key }) => {
          const members = students.filter(s => matchesTeacherClass(s.grade,s.class,key));
          const percent = members.length ? Math.round(100 * members.filter(s => s.user_id).length / members.length) : null;
          return (
            <button type="button" key={key} onClick={() => onSelect(key)} className="q-class">
              <span className="q-door" aria-hidden="true"><span /></span>
              <strong>{[grade,section].filter(Boolean).join(' / ')}</strong>
              <span className="q-ring-row">
                <span>ربط الحسابات</span>
                <span className="q-ring" dir="ltr">
                  <svg aria-hidden="true" viewBox="0 0 40 40">
                    <circle cx="20" cy="20" r="17" stroke="currentColor" opacity=".12"/>
                    <circle cx="20" cy="20" r="17" pathLength="100" stroke="currentColor"
                      strokeDasharray="100" strokeDashoffset={100-(percent ?? 0)} />
                  </svg>
                  {percent === null ? '—' : percent + '%'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-sm"><UsersRound className="size-4 text-primary" aria-hidden="true" />الطلاب {members.length}</span>
            </button>
          );
        })}
      </div>
      {!visible.length && <p role="status" className="py-6 text-center">لا توجد فصول تطابق البحث.</p>}
    </section>
  );
}
