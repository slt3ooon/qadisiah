import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { CustomDatePicker } from '@/components/CustomDatePicker';
import {
  CheckCircle2,
  Loader2,
  Layers,
  Check,
  Calendar,
  Sparkles,
  Plus,
  Edit2,
  Trash2,
  Shield,
  Clock,
  Info,
  CalendarDays,
  Copy,
  ShieldAlert,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  fetchSystemTermsConfig,
  saveSystemTermsConfigAsync,
  SystemTermsConfig,
  DEFAULT_SYSTEM_TERMS_CONFIG,
  getTermsForCount,
  HolidayInfo,
  fetchSystemHolidays,
  saveSystemHolidaysAsync,
  OFFICIAL_SAUDI_MOE_HOLIDAYS,
  SYSTEM_SETTINGS_SQL_SCRIPT,
  SaveSettingsResult,
} from '@/lib/termConfig';

function getHolidayDurationDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 1;
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end.getTime() - start.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return isNaN(diffDays) || diffDays < 1 ? 1 : diffDays;
}

function getHolidayStatus(startDate: string, endDate: string): { label: string; colorClass: string } {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  if (todayStr >= startDate && todayStr <= endDate) {
    return {
      label: 'مستمرة اليوم 🌴',
      colorClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    };
  }
  if (todayStr > endDate) {
    return {
      label: 'منتهية',
      colorClass: 'bg-muted/40 text-muted-foreground border-border/40',
    };
  }
  return {
    label: 'قادمة',
    colorClass: 'bg-primary/10 text-primary border-primary/20',
  };
}

/**
 * HolidaysManager: Dedicated site-wide holiday management component for Site Admin
 */
