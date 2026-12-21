-- نوع الأدوار
CREATE TYPE public.user_role AS ENUM ('admin', 'principal', 'teacher', 'student');

-- جدول المدارس
CREATE TABLE public.schools (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- جدول الأدوار
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role user_role NOT NULL,
    school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
    UNIQUE (user_id, role, school_id)
);

-- جدول الملفات الشخصية (للمدراء والإداريين)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    national_id TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- جدول المعلمين
CREATE TABLE public.teachers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    national_id TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE NOT NULL,
    subjects TEXT[] DEFAULT '{}',
    classes TEXT[] DEFAULT '{}',
    is_approved BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- جدول الطلاب
CREATE TABLE public.students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    national_id TEXT NOT NULL,
    full_name TEXT NOT NULL,
    school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE NOT NULL,
    grade TEXT NOT NULL,
    class TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (national_id, school_id)
);

-- جدول سجلات الحضور
CREATE TABLE public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID REFERENCES public.students(id) ON DELETE CASCADE NOT NULL,
    teacher_id UUID REFERENCES public.teachers(id) ON DELETE SET NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (student_id, date)
);

-- جدول سجلات الدرجات
CREATE TABLE public.grade_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID REFERENCES public.students(id) ON DELETE CASCADE NOT NULL,
    teacher_id UUID REFERENCES public.teachers(id) ON DELETE SET NULL,
    subject TEXT NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    original_grade NUMERIC(5,2) NOT NULL,
    current_grade NUMERIC(5,2) NOT NULL,
    max_grade NUMERIC(5,2) NOT NULL DEFAULT 100,
    adjustment NUMERIC(5,2) NOT NULL DEFAULT 0,
    reason TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- جدول المواد الدراسية
CREATE TABLE public.subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- إدخال المواد الأساسية
INSERT INTO public.subjects (name) VALUES 
    ('الرياضيات'),
    ('اللغة العربية'),
    ('اللغة الإنجليزية'),
    ('العلوم'),
    ('الفيزياء'),
    ('الكيمياء'),
    ('الأحياء'),
    ('التاريخ'),
    ('الجغرافيا'),
    ('التربية الإسلامية');

-- تفعيل RLS
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grade_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;

-- دالة للتحقق من الدور
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role user_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- دالة للحصول على مدرسة المستخدم
CREATE OR REPLACE FUNCTION public.get_user_school_id(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT school_id
  FROM public.user_roles
  WHERE user_id = _user_id
  LIMIT 1
$$;

-- سياسات المدارس
CREATE POLICY "Public can view schools" ON public.schools FOR SELECT USING (true);
CREATE POLICY "Principals can insert schools" ON public.schools FOR INSERT WITH CHECK (true);
CREATE POLICY "Principals can update their school" ON public.schools FOR UPDATE USING (
    id = public.get_user_school_id(auth.uid())
);

-- سياسات الأدوار
CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Principals can view school roles" ON public.user_roles FOR SELECT USING (
    school_id = public.get_user_school_id(auth.uid())
);
CREATE POLICY "System can insert roles" ON public.user_roles FOR INSERT WITH CHECK (true);
CREATE POLICY "Principals can manage school roles" ON public.user_roles FOR ALL USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);

-- سياسات الملفات الشخصية
CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users can insert their profile" ON public.profiles FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can update their profile" ON public.profiles FOR UPDATE USING (user_id = auth.uid());

-- سياسات المعلمين
CREATE POLICY "Teachers can view themselves" ON public.teachers FOR SELECT USING (
    national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
    OR school_id = public.get_user_school_id(auth.uid())
);
CREATE POLICY "Anyone can insert teacher request" ON public.teachers FOR INSERT WITH CHECK (true);
CREATE POLICY "Principals can update teachers" ON public.teachers FOR UPDATE USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);
CREATE POLICY "Principals can delete teachers" ON public.teachers FOR DELETE USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);

-- سياسات الطلاب
CREATE POLICY "Students can view themselves" ON public.students FOR SELECT USING (
    national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
    OR school_id = public.get_user_school_id(auth.uid())
);
CREATE POLICY "Principals can manage students" ON public.students FOR ALL USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);

-- سياسات الحضور
CREATE POLICY "Students can view their attendance" ON public.attendance_records FOR SELECT USING (
    student_id IN (
        SELECT id FROM public.students 
        WHERE national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
    )
);
CREATE POLICY "School users can view attendance" ON public.attendance_records FOR SELECT USING (
    student_id IN (
        SELECT id FROM public.students WHERE school_id = public.get_user_school_id(auth.uid())
    )
);
CREATE POLICY "Teachers can manage attendance" ON public.attendance_records FOR ALL USING (
    student_id IN (
        SELECT id FROM public.students WHERE school_id = public.get_user_school_id(auth.uid())
    )
);

-- سياسات الدرجات
CREATE POLICY "Students can view their grades" ON public.grade_records FOR SELECT USING (
    student_id IN (
        SELECT id FROM public.students 
        WHERE national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
    )
);
CREATE POLICY "School users can view grades" ON public.grade_records FOR SELECT USING (
    student_id IN (
        SELECT id FROM public.students WHERE school_id = public.get_user_school_id(auth.uid())
    )
);
CREATE POLICY "Teachers can manage grades" ON public.grade_records FOR ALL USING (
    student_id IN (
        SELECT id FROM public.students WHERE school_id = public.get_user_school_id(auth.uid())
    )
);

-- سياسات المواد
CREATE POLICY "Anyone can view subjects" ON public.subjects FOR SELECT USING (true);

-- دالة تحديث updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Triggers للتحديث التلقائي
CREATE TRIGGER update_schools_updated_at BEFORE UPDATE ON public.schools FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_teachers_updated_at BEFORE UPDATE ON public.teachers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_students_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();