import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, BookOpen, School, Loader2, AlertTriangle, CheckCircle, XCircle, AlertCircle, User, Plus, Trash2, Lock } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Header } from '@/components/Header';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { subjectsByLevel, getClassesByLevel, getGradesByLevel, getSections, type SchoolLevel } from '@/lib/schoolConfig';
import { TurnstileCaptcha } from '@/components/TurnstileCaptcha';

function getPasswordStrength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  if (score <= 1) return { score: 20, label: 'ضعيفة جداً' };
  if (score === 2) return { score: 40, label: 'ضعيفة' };
  if (score === 3) return { score: 60, label: 'متوسطة' };
  if (score === 4) return { score: 80, label: 'قوية' };
  return { score: 100, label: 'قوية جداً' };
}

export default function TeacherRegisterByToken() {
  const { token } = useParams<{ token: string }>();
  const [schoolData, setSchoolData] = useState<{ id: string; name: string; code: string; school_level: SchoolLevel } | null>(null);
  const [isValidating, setIsValidating] = useState(true);
  const [isInvalid, setIsInvalid] = useState(false);
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [invitePassword, setInvitePassword] = useState('');
  const [invitePasswordVerified, setInvitePasswordVerified] = useState(false);
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);

  const [step, setStep] = useState<'auth' | 'profile'>('auth');

  // Auth step fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Inline field errors
  const [usernameError, setUsernameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [nationalIdError, setNationalIdError] = useState('');
  const [fullNameError, setFullNameError] = useState('');
  const [formError, setFormError] = useState('');

  // Profile step fields
  const [fullName, setFullName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [gradeAssignments, setGradeAssignments] = useState<{ grade: string; sections: string[] }[]>([]);
  const [showAddGrade, setShowAddGrade] = useState(false);
  const [pendingGrade, setPendingGrade] = useState('');
  const [pendingSections, setPendingSections] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaVersion, setCaptchaVersion] = useState(0);

  const navigate = useNavigate();
  const { toast } = useToast();

  const passwordStrength = getPasswordStrength(password);
  const availableSubjects = schoolData ? subjectsByLevel[schoolData.school_level] : [];
  const availableGrades = schoolData ? getGradesByLevel(schoolData.school_level) : [];
  const availableSections = getSections();

  useEffect(() => {
    if (!token) { setIsInvalid(true); setIsValidating(false); return; }

    const validateToken = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('validate-teacher-invite', {
          body: { token },
        });
        if (error || data?.error) setIsInvalid(true);
        else if (data?.school) {
          setSchoolData(data.school);
          if (data.requires_password) {
            setRequiresPassword(true);
          } else {
            setInvitePasswordVerified(true);
          }
        }
        else setIsInvalid(true);
      } catch { setIsInvalid(true); }
      finally { setIsValidating(false); }
    };
    validateToken();
  }, [token]);

  const handleUsernameAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError(''); setPasswordError(''); setConfirmPasswordError(''); setFormError('');

    let hasError = false;
    if (!username.trim()) {
      setUsernameError('يرجى إدخال اسم المستخدم'); hasError = true;
    } else if (username.trim().length < 3) {
      setUsernameError('اسم المستخدم يجب أن يكون 3 أحرف على الأقل'); hasError = true;
    }
    if (password.length < 12) {
      setPasswordError('كلمة المرور يجب أن تكون 12 حرفاً على الأقل'); hasError = true;
    } else if (passwordStrength.score < 60) {
      setPasswordError('كلمة المرور ضعيفة، أضف أحرفاً كبيرة وأرقاماً ورموزاً'); hasError = true;
    }
    if (password !== confirmPassword) {
      setConfirmPasswordError('كلمتا المرور غير متطابقتين'); hasError = true;
    }
    if (hasError) return;

    setStep('profile');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFullNameError(''); setNationalIdError(''); setFormError('');

    let hasError = false;
    if (!fullName.trim()) { setFullNameError('يرجى إدخال الاسم الكامل'); hasError = true; }
    if (!nationalId) { setNationalIdError('يرجى إدخال رقم الهوية'); hasError = true; }
    else if (nationalId.length !== 10) { setNationalIdError('رقم الهوية يجب أن يكون 10 أرقام'); hasError = true; }
    if (selectedSubjects.length === 0) { setFormError('يرجى اختيار مادة واحدة على الأقل'); hasError = true; }
    if (gradeAssignments.length === 0) { setFormError('يرجى إضافة صف وفصل واحد على الأقل'); hasError = true; }
    if (!captchaToken) { setFormError('أكمل اختبار التحقق قبل إنشاء الحساب'); hasError = true; }
    if (hasError || !schoolData) return;

    // Flatten grade assignments to arrays for backend
    const grades = gradeAssignments.map(g => g.grade);
    const classes = gradeAssignments.flatMap(g => g.sections.map(s => `${g.grade}|${s}`));

    setIsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('register-teacher', {
        body: {
          token,
          username,
          password,
          full_name: fullName,
          national_id: nationalId,
          subjects: selectedSubjects,
          grades,
          classes,
          grade_assignments: gradeAssignments,
           invite_password: requiresPassword ? invitePassword : undefined,
           captcha_token: captchaToken,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: 'تم التسجيل بنجاح! 🎉',
        description: data.message || `تم إرسال طلب انضمامك. في انتظار موافقة المدير.`,
      });
      navigate('/auth?type=teacher');
    } catch (error: any) {
      const msg: string = error?.message || 'حدث خطأ أثناء التسجيل';
      if (msg.includes('اسم المستخدم')) {
        // Username taken / invalid → go back to the account step and show it inline
        setUsernameError(msg);
        setStep('auth');
      } else if (msg.includes('الهوية')) {
        setNationalIdError(msg);
      } else if (msg.toLowerCase().includes('failed to fetch')) {
        setFormError('تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.');
      } else {
        setFormError(msg);
      }
      setCaptchaToken('');
      setCaptchaVersion((version) => version + 1);
    } finally {
      setIsLoading(false);
    }
  };

  const addSubject = (subject: string) => {
    if (subject && !selectedSubjects.includes(subject)) {
      setSelectedSubjects(prev => [...prev, subject]);
    }
  };

  const removeSubject = (subject: string) => {
    setSelectedSubjects(prev => prev.filter(s => s !== subject));
  };

  const togglePendingSection = (section: string) => {
    setPendingSections(prev => prev.includes(section) ? prev.filter(s => s !== section) : [...prev, section]);
  };

  const addGradeAssignment = () => {
    if (!pendingGrade || pendingSections.length === 0) {
      toast({ title: 'خطأ', description: 'اختر الصف والفصول', variant: 'destructive' });
      return;
    }
    setGradeAssignments(prev => [...prev, { grade: pendingGrade, sections: pendingSections }]);
    setPendingGrade('');
    setPendingSections([]);
    setShowAddGrade(false);
  };

  const removeGradeAssignment = (index: number) => {
    setGradeAssignments(prev => prev.filter((_, i) => i !== index));
  };

  const usedGrades = gradeAssignments.map(g => g.grade);

  if (isValidating) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">جاري التحقق من رابط الدعوة...</p>
        </div>
      </div>
    );
  }

  if (isInvalid) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-16">
          <div className="mx-auto max-w-md text-center">
            <Card variant="glass" className="animate-fade-in">
              <CardHeader>
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
                  <AlertTriangle className="h-8 w-8 text-destructive" />
                </div>
                <CardTitle className="text-2xl">رابط غير صالح</CardTitle>
                <CardDescription>رابط الدعوة غير صالح أو منتهي الصلاحية. تأكد من الرابط أو تواصل مع مدير المدرسة.</CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={() => navigate('/')} className="w-full">العودة للرئيسية</Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // Password gate for invite link
  if (requiresPassword && !invitePasswordVerified) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-16">
          <div className="mx-auto max-w-md text-center">
            <Card variant="glass" className="animate-fade-in">
              <CardHeader>
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-warning/10">
                  <Lock className="h-8 w-8 text-warning" />
                </div>
                <CardTitle className="text-2xl">رابط محمي بكلمة مرور</CardTitle>
                <CardDescription>هذا الرابط محمي. أدخل كلمة المرور التي حصلت عليها من مدير المدرسة.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  if (!invitePassword.trim()) {
                    toast({ title: 'خطأ', description: 'أدخل كلمة المرور', variant: 'destructive' });
                    return;
                  }
                  setIsVerifyingPassword(true);
                  // We don't verify here - just let registration handle it
                  // But we set verified to proceed
                  setInvitePasswordVerified(true);
                  setIsVerifyingPassword(false);
                }} className="space-y-4">
                  <Input
                    type="password"
                    placeholder="كلمة مرور الرابط"
                    value={invitePassword}
                    onChange={(e) => setInvitePassword(e.target.value)}
                    dir="ltr"
                    className="text-center"
                  />
                  <Button type="submit" className="w-full" size="lg" disabled={isVerifyingPassword}>
                    {isVerifyingPassword ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                    متابعة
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
        <div className="mx-auto max-w-2xl">
          <div className="mb-6 flex items-center justify-center gap-2 rounded-lg bg-primary/10 px-4 py-3 text-primary animate-fade-in text-center">
            <School className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">التسجيل في: {schoolData?.name}</span>
          </div>

          {/* Step indicator */}
          <div className="mb-6 flex items-center justify-center gap-2 sm:gap-4">
            <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${step === 'auth' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-background/20 text-xs">1</span>
              إنشاء الحساب
            </div>
            <div className="h-px w-8 bg-border" />
            <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${step === 'profile' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-background/20 text-xs">2</span>
              بياناتك المهنية
            </div>
          </div>

          <Card variant="glass" className="animate-fade-in">
            {step === 'auth' ? (
              <>
                <CardHeader className="text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10">
                    <User className="h-8 w-8 text-accent" />
                  </div>
                  <CardTitle className="text-2xl">إنشاء حساب المعلم</CardTitle>
                  <CardDescription>أنشئ حساباً باسم مستخدم وكلمة مرور</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleUsernameAuth} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="username" className={usernameError ? 'text-destructive' : ''}>اسم المستخدم</Label>
                      <Input id="username" placeholder="أدخل اسم المستخدم" value={username} onChange={(e) => { setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '')); setUsernameError(''); }} dir="ltr" className={usernameError ? 'border-destructive focus-visible:ring-destructive' : ''} required />
                      {usernameError ? (
                        <p className="flex items-center gap-1 text-xs text-destructive"><AlertCircle className="h-3 w-3 shrink-0" />{usernameError}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground">أحرف إنجليزية وأرقام فقط</p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="password" className={passwordError ? 'text-destructive' : ''}>كلمة المرور</Label>
                      <div className="relative">
                        <Input id="password" type={showPassword ? 'text' : 'password'} placeholder="12 حرفاً على الأقل" value={password} onChange={(e) => { setPassword(e.target.value); setPasswordError(''); }} dir="ltr" className={`pl-10 ${passwordError ? 'border-destructive focus-visible:ring-destructive' : ''}`} required />
                        <Button type="button" variant="ghost" size="icon" className="absolute left-1 top-1/2 h-8 w-8 -translate-y-1/2" onClick={() => setShowPassword(!showPassword)}>
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      </div>
                      {passwordError && (
                        <p className="flex items-center gap-1 text-xs text-destructive"><AlertCircle className="h-3 w-3" />{passwordError}</p>
                      )}

                      {password && (
                        <div className="space-y-1">
                          <Progress value={passwordStrength.score} className="h-2" />
                          <p className={`text-xs ${passwordStrength.score >= 60 ? 'text-success' : 'text-destructive'}`}>
                            قوة كلمة المرور: {passwordStrength.label}
                          </p>
                          <div className="text-xs text-muted-foreground grid grid-cols-2 gap-1">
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
                      <Label htmlFor="confirmPassword" className={confirmPasswordError ? 'text-destructive' : ''}>تأكيد كلمة المرور</Label>
                      <Input id="confirmPassword" type="password" placeholder="••••••••" value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); setConfirmPasswordError(''); }} dir="ltr" className={confirmPasswordError ? 'border-destructive focus-visible:ring-destructive' : ''} required />
                      {confirmPasswordError && (
                        <p className="flex items-center gap-1 text-xs text-destructive"><AlertCircle className="h-3 w-3" />{confirmPasswordError}</p>
                      )}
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
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10">
                    <BookOpen className="h-8 w-8 text-accent" />
                  </div>
                  <CardTitle className="text-2xl">بياناتك المهنية</CardTitle>
                  <CardDescription>أدخل اسمك واختر موادك وفصولك الدراسية</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleRegister} className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="fullName" className={fullNameError ? 'text-destructive' : ''}>الاسم الكامل {fullNameError && `— ${fullNameError}`}</Label>
                        <Input id="fullName" placeholder="الاسم الكامل" value={fullName} onChange={(e) => { setFullName(e.target.value); setFullNameError(''); }} className={fullNameError ? 'border-destructive focus-visible:ring-destructive' : ''} required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="nationalId" className={nationalIdError ? 'text-destructive' : ''}>رقم الهوية</Label>
                        <Input id="nationalId" placeholder="10 أرقام" value={nationalId} onChange={(e) => { setNationalId(e.target.value.replace(/\D/g, '')); setNationalIdError(''); }} maxLength={10} dir="ltr" className={nationalIdError ? 'border-destructive focus-visible:ring-destructive' : ''} required />
                        {nationalIdError && (
                          <p className="flex items-center gap-1 text-xs text-destructive"><AlertCircle className="h-3 w-3" />{nationalIdError}</p>
                        )}
                      </div>

                    </div>

                    <div className="space-y-3">
                      <Label>المواد التي تدرّسها</Label>
                      <Select onValueChange={addSubject}>
                        <SelectTrigger>
                          <SelectValue placeholder="اختر مادة لإضافتها" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableSubjects.filter(s => !selectedSubjects.includes(s)).map((subject) => (
                            <SelectItem key={subject} value={subject}>{subject}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {selectedSubjects.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {selectedSubjects.map((subject) => (
                            <Button key={subject} type="button" variant="secondary" size="sm" className="gap-1" onClick={() => removeSubject(subject)}>
                              {subject}
                              <XCircle className="h-3 w-3" />
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label>الصفوف والفصول التي تدرّسها</Label>
                        {!showAddGrade && availableGrades.filter(g => !usedGrades.includes(g)).length > 0 && (
                          <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => setShowAddGrade(true)}>
                            <Plus className="h-3.5 w-3.5" />
                            أضف صف
                          </Button>
                        )}
                      </div>

                      {/* Existing assignments */}
                      {gradeAssignments.map((assignment, index) => (
                        <div key={index} className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
                          <div className="flex-1">
                            <span className="font-medium text-sm">{assignment.grade}</span>
                            <span className="text-muted-foreground text-sm mx-2">←</span>
                            <span className="text-sm text-muted-foreground">
                              {assignment.sections.map(s => `فصل ${s}`).join('، ')}
                            </span>
                          </div>
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeGradeAssignment(index)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}

                      {/* Add new grade+sections */}
                      {showAddGrade && (
                        <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3 animate-fade-in">
                          <div className="space-y-2">
                            <Label className="text-sm">اختر الصف</Label>
                            <Select value={pendingGrade} onValueChange={setPendingGrade}>
                              <SelectTrigger>
                                <SelectValue placeholder="اختر الصف" />
                              </SelectTrigger>
                              <SelectContent>
                                {availableGrades.filter(g => !usedGrades.includes(g)).map((grade) => (
                                  <SelectItem key={grade} value={grade}>{grade}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {pendingGrade && (
                            <div className="space-y-2">
                              <Label className="text-sm">اختر الفصول</Label>
                              <div className="flex flex-wrap gap-2">
                                {availableSections.map((section) => (
                                  <Button
                                    key={section}
                                    type="button"
                                    variant={pendingSections.includes(section) ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => togglePendingSection(section)}
                                  >
                                    فصل {section}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <Button type="button" variant="ghost" size="sm" onClick={() => { setShowAddGrade(false); setPendingGrade(''); setPendingSections([]); }}>
                              إلغاء
                            </Button>
                            <Button type="button" size="sm" onClick={addGradeAssignment} disabled={!pendingGrade || pendingSections.length === 0}>
                              <Plus className="h-3.5 w-3.5 ml-1" />
                              إضافة
                            </Button>
                          </div>
                        </div>
                      )}

                      {gradeAssignments.length === 0 && !showAddGrade && (
                        <p className="text-xs text-muted-foreground text-center py-2">اضغط "أضف صف" لإضافة الصفوف والفصول التي تدرّسها</p>
                      )}
                    </div>

                    {formError && (
                      <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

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
                        {isLoading ? <><Loader2 className="h-4 w-4 animate-spin ml-2" />جاري التسجيل...</> : 'إنشاء حساب المعلم'}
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
