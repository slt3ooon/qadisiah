/**
 * Kashoufi Mobile — Auth Screen (Cheerful, Clear & Friendly)
 * Colors: Vibrant Kashoufi Emerald, Mint, Gold, and Crisp Contrast.
 * Status: Clearly marked as Beta / Under Maintenance.
 */
import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, RefreshCw, AlertCircle, Sparkles } from 'lucide-react';
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Link } from 'react-router-dom';
import { TurnstileCaptcha } from '@/components/TurnstileCaptcha';
import kashoufiLogo from '@/assets/logo.png';

type Role = 'student' | 'teacher' | 'principal';

interface Props {
  onSuccess: (role: Role, userData?: any) => void;
}

export function MobileAuth({ onSuccess }: Props) {
  const { toast } = useToast();

  /* ── State ── */
  const [role, setRole] = useState<Role>('student');
  const [nationalId, setNationalId] = useState('');
  const [studentPass, setStudentPass] = useState('');
  const [showStudentPass, setShowStudentPass] = useState(false);
  const [schoolCode, setSchoolCode] = useState('');
  const [requiresSchoolCode, setRequiresSchoolCode] = useState(false);
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [staffUser, setStaffUser] = useState('');
  const [staffPass, setStaffPass] = useState('');
  const [showStaffPass, setShowStaffPass] = useState(false);
  const [captcha, setCaptcha] = useState('');
  const [captchaVersion, setCaptchaVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [lockSecs, setLockSecs] = useState(0);

  /* ── Lockout countdown ── */
  useEffect(() => {
    if (lockSecs <= 0) return;
    const t = setInterval(() => setLockSecs(s => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [lockSecs]);

  const resetRole = (r: Role) => {
    if (r === role) return;
    setRole(r);
    setCaptchaVersion((value) => value + 1);
    setCaptcha('');
    setRequiresSchoolCode(false);
    setRequiresPassword(false);
  };

  /* ── Student login ── */
  const loginStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSecs > 0) return;
    const id = nationalId.trim();
    if (!/^\d{10}$/.test(id)) {
      toast({ title: 'رقم الهوية يجب أن يتكون من 10 أرقام', variant: 'destructive' });
      return;
    }
    if (!captcha) {
      toast({ title: 'أكمل التحقق للمتابعة', variant: 'destructive' });
      return;
    }
    if (requiresSchoolCode && !schoolCode.trim()) {
      toast({ title: 'أدخل رمز المدرسة للمتابعة', variant: 'destructive' });
      return;
    }
    setLoading(true);
    try {
      const body: Record<string, string> = {
        national_id: id,
        captcha_token: captcha,
      };
      if (studentPass.trim()) body.password = studentPass.trim();
      if (schoolCode.trim()) body.school_code = schoolCode.trim().toUpperCase();

      const res = await fetch(`${SUPABASE_URL}/functions/v1/student-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);

      if (res.status === 429 || data?.code?.includes('LOCKED')) {
        const after = Number(data?.retry_after) || 900;
        setLockSecs(after);
        toast({
          title: 'تم قفل الحساب مؤقتاً للحماية 🔒',
          description: `يرجى المحاولة بعد ${Math.ceil(after / 60)} دقيقة`,
          variant: 'destructive',
        });
        return;
      }
      if (data?.requires_school_code) {
        setRequiresSchoolCode(true);
        toast({ title: 'مطلوب رمز المدرسة', description: 'يرجى إدخال رمز مدرستك لإكمال الدخول' });
        return;
      }
      if (data?.requires_password) {
        setRequiresPassword(true);
        toast({ title: 'مطلوب كلمة المرور', description: 'يرجى إدخال كلمة المرور المحددة لحسابك' });
        return;
      }
      if (!res.ok || data?.error) throw new Error(data?.error || 'فشل تسجيل الدخول');
      if (!data?.session?.access_token) throw new Error('استجابة غير مكتملة من السيرفر');

      await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      toast({ title: `أهلاً بك يا ${data?.student?.full_name?.split(' ')[0] || 'بطل'} 🎓✨` });
      onSuccess('student', data.student);
    } catch (err: any) {
      toast({ title: 'خطأ في تسجيل الدخول', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
      setCaptcha('');
      setCaptchaVersion((value) => value + 1);
    }
  };

  /* ── Staff login ── */
  const loginStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffUser.trim() || !staffPass) {
      toast({ title: 'أدخل اسم المستخدم وكلمة المرور كاملة', variant: 'destructive' });
      return;
    }
    if (!captcha) {
      toast({ title: 'أكمل التحقق للمتابعة', variant: 'destructive' });
      return;
    }
    setLoading(true);
    try {
      const email = staffUser.includes('@') ? staffUser.trim().toLowerCase() : `${staffUser.trim().toLowerCase()}@kashof.app`;
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: staffPass, options: { captchaToken: captcha } });
      if (error || !data.user) throw new Error('بيانات الدخول غير صحيحة');
      const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id', data.user.id);
      const roleSet = new Set(roles?.map(r => r.role) || []);
      if (role === 'teacher' && !roleSet.has('teacher')) {
        await supabase.auth.signOut();
        throw new Error('الحساب غير مسجل كمعلم في كشوفي');
      }
      if (role === 'principal' && !roleSet.has('principal')) {
        await supabase.auth.signOut();
        throw new Error('الحساب غير مسجل كإدارة مدرسة');
      }
      toast({ title: 'مرحباً بك مجدداً 👋' });
      onSuccess(role, data.user);
    } catch (err: any) {
      toast({ title: 'خطأ في الدخول', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
      setCaptcha('');
      setCaptchaVersion((value) => value + 1);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0A1628] via-[#0F1E36] to-[#0A1628] text-white flex flex-col justify-between" dir="rtl">

      {/* ── TOP BETA NOTICE ── */}
      <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 flex items-center justify-between text-xs font-bold text-amber-300">
        <span className="flex items-center gap-1.5">
          <span>🛠️</span>
          <span>تطبيق كشوفي (Beta v0.2) · تحت التطوير والصيانة التجريبية</span>
        </span>
        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[10px] text-amber-200 border border-amber-500/30">
          معاينة
        </span>
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="flex-1 flex flex-col justify-center px-5 py-8 max-w-md mx-auto w-full">

        {/* LOGO & JOYFUL WELCOME */}
        <div className="text-center mb-6">
          <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-tr from-emerald-600 via-emerald-500 to-teal-400 p-3 shadow-xl shadow-emerald-500/25 ring-4 ring-emerald-500/15 mb-3">
            <img src={kashoufiLogo} alt="كشوفي" className="w-full h-full object-contain drop-shadow" />
            <div className="absolute -top-1 -right-1 bg-amber-400 text-slate-900 rounded-full p-1 shadow">
              <Sparkles size={12} />
            </div>
          </div>

          <h1 className="text-3xl font-black text-[#F0FDF4] m-0 tracking-tight">
            منصة كشوفي المدرسية
          </h1>
          <p className="text-xs text-emerald-300 font-medium mt-1">
            متابعة الحضور، كشوف الدرجات، وحوسبة الغياب بسهولة ومرح ✨
          </p>
        </div>

        {/* ROLE SELECTION */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white/[0.06] border border-white/10 mb-5">
          {([
            { r: 'student' as Role, label: '🎓 طالب', desc: 'متابعة سجلي' },
            { r: 'teacher' as Role, label: '📚 معلم', desc: 'رصد الكشوف' },
            { r: 'principal' as Role, label: '🏫 إدارة', desc: 'لوحة التحكم' },
          ]).map(({ r, label }) => (
            <button
              key={r}
              onClick={() => resetRole(r)}
              className={`py-2 px-1 rounded-xl font-bold text-xs transition-all text-center ${
                role === r
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* LOCKOUT ALERT */}
        {lockSecs > 0 && (
          <div className="mb-4 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center gap-3 text-rose-300">
            <AlertCircle size={20} className="shrink-0 text-rose-400" />
            <div className="text-xs">
              <p className="font-bold m-0">الحساب مقفل مؤقتاً للحماية</p>
              <p className="m-0 text-slate-300 opacity-90 mt-0.5">
                متبقي {Math.floor(lockSecs / 60)}:{(lockSecs % 60).toString().padStart(2, '0')} دقيقة
              </p>
            </div>
          </div>
        )}

        {/* STUDENT LOGIN FORM */}
        {role === 'student' ? (
          <form onSubmit={loginStudent} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                رقم الهوية الوطنية أو الإقامة (10 أرقام):
              </label>
              <div className="flex items-center gap-2 px-3.5 h-12 rounded-xl bg-white/[0.06] border border-white/10 focus-within:border-emerald-400 transition-colors">
                <span className="text-base">🪪</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="مثال: 1012345678"
                  value={nationalId}
                  onChange={e => setNationalId(e.target.value.replace(/\D/g, ''))}
                  className="flex-1 bg-transparent border-none outline-none text-white text-sm font-bold placeholder:text-slate-500 text-left font-mono"
                  dir="ltr"
                />
              </div>
            </div>

            {(requiresPassword || studentPass.length > 0) && (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  كلمة المرور الخاصة بالطالب:
                </label>
                <div className="flex items-center gap-2 px-3.5 h-12 rounded-xl bg-white/[0.06] border border-white/10 focus-within:border-emerald-400 transition-colors">
                  <span className="text-base">🔑</span>
                  <input
                    type={showStudentPass ? 'text' : 'password'}
                    placeholder="أدخل كلمة المرور"
                    value={studentPass}
                    onChange={e => setStudentPass(e.target.value)}
                    className="flex-1 bg-transparent border-none outline-none text-white text-sm font-semibold placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowStudentPass(s => !s)}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    {showStudentPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {requiresSchoolCode && (
              <div>
                <label className="block text-xs font-bold text-amber-300 mb-1.5">
                  رمز المدرسة المعتمد:
                </label>
                <div className="flex items-center gap-2 px-3.5 h-12 rounded-xl bg-white/[0.06] border border-amber-500/40">
                  <span className="text-base">🏫</span>
                  <input
                    type="text"
                    placeholder="رمز المدرسة"
                    value={schoolCode}
                    onChange={e => setSchoolCode(e.target.value.toUpperCase())}
                    className="flex-1 bg-transparent border-none outline-none text-white text-sm font-bold text-center tracking-widest placeholder:text-slate-500"
                  />
                </div>
              </div>
            )}

            <TurnstileCaptcha key={captchaVersion} onVerify={setCaptcha} onExpire={() => setCaptcha('')}
              onError={() => setCaptcha('')} />

            <Link to="/qadisiyah/login" className="block py-2 text-center text-sm font-bold underline">
              دخول طالب القادسية باسم المستخدم
            </Link>
            <button
              type="submit"
              disabled={!captcha || loading || lockSecs > 0}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {loading && <RefreshCw size={16} className="animate-spin" />}
              <span>دخول الطالب والتنقل للوحة المدرسية 🚀</span>
            </button>
          </form>
        ) : (
          /* STAFF FORM */
          <form onSubmit={loginStaff} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                {role === 'teacher' ? 'اسم مستخدم المعلم:' : 'اسم مستخدم إدارة المدرسة:'}
              </label>
              <div className="flex items-center gap-2 px-3.5 h-12 rounded-xl bg-white/[0.06] border border-white/10 focus-within:border-emerald-400">
                <span className="text-base">👤</span>
                <input
                  type="text"
                  placeholder="اسم المستخدم"
                  value={staffUser}
                  onChange={e => setStaffUser(e.target.value)}
                  className="flex-1 bg-transparent border-none outline-none text-white text-sm font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                كلمة المرور:
              </label>
              <div className="flex items-center gap-2 px-3.5 h-12 rounded-xl bg-white/[0.06] border border-white/10 focus-within:border-emerald-400">
                <span className="text-base">🔒</span>
                <input
                  type={showStaffPass ? 'text' : 'password'}
                  placeholder="كلمة المرور"
                  value={staffPass}
                  onChange={e => setStaffPass(e.target.value)}
                  className="flex-1 bg-transparent border-none outline-none text-white text-sm font-semibold"
                />
                <button
                  type="button"
                  onClick={() => setShowStaffPass(s => !s)}
                  className="text-slate-400 hover:text-slate-200"
                >
                  {showStaffPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <TurnstileCaptcha key={captchaVersion} onVerify={setCaptcha} onExpire={() => setCaptcha('')}
              onError={() => setCaptcha('')} />

            <button
              type="submit"
              disabled={loading || !captcha}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold text-sm shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {loading && <RefreshCw size={16} className="animate-spin" />}
              <span>تسجيل الدخول إلى النظام 🎓</span>
            </button>
          </form>
        )}
      </div>

      {/* FOOTER */}
      <div className="p-4 text-center text-[11px] text-slate-400">
        كشوفي · الإصدار التجريبي المخصص للأندرويد
      </div>
    </div>
  );
}
