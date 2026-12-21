-- إصلاح سياسات الأمان المفتوحة
-- حذف السياسات المفتوحة
DROP POLICY IF EXISTS "Principals can insert schools" ON public.schools;
DROP POLICY IF EXISTS "System can insert roles" ON public.user_roles;
DROP POLICY IF EXISTS "Anyone can insert teacher request" ON public.teachers;

-- إضافة سياسات أكثر أماناً
-- المدارس: فقط المستخدمون المسجلون حديثاً يمكنهم إنشاء مدرسة (عند التسجيل)
CREATE POLICY "Authenticated can insert schools during signup" ON public.schools 
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- الأدوار: فقط المستخدم يمكنه إضافة دوره عند التسجيل
CREATE POLICY "Users can insert their own role" ON public.user_roles 
FOR INSERT WITH CHECK (auth.uid() = user_id);

-- المعلمين: فقط المستخدمون المسجلون يمكنهم طلب الانضمام
CREATE POLICY "Authenticated users can request teacher access" ON public.teachers 
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);