import { useState, useEffect, useCallback } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  UserCircle, Eye, EyeOff, ArrowRight, GraduationCap, School,
  BookOpen, Loader2, Shield, ShieldAlert, CheckCircle, FileText, Bell,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Header } from '@/components/Header';
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { TurnstileCaptcha } from '@/components/TurnstileCaptcha';
import { Seo } from '@/components/Seo';
import ArrowRevealButton from '@/components/ui/ArrowRevealButton';
import StatusMark from '@/components/ui/StatusMark';
import RubberSegment from '@/components/ui/RubberSegment';
import { useTheme } from '@/components/ThemeProvider';
import { isQadisiyahProject, useSchoolIdentity } from '@/features/school-life/SchoolIdentity';

type UserType = 'student' | 'teacher' | 'principal';

const tabConfig = {
  student: {
    label: 'طالب',
    icon: GraduationCap,
    color: 'text-primary border-primary',
    activeBg: 'bg-primary text-white',
    emoji: '🎓',
  },
  teacher: {
    label: 'معلم',
    icon: BookOpen,
    color: 'text-success border-success',
    activeBg: 'bg-success text-white',
    emoji: '📚',
  },
  principal: {
    label: 'مدير',
    icon: Shield,
    color: 'text-amber-500 border-amber-500',
    activeBg: 'bg-amber-500 text-white',
    emoji: '🏫',
  },
} as const;

const sideFeatures = [
  { icon: CheckCircle, text: 'كشوف الحضور والغياب اليومية' },
  { icon: FileText,   text: 'تتبع الدرجات والتعديلات' },
  { icon: Bell,       text: 'إشعارات وتنبيهات فورية' },
  { icon: School,     text: 'إدارة شاملة للمدرسة' },
];

function setPersistedValue(name: string, value: string, maxAgeSeconds = 900) {
  try {
    localStorage.setItem(name, value);
  } catch { /* ignore */ }
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAgeSeconds}; path=/; SameSite=Lax`;
  } catch { /* ignore */ }
}

function getPersistedValue(name: string): string | null {
  try {
    const val = localStorage.getItem(name);
    if (val !== null) return val;
  } catch { /* ignore */ }
  try {
    const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    if (match) return decodeURIComponent(match[1]);
  } catch { /* ignore */ }
  return null;
}

function removePersistedValue(name: string) {
  try {
    localStorage.removeItem(name);
  } catch { /* ignore */ }
  try {
    document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax`;
  } catch { /* ignore */ }
}

