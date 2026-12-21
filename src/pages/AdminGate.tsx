import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ShieldAlert, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Seo } from '@/components/Seo';

export const ADMIN_GATE_KEY = 'kashofi_admin_gate';

export default function AdminGate() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password.trim()) {
      setError('كلمة المرور مطلوبة');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/verify-page-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ page_type: 'admin', password }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.verified) {
        setError('كلمة المرور غير صحيحة');
        return;
      }

      sessionStorage.setItem(ADMIN_GATE_KEY, '1');
      navigate('/admin-auth', { replace: true });
    } catch {
      setError('تعذر التحقق، حاول مرة أخرى');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4" dir="rtl">
      <Seo title="بوابة الإدارة - كشوفي" description="بوابة المشرفين" path="/admin-login-199-system-root" />
      <Card className="w-full max-w-md border-border/60 shadow-lg">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10">
            <ShieldAlert className="h-7 w-7 text-destructive" />
          </div>
          <CardTitle className="text-2xl">منطقة محظورة</CardTitle>
          <CardDescription>هذه الصفحة مخصّصة لمشرفي النظام فقط</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="gate-password" className={error ? 'text-destructive' : ''}>
                كلمة مرور الوصول
              </Label>
              <div className="relative">
                <Input
                  id="gate-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(null); }}
                  dir="ltr"
                  className={`pl-10 ${error ? 'border-destructive' : ''}`}
                  autoComplete="off"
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
              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
              دخول
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
