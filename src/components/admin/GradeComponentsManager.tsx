import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, Loader2, ListChecks, ChevronDown, BookOpen } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { schoolLevelOptions, SchoolLevel, subjectsByLevel } from '@/lib/schoolConfig';

interface GradeComponent {
  id: string;
  name: string;
  max_grade: number;
  school_level: string;
  sort_order: number;
  subjects: string[] | null;
}

function SubjectsPicker({
  level,
  value,
  onChange,
  triggerClassName,
}: {
  level: SchoolLevel;
  value: string[];
  onChange: (next: string[]) => void;
  triggerClassName?: string;
}) {
  const all = subjectsByLevel[level] || [];
  const toggle = (s: string) => {
    onChange(value.includes(s) ? value.filter(v => v !== s) : [...value, s]);
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className={`justify-between font-normal ${triggerClassName || ''}`}>
          <span className="truncate">
            {value.length === 0 ? 'كل المواد' : `${value.length} مادة محددة`}
          </span>
          <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <div className="flex items-center justify-between border-b p-2">
          <span className="text-sm font-medium">اختر المواد</span>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => onChange([...all])}>الكل</Button>
            <Button variant="ghost" size="sm" onClick={() => onChange([])}>مسح</Button>
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-2 space-y-1">
          {all.map(s => (
            <label key={s} className="flex items-center gap-2 rounded-md p-2 hover:bg-muted cursor-pointer text-sm">
              <Checkbox checked={value.includes(s)} onCheckedChange={() => toggle(s)} />
              <span>{s}</span>
            </label>
          ))}
        </div>
        <p className="border-t p-2 text-xs text-muted-foreground">بدون تحديد = البند ينطبق على كل المواد</p>
      </PopoverContent>
    </Popover>
  );
}

export function GradeComponentsManager() {
  const [items, setItems] = useState<GradeComponent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState('');
  const [maxGrade, setMaxGrade] = useState('20');
  const [level, setLevel] = useState<SchoolLevel>('middle');
  const [subjects, setSubjects] = useState<string[]>([]);
  const { toast } = useToast();

  const load = async () => {
    setIsLoading(true);
    const { data } = await (supabase
      .from('grade_components' as any)
      .select('*')
      .order('school_level', { ascending: true })
      .order('sort_order', { ascending: true }) as any);
    setItems((data as GradeComponent[]) || []);
    setIsLoading(false);
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { setSubjects([]); }, [level]);

  const addItem = async () => {
    if (!name.trim()) {
      toast({ title: 'اكتب اسم البند', variant: 'destructive' });
      return;
    }
    const max = Number(maxGrade);
    if (!Number.isFinite(max) || max <= 0) {
      toast({ title: 'الدرجة النهائية غير صحيحة', variant: 'destructive' });
      return;
    }
    setIsSaving(true);
    const base = items.filter(i => i.school_level === level).length;
    const targets = subjects.length > 0 ? subjects : [null];
    const rows = targets.map((s, idx) => ({
      name: name.trim(),
      max_grade: max,
      school_level: level,
      sort_order: base + idx,
      subjects: s ? [s] : null,
    }));
    const { error } = await (supabase.from('grade_components' as any).insert(rows as any) as any);
    setIsSaving(false);
    if (error) {
      toast({ title: 'تعذر الحفظ', description: error.message, variant: 'destructive' });
      return;
    }
    setName('');
    toast({ title: subjects.length > 1 ? `تمت إضافة البند لـ ${subjects.length} مواد` : 'تمت إضافة البند' });
    load();
  };

  const updateItem = async (id: string, patch: Partial<GradeComponent>) => {
    const { error } = await (supabase.from('grade_components' as any).update(patch as any).eq('id', id) as any);
    if (error) {
      toast({ title: 'تعذر التعديل', description: error.message, variant: 'destructive' });
      return;
    }
    setItems(prev => prev.map(i => (i.id === id ? { ...i, ...patch } as GradeComponent : i)));
  };

  const removeItem = async (id: string) => {
    const { error } = await (supabase.from('grade_components' as any).delete().eq('id', id) as any);
    if (error) {
      toast({ title: 'تعذر الحذف', description: error.message, variant: 'destructive' });
      return;
    }
    load();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="h-5 w-5 text-primary" />
          بنود الدرجات
        </CardTitle>
        <CardDescription>
          أضف بنودًا مثل "المشاركة" مع درجتها النهائية والمرحلة، وحدّد المواد التي ينطبق عليها البند (يمكن اختيار أكثر من مادة دفعة واحدة)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1.5fr_auto] md:items-end">
          <div className="space-y-2">
            <Label>اسم البند</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="المشاركة" />
          </div>
          <div className="space-y-2">
            <Label>الدرجة النهائية</Label>
            <Input type="number" min={1} value={maxGrade} onChange={(e) => setMaxGrade(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>المرحلة</Label>
            <Select value={level} onValueChange={(v) => setLevel(v as SchoolLevel)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {schoolLevelOptions.map(o => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>المواد</Label>
            <SubjectsPicker level={level} value={subjects} onChange={setSubjects} triggerClassName="w-full" />
          </div>
          <Button onClick={addItem} disabled={isSaving} className="gap-2">
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            إضافة
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : items.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">لا توجد بنود بعد</p>
        ) : (
          <div className="space-y-6">
            {schoolLevelOptions.map(opt => {
              const levelItems = items.filter(i => i.school_level === opt.value);
              if (levelItems.length === 0) return null;
              return (
                <div key={opt.value} className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground">{opt.label}</p>
                  {levelItems.map(item => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 flex-wrap">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-medium">{item.name}</span>
                        <Input
                          type="number"
                          min={1}
                          defaultValue={item.max_grade}
                          className="h-8 w-24"
                          onBlur={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v) && v > 0 && v !== Number(item.max_grade)) {
                              updateItem(item.id, { max_grade: v });
                            }
                          }}
                        />
                        <Badge variant="outline" className="gap-1">
                          <BookOpen className="h-3 w-3" />
                          {item.subjects && item.subjects.length > 0 ? item.subjects.join('، ') : 'كل المواد'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <SubjectsPicker
                          level={item.school_level as SchoolLevel}
                          value={item.subjects || []}
                          onChange={(next) => updateItem(item.id, { subjects: next.length > 0 ? next : null })}
                          triggerClassName="h-8"
                        />
                        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => removeItem(item.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
