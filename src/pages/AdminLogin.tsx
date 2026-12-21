import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import CodeSlots from '@/components/ui/CodeSlots';
import { useTheme } from '@/components/ThemeProvider';
import { ShieldCheck, Eye, EyeOff, Loader2, KeyRound, Copy, Check } from 'lucide-react';
import { TurnstileCaptcha } from '@/components/TurnstileCaptcha';
import { ADMIN_GATE_KEY } from './AdminGate';

type Step = 'credentials' | 'mfa-enroll' | 'mfa-verify';

export default function AdminLogin() {
  const navigate = useNavigate();
  const { resolvedTheme, theme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const [step, setStep] = useState<Step>('credentials');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [codeStatus, setCodeStatus] = useState<'idle' | 'error' | 'success'>('idle');
  const [factorId, setFactorId] = useState('');
  const [qr, setQr] = useState('');
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<'username' | 'password' | 'code' | null>(null);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaVersion, setCaptchaVersion] = useState(0);

  useEffect(() => {
    const hasGate = sessionStorage.getItem(ADMIN_GATE_KEY) === '1';
    if (!hasGate) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!session) {
          navigate('/admin-login-199-system-root', { replace: true });
        }
      });
    }
  }, [navigate]);

  const failAndSignOut = async (message: string) => {
    await supabase.auth.signOut();
    setError(message);
    setStep('credentials');
  };

  const startMfa = async () => {
    const { data: factors, error: fErr } = await supabase.auth.mfa.listFactors();
    if (fErr) {
      await failAndSignOut('تعذر تجهيز التحقق بخطوتين');
      return;
    }

    const allFactors = factors?.all || [];
    const verified = allFactors.find((f) => f.factor_type === 'totp' && f.status === 'verified');
    if (verified) {
      setFactorId(verified.id);
      setStep('mfa-verify');
      return;
    }

    // Clean up any unverified leftovers, then enroll a fresh factor
    for (const f of allFactors.filter((f) => f.status !== 'verified')) {
      try {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      } catch { /* ignore */ }
    }

    const { data, error: eErr } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `admin-${Date.now()}`,
    });
    if (eErr || !data) {
      await failAndSignOut('تعذر إنشاء رمز التحقق بخطوتين');
      return;
    }

    setFactorId(data.id);
    setQr(data.totp.qr_code);
    setSecret(data.totp.secret);
    setStep('mfa-enroll');
  };

  const handleCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldError(null);

    const rawUser = username.trim().toLowerCase();
    const rawPass = password;

    if (!rawUser) { setFieldError('username'); setError('اسم المستخدم مطلوب'); return; }
    if (!rawPass) { setFieldError('password'); setError('كلمة المرور مطلوبة'); return; }
    if (!captchaToken) { setError('أكمل اختبار التحقق الأمني'); return; }

    setLoading(true);
    try {
      const cleanUsername = rawUser.split('@')[0];
      const email = `${cleanUsername}@kashof.app`;

      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password: rawPass,
        options: { captchaToken },
      });

      if (authError || !data?.user) {
        setFieldError('password');
        setError('اسم المستخدم أو كلمة المرور غير صحيحة');
        setCaptchaToken('');
        setCaptchaVersion((version) => version + 1);
        return;
      }

      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id);

      const isAdmin = !rolesError && roles?.some((role) => role.role === 'admin');

      if (!isAdmin) {
        await failAndSignOut('هذا الحساب لا يملك صلاحيات المشرف');
        setCaptchaToken('');
        setCaptchaVersion((version) => version + 1);
        return;
      }

      await startMfa();
    } catch {
      setError('تعذر إكمال تسجيل الدخول');
      await supabase.auth.signOut();
    } finally {
      setLoading(false);
    }
  };


  const handleCode = async (e?: React.FormEvent, codeToVerify?: string) => {
    if (e) e.preventDefault();
    setError(null);
    setFieldError(null);

    const targetCode = (codeToVerify ?? code).trim();
    if (targetCode.length !== 6) {
      setFieldError('code');
      setError('أدخل الرمز المكوّن من 6 أرقام');
      return;
    }

    setLoading(true);
    try {
      const { error: vErr } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: targetCode });
      if (vErr) {
        setCodeStatus('error');
        setFieldError('code');
        setError('الرمز غير صحيح أو منتهي الصلاحية');
        return;
      }

      // Visual feedback: success wash and checkmark animation
      setCodeStatus('success');
      // Wait for the animation to play out smoothly before redirecting
      await new Promise((resolve) => setTimeout(resolve, 800));
      navigate('/admin-dashboard', { replace: true });
    } catch {
      setCodeStatus('error');
      setError('تعذر إكمال التحقق، حاول مرة أخرى');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4" dir="rtl">
      <Card className="w-full max-w-md border-border/60 shadow-lg">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
            {step === 'credentials'
              ? <ShieldCheck className="h-7 w-7 text-primary" />
              : <KeyRound className="h-7 w-7 text-primary" />}
          </div>
          <CardTitle className="text-2xl">
            {step === 'credentials' ? 'دخول المشرف' : step === 'mfa-enroll' ? 'تفعيل التحقق بخطوتين' : 'التحقق بخطوتين'}
          </CardTitle>
          <CardDescription>
            {step === 'credentials'
              ? 'أدخل بيانات حساب المشرف'
              : step === 'mfa-enroll'
                ? 'امسح الرمز عبر Google Authenticator ثم أدخل الرمز الظاهر'
                : 'أدخل الرمز من تطبيق المصادقة'}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {step === 'credentials' ? (
            <form onSubmit={handleCredentials} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-username" className={fieldError === 'username' ? 'text-destructive' : ''}>
                  اسم المستخدم
                </Label>
                <Input
                  id="admin-username"
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setError(null); setFieldError(null); }}
                  dir="ltr"
                  autoComplete="off"
                  className={fieldError === 'username' ? 'border-destructive' : ''}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="admin-password" className={fieldError === 'password' ? 'text-destructive' : ''}>
                  كلمة المرور
                </Label>
                <div className="relative">
                  <Input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(null); setFieldError(null); }}
                    dir="ltr"
                    autoComplete="off"
                    className={`pl-10 ${fieldError === 'password' ? 'border-destructive' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <TurnstileCaptcha
                key={captchaVersion}
                onVerify={setCaptchaToken}
                onExpire={() => setCaptchaToken('')}
                onError={() => setCaptchaToken('')}
              />

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                متابعة
              </Button>
            </form>
          ) : (
            <form onSubmit={handleCode} className="space-y-5">
              {step === 'mfa-enroll' && (
                <div className="space-y-3 text-center">
                  <img
                    src={qr}
                    alt="رمز QR للتحقق بخطوتين"
                    className="mx-auto w-44 h-44 rounded-xl bg-card border p-2"
                  />
                  <div className="text-xs text-muted-foreground bg-muted/60 p-3 rounded-lg border">
                    <span className="block text-muted-foreground mb-1 font-medium">رمز الربط السري (أدخله في تطبيق Google Authenticator):</span>
                    <div className="flex items-center justify-between gap-2 bg-background p-1.5 rounded border">
                      <span dir="ltr" className="font-mono text-xs break-all select-all font-semibold">{secret}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs shrink-0"
                        onClick={() => {
                          if (secret) {
                            navigator.clipboard.writeText(secret);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                          }
                        }}
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                        <span className="mr-1">{copied ? 'تم النسخ' : 'نسخ'}</span>
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <Label className={`block text-center font-medium ${fieldError === 'code' ? 'text-destructive font-semibold' : ''}`}>
                  رمز التحقق (6 أرقام)
                </Label>
                <div className="flex justify-center py-2" dir="ltr">
                  <CodeSlots
                    length={6}
                    value={code}
                    status={codeStatus}
                    disabled={loading || codeStatus === 'success'}
                    onChange={(v) => {
                      setCode(v);
                      if (codeStatus !== 'idle') setCodeStatus('idle');
                      setError(null);
                      setFieldError(null);
                    }}
                    onComplete={async (v) => {
                      await handleCode(undefined, v);
                    }}
                    slotSize={46}
                    gap={8}
                    radius={12}
                    accentColor={isDark ? '#6366f1' : '#4f46e5'}
                    inkColor={isDark ? '#818cf8' : '#4f46e5'}
                    slotColor={isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)'}
                    digitColor="#ffffff"
                    dangerColor="#ef4444"
                    autoFocus
                  />
                </div>
              </div>

              {error && <p className="text-sm text-destructive text-center">{error}</p>}

              <Button type="submit" className="w-full" disabled={loading || codeStatus === 'success'}>
                {loading && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                تأكيد
              </Button>

            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