export function HolidaysManager() {
  const [holidays, setHolidays] = useState<HolidayInfo[]>([]);
  const [isLoadingHolidays, setIsLoadingHolidays] = useState(true);
  const [isSavingHolidays, setIsSavingHolidays] = useState(false);
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [holidayForm, setHolidayForm] = useState<{
    id?: string;
    name: string;
    startDate: string;
    endDate: string;
    type: 'national' | 'school';
  }>({
    name: '',
    startDate: '',
    endDate: '',
    type: 'national',
  });

  // Delete confirmation
  const [holidayToDelete, setHolidayToDelete] = useState<HolidayInfo | null>(null);

  const { toast } = useToast();

  const copySqlScript = () => {
    navigator.clipboard.writeText(SYSTEM_SETTINGS_SQL_SCRIPT);
    setCopiedSql(true);
    toast({
      title: 'تم نسخ كود الـ SQL ✅',
      description: 'الصقه في نافذة SQL Editor في Supabase ثم اضغط Run.',
    });
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const loadHolidays = async () => {
    setIsLoadingHolidays(true);
    try {
      const holidaysRes = await fetchSystemHolidays();
      setHolidays(holidaysRes || []);

      // Check remote table availability
      const { error } = await (supabase.from('system_settings' as any).select('key').limit(1) as any);
      if (
        error &&
        (error.message?.includes('system_settings') ||
          error.code === 'PGRST205' ||
          error.code === '42P01' ||
          error.message?.includes('schema cache'))
      ) {
        setNeedsSqlSetup(true);
      } else {
        setNeedsSqlSetup(false);
      }
    } catch (err) {
      console.warn('Failed to load system holidays:', err);
    } finally {
      setIsLoadingHolidays(false);
    }
  };

  useEffect(() => {
    loadHolidays();
  }, []);

  // Import Official MOE Calendar
  const handleImportOfficialHolidays = async () => {
    setIsSavingHolidays(true);
    try {
      const existingNames = new Set(holidays.map((h) => h.name));
      const newItems = OFFICIAL_SAUDI_MOE_HOLIDAYS.filter((h) => !existingNames.has(h.name));

      if (newItems.length === 0) {
        toast({
          title: 'التقويم محدث بالفعل ✅',
          description: 'جميع إجازات تقويم وزارة التعليم الرسمية مضافة ومحدثة في تقويم النظام.',
        });
        setIsSavingHolidays(false);
        return;
      }

      const merged = [...holidays, ...newItems];
      merged.sort((a, b) => a.startDate.localeCompare(b.startDate));

      const res = await saveSystemHolidaysAsync(merged);
      setHolidays(merged);
      if (res.needsTableSetup) {
        setNeedsSqlSetup(true);
      }
      toast({
        title: 'تم استيراد تقويم وزارة التعليم بنجاح 🇸🇦',
        description: `تمت إضافة (${newItems.length}) إجازة رسمية جديدة واعتمادها لجميع المدارس.`,
      });
    } catch (err: any) {
      toast({
        title: 'خطأ في استيراد الإجازات',
        description: err?.message || 'تعذر استيراد تقويم وزارة التعليم',
        variant: 'destructive',
      });
    } finally {
      setIsSavingHolidays(false);
    }
  };

  // Add new holiday
  const handleOpenAddModal = () => {
    setHolidayForm({
      name: '',
      startDate: '',
      endDate: '',
      type: 'national',
    });
    setIsAddModalOpen(true);
  };

  const handleCreateHoliday = async () => {
    if (!holidayForm.name.trim()) {
      toast({ title: 'تنبيه ⚠️', description: 'يرجى إدخال مسمى الإجازة', variant: 'destructive' });
      return;
    }
    if (!holidayForm.startDate || !holidayForm.endDate) {
      toast({ title: 'تنبيه ⚠️', description: 'يرجى تحديد تاريخ بداية ونهاية الإجازة', variant: 'destructive' });
      return;
    }
    if (holidayForm.startDate > holidayForm.endDate) {
      toast({ title: 'تنبيه ⚠️', description: 'تاريخ بداية الإجازة لا يمكن أن يكون بعد تاريخ نهايتها', variant: 'destructive' });
      return;
    }

    setIsSavingHolidays(true);
    try {
      const newHoliday: HolidayInfo = {
        id: `sys-hol-${Date.now()}`,
        name: holidayForm.name.trim(),
        startDate: holidayForm.startDate,
        endDate: holidayForm.endDate,
        type: holidayForm.type,
      };

      const updated = [...holidays, newHoliday];
      updated.sort((a, b) => a.startDate.localeCompare(b.startDate));

      const res = await saveSystemHolidaysAsync(updated);
      setHolidays(updated);
      setIsAddModalOpen(false);
      if (res.needsTableSetup) {
        setNeedsSqlSetup(true);
      }
      toast({
        title: 'تمت إضافة الإجازة بنجاح ✅',
        description: `تم اعتماد إجازة "${newHoliday.name}" مركزياً لجميع المدارس.`,
      });
    } catch (err: any) {
      toast({
        title: 'خطأ في إضافة الإجازة',
        description: err?.message || 'تعذر حفظ الإجازة في النظام',
        variant: 'destructive',
      });
    } finally {
      setIsSavingHolidays(false);
    }
  };

  // Edit existing holiday
  const handleOpenEditModal = (h: HolidayInfo) => {
    setHolidayForm({
      id: h.id,
      name: h.name,
      startDate: h.startDate,
      endDate: h.endDate,
      type: h.type === 'school' ? 'school' : 'national',
    });
    setIsEditModalOpen(true);
  };

  const handleUpdateHoliday = async () => {
    if (!holidayForm.id) return;
    if (!holidayForm.name.trim()) {
      toast({ title: 'تنبيه ⚠️', description: 'يرجى إدخال مسمى الإجازة', variant: 'destructive' });
      return;
    }
    if (!holidayForm.startDate || !holidayForm.endDate) {
      toast({ title: 'تنبيه ⚠️', description: 'يرجى تحديد تاريخ بداية ونهاية الإجازة', variant: 'destructive' });
      return;
    }
    if (holidayForm.startDate > holidayForm.endDate) {
      toast({ title: 'تنبيه ⚠️', description: 'تاريخ بداية الإجازة لا يمكن أن يكون بعد تاريخ نهايتها', variant: 'destructive' });
      return;
    }

    setIsSavingHolidays(true);
    try {
      const updated = holidays.map((h) =>
        h.id === holidayForm.id
          ? {
              ...h,
              name: holidayForm.name.trim(),
              startDate: holidayForm.startDate,
              endDate: holidayForm.endDate,
              type: holidayForm.type,
            }
          : h
      );
      updated.sort((a, b) => a.startDate.localeCompare(b.startDate));

      const res = await saveSystemHolidaysAsync(updated);
      setHolidays(updated);
      setIsEditModalOpen(false);
      if (res.needsTableSetup) {
        setNeedsSqlSetup(true);
      }
      toast({
        title: 'تم تحديث بيانات الإجازة ✅',
        description: `تم تحديث "${holidayForm.name}" بنجاح في النظام.`,
      });
    } catch (err: any) {
      toast({
        title: 'خطأ في تحديث الإجازة',
        description: err?.message || 'تعذر تحديث بيانات الإجازة',
        variant: 'destructive',
      });
    } finally {
      setIsSavingHolidays(false);
    }
  };

  // Delete holiday
  const handleConfirmDelete = async () => {
    if (!holidayToDelete) return;

    setIsSavingHolidays(true);
    try {
      const updated = holidays.filter((h) => h.id !== holidayToDelete.id);
      const res = await saveSystemHolidaysAsync(updated);
      setHolidays(updated);
      setHolidayToDelete(null);
      if (res.needsTableSetup) {
        setNeedsSqlSetup(true);
      }
      toast({
        title: 'تم حذف الإجازة ✅',
        description: `تمت إزالة "${holidayToDelete.name}" من تقويم النظام بنجاح.`,
      });
    } catch (err: any) {
      toast({
        title: 'خطأ في حذف الإجازة',
        description: err?.message || 'تعذر حذف الإجازة من النظام',
        variant: 'destructive',
      });
    } finally {
      setIsSavingHolidays(false);
    }
  };

  if (isLoadingHolidays) {
    return (
      <Card className="border-border/60">
        <CardContent className="py-12 flex flex-col justify-center items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground">جاري تحميل جدول الإجازات الرسمية...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl">
      {/* SQL Setup Banner (if system_settings table not yet created in remote Supabase) */}
      {needsSqlSetup && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-foreground">
                  تنبيه قاعدة البيانات: ربط الإجازات بسيرفر Supabase السحابي
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  تعديلاتك (الإضافة، التعديل، والحذف) تُحفظ وتعمل بنجاح فوراً على هذا الجهاز. لمزامنة هذه الإجازات تلقائياً مع خادم Supabase لجميع المدارس والأجهزة، يرجى تشغيل كود الـ SQL التالي مرة واحدة فقط:
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button size="sm" onClick={copySqlScript} className="gap-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white">
                {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedSql ? 'تم نسخ كود الـ SQL' : 'نسخ كود الـ SQL'}</span>
              </Button>
              <a
                href={`https://supabase.com/dashboard/project/${import.meta.env.VITE_SUPABASE_PROJECT_ID}/sql/new`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="outline" size="sm" className="gap-1.5 text-xs border-amber-500/40 text-amber-700 hover:bg-amber-500/10">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>فتح SQL Editor في Supabase</span>
                </Button>
              </a>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await loadHolidays();
                  const res = await saveSystemHolidaysAsync(holidays);
                  if (res.persistedRemotely) {
                    setNeedsSqlSetup(false);
                    toast({
                      title: 'تمت المزامنة السحابية بنجاح ☁️✅',
                      description: 'تم التعرف على جدول إعدادات النظام ومزامنة الإجازات مع خادم Supabase.',
                    });
                  } else {
                    toast({
                      title: 'لم يتم العثور على الجدول بعد ⚠️',
                      description: 'تأكد من تشغيل كود الـ SQL في صفحة SQL Editor في Supabase ثم اضغط هنا مجدداً.',
                      variant: 'destructive',
                    });
                  }
                }}
                className="gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>إعادة المزامنة بعد تشغيل الكود</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-border/60 shadow-sm max-w-4xl">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <CalendarDays className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-xl flex items-center gap-2">
                <span>جدول الإجازات الرسمية والعطلات المعتمدة</span>
                <Badge variant="secondary" className="text-xs font-semibold">
                  مشرف النظام
                </Badge>
              </CardTitle>
              <CardDescription>
                إدارة الإجازات المعتمدة لجميع المدارس؛ تُعطل رصد الغياب تلقائياً ولا يستطيع مدير المدرسة تعديلها أو حذفها
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handleImportOfficialHolidays}
              disabled={isSavingHolidays}
              className="gap-1.5 font-bold text-xs h-9 border-primary/30 hover:bg-primary/5 flex-1 sm:flex-initial"
            >
              {isSavingHolidays ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <Sparkles className="h-4 w-4 text-primary" />}
              استيراد تقويم وزارة التعليم 🇸🇦
            </Button>
            <Button
              size="sm"
              onClick={handleOpenAddModal}
              disabled={isSavingHolidays}
              className="gap-1.5 font-bold text-xs h-9 flex-1 sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              إضافة إجازة جديدة
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Banner */}
        <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">اعتماد وإدارة الإجازات على مستوى المنصة 🛡️</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                أي إجازة تُضاف أو تُستورد هنا تظهر لجميع مديري المدارس في وضع القراءة فقط، وتُوقف رصد الغياب لحماية حضور الطلاب.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="text-xs font-bold px-3 py-1 bg-background text-foreground shrink-0 border-border/80">
            {holidays.length} إجازة معتمدة
          </Badge>
        </div>

        {/* Quick Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl border border-border/60 bg-muted/20">
            <p className="text-xs text-muted-foreground">إجمالي الإجازات الرسمية</p>
            <p className="text-xl font-bold text-foreground mt-1">{holidays.length} إجازة</p>
          </div>
          <div className="p-3.5 rounded-xl border border-border/60 bg-muted/20">
            <p className="text-xs text-muted-foreground">عطلة نهاية الأسبوع (الجمعة والسبت)</p>
            <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1.5">معطلة آلياً لكل المدارس</p>
          </div>
          <div className="p-3.5 rounded-xl border border-border/60 bg-muted/20">
            <p className="text-xs text-muted-foreground">الإجازات بين الفصول الدراسية</p>
            <p className="text-sm font-bold text-primary mt-1.5">تُحسب تلقائياً حسب الأترام</p>
          </div>
        </div>

        {/* List of Holidays */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              <span>قائمة الإجازات والعطلات المعتمدة ({holidays.length})</span>
            </h4>
          </div>

          {holidays.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-border/80 text-center space-y-3 bg-muted/10">
              <span className="text-4xl inline-block">🌴</span>
              <h4 className="font-bold text-base text-foreground">لا توجد إجازات رسمية مسجلة حالياً</h4>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                يمكنك استيراد تقويم وزارة التعليم السعودي (1446-1447هـ) بضغطة زر واحدة لتضمين جميع الإجازات الرسمية فوراً.
              </p>
              <Button
                onClick={handleImportOfficialHolidays}
                disabled={isSavingHolidays}
                variant="outline"
                className="gap-2 font-bold text-xs"
              >
                <Sparkles className="h-4 w-4 text-primary" />
                استيراد تقويم وزارة التعليم الآن 🇸🇦
              </Button>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {holidays.map((h) => {
                const duration = getHolidayDurationDays(h.startDate, h.endDate);
                const status = getHolidayStatus(h.startDate, h.endDate);

                return (
                  <div
                    key={h.id}
                    className="p-4 rounded-xl border border-border/70 bg-card hover:border-primary/40 hover:shadow-sm transition-all space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h5 className="font-bold text-sm text-foreground leading-snug line-clamp-2">
                          {h.name}
                        </h5>
                        <Badge variant="outline" className={`text-[10px] shrink-0 font-medium ${status.colorClass}`}>
                          {status.label}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
                        <span className="font-mono dir-ltr text-right">
                          {h.startDate === h.endDate ? h.startDate : `${h.startDate} ⬅️ ${h.endDate}`}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        <span>{duration === 1 ? 'يوم واحد' : duration === 2 ? 'يومان' : `${duration} أيام`}</span>
                      </div>

                      {/* Admin Action Buttons */}
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenEditModal(h)}
                          disabled={isSavingHolidays}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                          title="تعديل الإجازة"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setHolidayToDelete(h)}
                          disabled={isSavingHolidays}
                          className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                          title="حذف الإجازة"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>

      {/* Modal: إضافة إجازة جديدة */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>إضافة إجازة رسمية جديدة للتقويم</DialogTitle>
            <DialogDescription>
              الإجازة المضافة هنا ستُعتمد وتُطبق تلقائياً على كافة المدارس والطلاب في المنصة
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>مسمى الإجازة</Label>
              <Input
                placeholder="مثال: إجازة منتصف الفصل / اليوم الوطني..."
                value={holidayForm.name}
                onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">تاريخ البداية</Label>
                <CustomDatePicker
                  value={holidayForm.startDate}
                  placeholder="اختر البداية..."
                  onChange={(val) => setHolidayForm({ ...holidayForm, startDate: val })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">تاريخ النهاية</Label>
                <CustomDatePicker
                  value={holidayForm.endDate}
                  placeholder="اختر النهاية..."
                  onChange={(val) => setHolidayForm({ ...holidayForm, endDate: val })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>تصنيف الإجازة</Label>
              <Select
                value={holidayForm.type}
                onValueChange={(val: any) => setHolidayForm({ ...holidayForm, type: val })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="national">مناسبة رسمية / وطنية (تقويم وزارة التعليم)</SelectItem>
                  <SelectItem value="school">عطلة عامة معتمدة</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setIsAddModalOpen(false)}>
              إلغاء
            </Button>
            <Button onClick={handleCreateHoliday} disabled={isSavingHolidays} className="font-bold">
              {isSavingHolidays ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
              حفظ واعتماد الإجازة
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: تعديل إجازة موجودة */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>تعديل بيانات الإجازة الرسمية</DialogTitle>
            <DialogDescription>
              تعديل مسمى أو تواريخ الإجازة المعتمدة في تقويم النظام
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>مسمى الإجازة</Label>
              <Input
                placeholder="مسمى الإجازة..."
                value={holidayForm.name}
                onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">تاريخ البداية</Label>
                <CustomDatePicker
                  value={holidayForm.startDate}
                  placeholder="اختر البداية..."
                  onChange={(val) => setHolidayForm({ ...holidayForm, startDate: val })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">تاريخ النهاية</Label>
                <CustomDatePicker
                  value={holidayForm.endDate}
                  placeholder="اختر النهاية..."
                  onChange={(val) => setHolidayForm({ ...holidayForm, endDate: val })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>تصنيف الإجازة</Label>
              <Select
                value={holidayForm.type}
                onValueChange={(val: any) => setHolidayForm({ ...holidayForm, type: val })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="national">مناسبة رسمية / وطنية (تقويم وزارة التعليم)</SelectItem>
                  <SelectItem value="school">عطلة عامة معتمدة</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setIsEditModalOpen(false)}>
              إلغاء
            </Button>
            <Button onClick={handleUpdateHoliday} disabled={isSavingHolidays} className="font-bold">
              {isSavingHolidays ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
              حفظ التعديلات
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: تأكيد حذف إجازة */}
      <AlertDialog open={!!holidayToDelete} onOpenChange={(open) => !open && setHolidayToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف الإجازة من تقويم النظام</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من رغبتك في حذف إجازة "{holidayToDelete?.name}"؟ سيتم إلغاء استثنائها من كافة المدارس المسجلة فوراً.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              حذف الإجازة
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </Card>
    </div>
  );
}

/**
 * TermsManager: Controls academic terms count (2 or 3 terms)
 */
export function TermsManager() {
  const [config, setConfig] = useState<SystemTermsConfig>(DEFAULT_SYSTEM_TERMS_CONFIG);
  const [isLoadingTerms, setIsLoadingTerms] = useState(true);
  const [isSavingTerms, setIsSavingTerms] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let mounted = true;
    fetchSystemTermsConfig().then((termsRes) => {
      if (mounted) {
        setConfig(termsRes);
        setIsLoadingTerms(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleTermsCountChange = (count: number) => {
    const updatedTerms = getTermsForCount(count);
    setConfig((prev) => ({
      ...prev,
      termsCount: count,
      terms: updatedTerms,
    }));
  };

  const handleSaveTerms = async () => {
    setIsSavingTerms(true);
    try {
      const res = await saveSystemTermsConfigAsync(config);
      toast({
        title: 'تم حفظ عدد الأترام بنجاح ✅',
        description: res.needsTableSetup
          ? `تم اعتماد (${config.termsCount === 3 ? '3 أترام' : 'ترمين'}) محلياً. يلزم تشغيل كود الـ SQL لمزامنتها سحابياً لجميع المدارس.`
          : `تم اعتماد (${config.termsCount === 3 ? '3 أترام' : 'ترمين'}) لهذا العام الدراسي. يتولى كل مدير مدرسة تحديد مواعيدها حسب تقويمه.`,
      });
    } catch (err: any) {
      toast({
        title: 'خطأ في الحفظ',
        description: err?.message || 'تعذر حفظ إعدادات الأترام',
        variant: 'destructive',
      });
    } finally {
      setIsSavingTerms(false);
    }
  };

  if (isLoadingTerms) {
    return (
      <Card className="border-border/60">
        <CardContent className="py-12 flex flex-col justify-center items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground">جاري تحميل إعدادات الأترام...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Card className="border-border/60 shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-xl">تحديد عدد الأترام للعام الدراسي</CardTitle>
                <CardDescription>
                  حدد عدد الفصول المعتمدة في هذا العام، ويتولى مدير كل مدرسة ضبط مواعيدها وتواريخها بشكل مستقل
                </CardDescription>
              </div>
            </div>
            <Badge variant="outline" className="text-sm font-semibold px-3 py-1 bg-primary/5 text-primary border-primary/20">
              {config.termsCount === 3 ? '3 أترام' : 'ترمين'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="space-y-3">
            <p className="text-sm font-bold text-foreground">
              اختر عدد الأترام المعتمد لهذه السنة:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* 2 Terms */}
              <div
                onClick={() => handleTermsCountChange(2)}
                className={`flex items-start gap-4 p-5 rounded-xl border-2 cursor-pointer transition-all ${
                  config.termsCount === 2
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-border/70 hover:border-muted-foreground/30 hover:bg-muted/30'
                }`}
              >
                <div className="mt-0.5">
                  <div
                    className={`h-5 w-5 rounded-full border flex items-center justify-center ${
                      config.termsCount === 2 ? 'border-primary bg-primary text-white' : 'border-muted-foreground/40'
                    }`}
                  >
                    {config.termsCount === 2 && <Check className="h-3.5 w-3.5" />}
                  </div>
                </div>
                <div>
                  <p className="font-bold text-base text-foreground">نظام الفصلين (ترمين)</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    فصل دراسي أول + فصل دراسي ثاني
                  </p>
                </div>
              </div>

              {/* 3 Terms */}
              <div
                onClick={() => handleTermsCountChange(3)}
                className={`flex items-start gap-4 p-5 rounded-xl border-2 cursor-pointer transition-all ${
                  config.termsCount === 3
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-border/70 hover:border-muted-foreground/30 hover:bg-muted/30'
                }`}
              >
                <div className="mt-0.5">
                  <div
                    className={`h-5 w-5 rounded-full border flex items-center justify-center ${
                      config.termsCount === 3 ? 'border-primary bg-primary text-white' : 'border-muted-foreground/40'
                    }`}
                  >
                    {config.termsCount === 3 && <Check className="h-3.5 w-3.5" />}
                  </div>
                </div>
                <div>
                  <p className="font-bold text-base text-foreground">نظام الثلاثة فصول (3 أترام)</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    فصل دراسي أول + فصل دراسي ثاني + فصل دراسي ثالث
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-muted/40 border border-border/50 text-xs text-muted-foreground space-y-1">
            <p className="font-semibold text-foreground flex items-center gap-1.5">
              <Info className="h-4 w-4 text-primary" />
              <span>ملاحظة تنظيمية:</span>
            </p>
            <p>
              تحديد عدد الأترام هنا يطبق النظام فوراً على كل المنصة، وتواريخ بداية ونهاية كل ترم يحددها مدير المدرسة داخل لوحة تحكم مدرسته بما يناسب تقويمهم.
            </p>
          </div>

          <div className="flex justify-end pt-2 border-t border-border/60">
            <Button onClick={handleSaveTerms} disabled={isSavingTerms} className="gap-2 px-6">
              {isSavingTerms ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              حفظ عدد الأترام
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
