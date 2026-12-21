import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ListChecks, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { subjectsByLevel, SchoolLevel } from '@/lib/schoolConfig';

interface GradeRecordLike {
  subject: string;
  current_grade: number;
  max_grade: number;
  reason: string | null;
  notes: string | null;
  date: string;
  created_at?: string;
}

interface GradeComponent {
  id: string;
  name: string;
  max_grade: number;
  school_level: string;
  sort_order: number;
  subjects: string[] | null;
}

interface Props {
  schoolId: string;
  grades: GradeRecordLike[];
}

export function SubjectGradesTable({ schoolId, grades }: Props) {
  const [level, setLevel] = useState<SchoolLevel | null>(null);
  const [components, setComponents] = useState<GradeComponent[]>([]);
  const [subject, setSubject] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoading(true);
      const { data: school } = await supabase
        .from('schools').select('school_level').eq('id', schoolId).maybeSingle();
      const lvl = (school?.school_level as SchoolLevel) || 'middle';
      let { data: comps } = await (supabase
        .from('grade_components' as any)
        .select('*')
        .eq('school_level', lvl)
        .order('sort_order', { ascending: true }) as any);

      // If no components found for this specific level, load all components
      if (!comps || comps.length === 0) {
        const { data: allComps } = await (supabase
          .from('grade_components' as any)
          .select('*')
          .order('sort_order', { ascending: true }) as any);
        comps = allComps;
      }

      if (!active) return;
      setLevel(lvl);
      setComponents((comps as GradeComponent[]) || []);
      setIsLoading(false);
    };
    if (schoolId) load();
    return () => { active = false; };
  }, [schoolId]);

  const subjects = useMemo(() => {
    const base = level ? subjectsByLevel[level] : [];
    return [...new Set([...base, ...grades.map(g => g.subject)])];
  }, [level, grades]);

  useEffect(() => {
    if (!subject && subjects.length > 0) setSubject(subjects[0]);
  }, [subjects, subject]);

  const activeComponents = components.filter(
    c => !c.subjects || c.subjects.length === 0 || c.subjects.includes(subject)
  );

  const rows = activeComponents.map(c => {
    const match = grades
      .filter(g => {
        if (!g.subject || g.subject.trim() !== subject.trim()) return false;
        const gReason = (g.reason || '').trim().toLowerCase();
        const gNotes = (g.notes || '').trim().toLowerCase();
        const cName = c.name.trim().toLowerCase();
        return (
          gReason === cName ||
          gNotes === cName ||
          gReason.includes(cName) ||
          cName.includes(gReason)
        );
      })
      .sort((a, b) => new Date(b.created_at || b.date).getTime() - new Date(a.created_at || a.date).getTime())[0];
    return { component: c, score: match ? Number(match.current_grade) : null };
  });

  const totalMax = activeComponents.reduce((s, c) => s + Number(c.max_grade), 0);
  const totalScore = rows.reduce((s, r) => s + (r.score ?? 0), 0);


  return (
    <Card className="mb-6 rounded-2xl border border-border/60 shadow-sm overflow-hidden">
      <CardHeader className="p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg sm:text-xl font-bold">
              <ListChecks className="h-5 w-5 text-primary" />
              درجات المواد رقمًا
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">اختر المادة لعرض درجاتك في كل بند</CardDescription>
          </div>
          <Select value={subject} onValueChange={setSubject}>
            <SelectTrigger className="w-full sm:w-56 h-10 rounded-xl bg-background text-sm font-semibold">
              <SelectValue placeholder="اختر المادة" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {subjects.map(s => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="p-4 sm:p-6 pt-0">
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : activeComponents.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">لم يتم تحديد بنود الدرجات لهذه المادة بعد</p>
        ) : (
          <div className="space-y-2">
            {rows.map(({ component, score }) => (
              <div 
                key={component.id} 
                className="flex items-center justify-between p-3 sm:p-3.5 rounded-xl border border-border/50 bg-muted/20 hover:bg-muted/40 transition-colors"
              >
                <div className="min-w-0 flex-1 pl-2">
                  <p className="font-semibold text-sm text-foreground truncate">{component.name}</p>
                </div>
                <div className="shrink-0 flex items-center gap-1.5 font-mono text-sm">
                  {score === null ? (
                    <span className="text-muted-foreground">— <span className="text-xs text-muted-foreground/60">/ {component.max_grade}</span></span>
                  ) : (
                    <span className="font-bold text-foreground">
                      {score} <span className="text-xs text-muted-foreground">/ {component.max_grade}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
            
            {/* Total Row */}
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-primary/20 bg-primary/5 mt-3">
              <span className="font-black text-sm text-foreground">المجموع الكلي للمادة</span>
              <Badge variant="default" className="text-sm font-mono font-black px-3 py-1 rounded-lg">
                {totalScore} / {totalMax}
              </Badge>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