export default function AuthLogin() {
  const { identity, branded } = useSchoolIdentity();
  const { resolvedTheme, theme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';

  const [searchParams] = useSearchParams();
  const requestedType = searchParams.get('type');
  const initialType: UserType = requestedType && ['student', 'teacher', 'principal'].includes(requestedType)
    ? requestedType as UserType
    : 'student';

  const [userType, setUserType] = useState<UserType>(initialType);

  useEffect(() => {
    if (requestedType && ['student', 'teacher', 'principal'].includes(requestedType)) {
      setUserType(requestedType as UserType);
    }
  }, [requestedType]);
  const [nationalId, setNationalId] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [studentPassword, setStudentPassword] = useState('');
  const [studentPasswordError, setStudentPasswordError] = useState('');
  const [studentSchoolCode, setStudentSchoolCode] = useState('');
  const [requiresSchoolCode, setRequiresSchoolCode] = useState(false);
  const [requiresActivation, setRequiresActivation] = useState(false);

  // CAPTCHA (Cloudflare Turnstile)
  const [captchaToken, setCaptchaToken] = useState<string>('');
  const [captchaVersion, setCaptchaVersion] = useState(0);

  // Brute Force Protection states
  const [studentLockoutSeconds, setStudentLockoutSeconds] = useState<number>(0);
  const [studentAttemptsRemaining, setStudentAttemptsRemaining] = useState<number | null>(null);

  // Countdown timer for lockout
  useEffect(() => {
    if (studentLockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setStudentLockoutSeconds((prev) => {
        if (prev <= 1) {
          if (nationalId) {
            removePersistedValue(`student_lockout_${nationalId}`);
            removePersistedValue(`student_failed_attempts_${nationalId}`);
          }
          removePersistedValue('student_active_lockout');
          removePersistedValue('student_device_lockout');
          removePersistedValue('student_device_failed_attempts');
          setStudentAttemptsRemaining(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [studentLockoutSeconds, nationalId]);

  // Check stored lockout on nationalId change or mount (persisting across page leaves and reloads)
  useEffect(() => {
    const now = Date.now();

    // 1. Check active lockout (saved when any student ID was locked out on this device)
    const activeLockoutRaw = getPersistedValue('student_active_lockout');
    if (activeLockoutRaw) {
      try {
        const parsed = JSON.parse(activeLockoutRaw);
        const rem = Math.ceil((Number(parsed.expiry) - now) / 1000);
        if (rem > 0) {
          if (!nationalId && parsed.nationalId) {
            setNationalId(parsed.nationalId);
          }
          setStudentLockoutSeconds(rem);
          setStudentAttemptsRemaining(0);
          return;
        } else {
          removePersistedValue('student_active_lockout');
        }
      } catch {
        removePersistedValue('student_active_lockout');
      }
    }

    // 2. Check device-wide lockout
    const storedDevice = getPersistedValue('student_device_lockout');
    if (storedDevice) {
      const devRemaining = Math.ceil((parseInt(storedDevice, 10) - now) / 1000);
      if (devRemaining > 0) {
        setStudentLockoutSeconds(devRemaining);
        setStudentAttemptsRemaining(0);
        return;
      } else {
        removePersistedValue('student_device_lockout');
      }
    }

    // 3. Check ID-specific lockout
    if (nationalId && nationalId.length === 10) {
      const stored = getPersistedValue(`student_lockout_${nationalId}`);
      if (stored) {
        const remaining = Math.ceil((parseInt(stored, 10) - now) / 1000);
        if (remaining > 0) {
          setStudentLockoutSeconds(remaining);
          setStudentAttemptsRemaining(0);
          return;
        } else {
          removePersistedValue(`student_lockout_${nationalId}`);
        }
      }

      // Check failed attempts (persisted in localStorage + cookie so exiting doesn't reset them)
      const attemptsKey = `student_failed_attempts_${nationalId}`;
      const failed = parseInt(getPersistedValue(attemptsKey) || '0', 10);
      if (failed >= 5) {
        const expiry = now + 900 * 1000;
        setPersistedValue(`student_lockout_${nationalId}`, String(expiry), 900);
        setPersistedValue('student_active_lockout', JSON.stringify({ nationalId, expiry }), 900);
        setStudentLockoutSeconds(900);
        setStudentAttemptsRemaining(0);
        return;
      } else if (failed > 0) {
        setStudentAttemptsRemaining(Math.max(0, 5 - failed));
      } else {
        setStudentAttemptsRemaining(null);
      }
    } else {
      // If ID not 10 digits, only reset if no active device or general lockout
      const isDeviceLocked = storedDevice && Math.ceil((parseInt(storedDevice, 10) - now) / 1000) > 0;
      if (!isDeviceLocked && !activeLockoutRaw) {
        setStudentLockoutSeconds(0);
        setStudentAttemptsRemaining(null);
      }
    }
  }, [nationalId]);

  const formatLockoutTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) {
      return `${mins} دقيقة و ${secs} ثانية`;
    }
    return `${secs} ثانية`;
  };

  const navigate = useNavigate();
  const { toast } = useToast();

  const redirectBasedOnRole = useCallback(async (userId: string) => {
    const { data: roleData, error: roleError } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId);

    if (roleError || !roleData?.length) {
      await supabase.auth.signOut();
      toast({ title: 'تعذر فتح الحساب', description: 'بيانات الحساب غير مكتملة. أعد التسجيل أو تواصل مع مدير المدرسة.', variant: 'destructive' });
      return;
    }

    const roles = new Set(roleData.map(({ role }) => role));
    const effectiveRole = roles.has('principal')
      ? 'principal'
      : roles.has('teacher')
        ? 'teacher'
        : roles.has('student')
          ? 'student'
          : roles.has('admin')
            ? 'admin'
            : null;

    switch (effectiveRole) {
      case 'principal': navigate('/principal-dashboard', { replace: true }); break;
      case 'teacher': {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('national_id')
          .eq('user_id', userId)
          .maybeSingle();
        if (!profileData) {
          await supabase.auth.signOut();
          toast({ title: 'الحساب غير مكتمل', description: 'تعذر العثور على ملف المعلم.', variant: 'destructive' });
          return;
        }
        const { data: teacherData } = await supabase
          .from('teachers')
          .select('is_approved')
          .eq('national_id', profileData.national_id)
          .maybeSingle();
        if (!teacherData) {
          await supabase.auth.signOut();
          toast({ title: 'الحساب غير مكتمل', description: 'تعذر العثور على بيانات المعلم.', variant: 'destructive' });
          return;
        }
        if (!teacherData.is_approved) {
          await supabase.auth.signOut();
          toast({ title: 'في انتظار الموافقة', description: 'حسابك في انتظار موافقة مدير المدرسة', variant: 'destructive' });
          return;
        }
        navigate('/teacher-dashboard-new', { replace: true });
        break;
      }
      case 'student': navigate('/student-dashboard-new', { replace: true }); break;
      case 'admin': {
        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal?.currentLevel === 'aal2') {
          navigate('/admin-dashboard', { replace: true });
        } else {
          navigate('/admin-auth', { replace: true });
        }
        break;
      }
      default:
        await supabase.auth.signOut();
    }
  }, [navigate, toast]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' && session) {
        setTimeout(async () => {
          await redirectBasedOnRole(session.user.id);
        }, 0);
      }
    });
    return () => subscription.unsubscribe();
  }, [redirectBasedOnRole]);

  const validateCaptcha = () => {
    if (!captchaToken) {
      toast({ title: 'تنبيه الأمان', description: 'يرجى إكمال اختبار التحقق من الكبشة (Cloudflare Turnstile)', variant: 'destructive' });
      return false;
    }
    return true;
  };

  const handleStudentLogin = async () => {
    setRequiresActivation(false);
    const now = Date.now();

    // 1. Check active lockout
    const activeLockoutRaw = getPersistedValue('student_active_lockout');
    if (activeLockoutRaw) {
      try {
        const parsed = JSON.parse(activeLockoutRaw);
        const rem = Math.ceil((Number(parsed.expiry) - now) / 1000);
        if (rem > 0) {
          setStudentLockoutSeconds(rem);
          toast({
            title: 'تسجيل الدخول مقفل مؤقتاً 🔒',
            description: `تم قفل تسجيل الدخول مؤقتاً لحماية الحساب من محاولات التخمين. يرجى الانتظار ${formatLockoutTimer(rem)}.`,
            variant: 'destructive',
          });
          return;
        }
      } catch { /* ignore */ }
    }

    // 2. Check device-level lockout
    const storedDevice = getPersistedValue('student_device_lockout');
    if (storedDevice) {
      const rem = Math.ceil((parseInt(storedDevice, 10) - now) / 1000);
      if (rem > 0) {
        setStudentLockoutSeconds(rem);
        toast({
          title: 'تسجيل الدخول مقفل مؤقتاً 🔒',
          description: `تم قفل تسجيل الدخول مؤقتاً من هذا الجهاز لكثرة المحاولات الفاشلة. يرجى الانتظار ${formatLockoutTimer(rem)}.`,
          variant: 'destructive',
        });
        return;
      }
    }

    // 3. Check ID-level lockout
    if (nationalId) {
      const stored = getPersistedValue(`student_lockout_${nationalId}`);
      if (stored) {
        const rem = Math.ceil((parseInt(stored, 10) - now) / 1000);
        if (rem > 0) {
          setStudentLockoutSeconds(rem);
          toast({
            title: 'الحساب مقفل مؤقتاً 🔒',
            description: `لحماية الحساب من محاولات التخمين، يرجى الانتظار ${formatLockoutTimer(rem)} قبل إعادة المحاولة.`,
            variant: 'destructive',
          });
          return;
        }
      }
    }

    if (studentLockoutSeconds > 0) {
      toast({
        title: 'الحساب مقفل مؤقتاً 🔒',
        description: `لحماية الحساب من محاولات التخمين، يرجى الانتظار ${formatLockoutTimer(studentLockoutSeconds)} قبل المحاولة.`,
        variant: 'destructive',
      });
      return;
    }
    if (!nationalId || nationalId.length !== 10) {
      toast({ title: 'خطأ', description: 'يرجى إدخال رقم هوية صحيح (10 أرقام)', variant: 'destructive' });
      return;
    }
    if (!validateCaptcha()) return;
    if (requiresSchoolCode && !studentSchoolCode.trim()) {
      toast({ title: 'رمز المدرسة مطلوب', description: 'يوجد أكثر من سجل لهذا الرقم؛ أدخل رمز المدرسة.', variant: 'destructive' });
      return;
    }

    setIsLoading(true);
    setStudentPasswordError('');
    try {
      const body: Record<string, string> = {
        national_id: nationalId,
        captcha_token: captchaToken,
      };
      if (studentPassword.trim()) body.password = studentPassword.trim();
      if (studentSchoolCode.trim()) body.school_code = studentSchoolCode.trim().toUpperCase();

      const res = await fetch(
        `${SUPABASE_URL}/functions/v1/student-login`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify(body),
        }
      );

      let data: any = null;
      try { data = await res.json(); } catch { /* ignore */ }

      // 429 Brute Force Lockout
      if (res.status === 429 || data?.code === 'STUDENT_ID_LOCKED' || data?.code === 'IP_LOCKED' || data?.code === 'PAIR_LOCKED') {
        const retryAfter = Number(data?.retry_after) || 900;
        const expiry = Date.now() + retryAfter * 1000;
        setPersistedValue(`student_lockout_${nationalId}`, String(expiry), retryAfter);
        setPersistedValue('student_device_lockout', String(expiry), retryAfter);
        setPersistedValue('student_active_lockout', JSON.stringify({ nationalId, expiry }), retryAfter);

        setStudentLockoutSeconds(retryAfter);
        setStudentAttemptsRemaining(0);
        toast({
          title: 'تم قفل المحاولات مؤقتاً 🔒',
          description: data?.error || `تم قفل تسجيل الدخول مؤقتاً لحماية الحساب من محاولات التخمين. يرجى الانتظار ${Math.ceil(retryAfter / 60)} دقيقة.`,
          variant: 'destructive',
        });
        setCaptchaToken('');
        setCaptchaVersion((version) => version + 1);
        return;
      }

      if (data?.requires_school_code) {
        setRequiresSchoolCode(true);
        toast({ title: 'رمز المدرسة مطلوب', description: 'أدخل رمز المدرسة لتحديد حسابك بأمان.' });
        return;
      }
      if (data?.requires_password) {
        setStudentPasswordError('هذا الحساب محمي بكلمة مرور. يرجى إدخال كلمة المرور.');
        toast({
          title: 'كلمة المرور مطلوبة 🔑',
          description: data.student_name ? `مرحباً ${data.student_name}، يرجى إدخال كلمة المرور الخاصة بحسابك.` : 'يرجى إدخال كلمة المرور الخاصة بحسابك للمتابعة.',
        });
        return;
      }
      if (!res.ok || data?.error) throw new Error(data?.error || 'تعذر تسجيل الدخول، حاول مرة أخرى');
      if (!data?.session?.access_token || !data?.session?.refresh_token || !data?.student?.id) {
        throw new Error('استجابة تسجيل الدخول غير مكتملة');
      }

      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (sessionError) throw sessionError;

      // Clear lockout & attempts on success across persistent storage
      removePersistedValue(`student_lockout_${nationalId}`);
      removePersistedValue(`student_failed_attempts_${nationalId}`);
      removePersistedValue('student_active_lockout');
      removePersistedValue('student_device_failed_attempts');
      removePersistedValue('student_device_lockout');
      setStudentLockoutSeconds(0);
      setStudentAttemptsRemaining(null);

      const hasPass = Boolean(data.student.has_password || studentPassword.trim());
      localStorage.setItem(`student_has_password_${data.student.id}`, hasPass ? 'true' : 'false');

      toast({ title: 'مرحباً!', description: `أهلاً بك ${data.student.full_name}` });
      navigate('/student-dashboard-new', { replace: true });
    } catch (error: any) {
      // 1. Track failed attempt for this specific National ID in persistent storage
      const attemptsKey = `student_failed_attempts_${nationalId}`;
      const failed = (parseInt(getPersistedValue(attemptsKey) || '0', 10)) + 1;
      setPersistedValue(attemptsKey, String(failed), 900);
      const remaining = Math.max(0, 5 - failed);
      setStudentAttemptsRemaining(remaining);

      // 2. Track device-level failed attempts in persistent storage
      const devAttemptsKey = 'student_device_failed_attempts';
      const devFailed = (parseInt(getPersistedValue(devAttemptsKey) || '0', 10)) + 1;
      setPersistedValue(devAttemptsKey, String(devFailed), 900);

      // 3. Check if Student ID reached 5 failed attempts -> Lockout 15 minutes immediately
      if (failed >= 5) {
        const lockoutDuration = 900; // 15 mins
        const expiry = Date.now() + lockoutDuration * 1000;
        setPersistedValue(`student_lockout_${nationalId}`, String(expiry), lockoutDuration);
        setPersistedValue('student_active_lockout', JSON.stringify({ nationalId, expiry }), lockoutDuration);
        setPersistedValue('student_device_lockout', String(expiry), lockoutDuration);

        setStudentLockoutSeconds(lockoutDuration);
        setStudentAttemptsRemaining(0);
        toast({
          title: 'تم قفل الحساب مؤقتاً 🔒',
          description: 'تم تجاوز الحد الأقصى للمحاولات (5 محاولات خاطئة). تم قفل تسجيل الدخول مؤقتاً لمدة 15 دقيقة لحماية الحساب من محاولات التخمين.',
          variant: 'destructive',
        });
        setCaptchaToken('');
        setCaptchaVersion((version) => version + 1);
        return;
      }

      // 4. Check if Device reached 5 failed attempts across IDs -> Lockout Device 15 minutes
      if (devFailed >= 5) {
        const devLockoutDuration = 900; // 15 mins
        const devExpiry = Date.now() + devLockoutDuration * 1000;
        setPersistedValue('student_device_lockout', String(devExpiry), devLockoutDuration);
        setPersistedValue('student_active_lockout', JSON.stringify({ nationalId, expiry: devExpiry }), devLockoutDuration);

        setStudentLockoutSeconds(devLockoutDuration);
        setStudentAttemptsRemaining(0);
        toast({
          title: 'تم قفل تسجيل الدخول مؤقتاً 🔒',
          description: 'تم رصد محاولات دخول غير صحيحة متكررة من هذا الجهاز. تم إيقاف المحاولات مؤقتاً لمدة 15 دقيقة لحماية النظام.',
          variant: 'destructive',
        });
        setCaptchaToken('');
        setCaptchaVersion((version) => version + 1);
        return;
      }

      const msg = error?.message || 'رقم الهوية غير مسجل في النظام';
      if (msg.includes('كلمة المرور') || studentPassword.trim()) {
        setStudentPasswordError('كلمة المرور غير صحيحة');
        setStudentPassword('');
        if (remaining > 0 && remaining <= 3) {
          toast({
            title: 'تحذير أمني ⚠️',
            description: `كلمة المرور غير صحيحة. تبقى لك ${remaining === 1 ? 'محاولة واحدة فقط' : remaining === 2 ? 'محاولتان' : '3 محاولات'} قبل قفل الحساب لمدة 15 دقيقة.`,
            variant: 'destructive',
          });
        } else {
          toast({ title: 'خطأ في الدخول', description: 'كلمة المرور غير صحيحة. حاول مرة أخرى.', variant: 'destructive' });
        }
      } else {
        if (remaining > 0 && remaining <= 3) {
          toast({
            title: 'تحذير أمني ⚠️',
            description: `بيانات غير صحيحة. تبقى لك ${remaining === 1 ? 'محاولة واحدة فقط' : remaining === 2 ? 'محاولتان' : '3 محاولات'} قبل قفل الحساب لمدة 15 دقيقة.`,
            variant: 'destructive',
          });
        } else {
          toast({ title: 'خطأ', description: msg, variant: 'destructive' });
        }
      }
      setCaptchaToken('');
      setCaptchaVersion((version) => version + 1);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTeacherLogin = async () => {
    if (!username || !password) {
      toast({ title: 'خطأ', description: 'يرجى ملء جميع الحقول', variant: 'destructive' });
      return;
    }
    if (!validateCaptcha()) return;

    setIsLoading(true);
    let signedIn = false;
    try {
      const email = username.includes('@') ? username.trim().toLowerCase() : `${username.toLowerCase()}@kashof.app`;
      const signInParams: any = {
        email,
        password,
      };
      if (captchaToken) {
        signInParams.options = { captchaToken };
      }
      const { data, error } = await supabase.auth.signInWithPassword(signInParams);

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
        }
        throw new Error('حدث خطأ في تسجيل الدخول');
      }
      signedIn = true;

      const { data: profileData } = await supabase
        .from('profiles')
        .select('national_id')
        .eq('user_id', data.user.id)
        .single();

      if (!profileData) throw new Error('الحساب غير مكتمل');

      const { data: teacherData } = await supabase
        .from('teachers')
        .select('*')
        .eq('national_id', profileData.national_id)
        .single();

      if (!teacherData) throw new Error('لم يتم العثور على بيانات المعلم');

      if (!teacherData.is_approved) {
        toast({ title: 'في انتظار الموافقة', description: 'حسابك في انتظار موافقة مدير المدرسة', variant: 'destructive' });
        await supabase.auth.signOut();
        return;
      }

      toast({ title: 'مرحباً!', description: `أهلاً بك ${teacherData.full_name}` });
      navigate('/teacher-dashboard-new', { replace: true });
    } catch (error: any) {
      if (signedIn) await supabase.auth.signOut();
      toast({ title: 'خطأ', description: error.message || 'بيانات الدخول غير صحيحة', variant: 'destructive' });
      setCaptchaToken('');
      setCaptchaVersion((version) => version + 1);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrincipalLogin = async () => {
    const rawUser = username.trim();
    const rawPass = password;
    if (!rawUser || !rawPass) {
      toast({ title: 'خطأ', description: 'يرجى ملء جميع الحقول', variant: 'destructive' });
      return;
    }

    const cleanUser = rawUser.toLowerCase().split('@')[0];
    if (!validateCaptcha()) return;

    setIsLoading(true);
    try {
      const email = rawUser.includes('@') ? rawUser.trim().toLowerCase() : `${cleanUser}@kashof.app`;
      const cleanPass = rawPass;

      const signInParams: any = {
        email,
        password: cleanPass,
      };
      if (captchaToken) {
        signInParams.options = { captchaToken };
      }
      const { data, error } = await supabase.auth.signInWithPassword(signInParams);

      if (error || !data?.user) {
        if (error?.message?.includes('Invalid login credentials')) {
          throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة');
        }
        throw new Error('حدث خطأ في تسجيل الدخول');
      }

      const { data: roleData, error: roleError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id);

      if (roleError) throw new Error('تعذر التحقق من صلاحية الحساب');
      const roles = new Set((roleData ?? []).map(({ role }) => role));

      if (roles.has('principal')) {
        navigate('/principal-dashboard', { replace: true });
        return;
      }

      if (roles.has('admin')) {
        toast({ title: 'مرحباً بمشرف النظام 🛡️', description: 'جارٍ نقلك لإتمام التحقق بخطوتين...' });
        navigate('/admin-auth', { replace: true });
        return;
      }

      toast({ title: 'خطأ', description: 'هذا الحساب ليس حساب مدير مدرسة', variant: 'destructive' });
      await supabase.auth.signOut();
      return;
    } catch (error: any) {
      await supabase.auth.signOut();
      toast({ title: 'خطأ', description: error.message || 'بيانات الدخول غير صحيحة', variant: 'destructive' });
      setCaptchaToken('');
      setCaptchaVersion((version) => version + 1);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (userType === 'student') handleStudentLogin();
    else if (userType === 'teacher') handleTeacherLogin();
    else handlePrincipalLogin();
  };

  const switchTab = (type: UserType) => {
    if (isQadisiyahProject && type === 'student') {
      navigate('/qadisiyah/login');
      return;
    }
    setUserType(type);
    setStudentPassword('');
    setStudentPasswordError('');
    setStudentSchoolCode('');
    setRequiresSchoolCode(false);
    setRequiresActivation(false);
    setCaptchaToken('');
    setCaptchaVersion((version) => version + 1);
  };

  if (searchParams.get('school') === 'qadisiyah' && (requestedType === 'teacher' || requestedType === 'principal')) {
    const group = requestedType === 'principal' ? 'administration' : 'teacher';
    return <Navigate to={'/qadisiyah/staff-login?method=email&group=' + group} replace />;
  }
  if (isQadisiyahProject && userType === 'student') return <Navigate to="/qadisiyah/login" replace />;

  return (
    <div className="min-h-screen bg-background">
      <Seo
        title={"تسجيل الدخول - " + identity.name}
        description={`سجّل دخولك إلى ${identity.name} للوصول إلى كشوف الحضور والغياب والدرجات.`}
        path="/auth"
      />
      <Header />

      <div className="min-h-[calc(100vh-4rem)] grid grid-cols-1 md:grid-cols-2">

        {/* ====== LEFT PANEL - Info ====== */}
        <div className="relative hidden md:flex flex-col justify-center overflow-hidden">
          {/* Background */}
          <div className="absolute inset-0 gradient-hero" />
          <div className="absolute inset-0 dot-pattern opacity-25" />
          <div className="pointer-events-none absolute -top-32 -right-16 h-80 w-80 rounded-full bg-primary/30 blur-[80px]" />
          <div className="pointer-events-none absolute bottom-20 left-10 h-64 w-64 rounded-full bg-amber-500/20 blur-[60px]" />

          <div className="relative z-10 px-10 py-12">
            {/* Brand */}
            <div className="flex items-center gap-3 mb-12">
              <div className="relative">
                <div className="absolute inset-0 rounded-xl bg-amber-400/30 blur-md" />
                <div className="relative h-14 w-14 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center p-1.5 shadow-md">
                  <img src={identity.mark} alt="" className={cn("h-10 w-10 object-contain", branded && "qadisiyah-mark")} />
                </div>
              </div>
              <div>
                <p className="school-brand-title text-2xl font-extrabold text-white">{identity.name}</p>
                <p className="text-white/50 text-sm">الكشوف الرقمية المدرسية</p>
              </div>
            </div>

            {/* Main text */}
            <h2 className="text-3xl font-extrabold text-white mb-3 leading-tight">
              مرحباً بك
              <br />
              في <span className={branded ? "text-white" : "text-gradient-gold"}>{identity.name}</span>
            </h2>
            <p className="text-white/60 text-base mb-10 leading-relaxed">
              سجّل دخولك للوصول إلى كشوفك الرقمية ومتابعة
              <br />
              الحضور والغياب والدرجات بسهولة.
            </p>

            {/* Features */}
            <div className="space-y-4">
              {sideFeatures.map((f, i) => (
                <div key={i} className="flex items-center gap-3 animate-fade-in" style={{ animationDelay: `${i * 0.1}s` }}>
                  <div className="h-9 w-9 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                    <f.icon className="h-4 w-4 text-amber-400" />
                  </div>
                  <span className="text-white/75 text-sm">{f.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ====== RIGHT PANEL - Form ====== */}
        <div className="flex min-w-0 flex-col justify-center px-4 py-6 sm:px-6 sm:py-10 md:px-8 lg:px-16">
          <div className={cn("q-auth mx-auto w-full max-w-sm", branded && "q-card rounded-3xl bg-card p-4 sm:p-5 md:max-w-md md:p-8")}>

            {/* Back button */}
            <Button
              variant="ghost"
              size="sm"
              className="mb-4 sm:mb-8 gap-1.5 -mr-2 text-muted-foreground"
              onClick={() => navigate(identity.home)}
            >
              <ArrowRight className="h-4 w-4" />
              العودة للرئيسية
            </Button>

            {/* Heading */}
            <div className="mb-5 sm:mb-8">
              <h1 className="text-2xl font-extrabold text-foreground">تسجيل الدخول</h1>
              <p className="text-muted-foreground text-sm mt-1">اختر نوع الحساب ثم أدخل بياناتك</p>
            </div>

            {/* Tab selector with RubberSegment */}
            <div className="mb-5 sm:mb-8">
              <RubberSegment
                className="w-full border border-border/50 shadow-sm"
                items={[
                  { value: 'student', label: 'طالب', icon: <GraduationCap className="h-4 w-4" /> },
                  { value: 'teacher', label: 'معلم', icon: <BookOpen className="h-4 w-4" /> },
                  { value: 'principal', label: 'مدير', icon: <Shield className="h-4 w-4" /> },
                ]}
                value={userType}
                onChange={(val) => switchTab(val as UserType)}
                size="lg"
                radius={12}
                inset={4}
                equalSlots
                stretch={100}
                squash={3}
                speed={1}
                glide={75}
                trackColor={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)'}
                thumbColor={branded ? 'hsl(var(--primary))' :
                  userType === 'student'
                    ? (isDark ? '#3b82f6' : '#1d4ed8')
                    : userType === 'teacher'
                      ? (isDark ? '#22c55e' : '#15803d')
                      : (isDark ? '#f59e0b' : '#d97706')
                }
                textColor={branded ? 'hsl(var(--muted-foreground))' : isDark ? '#94a3b8' : '#64748b'}
                activeTextColor={branded ? 'hsl(var(--primary-foreground))' : '#ffffff'}
                draggable
              />
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-5">

              {/* Student fields */}
              {userType === 'student' && (
                <div className="space-y-4">
                  {/* Brute Force Lockout Alert */}
                  {studentLockoutSeconds > 0 && (
                    <div className="p-4 rounded-xl border-2 border-red-500/40 bg-red-50/90 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-sm flex items-start gap-3 shadow-sm animate-in fade-in">
                      <ShieldAlert className="h-6 w-6 shrink-0 mt-0.5 text-red-600 dark:text-red-400 animate-pulse" />
                      <div className="space-y-1.5 flex-1">
                        <p className="font-bold text-sm sm:text-base">تم قفل تسجيل الدخول مؤقتاً لحماية الحساب من التخمين</p>
                        <p className="text-xs sm:text-sm text-red-600/90 dark:text-red-300">
                          تم استنفاد الحد الأقصى للمحاولات (5 محاولات غير صحيحة). تم تطبيق حظر أمني مؤقت على هذا الحساب والجهاز لمنع أي محاولات تخمين إضافية.
                        </p>
                        <div className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200 font-bold text-xs sm:text-sm font-mono-numbers border border-red-300 dark:border-red-800">
                          <span>الوقت المتبقي لرفع الحظر:</span>
                          <span className="underline text-red-700 dark:text-red-300 font-extrabold">{formatLockoutTimer(studentLockoutSeconds)}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Warning before lockout when attempts are low */}
                  {studentLockoutSeconds === 0 && studentAttemptsRemaining !== null && studentAttemptsRemaining <= 3 && studentAttemptsRemaining > 0 && (
                    <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2 animate-in fade-in">
                      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>تنبيه أمني: تبقى لك {studentAttemptsRemaining === 1 ? 'محاولة واحدة فقط' : studentAttemptsRemaining === 2 ? 'محاولتان' : '3 محاولات'} قبل قفل الحساب مؤقتاً لمدة 15 دقيقة لحمايته من التخمين.</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-sm font-semibold">رقم الهوية</Label>
                    <Input
                      placeholder="أدخل رقم الهوية (10 أرقام)"
                      value={nationalId}
                      onChange={(e) => {
                        setNationalId(e.target.value.replace(/\D/g, ''));
                        setRequiresSchoolCode(false);
                        setStudentSchoolCode('');
                        setRequiresActivation(false);
                      }}
                      maxLength={10}
                      disabled={studentLockoutSeconds > 0}
                      dir="ltr"
                      className="h-11 font-mono-numbers"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className={cn('text-sm font-semibold', studentPasswordError ? 'text-destructive' : '')}>كلمة المرور</Label>
                      <span className="text-xs text-muted-foreground">اختياري لمن لم يُنشئ كلمة مرور</span>
                    </div>
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="أدخل كلمة المرور (إن وُجدت)"
                        value={studentPassword}
                        onChange={(e) => { setStudentPassword(e.target.value); setStudentPasswordError(''); setRequiresActivation(false); }}
                        disabled={studentLockoutSeconds > 0}
                        dir="ltr"
                        className={cn('h-11 pl-11', studentPasswordError ? 'border-destructive' : '')}
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {studentPasswordError && <p className="text-xs text-destructive">{studentPasswordError}</p>}
                  </div>

                  {requiresSchoolCode && (
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold">رمز المدرسة</Label>
                      <Input
                        placeholder="مثال: SCH-1234"
                        value={studentSchoolCode}
                        onChange={(e) => setStudentSchoolCode(e.target.value.toUpperCase())}
                        dir="ltr"
                        className="h-11 font-mono-numbers"
                      />
                      <p className="text-xs text-muted-foreground">اطلب الرمز من إدارة المدرسة.</p>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    يمكنك تسجيل الدخول برقم الهوية مباشرة. إذا كنت قد أنشأت كلمة مرور لحسابك مسبقاً، أدخلها في خانة كلمة المرور.
                  </p>
                </div>
              )}

              {/* Teacher / Principal fields */}
              {(userType === 'teacher' || userType === 'principal') && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="staff-username" className="text-sm font-semibold">{branded ? 'البريد المدرسي أو اسم المستخدم' : 'اسم المستخدم'}</Label>
                    <Input
                      id="staff-username" autoComplete="username"
                      placeholder="أدخل اسم المستخدم"
                      value={username}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const clean = raw.includes('@') ? raw.split('@')[0] : raw;
                        setUsername(clean.replace(/[^a-zA-Z0-9_]/g, ''));
                      }}
                      dir="ltr"
                      className="h-11 placeholder:text-right"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="staff-password" className="text-sm font-semibold">كلمة المرور</Label>
                    <div className="relative">
                      <Input
                        id="staff-password" autoComplete="current-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        dir="ltr"
                        className="h-11 pl-11 placeholder:text-right"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        aria-pressed={showPassword}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  {userType === 'teacher' && (
                    <p className="text-xs text-muted-foreground text-center">
                      ليس لديك حساب؟ احصل على رابط الدعوة من مدير المدرسة
                    </p>
                  )}
                </>
              )}

              {/* CAPTCHA (Cloudflare Turnstile) */}
              <TurnstileCaptcha
                key={captchaVersion}
                onVerify={(token) => setCaptchaToken(token)}
                onExpire={() => setCaptchaToken('')}
                onError={() => setCaptchaToken('')}
              />

              {/* Submit */}
              {isQadisiyahProject ? (
                <Button type="submit" className="h-12 w-full rounded-2xl" disabled={isLoading}>
                  {isLoading ? <StatusMark status="running" label="جارٍ التحقق…" /> :
                    <>تسجيل الدخول <ArrowRight aria-hidden="true" className="rotate-180" /></>}
                </Button>
              ) : <ArrowRevealButton
                type="submit"
                disabled={isLoading || (userType === 'student' && studentLockoutSeconds > 0)}
                userType={userType}
                rounded={62}
                label={
                  isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      جاري التحقق...
                    </>
                  ) : (userType === 'student' && studentLockoutSeconds > 0) ? (
                    <>
                      <ShieldAlert className="h-4 w-4 text-red-500" />
                      مقفل مؤقتاً ({formatLockoutTimer(studentLockoutSeconds)})
                    </>
                  ) : (
                    <>
                      {tabConfig[userType].emoji} تسجيل الدخول
                    </>
                  )
                }
              />}

            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
