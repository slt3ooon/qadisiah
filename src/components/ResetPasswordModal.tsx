import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { KeyRound, Eye, EyeOff, Loader2, Copy, Check, Sparkles, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { hashPassword } from '@/lib/passwordUtils';

interface ResetPasswordModalProps {
  open: boolean;
  onClose: () => void;
  target: {
    type: 'teacher' | 'student';
    id: string;
    name: string;
  } | null;
  onSuccess?: () => void;
}

export function ResetPasswordModal({ open, onClose, target, onSuccess }: ResetPasswordModalProps) {
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{ password?: string; message: string } | null>(null);
  const { toast } = useToast();

  if (!target) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: 'تم النسخ 📋', description: 'تم نسخ كلمة المرور إلى الحافظة' });
  };

  const handleGenerateRandom = () => {
    const chars = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
    let res = '';
    for (let i = 0; i < 8; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(res);
    setShowPassword(true);
  };

  const handleClearPassword = async () => {
    if (!target || target.type !== 'student') return;
    setIsClearing(true);
    let success = false;
    let errorMessage = '';

    try {
      // 1. Try RPC function
      try {
        const { data: rpcData, error: rpcError } = await (supabase.rpc as any)('principal_clear_student_password', {
          p_student_id: target.id,
        });
        if (!rpcError && (rpcData as any)?.success) {
          success = true;
        } else if ((rpcData as any)?.error) {
          errorMessage = (rpcData as any).error;
        }
      } catch (err: any) {
        errorMessage = err?.message || '';
      }

      // 2. Direct delete fallback
      if (!success) {
        const { error: delError } = await supabase
          .from('student_credentials' as any)
          .delete()
          .eq('student_id', target.id);
        if (!delError) {
          success = true;
        }
      }

      if (!success) {
        throw new Error(errorMessage || 'تعذر إزالة كلمة المرور');
      }

      setSuccessInfo({
        message: `تم حذف كلمة المرور بنجاح للطالب "${target.name}". يمكن للطالب الآن تسجيل الدخول مباشرة برقم الهوية دون كلمة مرور!`,
      });
      onSuccess?.();
    } catch (err: any) {
      toast({
        title: 'خطأ',
        description: err.message || 'تعذر إزالة كلمة المرور',
        variant: 'destructive',
      });
    } finally {
      setIsClearing(false);
    }
  };

  const handleReset = async () => {
    if (!newPassword || newPassword.length < 6) {
      toast({ title: 'خطأ', description: 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل', variant: 'destructive' });
      return;
    }

    setIsLoading(true);
    let success = false;
    let errorMessage = '';

    try {
      if (target.type === 'student') {
        const hash = await hashPassword(newPassword);

        // 1. Try dedicated principal RPC Function first
        try {
          const { data: rpcData, error: rpcError } = await (supabase.rpc as any)('principal_reset_student_password', {
            p_student_id: target.id,
            p_new_password: newPassword,
            p_password_hash: hash,
          });

          if (!rpcError && (rpcData as any)?.success) {
            success = true;
          } else if ((rpcData as any)?.error) {
            errorMessage = (rpcData as any).error;
          }
        } catch (err: any) {
          errorMessage = err?.message || '';
        }

        // 2. Try legacy reset_student_password RPC
        if (!success) {
          try {
            const { data: legacyRpc, error: legacyErr } = await (supabase.rpc as any)('reset_student_password', {
              p_student_id: target.id,
              p_password_hash: hash,
              p_new_password: newPassword,
            });
            if (!legacyErr && (legacyRpc as any)?.success) {
              success = true;
            }
          } catch {
            /* ignore */
          }
        }

        // 3. Direct table upsert fallback
        if (!success) {
          const { error: directError } = await supabase.from('student_credentials' as any).upsert({
            student_id: target.id,
            password_hash: hash,
            updated_at: new Date().toISOString(),
          });

          if (!directError) {
            success = true;
          } else if (directError.message) {
            errorMessage = directError.message;
          }
        }

        // 4. Edge function fallback
        if (!success) {
          try {
            const { data: fnData, error: fnError } = await supabase.functions.invoke('reset-user-password', {
              body: { target_type: 'student', target_id: target.id, new_password: newPassword },
            });
            if (!fnError && !fnData?.error && (fnData?.success || fnData?.data)) {
              success = true;
            }
          } catch {
            /* ignore */
          }
        }
      } else {
        // Teacher reset
        // 1. Try Postgres RPC Function
        try {
          const { data: rpcData, error: rpcError } = await supabase.rpc('reset_teacher_password' as any, {
            p_teacher_id: target.id,
            p_new_password: newPassword,
          });

          if (!rpcError && (rpcData as any)?.success) {
            success = true;
          } else if ((rpcData as any)?.error) {
            errorMessage = (rpcData as any).error;
          }
        } catch {
          /* ignore rpc error */
        }

        // 2. Edge function fallback
        if (!success) {
          try {
            const { data: fnData, error: fnError } = await supabase.functions.invoke('reset-user-password', {
              body: { target_type: 'teacher', target_id: target.id, new_password: newPassword },
            });
            if (!fnError && !fnData?.error && (fnData?.success || fnData?.data)) {
              success = true;
            } else if (fnData?.error) {
              errorMessage = fnData.error;
            }
          } catch {
            /* ignore edge function error */
          }
        }
      }

      if (!success) {
        let msg = errorMessage || 'تعذر تغيير كلمة المرور، يرجى التأكد من صلاحيات الحساب';
        if (msg.includes('row-level security policy') || msg.includes('violates row-level security')) {
          msg = 'تتطلب قاعدة البيانات تشغيل أمر التحديث بصلاحية المشرف أو إعادة المحاولة.';
        }
        throw new Error(msg);
      }

      setSuccessInfo({
        password: newPassword,
        message: `تم حفظ كلمة المرور بنجاح لـ "${target.name}". يمكنك استخدام هذه الكلمة لتسجيل الدخول كطالب فوراً.`,
      });
      onSuccess?.();
    } catch (err: any) {
      toast({ title: 'خطأ في تغيير كلمة المرور', description: err.message || 'تعذر تغيير كلمة المرور', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setNewPassword('');
    setSuccessInfo(null);
    setShowPassword(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-lg font-bold">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
              <KeyRound className="h-5 w-5" />
            </div>
            <span>{target.type === 'teacher' ? 'تغيير كلمة مرور المعلم' : 'تعيين / تغيير كلمة مرور الطالب'}</span>
          </DialogTitle>
        </DialogHeader>

        {successInfo ? (
          <div className="space-y-4 py-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                <Check className="h-5 w-5 shrink-0" />
                <span>تم تحديث الحساب بنجاح!</span>
              </div>
              <p className="text-xs text-foreground leading-relaxed">
                {successInfo.message}
              </p>
              {successInfo.password && (
                <div className="pt-2">
                  <Label className="text-[11px] text-muted-foreground font-semibold">كلمة المرور الحالية المعتمدة:</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 font-mono font-bold text-base px-3 py-2 rounded-lg bg-background border border-border text-center tracking-wider select-all">
                      {successInfo.password}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 h-10 px-3 rounded-lg"
                      onClick={() => handleCopy(successInfo.password!)}
                    >
                      {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button onClick={handleClose} className="w-full rounded-xl font-bold">
                إغلاق والعودة
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-3">
            <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-sm">
              <p className="text-muted-foreground text-xs">اسم الحساب:</p>
              <p className="font-bold text-foreground text-base mt-0.5">{target.name}</p>
              {target.type === 'student' && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                  💡 يمكنك تعيين كلمة مرور جديدة للطالب ليتمكن من تسجيل الدخول بها فوراً، أو إزالة كلمة المرور للسماح له بالدخول برقم الهوية مباشرة.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="reset-new-pass" className="font-semibold text-sm">كلمة المرور الجديدة</Label>
                {target.type === 'student' && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2 text-primary gap-1"
                      onClick={() => { setNewPassword('123456'); setShowPassword(true); }}
                    >
                      تعيين 123456
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2 text-muted-foreground gap-1"
                      onClick={handleGenerateRandom}
                    >
                      <Sparkles className="h-3 w-3" />
                      توليد كلمة
                    </Button>
                  </div>
                )}
              </div>

              <div className="relative">
                <Input
                  id="reset-new-pass"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="أدخل كلمة المرور الجديدة (6 خانات على الأقل)..."
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pl-10 font-mono rounded-xl border-border/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {target.type === 'student' && (
              <div className="pt-2 border-t border-border/40">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isClearing || isLoading}
                  onClick={handleClearPassword}
                  className="w-full text-xs text-destructive hover:bg-destructive/10 border-destructive/30 gap-1.5 rounded-xl h-9"
                >
                  {isClearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  إزالة كلمة المرور (السماح بالدخول برقم الهوية مباشرة)
                </Button>
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button variant="ghost" className="rounded-xl" onClick={handleClose}>
                إلغاء
              </Button>
              <Button onClick={handleReset} disabled={isLoading || isClearing || !newPassword.trim()} className="rounded-xl gap-2 font-semibold">
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                حفظ كلمة المرور
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
