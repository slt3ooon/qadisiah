import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Calendar, HeartHandshake, KeyRound, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import StatusMark from '@/components/ui/StatusMark';
import { useSchoolIdentity } from '@/features/school-life/SchoolIdentity';
import { supabase } from '@/integrations/supabase/client';
import { getStudentPushAvailability, subscribeStudentPush } from '@/lib/studentPush';
import { useToast } from '@/hooks/use-toast';
import type { MobileRecords } from './mobileRecords';
import { openExternalLink } from './externalLinks';

export function MobileProfileTab({ records, attendanceRate, average, onLogout }: {
  records: MobileRecords;
  attendanceRate: number | null;
  average: number | null;
  onLogout: () => void;
}) {
  const { student, monthlyTestsUrl } = records;
  const { profile } = useSchoolIdentity();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [subscribing, setSubscribing] = useState(false);

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get('password'));
    if (password !== fields.get('confirm')) {
      toast({ title: 'كلمتا المرور غير متطابقتين', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke('student-set-password', {
        body: { action: 'set', oldPassword: fields.get('old'), password },
      });
      if (error || !data?.success) throw new Error();
      setChanging(false);
      toast({ title: 'تم تغيير كلمة المرور' });
    } catch {
      toast({ title: 'تعذّر تغيير كلمة المرور. تحقّق من كلمة المرور الحالية وحاول مجددًا.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function enablePush() {
    setSubscribing(true);
    try {
      if (getStudentPushAvailability() === 'default') await Notification.requestPermission();
      await subscribeStudentPush();
      toast({ title: 'تم السماح بالإشعارات على هذا الجهاز' });
    } catch {
      toast({ title: 'تعذّر تفعيل الإشعارات على هذا الجهاز', variant: 'destructive' });
    } finally {
      setSubscribing(false);
    }
  }

  return (
    <section className="grid gap-4">
      <h1 className="text-3xl font-extrabold">حسابي</h1>
      <Card className="grid gap-2 p-5">
        <h2 className="text-xl font-bold">{student.full_name}</h2>
        <p className="text-sm text-muted-foreground">{profile?.schoolName}</p>
        <p>{student.grade} · فصل {student.class}</p>
        <p className="text-sm">رقم الهوية <bdi dir="ltr">•••• {student.national_id.slice(-4)}</bdi></p>
        <div className="mt-2 flex flex-wrap gap-3 border-t pt-3 text-sm font-semibold">
          <span>الحضور <bdi>{attendanceRate === null ? '—' : attendanceRate + '%'}</bdi></span>
          <span>متوسط الدرجات <bdi>{average === null ? '—' : average.toFixed(1) + '%'}</bdi></span>
        </div>
      </Card>
      <Card className="grid gap-3 p-4">
        <Button variant="secondary" aria-expanded={changing} disabled={saving} onClick={() => setChanging(!changing)}>
          <KeyRound aria-hidden="true" /> تغيير كلمة المرور
        </Button>
        {changing && <form className="q-arrive grid gap-3 text-sm font-semibold" onSubmit={changePassword}>
          <label>كلمة المرور الحالية<Input autoComplete="current-password" type="password" name="old" required /></label>
          <label>كلمة المرور الجديدة<Input autoComplete="new-password" type="password" name="password" required minLength={6} maxLength={128} /></label>
          <label>تأكيد كلمة المرور الجديدة<Input autoComplete="new-password" type="password" name="confirm" required minLength={6} maxLength={128} /></label>
          <Button type="submit" disabled={saving}>{saving ? <StatusMark status="running" label="جارٍ الحفظ…" /> : 'حفظ كلمة المرور'}</Button>
        </form>}
        <Button variant="outline" disabled={subscribing} onClick={enablePush}><Bell aria-hidden="true" /> تفعيل إشعارات التطبيق</Button>
        {monthlyTestsUrl && <Button variant="outline" onClick={() => openExternalLink(monthlyTestsUrl)}>
          <Calendar aria-hidden="true"/> جدول الاختبارات الشهرية</Button>}
        <Button variant="outline" asChild><Link to="/school-life/care"><HeartHandshake aria-hidden="true" />تواصل مع المرشد</Link></Button>
      </Card>
      {confirmLogout ? <Card className="q-arrive grid gap-3 p-4">
        <p>هل تريد تسجيل الخروج؟</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setConfirmLogout(false)}>إلغاء</Button>
          <Button variant="destructive" onClick={onLogout}>تأكيد الخروج</Button>
        </div>
      </Card> : <Button variant="ghost" className="text-destructive" onClick={() => setConfirmLogout(true)}><LogOut aria-hidden="true"/>تسجيل الخروج</Button>}
    </section>
  );
}
