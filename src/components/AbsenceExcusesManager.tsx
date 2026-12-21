import React, { useState, useEffect, useCallback } from 'react';
import {
  FileCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  ExternalLink,
  Calendar,
  User,
  GraduationCap,
  Filter,
  RefreshCw,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { signStoragePath } from '@/lib/storage';
import {
  fetchSchoolAbsenceExcuses,
  reviewAbsenceExcuse,
  type AbsenceExcuse,
  type ExcuseStatus,
} from '@/lib/absenceExcuses';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface AbsenceExcusesManagerProps {
  schoolId: string;
  reviewerId?: string;
  reviewerName?: string;
  onExcuseProcessed?: () => void;
}

export function AbsenceExcusesManager({
  schoolId,
  onExcuseProcessed,
}: AbsenceExcusesManagerProps) {
  const [excuses, setExcuses] = useState<AbsenceExcuse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ExcuseStatus>('pending');
  const [selectedExcuse, setSelectedExcuse] = useState<AbsenceExcuse | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const { toast } = useToast();

  const loadExcuses = useCallback(async () => {
    setLoading(true);
    try {
      setExcuses(await fetchSchoolAbsenceExcuses(schoolId));
    } catch {
      setExcuses([]);
      toast({ title: 'تعذّر تحميل أعذار الغياب', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [schoolId, toast]);

  useEffect(() => {
    if (schoolId) void loadExcuses();
  }, [schoolId, loadExcuses]);

  const handleApprove = async (excuse: AbsenceExcuse) => {
    setProcessingId(excuse.id);
    const res = await reviewAbsenceExcuse({
      schoolId,
      excuseId: excuse.id,
      status: 'approved',
    });
    setProcessingId(null);

    if (res.success) {
      toast({
        title: 'تم اعتماد العذر بنجاح ✅',
        description: `تغيّرت حالة غياب الطالب ${excuse.student_name} لتاريخ ${excuse.absence_date} إلى «بعذر».`,
      });
      await loadExcuses();
      onExcuseProcessed?.();
    } else {
      toast({
        title: 'خطأ',
        description: res.error || 'تعذر اعتماد العذر',
        variant: 'destructive',
      });
    }
  };

  const handleRejectConfirm = async () => {
    if (!selectedExcuse) return;
    setProcessingId(selectedExcuse.id);
    const res = await reviewAbsenceExcuse({
      schoolId,
      excuseId: selectedExcuse.id,
      status: 'rejected',
      reviewNotes: rejectReason.trim(),
    });
    setProcessingId(null);
    setRejectDialogOpen(false);
    setSelectedExcuse(null);
    setRejectReason('');

    if (res.success) {
      toast({
        title: 'تم رفض العذر',
        description: `تم تسجيل رفض العذر وإشعار الطالب.`,
      });
      await loadExcuses();
      onExcuseProcessed?.();
    } else {
      toast({
        title: 'خطأ',
        description: res.error || 'تعذر رفض العذر',
        variant: 'destructive',
      });
    }
  };

  async function openAttachment(path: string) {
    try {
      const url = await signStoragePath('absence-documents', path);
      if (!url) throw new Error();
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    } catch {
      toast({ title: 'تعذّر فتح المرفق. أعد المحاولة.', variant: 'destructive' });
    }
  }

  const filteredExcuses = excuses.filter((e) => {
    const matchesStatus = statusFilter === 'all' || e.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      e.student_name?.toLowerCase().includes(q) ||
      e.student_national_id?.includes(q) ||
      e.absence_date?.includes(q) ||
      e.reason?.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const pendingCount = excuses.filter((e) => e.status === 'pending').length;

  return (
    <div className="min-w-0 space-y-4">
      {/* Header card with summary & filters */}
      <Card className="rounded-2xl border border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="p-4 sm:p-6 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg sm:text-xl font-bold">
                  مراجعة أعذار الغياب
                </CardTitle>
                {pendingCount > 0 && (
                  <Badge variant="destructive" className="q-pop px-2 text-xs font-bold">
                    {pendingCount} بانتظار المراجعة
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs sm:text-sm mt-0.5">
                راجع عذر الطالب والمرفق إن وُجد. يتحوّل الغياب إلى «بعذر» عند الاعتماد.
              </CardDescription>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={loadExcuses}
              disabled={loading}
              className="gap-1.5 rounded-xl text-xs h-9 self-end sm:self-auto border-border/60 hover:bg-muted/80"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              <span>تحديث السجل</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 pt-0 space-y-3">
          {/* Controls: search + filter tabs */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="بحث في الأعذار" placeholder="اسم الطالب أو السجل أو التاريخ"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pr-9 text-xs sm:text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button
                aria-pressed={statusFilter === 'pending'}
                variant={statusFilter === 'pending' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('pending')}
                className="rounded-xl text-xs min-h-10 gap-1 px-1 sm:px-3"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>قيد المراجعة</span>
                {pendingCount > 0 && (
                  <span className="bg-destructive text-destructive-foreground px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                    {pendingCount}
                  </span>
                )}
              </Button>
              <Button
                aria-pressed={statusFilter === 'approved'}
                variant={statusFilter === 'approved' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('approved')}
                className="rounded-xl text-xs min-h-10 gap-1 px-1 sm:px-3"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>المعتمدة</span>
              </Button>
              <Button
                aria-pressed={statusFilter === 'rejected'}
                variant={statusFilter === 'rejected' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('rejected')}
                className="rounded-xl text-xs min-h-10 gap-1 px-1 sm:px-3"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>المرفوضة</span>
              </Button>
              <Button
                aria-pressed={statusFilter === 'all'}
                variant={statusFilter === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('all')}
                className="rounded-xl text-xs min-h-10 px-1 sm:px-3"
              >
                الكل ({excuses.length})
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Excuses List */}
      {loading ? (
        <div className="py-12 text-center space-y-2">
          <RefreshCw className="h-6 w-6 text-primary animate-spin mx-auto" />
          <p className="text-xs text-muted-foreground">جاري تحميل سجل الأعذار...</p>
        </div>
      ) : filteredExcuses.length === 0 ? (
        <Card className="p-8 text-center rounded-2xl border-dashed border-border/70">
          <FileText className="h-10 w-10 text-muted-foreground/50 mx-auto mb-2" />
          <p className="text-sm font-semibold text-foreground">لا توجد طلبات أعذار مطابقة</p>
          <p className="text-xs text-muted-foreground mt-1">
            {statusFilter === 'pending'
              ? 'رائع! لا توجد أعذار غياب معلقة بانتظار المراجعة حالياً.'
              : 'لم يتم العثور على أي أعذار في هذا القسم.'}
          </p>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filteredExcuses.map((excuse) => (
            <Card
              key={excuse.id}
              className={cn(
                'rounded-2xl border transition-all duration-200 overflow-hidden shadow-xs hover:border-primary/40',
                excuse.status === 'pending'
                  ? 'border-amber-500/40 bg-amber-500/5'
                  : excuse.status === 'approved'
                  ? 'border-emerald-500/30 bg-card'
                  : 'border-destructive/30 bg-card'
              )}
            >
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 space-y-2 flex-1 [overflow-wrap:anywhere]">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-bold text-foreground text-sm sm:text-base">
                      {excuse.student_name}
                    </span>
                    {excuse.grade && (
                      <Badge variant="outline" className="text-xs font-semibold">
                        {excuse.grade} {excuse.class_name ? `- ${excuse.class_name}` : ''}
                      </Badge>
                    )}
                    {excuse.status === 'pending' && (
                      <Badge variant="outline" className="bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30 text-xs font-bold gap-1">
                        <Clock className="h-3 w-3" />
                        قيد المراجعة
                      </Badge>
                    )}
                    {excuse.status === 'approved' && (
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30 text-xs font-bold gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        معتمد (غياب معذور)
                      </Badge>
                    )}
                    {excuse.status === 'rejected' && (
                      <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30 text-xs font-bold gap-1">
                        <XCircle className="h-3 w-3" />
                        مرفوض
                      </Badge>
                    )}
                  </div>

                  {/* Excuse details & reason */}
                  <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                    <span className="flex items-center gap-1 font-mono" dir="ltr">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      يوم الغياب: {excuse.absence_date}
                    </span>
                    <span>·</span>
                    <span>
                      رُفع في: {new Date(excuse.created_at).toLocaleDateString('ar-SA')}
                    </span>
                    {excuse.reviewer_name && (
                      <>
                        <span>·</span>
                        <span>بواسطة: {excuse.reviewer_name}</span>
                      </>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-foreground bg-background/60 p-3 rounded-xl border border-border/50 leading-relaxed">
                    <span className="font-semibold text-muted-foreground ml-1">سبب الغياب:</span>
                    {excuse.reason}
                  </p>

                  {excuse.review_notes && excuse.status === 'rejected' && (
                    <p className="text-xs text-destructive bg-destructive/10 p-2.5 rounded-xl border border-destructive/20 font-medium">
                      سبب الرفض: {excuse.review_notes}
                    </p>
                  )}

                  {excuse.attachment_path && (
                    <Button variant="outline" size="sm" onClick={() => void openAttachment(excuse.attachment_path!)}>
                      <ExternalLink aria-hidden="true" className="size-4" />
                      معاينة المستند المرفق
                    </Button>
                  )}
                </div>

                {/* Action buttons for pending excuses */}
                {excuse.status === 'pending' && (
                  <div className="flex flex-wrap sm:flex-col gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/40 justify-end">
                    <Button
                      size="sm"
                      onClick={() => handleApprove(excuse)}
                      disabled={processingId === excuse.id}
                      className="gap-1.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs flex-1 sm:flex-none min-h-11 px-2"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>اعتماد وتبرير الغياب</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRejectReason('');
                        setSelectedExcuse(excuse);
                        setRejectDialogOpen(true);
                      }}
                      disabled={processingId === excuse.id}
                      className="gap-1.5 rounded-xl text-xs font-semibold border-destructive/40 text-destructive hover:bg-destructive/10 flex-1 sm:flex-none min-h-11 px-2"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>رفض العذر</span>
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reject Reason Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="max-w-md p-5 rounded-2xl">
          <DialogHeader className="text-right">
            <DialogTitle className="text-base font-bold text-destructive">
              رفض عذر الغياب
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              يظهر سبب الرفض للطالب في سجل الحضور.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <Label htmlFor="reject-reason" className="text-xs font-semibold">
              سبب الرفض (اختياري)
            </Label>
            <Textarea
              id="reject-reason"
              maxLength={1000}
              placeholder="مثال: التقرير الطبي غير واضح أو لا يغطي تاريخ الغياب المحدد..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="text-xs sm:text-sm rounded-xl min-h-[80px]"
            />
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRejectDialogOpen(false)}
              className="text-xs rounded-xl"
            >
              تراجع
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={processingId !== null}
              onClick={handleRejectConfirm}
              className="text-xs font-bold rounded-xl gap-1.5"
            >
              تأكيد الرفض ❌
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
