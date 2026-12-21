import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, FileText, Users, Plus, Trash2, Upload, Loader2, Pencil, Settings, Award } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Header } from '@/components/Header';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import RubberSegment from '@/components/ui/RubberSegment';
import { MobileTabNav } from '@/components/MobileTabNav';
import { useTheme } from '@/components/ThemeProvider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { hydrateStoredAttachments, safeHttpUrl, signStoragePath, validateUploadFile, type StoredAttachment } from '@/lib/storage';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { fetchSchoolStaffPermissions, resolveTeacherPermissions } from '@/lib/staffPermissions';

interface Program {
  id: string;
  title: string;
  content: string;
  author_name: string;
  author_id: string;
  images: StoredAttachment[];
  created_at: string;
}

interface Category {
  id: string;
  name: string;
  author_id: string;
  created_at: string;
}

interface OutstandingEntry {
  id: string;
  category_id: string;
  student_name: string;
  created_at: string;
}

interface Plan {
  id: string;
  title: string;
  content: string | null;
  author_name: string;
  author_id: string;
  file_url: string | null;
  file_path?: string | null;
  file_name: string | null;
  created_at: string;
}

interface CustomSection {
  id: string;
  name: string;
  section_type: string;
  author_id: string;
  created_at: string;
}

interface CustomItem {
  id: string;
  section_id: string;
  title: string;
  content: string | null;
  author_name: string;
  author_id: string;
  file_url: string | null;
  file_path?: string | null;
  file_name: string | null;
  images: StoredAttachment[];
  created_at: string;
}

