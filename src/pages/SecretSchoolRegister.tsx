import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { School, Lock, Eye, EyeOff, Building, KeyRound, Loader2, CheckCircle, XCircle, AlertCircle, User } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Header } from '@/components/Header';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { schoolLevelOptions, type SchoolLevel } from '@/lib/schoolConfig';
import { TurnstileCaptcha } from '@/components/TurnstileCaptcha';

const SECRET_PATH = 'schoohlaslogin1287r6gThwwyEFuKu';

function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  if (score <= 1) return { score: 20, label: 'ضعيفة جداً', color: 'bg-destructive' };
  if (score === 2) return { score: 40, label: 'ضعيفة', color: 'bg-destructive' };
  if (score === 3) return { score: 60, label: 'متوسطة', color: 'bg-warning' };
  if (score === 4) return { score: 80, label: 'قوية', color: 'bg-success' };
  return { score: 100, label: 'قوية جداً', color: 'bg-success' };
}

export default function SecretSchoolRegister() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pagePassword, setPagePassword] = useState('');
  const [isPasswordLoading, setIsPasswordLoading] = useState(false);

  const [step, setStep] = useState<'auth' | 'details'>('auth');

  // Auth step fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Details step fields
  const [schoolName, setSchoolName] = useState('');
  const [schoolLevel, setSchoolLevel] = useState<SchoolLevel | ''>('');
  const [isLoading, setIsLoading] = useState(false);

  const [gateProof, setGateProof] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaVersion, setCaptchaVersion] = useState(0);

  const navigate = useNavigate();
  const { toast } = useToast();
  const passwordStrength = getPasswordStrength(password);

  const handleUsernameAuth = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username.trim()) {
      toast({ title: 'خطأ', description: 'يرجى إدخال اسم المستخدم', variant: 'destructive' });
      return;
    }
    if (password.length < 12) {
      toast({ title: 'خطأ', description: 'كلمة المرور يجب أن تكون 12 حرفاً على الأقل', variant: 'destructive' });
      return;
    }
    if (passwordStrength.score < 60) {
      toast({ title: 'خطأ', description: 'كلمة المرور ضعيفة. أضف أحرف كبيرة وصغيرة وأرقام ورموز', variant: 'destructive' });
      return;
    }
    if (password !== confirmPassword) {
      toast({ title: 'خطأ', description: 'كلمتا المرور غير متطابقتين', variant: 'destructive' });
      return;
    }
    setStep('details');
  };

  const handleRegisterSchool = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!schoolName.trim()) {
      toast({ title: 'خطأ', description: 'يرجى إدخال اسم المدرسة', variant: 'destructive' });
      return;
    }
    if (!schoolLevel) {
      toast({ title: 'خطأ', description: 'يرجى اختيار المرحلة الدراسية', variant: 'destructive' });
      return;
    }
    if (!gateProof) {
      toast({ title: 'انتهت صلاحية التحقق', description: 'أعد التحقق من كلمة مرور الصفحة.', variant: 'destructive' });
      setIsAuthenticated(false);
      setStep('auth');
      return;
    }
    if (!captchaToken) {
      toast({ title: 'تنبيه الأمان', description: 'أكمل اختبار التحقق قبل التسجيل.', variant: 'destructive' });
      return;
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('register-school', {
        body: {
          username,
          password,
          school_name: schoolName,
          school_level: schoolLevel,
          gate_proof: gateProof,
          captcha_token: captchaToken,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      if (data?.session) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }

      toast({
        title: 'تم التسجيل بنجاح! 🎉',
        description: `رمز مدرستك: ${data.school.code} - احفظه للمعلمين`,
      });

      navigate('/principal-dashboard');
    } catch (error: any) {
      toast({ title: 'خطأ في التسجيل', description: error.message || 'حدث خطأ أثناء التسجيل', variant: 'destructive' });
      setCaptchaToken('');
      setCaptchaVersion((version) => version + 1);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPasswordLoading(true);

    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/verify-page-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ page_type: 'school', password: pagePassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok && res.status !== 401 && res.status !== 429) throw new Error('failed');
      if (res.status === 429) {
        toast({ title: 'محاولات كثيرة', description: data?.error || 'حاول لاحقاً', variant: 'destructive' });
        return;
      }

      if (data?.verified && data?.gate_proof) {
        setGateProof(data.gate_proof);
        setIsAuthenticated(true);
        toast({ title: 'تم التحقق ✅', description: 'مرحباً بك في صفحة تسجيل المدارس' });
      } else {
        toast({ title: 'كلمة المرور غير صحيحة', description: 'يرجى إدخال كلمة المرور الصحيحة', variant: 'destructive' });
      }
    } catch (err) { console.error('verify error', err);
      toast({ title: 'خطأ', description: 'حدث خطأ أثناء التحقق', variant: 'destructive' });
    } finally {
      setIsPasswordLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-8">
          <div className="mx-auto max-w-md">
            <Card variant="glass" className="animate-fade-in">
              <CardHeader className="text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
                  <Lock className="h-8 w-8 text-destructive" />
                </div>
                <CardTitle className="text-2xl">صفحة محمية</CardTitle>
                <CardDescription>أدخل كلمة المرور للوصول لصفحة تسجيل المدارس</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="pagePass">كلمة المرور</Label>
                    <Input id="pagePass" type="password" placeholder="أدخل كلمة المرور" value={pagePassword} onChange={(e) => setPagePassword(e.target.value)} dir="ltr" required />
                  </div>
                  <Button type="submit" className="w-full" size="lg" disabled={isPasswordLoading}>
                    {isPasswordLoading ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <KeyRound className="h-4 w-4 ml-2" />}
                    تحقق
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container px-3.5 sm:px-8 py-5 sm:py-8">
        <div className="mx-auto max-w-lg">
          <div className="mb-6 flex items-center justify-center gap-2 rounded-lg bg-warning/10 px-4 py-3 text-warning animate-fade-in text-center">
            <Lock className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">صفحة تسجيل المدارس - للمديرين فقط</span>
          </div>

          {/* Step indicator */}
          <div className="mb-6 flex items-center justify-center gap-2 sm:gap-4">
            <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${step === 'auth' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-background/20 text-xs">1</span>
              إنشاء الحساب
            </div>
            <div className="h-px w-8 bg-border" />
            <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${step === 'details' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-background/20 text-xs">2</span>
              بيانات المدرسة
            </div>
          </div>

          <Card variant="glass" className="animate-fade-in">
            {step === 'auth' ? (
              <>
                <CardHeader className="text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
                    <User className="h-8 w-8 text-primary" />
                  </div>
                  <CardTitle className="text-2xl">إنشاء حساب المدير</CardTitle>
                  <CardDescription>أنشئ حساباً باسم مستخدم وكلمة مرور</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleUsernameAuth} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="username">اسم المستخدم</Label>
                      <Input id="username" placeholder="أدخل اسم المستخدم" value={username} onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))} dir="ltr" required />
                      <p className="text-xs text-muted-foreground">أحرف إنجليزية وأرقام فقط</p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="password">كلمة المرور</Label>
                      <div className="relative">
                        <Input id="password" type={showPassword ? 'text' : 'password'} placeholder="12 حرفاً على الأقل" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" className="pl-10" required />
                        <Button type="button" variant="ghost" size="icon" className="absolute left-1 top-1/2 h-8 w-8 -translate-y-1/2" onClick={() => setShowPassword(!showPassword)}>
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      </div>
                      {password && (
                        <div className="space-y-1">
                          <Progress value={passwordStrength.score} className="h-2" />
                          <p className={`text-xs ${passwordStrength.score >= 60 ? 'text-success' : 'text-destructive'}`}>
                            قوة كلمة المرور: {passwordStrength.label}
                          </p>
                          <div className="text-xs text-muted-foreground space-y-0.5">
                            <div className="flex items-center gap-1">
                              {password.length >= 12 ? <CheckCircle className="h-3 w-3 text-success" /> : <XCircle className="h-3 w-3 text-destructive" />}
                              12 حرفاً على الأقل
                            </div>
                            <div className="flex items-center gap-1">
                              {/[A-Z]/.test(password) && /[a-z]/.test(password) ? <CheckCircle className="h-3 w-3 text-success" /> : <XCircle className="h-3 w-3 text-destructive" />}
                              أحرف كبيرة وصغيرة
                            </div>
                            <div className="flex items-center gap-1">
                              {/\d/.test(password) ? <CheckCircle className="h-3 w-3 text-success" /> : <XCircle className="h-3 w-3 text-destructive" />}
                              رقم واحد على الأقل
                            </div>
                            <div className="flex items-center gap-1">
                              {/[^a-zA-Z0-9]/.test(password) ? <CheckCircle className="h-3 w-3 text-success" /> : <AlertCircle className="h-3 w-3 text-warning" />}
                              رمز خاص (مستحسن)
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">تأكيد كلمة المرور</Label>
                      <Input id="confirmPassword" type="password" placeholder="••••••••" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} dir="ltr" required />
                    </div>

                    <Button type="submit" className="w-full" size="lg">
                      التالي
                    </Button>
                  </form>
                </CardContent>
              </>
            ) : (
              <>
                <CardHeader className="text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
                    <Building className="h-8 w-8 text-primary" />
                  </div>
                  <CardTitle className="text-2xl">بيانات المدرسة</CardTitle>
                  <CardDescription>أدخل اسم المدرسة واختر المرحلة الدراسية</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleRegisterSchool} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="schoolName">اسم المدرسة</Label>
                      <div className="relative">
                        <School className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                        <Input id="schoolName" placeholder="مثال: مدرسة الأمل الثانوية" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className="pr-10" required />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>المرحلة الدراسية</Label>
                      <Select value={schoolLevel} onValueChange={(v) => setSchoolLevel(v as SchoolLevel)}>
                        <SelectTrigger><SelectValue placeholder="اختر المرحلة الدراسية" /></SelectTrigger>
                        <SelectContent>
                          {schoolLevelOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <TurnstileCaptcha
                      key={captchaVersion}
                      onVerify={setCaptchaToken}
                      onExpire={() => setCaptchaToken('')}
                      onError={() => setCaptchaToken('')}
                    />

                    <div className="flex gap-2">
                      <Button type="button" variant="outline" className="flex-1" onClick={() => setStep('auth')}>
                        رجوع
                      </Button>
                      <Button type="submit" className="flex-1" size="lg" disabled={isLoading}>
                        {isLoading ? <><Loader2 className="h-4 w-4 animate-spin ml-2" />جاري التسجيل...</> : 'تسجيل المدرسة'}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export { SECRET_PATH };
