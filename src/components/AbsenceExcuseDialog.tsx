import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { FileText, Upload, Calendar, CheckCircle2 } from 'lucide-react';
import StatusMark from '@/components/ui/StatusMark';
import { submitAbsenceExcuse } from '@/lib/absenceExcuses';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

interface AbsenceExcuseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: {
    id: string;
    full_name: string;
    national_id?: string;
    grade?: string;
    class?: string;
    school_id: string;
  };
  absenceDate: string;
  attendanceId?: string;
  onSuccess: () => void;
}

const PRESET_REASONS = ['وعكة صحية', 'موعد طبي', 'ظرف عائلي', 'مرافقة مريض'];

export function AbsenceExcuseDialog({
  open,
  onOpenChange,
  student,
  absenceDate,
  attendanceId,
  onSuccess,
}: AbsenceExcuseDialogProps) {
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast({
        title: 'يرجى كتابة سبب الغياب',
        description: 'اكتب سبباً واضحاً لتقديمه لإدارة المدرسة للمراجعة والاعتماد.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    const bucket = supabase.storage.from('absence-documents');
    let attachmentPath: string | undefined;
    if (file) {
      const extensions: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/webp': 'webp' };
      if (!extensions[file.type] || file.size === 0 || file.size > 10 * 1024 * 1024) {
        toast({ title: 'اختر صورة أو ملف PDF بحجم لا يتجاوز 10 ميغابايت.', variant: 'destructive' });
        setIsSubmitting(false);
        return;
      }
      attachmentPath = [student.school_id, student.id, crypto.randomUUID() + '.' + extensions[file.type]].join('/');
      try {
        const { error } = await bucket.upload(attachmentPath, file);
        if (error) throw error;
      } catch {
        toast({ title: 'تعذّر رفع المرفق. لم يُرسل الطلب.', variant: 'destructive' });
        setIsSubmitting(false);
        return;
      }
    }

    const res = await submitAbsenceExcuse({
      schoolId: student.school_id, absenceDate, attendanceId, reason, attachmentPath,
    });
    if (!res.success && attachmentPath) {
      await bucket.remove([attachmentPath]).catch(() => undefined);
    }
    setIsSubmitting(false);

    if (res.success) {
      toast({
        title: 'تم رفع عذر الغياب بنجاح 📋',
        description: 'العذر الآن (قيد المراجعة) لدى إدارة المدرسة لاعتماده كغياب معذور.',
      });
      setReason('');
      setFile(null);
      onOpenChange(false);
      onSuccess();
    } else {
      toast({
        title: 'تعذر رفع العذر',
        description: res.error || 'حدث خطأ أثناء إرسال العذر، يرجى المحاولة مرة أخرى.',
        variant: 'destructive',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={next => {
      if (isSubmitting) return;
      if (!next) { setReason(''); setFile(null); }
      onOpenChange(next);
    }}>
      <DialogContent dir="rtl" className="max-h-[92dvh] w-[calc(100%-1.25rem)] max-w-md grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto rounded-3xl p-4 sm:p-6 [&>button]:left-3 [&>button]:right-auto [&>button]:top-3 [&>button]:p-2">
        <DialogHeader className="text-right">
          <div className="flex items-center gap-2 pe-7">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileText className="h-5 w-5" />
            </div>
            <DialogTitle className="text-lg font-bold text-foreground">
              تقديم عذر غياب
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
            تراجع إدارة المدرسة العذر وتبلغك بالقرار في التنبيهات.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Target date banner */}
          <div className="flex items-center justify-between rounded-xl bg-muted/50 p-3 border border-border/50 text-xs">
            <span className="text-muted-foreground">يوم الغياب</span>
            <Badge variant="outline" className="font-mono text-xs font-bold gap-1 bg-background text-foreground" dir="ltr">
              <Calendar className="h-3 w-3 text-primary" />
              {absenceDate}
            </Badge>
          </div>

          {/* Quick presets */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">أسباب شائعة</Label>
            <div className="grid grid-cols-2 gap-2">
              {PRESET_REASONS.map((preset) => (
                <button
                  type="button"
                  key={preset}
                  onClick={() => setReason(preset)}
                  aria-pressed={reason === preset}
                  className="min-h-10 rounded-xl border bg-card px-1 text-sm font-semibold hover:bg-primary/10 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Detailed Reason Textarea */}
          <div className="space-y-1.5">
            <Label htmlFor="excuse-reason" className="text-xs font-semibold">
              سبب الغياب <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="excuse-reason"
              placeholder="اكتب السبب أو اختر من القائمة أعلاه"
              value={reason}
              maxLength={2000}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-20 text-base sm:text-sm rounded-xl resize-none"
              required
            />
          </div>

          {/* Medical report attachment */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">
              مستند اختياري حتى ١٠ ميغابايت
            </Label>
            <div className="flex items-center gap-2">
              <label className="min-w-0 flex-1 cursor-pointer focus-within:ring-2 focus-within:ring-primary flex items-center justify-center gap-2 border border-dashed border-border/80 hover:border-primary/50 bg-muted/20 hover:bg-muted/40 p-3 rounded-xl transition-all text-xs text-muted-foreground">
                <Upload className="h-4 w-4 text-primary" />
                <span className="truncate max-w-[200px]">
                  {file ? file.name : 'إرفاق صورة أو PDF'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files?.[0]) setFile(e.target.files[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              {file && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setFile(null)}
                  className="h-9 text-xs text-destructive hover:bg-destructive/10 rounded-xl"
                >
                  إلغاء الملف
                </Button>
              )}
            </div>
          </div>

          <DialogFooter className="grid grid-cols-[auto_1fr] gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="min-h-11 px-3 text-sm rounded-xl"
            >
              إلغاء
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="min-h-11 px-3 text-sm font-bold rounded-xl gap-2 bg-primary hover:bg-primary/90"
            >
              {isSubmitting ? (
                <StatusMark status="running" label="جارٍ الإرسال…" />
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  إرسال العذر للإدارة
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