export default function ActivitiesPage() {
  const { resolvedTheme, theme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const [activeTab, setActiveTab] = useState('programs');
  const [programs, setPrograms] = useState<Program[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [entries, setEntries] = useState<OutstandingEntry[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [customSections, setCustomSections] = useState<CustomSection[]>([]);
  const [customItems, setCustomItems] = useState<CustomItem[]>([]);
  const [userRole, setUserRole] = useState<string>('');
  const [userName, setUserName] = useState('');
  const [userId, setUserId] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [isActivityLeader, setIsActivityLeader] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Dialogs
  const [isAddProgramOpen, setIsAddProgramOpen] = useState(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [isAddPlanOpen, setIsAddPlanOpen] = useState(false);
  const [isAddSectionOpen, setIsAddSectionOpen] = useState(false);
  const [isAddCustomItemOpen, setIsAddCustomItemOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [newStudentName, setNewStudentName] = useState('');

  // Edit states
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingEntry, setEditingEntry] = useState<OutstandingEntry | null>(null);
  const [editingSection, setEditingSection] = useState<CustomSection | null>(null);
  const [editingCustomItem, setEditingCustomItem] = useState<CustomItem | null>(null);
  const [activeCustomSection, setActiveCustomSection] = useState<string>('');

  // Form states
  const [newProgram, setNewProgram] = useState({ title: '', content: '' });
  const [programImages, setProgramImages] = useState<File[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newPlan, setNewPlan] = useState({ title: '', content: '' });
  const [planFile, setPlanFile] = useState<File | null>(null);
  const [newSectionName, setNewSectionName] = useState('');
  const [newSectionType, setNewSectionType] = useState('blog');
  const [newCustomItem, setNewCustomItem] = useState({ title: '', content: '' });
  const [customItemFiles, setCustomItemFiles] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const navigate = useNavigate();
  const { toast } = useToast();

  const fetchData = useCallback(async (sid: string) => {
    try {
      const [programsRes, categoriesRes, entriesRes, plansRes, sectionsRes, itemsRes] = await Promise.all([
        supabase.from('activity_programs').select('*').eq('school_id', sid).order('created_at', { ascending: false }),
        supabase.from('outstanding_categories').select('*').eq('school_id', sid).order('created_at', { ascending: false }),
        supabase.from('outstanding_entries').select('*').eq('school_id', sid).order('created_at', { ascending: false }),
        supabase.from('activity_plans').select('*').eq('school_id', sid).order('created_at', { ascending: false }),
        supabase.from('activity_custom_sections' as any).select('*').eq('school_id', sid).order('created_at', { ascending: false }),
        supabase.from('activity_custom_items' as any).select('*').eq('school_id', sid).order('created_at', { ascending: false }),
      ]);
      const queryError = [programsRes, categoriesRes, entriesRes, plansRes, sectionsRes, itemsRes]
        .map((result: any) => result.error)
        .find(Boolean);
      if (queryError) throw queryError;
      const hydratedPrograms = await Promise.all(((programsRes.data as any[]) || []).map(async (program) => ({
        ...program,
        images: await hydrateStoredAttachments('activities', program.images),
      })));
      const hydratedPlans = await Promise.all(((plansRes.data as any[]) || []).map(async (plan) => ({
        ...plan,
        file_url: plan.file_path ? await signStoragePath('activities', plan.file_path) : safeHttpUrl(plan.file_url),
      })));
      const hydratedItems = await Promise.all(((itemsRes.data as any[]) || []).map(async (item) => ({
        ...item,
        images: await hydrateStoredAttachments('activities', item.images),
        file_url: item.file_path ? await signStoragePath('activities', item.file_path) : safeHttpUrl(item.file_url),
      })));
      setPrograms(hydratedPrograms);
      setCategories((categoriesRes.data as any[]) || []);
      setEntries((entriesRes.data as any[]) || []);
      setPlans(hydratedPlans);
      setCustomSections((sectionsRes.data as any[]) || []);
      setCustomItems(hydratedItems);
    } catch (error) {
      console.error('Error fetching activities:', error);
      toast({ title: 'تعذر تحميل بيانات الأنشطة', description: 'حاول تحديث الصفحة بعد قليل.', variant: 'destructive' });
    }
  }, [toast]);

  useEffect(() => {
    const init = async () => {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session) { navigate('/auth'); return; }
        setUserId(session.user.id);

      const { data: roles, error: rolesError } = await supabase
        .from('user_roles').select('role, school_id').eq('user_id', session.user.id);
      if (rolesError) throw rolesError;
      const roleData = (roles || []).find(({ role }) => role === 'principal')
        || (roles || []).find(({ role }) => role === 'teacher')
        || (roles || []).find(({ role }) => role === 'student');
      if (!roleData?.school_id) { navigate('/'); return; }
      setSchoolId(roleData.school_id);
      setUserRole(roleData.role);

      if (roleData.role === 'teacher') {
        const { data: profile } = await supabase
          .from('profiles').select('national_id, full_name').eq('user_id', session.user.id).single();
        if (profile) {
          setUserName(profile.full_name);
          const { data: teacherData } = await supabase
            .from('teachers').select('id, position, is_approved').eq('national_id', profile.national_id).eq('school_id', roleData.school_id).single();
          if (teacherData?.is_approved) {
            const permsMap = await fetchSchoolStaffPermissions(roleData.school_id);
            const perms = resolveTeacherPermissions(teacherData.id, teacherData.position, permsMap);
            setIsActivityLeader(Boolean(perms.can_post_activities || teacherData.position === 'activity_leader'));
          } else {
            setIsActivityLeader(false);
          }
        }
      } else if (roleData.role === 'principal') {
        const { data: school } = await supabase
          .from('schools').select('name').eq('id', roleData.school_id).single();
        setUserName(school?.name || '');
        setIsActivityLeader(true);
      } else {
        const { data: student } = await (supabase
          .from(SCHOOL_STUDENT_TABLE).select('full_name').eq('user_id', session.user.id).single() as any);
        setUserName(student?.full_name || '');
      }

        await fetchData(roleData.school_id);
      } catch (error) {
        console.error('Unable to initialize activities:', error);
        toast({ title: 'تعذر تحميل الأنشطة', description: 'تحقق من الجلسة والصلاحيات ثم حاول مرة أخرى.', variant: 'destructive' });
        navigate('/');
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, [navigate, fetchData, toast]);

  const canManage = isActivityLeader || userRole === 'principal';

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  // ==================== PROGRAMS ====================
  const handleSaveProgram = async () => {
    const data = editingProgram || newProgram;
    if (!data.title || !data.content) {
      toast({ title: 'خطأ', description: 'يرجى ملء العنوان والمحتوى', variant: 'destructive' });
      return;
    }
    setIsSaving(true);
    try {
      const imageUrls: StoredAttachment[] = editingProgram
        ? editingProgram.images.map(({ path, url, name }) => path ? { path, name } : { url, name })
        : [];
      for (const file of programImages) {
        validateUploadFile(file, 'image');
        const path = `${schoolId}/programs/${Date.now()}_${file.name}`;
        const { error } = await supabase.storage.from('activities').upload(path, file);
        if (error) throw error;
        imageUrls.push({ path, name: file.name });
      }

      if (editingProgram) {
        const { error } = await (supabase.from('activity_programs').update({
          title: editingProgram.title,
          content: editingProgram.content,
          images: imageUrls as any,
        } as any).eq('id', editingProgram.id) as any);
        if (error) throw error;
        toast({ title: 'تم التحديث', description: 'تم تعديل البرنامج بنجاح' });
        setEditingProgram(null);
      } else {
        const { error } = await (supabase.from('activity_programs').insert({
          school_id: schoolId, author_id: userId, author_name: userName,
          title: newProgram.title, content: newProgram.content, images: imageUrls as any,
        } as any) as any);
        if (error) throw error;
        toast({ title: 'تم النشر', description: 'تم إضافة البرنامج بنجاح' });
        setNewProgram({ title: '', content: '' });
        setIsAddProgramOpen(false);
      }
      setProgramImages([]);
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  // ==================== CATEGORIES ====================
  const handleSaveCategory = async () => {
    const name = editingCategory ? editingCategory.name : newCategoryName;
    if (!name) return;
    setIsSaving(true);
    try {
      if (editingCategory) {
        const { error } = await (supabase.from('outstanding_categories').update({ name: editingCategory.name }).eq('id', editingCategory.id) as any);
        if (error) throw error;
        toast({ title: 'تم التحديث' });
        setEditingCategory(null);
      } else {
        const { error } = await (supabase.from('outstanding_categories').insert({
          school_id: schoolId, author_id: userId, name: newCategoryName,
        }) as any);
        if (error) throw error;
        toast({ title: 'تم الإضافة' });
        setNewCategoryName('');
        setIsAddCategoryOpen(false);
      }
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  // ==================== ENTRIES ====================
  const handleAddEntry = async () => {
    if (!selectedCategory || !newStudentName) return;
    setIsSaving(true);
    try {
      const { error } = await (supabase.from('outstanding_entries').insert({
        category_id: selectedCategory.id, school_id: schoolId, student_name: newStudentName,
      }) as any);
      if (error) throw error;
      toast({ title: 'تم الإضافة' });
      setNewStudentName('');
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  const handleUpdateEntry = async () => {
    if (!editingEntry) return;
    setIsSaving(true);
    try {
      const { error } = await (supabase.from('outstanding_entries').update({ student_name: editingEntry.student_name }).eq('id', editingEntry.id) as any);
      if (error) throw error;
      toast({ title: 'تم التحديث' });
      setEditingEntry(null);
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  // ==================== PLANS ====================
  const handleSavePlan = async () => {
    const data = editingPlan || newPlan;
    if (!data.title) {
      toast({ title: 'خطأ', description: 'يرجى إدخال العنوان', variant: 'destructive' });
      return;
    }
    setIsSaving(true);
    try {
      let fileUrl = editingPlan?.file_url || '';
      let filePath = editingPlan?.file_path || '';
      let fileName = editingPlan?.file_name || '';
      if (planFile) {
        validateUploadFile(planFile, 'document', 20 * 1024 * 1024);
        const path = `${schoolId}/plans/${Date.now()}_${planFile.name}`;
        const { error } = await supabase.storage.from('activities').upload(path, planFile);
        if (error) throw error;
        filePath = path;
        fileUrl = '';
        fileName = planFile.name;
      }

      if (editingPlan) {
        const { error } = await (supabase.from('activity_plans').update({
          title: editingPlan.title, content: editingPlan.content,
          file_url: fileUrl || null, file_path: filePath || null, file_name: fileName || null,
        }).eq('id', editingPlan.id) as any);
        if (error) throw error;
        toast({ title: 'تم التحديث' });
        setEditingPlan(null);
      } else {
        const { error } = await (supabase.from('activity_plans').insert({
          school_id: schoolId, author_id: userId, author_name: userName,
          title: newPlan.title, content: newPlan.content || null,
          file_url: fileUrl || null, file_path: filePath || null, file_name: fileName || null,
        }) as any);
        if (error) throw error;
        toast({ title: 'تم النشر' });
        setNewPlan({ title: '', content: '' });
        setIsAddPlanOpen(false);
      }
      setPlanFile(null);
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  // ==================== CUSTOM SECTIONS ====================
  const handleAddSection = async () => {
    if (!newSectionName) return;
    setIsSaving(true);
    try {
      const { error } = await (supabase.from('activity_custom_sections' as any).insert({
        school_id: schoolId, author_id: userId, name: newSectionName, section_type: newSectionType,
      }) as any);
      if (error) throw error;
      toast({ title: 'تم الإضافة', description: 'تم إضافة القسم بنجاح' });
      setNewSectionName('');
      setIsAddSectionOpen(false);
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  const handleUpdateSection = async () => {
    if (!editingSection) return;
    setIsSaving(true);
    try {
      const { error } = await (supabase.from('activity_custom_sections' as any).update({ name: editingSection.name }).eq('id', editingSection.id) as any);
      if (error) throw error;
      toast({ title: 'تم التحديث' });
      setEditingSection(null);
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  const handleSaveCustomItem = async () => {
    const data = editingCustomItem ? { title: editingCustomItem.title, content: editingCustomItem.content || '' } : newCustomItem;
    if (!data.title) {
      toast({ title: 'خطأ', description: 'يرجى إدخال العنوان', variant: 'destructive' });
      return;
    }
    setIsSaving(true);
    try {
      const section = customSections.find(s => s.id === activeCustomSection);
      const imageUrls: StoredAttachment[] = editingCustomItem
        ? (editingCustomItem.images || []).map(({ path, url, name }) => path ? { path, name } : { url, name })
        : [];
      let fileUrl = editingCustomItem?.file_url || '';
      let filePath = editingCustomItem?.file_path || '';
      let fileName = editingCustomItem?.file_name || '';

      for (const file of customItemFiles) {
        if (section?.section_type === 'blog' && file.type.startsWith('image/')) {
          validateUploadFile(file, 'image');
          const path = `${schoolId}/custom/${Date.now()}_${file.name}`;
          const { error } = await supabase.storage.from('activities').upload(path, file);
          if (error) throw error;
          imageUrls.push({ path, name: file.name });
        } else {
          validateUploadFile(file, 'document', 20 * 1024 * 1024);
          const path = `${schoolId}/custom/${Date.now()}_${file.name}`;
          const { error } = await supabase.storage.from('activities').upload(path, file);
          if (error) throw error;
          filePath = path;
          fileUrl = '';
          fileName = file.name;
        }
      }

      if (editingCustomItem) {
        const { error } = await (supabase.from('activity_custom_items' as any).update({
          title: editingCustomItem.title, content: editingCustomItem.content,
          images: imageUrls, file_url: fileUrl || null, file_path: filePath || null, file_name: fileName || null,
        }).eq('id', editingCustomItem.id) as any);
        if (error) throw error;
        toast({ title: 'تم التحديث' });
        setEditingCustomItem(null);
      } else {
        const { error } = await (supabase.from('activity_custom_items' as any).insert({
          section_id: activeCustomSection, school_id: schoolId, author_id: userId, author_name: userName,
          title: data.title, content: data.content || null,
          images: imageUrls, file_url: fileUrl || null, file_path: filePath || null, file_name: fileName || null,
        }) as any);
        if (error) throw error;
        toast({ title: 'تم النشر' });
        setNewCustomItem({ title: '', content: '' });
        setIsAddCustomItemOpen(false);
      }
      setCustomItemFiles([]);
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  const deleteItem = async (table: string, id: string) => {
    try {
      await (supabase.from(table as any).delete().eq('id', id) as any);
      toast({ title: 'تم الحذف' });
      fetchData(schoolId);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const renderEditDeleteButtons = (onEdit: () => void, onDelete: () => void, label: string) => (
    <div className="flex gap-1">
      <Button variant="ghost" size="icon" onClick={onEdit}><Pencil className="h-4 w-4" /></Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" size="icon" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف {label}</AlertDialogTitle>
            <AlertDialogDescription>هل تريد حذف هذا العنصر؟</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete}>حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <Header user={{ name: userName, role: userRole as any }} onLogout={handleLogout} />

      <div className="container px-3 sm:px-6 py-4 sm:py-8 pb-28 sm:pb-12">
        {/* Activities Hero Banner */}
        <div className="mb-8 animate-fade-in overflow-hidden rounded-2xl shadow-lg">
          <div className="relative gradient-hero p-6 pt-8">
            <div className="absolute inset-0 dot-pattern opacity-20 pointer-events-none" />
            <div className="pointer-events-none absolute -top-10 right-10 h-40 w-40 rounded-full bg-primary/30 blur-[60px]" />
            <div className="pointer-events-none absolute bottom-0 left-10 h-32 w-32 rounded-full bg-amber-500/20 blur-[50px]" />

            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm shrink-0 shadow-md">
                  <Sparkles className="h-8 w-8 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white">الأنشطة المدرسية</h1>
                    {isActivityLeader && (
                      <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/20 px-3 py-0.5 text-xs font-semibold text-amber-300">
                        رائد النشاط
                      </span>
                    )}
                  </div>
                  <p className="text-white/70 text-sm mt-1">
                    توثيق ومتابعة البرامج الطلابية والفعاليات ولوحة شرف الطلاب المتميزين
                  </p>
                </div>
              </div>

              {canManage && (
                <Dialog open={isAddSectionOpen} onOpenChange={setIsAddSectionOpen}>
                  <DialogTrigger asChild>
                    <Button variant="glass" className="gap-2 text-white border-white/25 bg-white/10 hover:bg-white/20 font-bold self-start sm:self-auto shrink-0 shadow-sm">
                      <Plus className="h-4 w-4" />إضافة قسم جديد
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>إضافة قسم جديد</DialogTitle>
                      <DialogDescription>أضف قسم مخصص للأنشطة</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>اسم القسم</Label>
                        <Input placeholder="مثال: الإذاعة المدرسية" value={newSectionName}
                          onChange={(e) => setNewSectionName(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label>نوع القسم</Label>
                        <div className="flex gap-2">
                          <Button variant={newSectionType === 'blog' ? 'default' : 'outline'} size="sm"
                            onClick={() => setNewSectionType('blog')}>مدونة (نصوص وصور)</Button>
                          <Button variant={newSectionType === 'files' ? 'default' : 'outline'} size="sm"
                            onClick={() => setNewSectionType('files')}>ملفات (مرفقات)</Button>
                        </div>
                      </div>
                      <Button onClick={handleAddSection} className="w-full" disabled={isSaving}>
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                        إضافة القسم
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </div>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            setActiveTab(val);
            if (val.startsWith('custom_')) {
              setActiveCustomSection(val.replace('custom_', ''));
            }
          }}
          className="animate-fade-in"
        >
          {/* Mobile Tab Nav */}
          <div className="sm:hidden mb-5">
            <MobileTabNav
              items={[
                { value: 'programs', label: 'البرامج والفعاليات', icon: <FileText className="h-3.5 w-3.5" /> },
                { value: 'outstanding', label: 'الطلاب المتميزين', icon: <Users className="h-3.5 w-3.5" /> },
                { value: 'plans', label: 'الخطط التشغيلية', icon: <FileText className="h-3.5 w-3.5" /> },
                ...customSections.map(section => ({
                  value: `custom_${section.id}`,
                  label: section.name,
                  icon: section.section_type === 'blog' ? <FileText className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />
                }))
              ]}
              value={activeTab}
              onChange={(val) => {
                setActiveTab(val);
                if (val.startsWith('custom_')) {
                  setActiveCustomSection(val.replace('custom_', ''));
                }
              }}
              activeColorClass="bg-purple-600 text-white shadow-xs"
            />
          </div>

          {/* Desktop Tab Nav */}
          <div className="hidden sm:block mb-6 overflow-x-auto pb-1 max-w-full no-scrollbar">
            <RubberSegment
              className="border border-border/50 shadow-sm"
              items={[
                { value: 'programs', label: 'البرامج والفعاليات', icon: <FileText className="h-4 w-4" /> },
                { value: 'outstanding', label: 'الطلاب المتميزين', icon: <Users className="h-4 w-4" /> },
                { value: 'plans', label: 'الخطط التشغيلية', icon: <FileText className="h-4 w-4" /> },
                ...customSections.map(section => ({
                  value: `custom_${section.id}`,
                  label: section.name,
                  icon: section.section_type === 'blog' ? <FileText className="h-4 w-4" /> : <Upload className="h-4 w-4" />
                }))
              ]}
              value={activeTab}
              onChange={(val) => {
                setActiveTab(val);
                if (val.startsWith('custom_')) {
                  setActiveCustomSection(val.replace('custom_', ''));
                }
              }}
              size="md"
              radius={12}
              inset={3}
              equalSlots={false}
              stretch={100}
              squash={3}
              speed={1}
              glide={75}
              trackColor={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)'}
              thumbColor={isDark ? '#a855f7' : '#7c3aed'}
              textColor={isDark ? '#94a3b8' : '#64748b'}
              activeTextColor="#ffffff"
              draggable
            />
          </div>

          {/* ==================== البرامج ==================== */}
          <TabsContent value="programs">
            <div className="space-y-6">
              {canManage && (
                <div className="flex justify-end">
                  <Dialog open={isAddProgramOpen} onOpenChange={(open) => { setIsAddProgramOpen(open); if (!open) setEditingProgram(null); }}>
                    <DialogTrigger asChild>
                      <Button className="gap-2"><Plus className="h-4 w-4" />إضافة برنامج</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg">
                      <DialogHeader>
                        <DialogTitle>{editingProgram ? 'تعديل البرنامج' : 'إضافة برنامج جديد'}</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>العنوان</Label>
                          <Input value={editingProgram?.title || newProgram.title}
                            onChange={(e) => editingProgram
                              ? setEditingProgram({ ...editingProgram, title: e.target.value })
                              : setNewProgram({ ...newProgram, title: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>المحتوى</Label>
                          <Textarea rows={5} value={editingProgram?.content || newProgram.content}
                            onChange={(e) => editingProgram
                              ? setEditingProgram({ ...editingProgram, content: e.target.value })
                              : setNewProgram({ ...newProgram, content: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>إضافة صور</Label>
                          <Input type="file" accept="image/*" multiple
                            onChange={(e) => setProgramImages(Array.from(e.target.files || []))} />
                        </div>
                        <Button onClick={handleSaveProgram} className="w-full" disabled={isSaving}>
                          {isSaving ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                          {editingProgram ? 'حفظ التعديلات' : 'نشر البرنامج'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              )}

              {programs.length === 0 ? (
                <Card className="rounded-2xl border border-border/60"><CardContent className="py-12 text-center text-muted-foreground">لا توجد برامج منشورة</CardContent></Card>
              ) : programs.map((program) => (
                <Card key={program.id} className="overflow-hidden rounded-2xl border border-border/60 shadow-sm hover:shadow-md transition-all duration-300 bg-card">
                  {program.images?.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-muted/20 border-b border-border/40">
                      {program.images.map((img, i) => (
                        <div key={i} className="overflow-hidden rounded-xl h-48 bg-muted shadow-xs">
                          <img src={img.url} alt={img.name} className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                        </div>
                      ))}
                    </div>
                  )}
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-xl">{program.title}</CardTitle>
                        <CardDescription>
                          {program.author_name} • {new Date(program.created_at).toLocaleDateString('ar-SA')}
                        </CardDescription>
                      </div>
                      {canManage && renderEditDeleteButtons(
                        () => { setEditingProgram(program); setIsAddProgramOpen(true); },
                        () => deleteItem('activity_programs', program.id),
                        'البرنامج'
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-foreground whitespace-pre-wrap leading-relaxed">{program.content}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ==================== الطلاب المتميزين ==================== */}
          <TabsContent value="outstanding">
            <div className="space-y-6">
              {canManage && (
                <div className="flex justify-end">
                  <Dialog open={isAddCategoryOpen} onOpenChange={(open) => { setIsAddCategoryOpen(open); if (!open) setEditingCategory(null); }}>
                    <DialogTrigger asChild>
                      <Button className="gap-2"><Plus className="h-4 w-4" />إضافة تصنيف</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>{editingCategory ? 'تعديل التصنيف' : 'إضافة تصنيف جديد'}</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>اسم التصنيف</Label>
                          <Input placeholder="مثال: المبرمجين" value={editingCategory?.name || newCategoryName}
                            onChange={(e) => editingCategory
                              ? setEditingCategory({ ...editingCategory, name: e.target.value })
                              : setNewCategoryName(e.target.value)} />
                        </div>
                        <Button onClick={handleSaveCategory} className="w-full" disabled={isSaving}>
                          {isSaving ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                          {editingCategory ? 'حفظ التعديلات' : 'إضافة التصنيف'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              )}

              {categories.length === 0 ? (
                <Card className="rounded-2xl border border-border/60"><CardContent className="py-12 text-center text-muted-foreground">لا توجد تصنيفات</CardContent></Card>
              ) : (
                <div className="grid gap-6 md:grid-cols-2">
                  {categories.map((category) => {
                    const categoryEntries = entries.filter(e => e.category_id === category.id);
                    return (
                      <Card key={category.id} className="overflow-hidden rounded-2xl border border-border/60 shadow-xs hover:shadow-md transition-all duration-300 bg-card">
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-xs shrink-0">
                                <Award className="h-5 w-5" />
                              </div>
                              <div>
                                <CardTitle className="text-lg flex items-center gap-2">
                                  {category.name}
                                  <Badge variant="secondary" className="rounded-md font-semibold text-xs">{categoryEntries.length}</Badge>
                                </CardTitle>
                              </div>
                            </div>
                            {canManage && (
                              <div className="flex gap-1">
                                <Button variant="ghost" size="icon"
                                  onClick={() => { setSelectedCategory(category); setNewStudentName(''); }}>
                                  <Plus className="h-4 w-4" />
                                </Button>
                                {renderEditDeleteButtons(
                                  () => { setEditingCategory(category); setIsAddCategoryOpen(true); },
                                  () => deleteItem('outstanding_categories', category.id),
                                  'التصنيف'
                                )}
                              </div>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent>
                          {selectedCategory?.id === category.id && canManage && (
                            <div className="flex gap-2 mb-4 p-2 bg-muted/30 rounded-xl border border-border/50">
                              <Input placeholder="اسم الطالب..." value={newStudentName}
                                onChange={(e) => setNewStudentName(e.target.value)} className="bg-background rounded-lg" />
                              <Button onClick={handleAddEntry} disabled={isSaving} size="sm" className="rounded-lg">
                                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                              </Button>
                            </div>
                          )}
                          {categoryEntries.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-4">لا يوجد طلاب</p>
                          ) : (
                            <div className="space-y-2">
                              {categoryEntries.map((entry) => (
                                <div key={entry.id} className="flex items-center justify-between rounded-xl border border-border/50 p-3 bg-muted/20 hover:bg-muted/40 transition-colors">
                                  {editingEntry?.id === entry.id ? (
                                    <div className="flex gap-2 flex-1">
                                      <Input value={editingEntry.student_name}
                                        onChange={(e) => setEditingEntry({ ...editingEntry, student_name: e.target.value })} className="rounded-lg" />
                                      <Button size="sm" className="rounded-lg" onClick={handleUpdateEntry} disabled={isSaving}>حفظ</Button>
                                      <Button size="sm" variant="ghost" className="rounded-lg" onClick={() => setEditingEntry(null)}>إلغاء</Button>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="flex items-center gap-2.5">
                                        <div className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                                        <span className="font-medium text-foreground">{entry.student_name}</span>
                                      </div>
                                      {canManage && (
                                        <div className="flex gap-1">
                                          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                            onClick={() => setEditingEntry(entry)}>
                                            <Pencil className="h-3.5 w-3.5" />
                                          </Button>
                                          <Button variant="ghost" size="icon" className="text-destructive h-8 w-8 hover:bg-destructive/10"
                                            onClick={() => deleteItem('outstanding_entries', entry.id)}>
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </Button>
                                        </div>
                                      )}
                                    </>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>

          {/* ==================== الخطط ==================== */}
          <TabsContent value="plans">
            <div className="space-y-6">
              {canManage && (
                <div className="flex justify-end">
                  <Dialog open={isAddPlanOpen} onOpenChange={(open) => { setIsAddPlanOpen(open); if (!open) setEditingPlan(null); }}>
                    <DialogTrigger asChild>
                      <Button className="gap-2"><Plus className="h-4 w-4" />إضافة خطة</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg">
                      <DialogHeader>
                        <DialogTitle>{editingPlan ? 'تعديل الخطة' : 'إضافة خطة جديدة'}</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>العنوان</Label>
                          <Input value={editingPlan?.title || newPlan.title}
                            onChange={(e) => editingPlan
                              ? setEditingPlan({ ...editingPlan, title: e.target.value })
                              : setNewPlan({ ...newPlan, title: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>المحتوى</Label>
                          <Textarea rows={4} value={editingPlan?.content || newPlan.content}
                            onChange={(e) => editingPlan
                              ? setEditingPlan({ ...editingPlan, content: e.target.value })
                              : setNewPlan({ ...newPlan, content: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>ملف مرفق {editingPlan?.file_name && `(الحالي: ${editingPlan.file_name})`}</Label>
                          <Input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,image/*"
                            onChange={(e) => setPlanFile(e.target.files?.[0] || null)} />
                        </div>
                        <Button onClick={handleSavePlan} className="w-full" disabled={isSaving}>
                          {isSaving ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                          {editingPlan ? 'حفظ التعديلات' : 'نشر الخطة'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              )}

              {plans.length === 0 ? (
                <Card className="rounded-2xl border border-border/60"><CardContent className="py-12 text-center text-muted-foreground">لا توجد خطط منشورة</CardContent></Card>
              ) : (
                <div className="space-y-4">
                  {plans.map((plan) => (
                    <Card key={plan.id} className="overflow-hidden rounded-2xl border border-border/60 shadow-xs hover:shadow-md transition-all duration-300 bg-card">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div>
                            <CardTitle className="text-lg">{plan.title}</CardTitle>
                            <CardDescription>
                              {plan.author_name} • {new Date(plan.created_at).toLocaleDateString('ar-SA')}
                            </CardDescription>
                          </div>
                          {canManage && renderEditDeleteButtons(
                            () => { setEditingPlan(plan); setIsAddPlanOpen(true); },
                            () => deleteItem('activity_plans', plan.id),
                            'الخطة'
                          )}
                        </div>
                      </CardHeader>
                      {(plan.content || plan.file_url) && (
                        <CardContent>
                          {plan.content && <p className="text-foreground whitespace-pre-wrap mb-3">{plan.content}</p>}
                          {plan.file_url && (
                            <a href={plan.file_url} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 text-primary hover:text-primary/80 bg-primary/10 border border-primary/20 px-3.5 py-1.5 rounded-xl text-sm font-medium transition-colors">
                              📎 {plan.file_name || 'ملف مرفق'}
                            </a>
                          )}
                        </CardContent>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          {/* ==================== أقسام مخصصة ==================== */}
          {customSections.map((section) => {
            const sectionItems = customItems.filter(item => item.section_id === section.id);
            return (
              <TabsContent key={section.id} value={`custom_${section.id}`}>
                <div className="space-y-6">
                  {/* Section management bar */}
                  {canManage && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {editingSection?.id === section.id ? (
                          <div className="flex gap-2">
                            <Input value={editingSection.name}
                              onChange={(e) => setEditingSection({ ...editingSection, name: e.target.value })} />
                            <Button size="sm" onClick={handleUpdateSection} disabled={isSaving}>حفظ</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingSection(null)}>إلغاء</Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setEditingSection(section)}>
                              <Pencil className="h-4 w-4 ml-1" />تعديل اسم القسم
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="sm" className="text-destructive">
                                  <Trash2 className="h-4 w-4 ml-1" />حذف القسم
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>حذف القسم</AlertDialogTitle>
                                  <AlertDialogDescription>سيتم حذف القسم وجميع محتوياته</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => deleteItem('activity_custom_sections', section.id)}>حذف</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </div>
                      <Dialog open={isAddCustomItemOpen && activeCustomSection === section.id}
                        onOpenChange={(open) => { setIsAddCustomItemOpen(open); setActiveCustomSection(section.id); if (!open) setEditingCustomItem(null); }}>
                        <DialogTrigger asChild>
                          <Button className="gap-2" onClick={() => setActiveCustomSection(section.id)}>
                            <Plus className="h-4 w-4" />إضافة عنصر
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-lg">
                          <DialogHeader>
                            <DialogTitle>{editingCustomItem ? 'تعديل العنصر' : 'إضافة عنصر جديد'}</DialogTitle>
                          </DialogHeader>
                          <div className="space-y-4 py-4">
                            <div className="space-y-2">
                              <Label>العنوان</Label>
                              <Input value={editingCustomItem?.title || newCustomItem.title}
                                onChange={(e) => editingCustomItem
                                  ? setEditingCustomItem({ ...editingCustomItem, title: e.target.value })
                                  : setNewCustomItem({ ...newCustomItem, title: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                              <Label>المحتوى</Label>
                              <Textarea rows={4} value={editingCustomItem?.content || newCustomItem.content}
                                onChange={(e) => editingCustomItem
                                  ? setEditingCustomItem({ ...editingCustomItem, content: e.target.value })
                                  : setNewCustomItem({ ...newCustomItem, content: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                              <Label>{section.section_type === 'blog' ? 'صور' : 'ملف مرفق'}</Label>
                              <Input type="file"
                                accept={section.section_type === 'blog' ? 'image/*' : '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,image/*'}
                                multiple={section.section_type === 'blog'}
                                onChange={(e) => setCustomItemFiles(Array.from(e.target.files || []))} />
                            </div>
                            <Button onClick={handleSaveCustomItem} className="w-full" disabled={isSaving}>
                              {isSaving ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                              {editingCustomItem ? 'حفظ التعديلات' : 'نشر'}
                            </Button>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                  )}

                  {sectionItems.length === 0 ? (
                    <Card className="rounded-2xl border border-border/60"><CardContent className="py-12 text-center text-muted-foreground">لا توجد عناصر في هذا القسم</CardContent></Card>
                  ) : (
                    sectionItems.map((item) => (
                      <Card key={item.id} className="overflow-hidden rounded-2xl border border-border/60 shadow-xs hover:shadow-md transition-all duration-300 bg-card">
                        {item.images?.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-muted/20 border-b border-border/40">
                            {item.images.map((img, i) => (
                              <div key={i} className="overflow-hidden rounded-xl h-48 bg-muted shadow-xs">
                                <img src={img.url} alt={img.name} className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                              </div>
                            ))}
                          </div>
                        )}
                        <CardHeader>
                          <div className="flex items-start justify-between">
                            <div>
                              <CardTitle className="text-lg">{item.title}</CardTitle>
                              <CardDescription>
                                {item.author_name} • {new Date(item.created_at).toLocaleDateString('ar-SA')}
                              </CardDescription>
                            </div>
                            {canManage && renderEditDeleteButtons(
                              () => { setEditingCustomItem(item); setActiveCustomSection(section.id); setIsAddCustomItemOpen(true); },
                              () => deleteItem('activity_custom_items', item.id),
                              'العنصر'
                            )}
                          </div>
                        </CardHeader>
                        <CardContent>
                          {item.content && <p className="text-foreground whitespace-pre-wrap mb-3">{item.content}</p>}
                          {item.file_url && (
                            <a href={item.file_url} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 text-primary hover:text-primary/80 bg-primary/10 border border-primary/20 px-3.5 py-1.5 rounded-xl text-sm font-medium transition-colors">
                              📎 {item.file_name || 'ملف مرفق'}
                            </a>
                          )}
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </TabsContent>
            );
          })}
        </Tabs>
      </div>
    </div>
  );
}
