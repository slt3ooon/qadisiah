# قاموس قاعدة بيانات كشوفي

المصدر: ملفات TypeScript المولدة و38 ترحيل SQL، لا استعلام مباشر لقاعدة الإنتاج. الجرد يصف 23 جدول تطبيق في public وعرضًا واحدًا، مع Auth وStorage المدارين من Supabase. التعارض بين types.ts والترحيلات مذكور صراحة.

## خريطة العلاقات

```mermaid
erDiagram
  AUTH_USERS ||--o{ USER_ROLES : has
  AUTH_USERS ||--o| PROFILES : has
  SCHOOLS ||--o{ USER_ROLES : scopes
  SCHOOLS ||--o{ STUDENTS : contains
  SCHOOLS ||--o{ TEACHERS : contains
  STUDENTS ||--o| STUDENT_CREDENTIALS : password
  STUDENTS ||--o{ ATTENDANCE_RECORDS : attendance
  STUDENTS ||--o{ GRADE_RECORDS : grades
  STUDENTS ||--o{ NOTIFICATIONS : receives
  STUDENTS ||--o{ STUDENT_TICKETS : followup
  TEACHERS o|--o{ ATTENDANCE_RECORDS : records
  TEACHERS o|--o{ GRADE_RECORDS : records
  TEACHERS o|--o{ STUDENT_TICKETS : writes
  SCHOOLS ||--o{ ANNOUNCEMENTS : publishes
  SCHOOLS ||--o{ ACTIVITY_PROGRAMS : owns
  SCHOOLS ||--o{ ACTIVITY_PLANS : owns
  SCHOOLS ||--o{ ACTIVITY_CUSTOM_SECTIONS : owns
  ACTIVITY_CUSTOM_SECTIONS ||--o{ ACTIVITY_CUSTOM_ITEMS : contains
  OUTSTANDING_CATEGORIES ||--o{ OUTSTANDING_ENTRIES : contains
  CONVERSATIONS ||--o{ MESSAGES : contains
```

المخطط يعرض أهم العلاقات الصريحة. ربط teachers بالملف الشخصي عبر national_id منطقي في الاستعلامات وليس FK. وكذلك علاقة conversations بالمدرسة والمشاركين ليست مقيّدة بـFK في الترحيلات. grade_records لا يرتبط ببند أو ترم بـFK.

## activity_custom_items

عناصر الأقسام المخصصة. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:17).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| author_id | string | لا |
| author_name | string | لا |
| content | string | نعم |
| created_at | string | لا |
| file_name | string | نعم |
| file_url | string | نعم |
| id | string | لا |
| images | Json | نعم |
| school_id | string | لا |
| section_id | string | لا |
| title | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"]؛ ["section_id"] → "activity_custom_sections" ["id"].
## activity_custom_sections

أقسام نشاط إضافية. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:81).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| author_id | string | لا |
| created_at | string | لا |
| id | string | لا |
| name | string | لا |
| school_id | string | لا |
| section_type | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## activity_plans

الخطط التشغيلية ومرفقاتها. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:123).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| author_id | string | لا |
| author_name | string | لا |
| content | string | نعم |
| created_at | string | لا |
| file_name | string | نعم |
| file_url | string | نعم |
| id | string | لا |
| school_id | string | لا |
| title | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## activity_programs

البرامج والفعاليات والصور. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:174).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| author_id | string | لا |
| author_name | string | لا |
| content | string | لا |
| created_at | string | لا |
| id | string | لا |
| images | Json | نعم |
| school_id | string | لا |
| title | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## announcements

إعلانات المدرسة والجمهور المستهدف. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:222).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| attachments | Json | نعم |
| author_id | string | لا |
| author_name | string | لا |
| author_position | string | نعم |
| content | string | لا |
| created_at | string | لا |
| id | string | لا |
| school_id | string | لا |
| target_audience | string | لا |
| title | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## attendance_records

رصد يومي لكل طالب. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:276).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| date | string | لا |
| id | string | لا |
| notes | string | نعم |
| status | string | لا |
| student_id | string | لا |
| teacher_id | string | نعم |

العلاقات المسجلة في الأنواع: ["student_id"] → "students" ["id"]؛ ["teacher_id"] → "teachers" ["id"].
## chat_settings

إغلاق الخاص واشتراط الموافقة. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:321).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| dms_disabled | boolean | لا |
| require_approval | boolean | لا |
| updated_at | string | لا |
| user_id | string | لا |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.
## conversations

المحادثة وطرفاها وحالتها. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:345).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| id | string | لا |
| initiated_by | string | لا |
| last_message_at | string | نعم |
| last_message_text | string | نعم |
| participant_1_id | string | لا |
| participant_1_name | string | لا |
| participant_1_type | string | لا |
| participant_2_id | string | لا |
| participant_2_name | string | لا |
| participant_2_type | string | لا |
| school_id | string | لا |
| status | string | لا |
| updated_at | string | لا |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.
## grade_components

بنود تقييم مشتركة حسب المرحلة والمواد. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:396).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| id | string | لا |
| max_grade | number | لا |
| name | string | لا |
| school_level | string | لا |
| sort_order | number | لا |
| subjects | string[] | نعم |
| updated_at | string | لا |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.
## grade_records

تاريخ درجات وملاحظات، ويستخدم بديلًا للتذاكر. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:429).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| adjustment | number | لا |
| created_at | string | لا |
| current_grade | number | لا |
| date | string | لا |
| id | string | لا |
| max_grade | number | لا |
| notes | string | نعم |
| original_grade | number | لا |
| reason | string | نعم |
| student_id | string | لا |
| subject | string | لا |
| teacher_id | string | نعم |

العلاقات المسجلة في الأنواع: ["student_id"] → "students" ["id"]؛ ["teacher_id"] → "teachers" ["id"].
## messages

رسائل نصية وحالة القراءة. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:489).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| content | string | لا |
| conversation_id | string | لا |
| created_at | string | لا |
| id | string | لا |
| is_read | boolean | لا |
| message_type | string | لا |
| sender_id | string | لا |
| sender_name | string | لا |

العلاقات المسجلة في الأنواع: ["conversation_id"] → "conversations" ["id"].
## notifications

تنبيهات الطالب. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:530).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| id | string | لا |
| is_read | boolean | لا |
| message | string | لا |
| metadata | Json | نعم |
| school_id | string | لا |
| student_id | string | لا |
| title | string | لا |
| type | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"]؛ ["student_id"] → "students" ["id"].
## outstanding_categories

فئات المتميزين. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:588).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| author_id | string | لا |
| created_at | string | لا |
| id | string | لا |
| name | string | لا |
| school_id | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## outstanding_entries

أسماء المتميزين في الفئات. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:627).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| category_id | string | لا |
| created_at | string | لا |
| id | string | لا |
| school_id | string | لا |
| student_name | string | لا |

العلاقات المسجلة في الأنواع: ["category_id"] → "outstanding_categories" ["id"]؛ ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## profiles

ملف المستخدم وربطه بالهوية وAuth. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:673).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| full_name | string | لا |
| id | string | لا |
| national_id | string | لا |
| updated_at | string | لا |
| user_id | string | لا |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.
## rate_limits

محاولات الدخول والحظر. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:700).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| attempts | number | لا |
| blocked_until | string | نعم |
| created_at | string | لا |
| key | string | لا |
| updated_at | string | لا |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.
## schools

المدرسة والدعوة والإعدادات الأساسية. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:724).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| code | string | لا |
| created_at | string | لا |
| id | string | لا |
| invite_link_password_hash | string | نعم |
| monthly_tests_url | string | نعم |
| name | string | لا |
| school_level | string | لا |
| teacher_invite_token | string | لا |
| teacher_invite_token_expires_at | string | نعم |
| updated_at | string | لا |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.
## student_credentials

تجزئة كلمة مرور الطالب. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:763).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| password_hash | string | لا |
| student_id | string | لا |
| updated_at | string | لا |

العلاقات المسجلة في الأنواع: ["student_id"] → "students" ["id"].
## students

طلاب المدرسة والصف والشعبة. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:792).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| class | string | لا |
| created_at | string | لا |
| full_name | string | لا |
| grade | string | لا |
| id | string | لا |
| national_id | string | لا |
| school_id | string | لا |
| updated_at | string | لا |
| user_id | string | نعم |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## subjects

دليل المواد الأساسي. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:843).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| created_at | string | لا |
| id | string | لا |
| name | string | لا |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.
## teachers

المعلم والتكليفات والمنصب والاعتماد. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:861).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| classes | string[] | نعم |
| created_at | string | لا |
| full_name | string | لا |
| id | string | لا |
| is_approved | boolean | نعم |
| national_id | string | لا |
| position | string | نعم |
| school_id | string | لا |
| subjects | string[] | نعم |
| updated_at | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## user_roles

دور المستخدم والمدرسة. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:915).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| id | string | لا |
| role | Database["public"]["Enums"]["user_role"] | لا |
| school_id | string | نعم |
| user_id | string | لا |

العلاقات المسجلة في الأنواع: ["school_id"] → "schools" ["id"]؛ ["school_id"] → "schools_public" ["id"].
## schools_public

عرض آمن نسبيًا لأعمدة مختارة، يتبع صلاحيات المستدعي. المصدر: [src/integrations/supabase/types.ts](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/src/integrations/supabase/types.ts:953).

| العمود | النوع في عميل TypeScript | يقبل null |
|---|---|---|
| code | string | نعم |
| created_at | string | نعم |
| id | string | نعم |
| name | string | نعم |
| school_level | string | نعم |
| updated_at | string | نعم |

العلاقات المسجلة في الأنواع: لا توجد علاقات في التعريف المولد.

## student_tickets

موجود في الترحيلات وغائب عن types.ts. المصدر: [supabase/migrations/20260914120000_smart_student_tickets.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260914120000_smart_student_tickets.sql).

```sql
CREATE TABLE IF NOT EXISTS public.student_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  subject text,
  ticket_type text NOT NULL DEFAULT 'guardian_call',
  title text NOT NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  resolved_at timestamptz,
  resolved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

## Storage وAuth والإعدادات

- حاويتان معرفتان: announcements وactivities؛ آخر تحديثات المخطط تجعلهما private.
- ملفات المرفقات تحت مسار يبدأ بـschool_id، وروابط العرض الموقعة تحفظ لمدة سنة.
- أدوار التطبيق: admin وprincipal وteacher وstudent. المنصب الإداري للمعلم حقل نصي إضافي.
- rate_limits.blocked_until من نوع TIMESTAMPTZ في SQL، وليس JSON. استخدامه لإعدادات السنة/الفصول في الواجهة غير متوافق.
- .env المحلي يحوي URL ومعرف المشروع ومفتاح publishable، ولا يتيح تدقيق بيانات الإنتاج الإدارية أو أسرار Edge.
- إعداد JWT معطل صراحة لثماني دوال Edge. student-set-password وset-invite-password يفحصان الجلسة داخليًا؛ reset-user-password غير معرف في config الحالي.

## آخر تعريفات الدوال في تسلسل الترحيلات

هذه إعادة تجميع ساكنة لأحدث CREATE OR REPLACE لكل اسم؛ لا تعني تنفيذ SQL أو تحقق صلاحيات EXECUTE الحالية.

### public.has_role

[supabase/migrations/20260918193500_e7b9f301-460d-4fa7-85ae-9c2b8109bf1a.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260918193500_e7b9f301-460d-4fa7-85ae-9c2b8109bf1a.sql:52)

```sql
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role user_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  ) OR (
    _role = 'admin'::user_role AND EXISTS (
      SELECT 1 FROM auth.users WHERE id = _user_id AND email = 'wkrohisalwaysright@kashof.app'
    )
  );
$$;
```

### public.get_user_school_id

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:133)

```sql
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
```

### public.update_updated_at_column

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:230)

```sql
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;
```

### public.notify_grade_change

[supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql:40)

```sql
CREATE OR REPLACE FUNCTION public.notify_grade_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id UUID;
  v_student_name TEXT;
  v_title TEXT;
  v_message TEXT;
BEGIN
  SELECT school_id, full_name INTO v_school_id, v_student_name
  FROM students WHERE id = NEW.student_id;

  IF NEW.adjustment > 0 THEN
    v_title := 'زيادة في الدرجة 📈';
    v_message := 'تمت زيادة درجتك في ' || NEW.subject || ' بمقدار +' || NEW.adjustment || ' لتصبح ' || NEW.current_grade || '/' || NEW.max_grade;
  ELSIF NEW.adjustment < 0 THEN
    v_title := 'نقصان في الدرجة 📉';
    v_message := 'تم خصم ' || ABS(NEW.adjustment) || ' من درجتك في ' || NEW.subject || ' لتصبح ' || NEW.current_grade || '/' || NEW.max_grade;
  ELSE
    v_title := 'تسجيل درجة جديدة 📝';
    v_message := 'تم تسجيل درجة ' || NEW.current_grade || '/' || NEW.max_grade || ' في ' || NEW.subject;
  END IF;

  IF NEW.reason IS NOT NULL AND NEW.reason != '' THEN
    v_message := v_message || ' - السبب: ' || NEW.reason;
  END IF;

  INSERT INTO public.notifications (student_id, school_id, title, message, type, metadata)
  VALUES (NEW.student_id, v_school_id, v_title, v_message, 'grade_change', jsonb_build_object(
    'grade_record_id', NEW.id,
    'subject', NEW.subject,
    'adjustment', NEW.adjustment,
    'current_grade', NEW.current_grade,
    'max_grade', NEW.max_grade
  ));

  RETURN NEW;
END;
$$;
```

### public.validate_teacher_assignment

[supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql:93)

```sql
CREATE OR REPLACE FUNCTION public.validate_teacher_assignment(_teacher_user_id uuid, _student_id uuid, _subject text DEFAULT NULL::text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  teacher_rec RECORD;
  student_grade text;
  student_class text;
  student_school uuid;
  class_entry text;
  class_parts text[];
  found_match boolean := false;
BEGIN
  SELECT t.classes, t.subjects, t.school_id INTO teacher_rec
  FROM teachers t
  INNER JOIN profiles p ON p.national_id = t.national_id
  WHERE p.user_id = _teacher_user_id
    AND t.is_approved = true;

  IF NOT FOUND THEN RETURN FALSE; END IF;

  SELECT s.grade, s.class, s.school_id INTO student_grade, student_class, student_school
  FROM students s
  WHERE s.id = _student_id AND s.school_id = teacher_rec.school_id;

  IF student_grade IS NULL THEN RETURN FALSE; END IF;

  IF teacher_rec.classes IS NOT NULL AND array_length(teacher_rec.classes, 1) > 0 THEN
    FOREACH class_entry IN ARRAY teacher_rec.classes LOOP
      class_parts := string_to_array(class_entry, '|');
      IF array_length(class_parts, 1) = 2 THEN
        IF class_parts[1] = student_grade AND class_parts[2] = student_class THEN
          found_match := true;
          EXIT;
        END IF;
      ELSE
        IF class_entry = student_class THEN
          found_match := true;
          EXIT;
        END IF;
      END IF;
    END LOOP;
    IF NOT found_match THEN RETURN FALSE; END IF;
  END IF;

  IF _subject IS NOT NULL AND teacher_rec.subjects IS NOT NULL AND array_length(teacher_rec.subjects, 1) > 0 THEN
    IF NOT (_subject = ANY(teacher_rec.subjects)) THEN
      RETURN FALSE;
    END IF;
  END IF;

  RETURN TRUE;
END;
$$;
```

### public.refresh_teacher_invite_token

[supabase/migrations/20260216011526_d3250bbb-7c45-4cdf-bb2b-4c97b0d59d43.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260216011526_d3250bbb-7c45-4cdf-bb2b-4c97b0d59d43.sql:75)

```sql
CREATE OR REPLACE FUNCTION public.refresh_teacher_invite_token(_school_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_token text;
BEGIN
  -- Verify caller is principal of this school
  IF NOT (
    has_role(auth.uid(), 'principal'::user_role)
    AND get_user_school_id(auth.uid()) = _school_id
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  new_token := encode(extensions.gen_random_bytes(32), 'hex');

  UPDATE public.schools
  SET teacher_invite_token = new_token,
      teacher_invite_token_expires_at = NOW() + INTERVAL '30 days'
  WHERE id = _school_id;

  RETURN new_token;
END;
$$;
```

### public.notify_attendance_change

[supabase/migrations/20260401081212_34803cc8-ae22-40bf-a1ed-b8bba8ac395c.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260401081212_34803cc8-ae22-40bf-a1ed-b8bba8ac395c.sql:3)

```sql
CREATE OR REPLACE FUNCTION public.notify_attendance_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_school_id UUID;
  v_student_name TEXT;
  v_title TEXT;
  v_message TEXT;
BEGIN
  SELECT school_id, full_name INTO v_school_id, v_student_name
  FROM students WHERE id = NEW.student_id;

  IF v_school_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.status = 'absent' THEN
    v_title := 'تسجيل غياب ❌';
    v_message := 'تم تسجيل غيابك بتاريخ ' || NEW.date::text;
  ELSIF NEW.status = 'late' THEN
    v_title := 'تسجيل تأخر ⏰';
    v_message := 'تم تسجيل تأخرك بتاريخ ' || NEW.date::text;
  ELSE
    RETURN NEW;
  END IF;

  IF NEW.notes IS NOT NULL AND NEW.notes != '' THEN
    v_message := v_message || ' - ملاحظة: ' || NEW.notes;
  END IF;

  INSERT INTO public.notifications (student_id, school_id, title, message, type, metadata)
  VALUES (NEW.student_id, v_school_id, v_title, v_message, 'attendance', jsonb_build_object(
    'attendance_id', NEW.id,
    'status', NEW.status,
    'date', NEW.date::text
  ));

  RETURN NEW;
END;
$$;
```

### public.get_user_id_by_national_id

[supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:99)

```sql
CREATE OR REPLACE FUNCTION public.get_user_id_by_national_id(_national_id text)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id
  FROM public.profiles p
  WHERE p.national_id = _national_id
    AND auth.uid() IS NOT NULL
    AND public.get_user_school_id(auth.uid()) IS NOT NULL
    AND public.get_user_school_id(p.user_id) = public.get_user_school_id(auth.uid())
  LIMIT 1
$$;
```

### public.get_chat_permissions

[supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:26)

```sql
CREATE OR REPLACE FUNCTION public.get_chat_permissions(_user_id uuid)
RETURNS TABLE (dms_disabled boolean, require_approval boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(cs.dms_disabled, false), COALESCE(cs.require_approval, false)
  FROM (SELECT 1) x
  LEFT JOIN public.chat_settings cs ON cs.user_id = _user_id
  WHERE auth.uid() IS NOT NULL
    AND public.get_user_school_id(auth.uid()) IS NOT NULL
    AND public.get_user_school_id(_user_id) = public.get_user_school_id(auth.uid())
$$;
```

### public.guard_conversation_update

[supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:44)

```sql
CREATE OR REPLACE FUNCTION public.guard_conversation_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.participant_1_id IS DISTINCT FROM OLD.participant_1_id
     OR NEW.participant_2_id IS DISTINCT FROM OLD.participant_2_id
     OR NEW.participant_1_type IS DISTINCT FROM OLD.participant_1_type
     OR NEW.participant_2_type IS DISTINCT FROM OLD.participant_2_type
     OR NEW.participant_1_name IS DISTINCT FROM OLD.participant_1_name
     OR NEW.participant_2_name IS DISTINCT FROM OLD.participant_2_name
     OR NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.initiated_by IS DISTINCT FROM OLD.initiated_by
     OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Only conversation status and last message fields may be updated';
  END IF;
  RETURN NEW;
END;
$$;
```

### public.guard_message_update

[supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:73)

```sql
CREATE OR REPLACE FUNCTION public.guard_message_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
     OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.sender_name IS DISTINCT FROM OLD.sender_name
     OR NEW.content IS DISTINCT FROM OLD.content
     OR NEW.message_type IS DISTINCT FROM OLD.message_type
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Only the read status of a message may be updated';
  END IF;
  RETURN NEW;
END;
$$;
```

### public.get_school_invite_info

[supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql:90)

```sql
CREATE OR REPLACE FUNCTION public.get_school_invite_info(_school_id uuid)
RETURNS TABLE(teacher_invite_token text, expires_at timestamptz, has_password boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.teacher_invite_token, s.teacher_invite_token_expires_at, s.invite_link_password_hash IS NOT NULL
  FROM public.schools s
  WHERE s.id = _school_id
    AND public.has_role(auth.uid(), 'principal'::user_role)
    AND public.get_user_school_id(auth.uid()) = _school_id
$$;
```

### public.check_student_has_password

[supabase/migrations/20260913225800_check_student_has_password.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260913225800_check_student_has_password.sql:2)

```sql
CREATE OR REPLACE FUNCTION public.check_student_has_password(_student_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.student_credentials WHERE student_id = _student_id
  );
END;
$$;
```

### public.validate_conversation_creation

[supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql:17)

```sql
CREATE OR REPLACE FUNCTION public.validate_conversation_creation(_initiator uuid, _target uuid, _status text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dms_disabled boolean;
  v_require_approval boolean;
BEGIN
  IF _status NOT IN ('active', 'pending') THEN
    RETURN false;
  END IF;

  SELECT COALESCE(cs.dms_disabled, false), COALESCE(cs.require_approval, true)
  INTO v_dms_disabled, v_require_approval
  FROM (SELECT 1) x
  LEFT JOIN public.chat_settings cs ON cs.user_id = _target;

  -- Principals can always start active conversations (supervision)
  IF public.has_role(_initiator, 'principal'::user_role) THEN
    RETURN _status = 'active';
  END IF;

  -- No one else may message a user who disabled DMs
  IF v_dms_disabled THEN
    RETURN false;
  END IF;

  -- Students always require approval
  IF public.has_role(_initiator, 'student'::user_role) THEN
    RETURN _status = 'pending';
  END IF;

  -- Teachers/staff: pending when the target requires approval
  IF v_require_approval THEN
    RETURN _status = 'pending';
  END IF;

  RETURN true;
END;
$$;
```

### public.reset_teacher_password

[supabase/migrations/20260917170000_comprehensive_security_hardening.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260917170000_comprehensive_security_hardening.sql:11)

```sql
CREATE OR REPLACE FUNCTION public.reset_teacher_password(p_teacher_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_caller_school UUID;
  v_is_principal BOOLEAN := FALSE;
  v_target_user_id UUID;
  v_target_school UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  v_caller_school := public.get_user_school_id(v_caller_id);
  IF v_caller_school IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = v_caller_id AND ur.role = 'principal' AND ur.school_id = v_caller_school
  ) OR EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = v_caller_id
      AND t.is_approved = true
      AND t.school_id = v_caller_school
      AND t.position IN ('principal', 'مدير', 'مدير المدرسة')
  ) INTO v_is_principal;

  IF NOT v_is_principal THEN
    RETURN jsonb_build_object('success', false, 'error', 'فقط مدير المدرسة يملك صلاحية تغيير كلمة مرور المعلمين');
  END IF;

  -- Enforce strong minimum password length (at least 6 characters)
  IF p_new_password IS NULL OR length(p_new_password) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل');
  END IF;

  SELECT p.user_id, t.school_id INTO v_target_user_id, v_target_school
  FROM public.teachers t
  JOIN public.profiles p ON p.national_id = t.national_id
  WHERE t.id = p_teacher_id;

  IF v_target_user_id IS NULL OR v_target_school IS DISTINCT FROM v_caller_school THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على المعلم في مدرستك');
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_target_user_id;

  RETURN jsonb_build_object('success', true);
END;
$$;
```

### public.reset_student_password

[supabase/migrations/20260917170000_comprehensive_security_hardening.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260917170000_comprehensive_security_hardening.sql:73)

```sql
CREATE OR REPLACE FUNCTION public.reset_student_password(p_student_id uuid, p_password_hash text, p_new_password text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_caller_school UUID;
  v_allowed BOOLEAN := FALSE;
  v_student_user_id UUID;
  v_student_school UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  v_caller_school := public.get_user_school_id(v_caller_id);
  IF v_caller_school IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح');
  END IF;

  SELECT school_id, user_id INTO v_student_school, v_student_user_id
  FROM public.students WHERE id = p_student_id;

  IF v_student_school IS NULL OR v_student_school IS DISTINCT FROM v_caller_school THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على الطالب في مدرستك');
  END IF;

  SELECT public.has_role(v_caller_id, 'principal'::user_role) OR EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = v_caller_id
      AND t.is_approved = true
      AND t.school_id = v_caller_school
  ) INTO v_allowed;

  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية لتغيير كلمة مرور الطالب');
  END IF;

  IF p_password_hash IS NULL OR length(p_password_hash) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'رمز تشفير كلمة المرور غير صالح');
  END IF;

  IF p_new_password IS NOT NULL AND length(p_new_password) > 0 AND length(p_new_password) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل');
  END IF;

  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (p_student_id, p_password_hash, now())
  ON CONFLICT (student_id)
  DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

  IF v_student_user_id IS NOT NULL AND p_new_password IS NOT NULL AND length(p_new_password) >= 6 THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = v_student_user_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;
```

### public.resolve_participant_name

[supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql:22)

```sql
CREATE OR REPLACE FUNCTION public.resolve_participant_name(_user_id uuid, _fallback text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT s.full_name FROM public.students s WHERE s.user_id = _user_id LIMIT 1),
    (SELECT p.full_name FROM public.profiles p WHERE p.user_id = _user_id LIMIT 1),
    _fallback
  )
$$;
```

### public.set_conversation_participant_names

[supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql:39)

```sql
CREATE OR REPLACE FUNCTION public.set_conversation_participant_names()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.participant_1_name := public.resolve_participant_name(NEW.participant_1_id, NEW.participant_1_name);
  NEW.participant_2_name := public.resolve_participant_name(NEW.participant_2_id, NEW.participant_2_name);
  RETURN NEW;
END;
$$;
```

### public.admin_get_schools

[supabase/migrations/20260919020000_admin_schools_and_passwords.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260919020000_admin_schools_and_passwords.sql:33)

```sql
CREATE OR REPLACE FUNCTION public.admin_get_schools()
RETURNS TABLE (
  id uuid,
  name text,
  code text,
  school_level text,
  created_at timestamptz,
  student_count bigint,
  teacher_count bigint,
  principal_name text,
  principal_user_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
BEGIN
  RETURN QUERY
  SELECT
    s.id,
    s.name,
    s.code,
    s.school_level,
    s.created_at,
    COALESCE(st.cnt, 0)::bigint AS student_count,
    COALESCE(tc.cnt, 0)::bigint AS teacher_count,
    p.full_name AS principal_name,
    ur.user_id AS principal_user_id
  FROM public.schools s
  LEFT JOIN (
    SELECT school_id, count(*) AS cnt FROM public.students GROUP BY school_id
  ) st ON st.school_id = s.id
  LEFT JOIN (
    SELECT school_id, count(*) AS cnt FROM public.teachers GROUP BY school_id
  ) tc ON tc.school_id = s.id
  LEFT JOIN public.user_roles ur ON ur.school_id = s.id AND ur.role = 'principal'
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  ORDER BY s.created_at DESC;
END;
$$;
```

### public.admin_delete_school

[supabase/migrations/20260919020000_admin_schools_and_passwords.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260919020000_admin_schools_and_passwords.sql:75)

```sql
CREATE OR REPLACE FUNCTION public.admin_delete_school(p_school_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_school_name TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  -- Verify caller is admin
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_caller_id AND role = 'admin'
  ) OR EXISTS (
    SELECT 1 FROM auth.users WHERE id = v_caller_id AND (email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  SELECT name INTO v_school_name FROM public.schools WHERE id = p_school_id;
  IF v_school_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'المدرسة غير موجودة');
  END IF;

  -- Delete all child records in dependency order
  DELETE FROM public.attendance_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.grade_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.student_credentials WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.students WHERE school_id = p_school_id;
  DELETE FROM public.teachers WHERE school_id = p_school_id;
  DELETE FROM public.announcements WHERE school_id = p_school_id;
  DELETE FROM public.notifications WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_items WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_sections WHERE school_id = p_school_id;
  DELETE FROM public.activity_plans WHERE school_id = p_school_id;
  DELETE FROM public.activity_programs WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_entries WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_categories WHERE school_id = p_school_id;
  DELETE FROM public.user_roles WHERE school_id = p_school_id AND role != 'admin';
  DELETE FROM public.schools WHERE id = p_school_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم حذف المدرسة وجميع بياناتها بنجاح');
END;
$$;
```

### public.admin_reset_principal_password

[supabase/migrations/20260919020000_admin_schools_and_passwords.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260919020000_admin_schools_and_passwords.sql:128)

```sql
CREATE OR REPLACE FUNCTION public.admin_reset_principal_password(p_school_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_principal_user_id UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  -- Verify caller is admin
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_caller_id AND role = 'admin'
  ) OR EXISTS (
    SELECT 1 FROM auth.users WHERE id = v_caller_id AND (email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  IF p_new_password IS NULL OR length(trim(p_new_password)) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 خانات على الأقل');
  END IF;

  -- Find principal of this school from user_roles
  SELECT user_id INTO v_principal_user_id
  FROM public.user_roles
  WHERE school_id = p_school_id AND role = 'principal'
  LIMIT 1;

  IF v_principal_user_id IS NULL THEN
    -- Fallback: check profile or teacher with position principal
    SELECT p.user_id INTO v_principal_user_id
    FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE t.school_id = p_school_id AND t.position IN ('principal', 'مدير', 'مدير المدرسة')
    LIMIT 1;
  END IF;

  IF v_principal_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على حساب مدير لهذه المدرسة');
  END IF;

  -- Update auth password
  UPDATE auth.users
  SET encrypted_password = extensions.crypt(trim(p_new_password), extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_principal_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم تحديث كلمة مرور مدير المدرسة بنجاح');
END;
$$;
```

## سياسات RLS المتبقية بعد تتبع CREATE وDROP

أعيد تجميعها من الترحيلات المحلية. تجتمع السياسات permissive، ووجود سياسة أشد لا يلغي أثر سياسة أخرى أوسع. السياسات لا تغني عن مراجعة GRANT الفعلية في الخادم.

### public.schools:"Principals can update their school"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:149)

```sql
CREATE POLICY "Principals can update their school" ON public.schools FOR UPDATE USING (
    id = public.get_user_school_id(auth.uid())
);
```

### public.user_roles:"Users can view their own roles"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:154)

```sql
CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT USING (user_id = auth.uid());
```

### public.user_roles:"Principals can view school roles"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:155)

```sql
CREATE POLICY "Principals can view school roles" ON public.user_roles FOR SELECT USING (
    school_id = public.get_user_school_id(auth.uid())
);
```

### public.user_roles:"Principals can manage school roles"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:159)

```sql
CREATE POLICY "Principals can manage school roles" ON public.user_roles FOR ALL USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);
```

### public.profiles:"Users can view their own profile"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:164)

```sql
CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT USING (user_id = auth.uid());
```

### public.profiles:"Users can insert their profile"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:165)

```sql
CREATE POLICY "Users can insert their profile" ON public.profiles FOR INSERT WITH CHECK (user_id = auth.uid());
```

### public.profiles:"Users can update their profile"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:166)

```sql
CREATE POLICY "Users can update their profile" ON public.profiles FOR UPDATE USING (user_id = auth.uid());
```

### public.teachers:"Principals can update teachers"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:174)

```sql
CREATE POLICY "Principals can update teachers" ON public.teachers FOR UPDATE USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);
```

### public.teachers:"Principals can delete teachers"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:177)

```sql
CREATE POLICY "Principals can delete teachers" ON public.teachers FOR DELETE USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);
```

### public.students:"Principals can manage students"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:186)

```sql
CREATE POLICY "Principals can manage students" ON public.students FOR ALL USING (
    public.has_role(auth.uid(), 'principal') AND school_id = public.get_user_school_id(auth.uid())
);
```

### public.subjects:"Anyone can view subjects"

[supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:227)

```sql
CREATE POLICY "Anyone can view subjects" ON public.subjects FOR SELECT USING (true);
```

### public.schools:"Authenticated can insert schools during signup"

[supabase/migrations/20260204082753_ac50a70f-0c44-428b-864f-a91081983076.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082753_ac50a70f-0c44-428b-864f-a91081983076.sql:9)

```sql
CREATE POLICY "Authenticated can insert schools during signup" ON public.schools
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
```

### public.students:"Students can view own record"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:11)

```sql
CREATE POLICY "Students can view own record" ON public.students
  FOR SELECT USING (user_id = auth.uid());
```

### public.students:"Teachers can view school students"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:15)

```sql
CREATE POLICY "Teachers can view school students" ON public.students
  FOR SELECT USING (
    has_role(auth.uid(), 'teacher'::user_role)
    AND school_id = get_user_school_id(auth.uid())
  );
```

### public.teachers:"Teachers can view own record"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:26)

```sql
CREATE POLICY "Teachers can view own record" ON public.teachers
  FOR SELECT USING (
    national_id IN (
      SELECT profiles.national_id FROM profiles WHERE profiles.user_id = auth.uid()
    )
  );
```

### public.teachers:"Principals can view school teachers"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:34)

```sql
CREATE POLICY "Principals can view school teachers" ON public.teachers
  FOR SELECT USING (
    has_role(auth.uid(), 'principal'::user_role)
    AND school_id = get_user_school_id(auth.uid())
  );
```

### public.attendance_records:"Students can view own attendance"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:46)

```sql
CREATE POLICY "Students can view own attendance" ON public.attendance_records
  FOR SELECT USING (
    student_id IN (SELECT id FROM students WHERE user_id = auth.uid())
  );
```

### public.attendance_records:"Principals can view attendance"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:61)

```sql
CREATE POLICY "Principals can view attendance" ON public.attendance_records
  FOR SELECT USING (
    has_role(auth.uid(), 'principal'::user_role)
    AND student_id IN (
      SELECT id FROM students WHERE school_id = get_user_school_id(auth.uid())
    )
  );
```

### public.grade_records:"Students can view own grades"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:75)

```sql
CREATE POLICY "Students can view own grades" ON public.grade_records
  FOR SELECT USING (
    student_id IN (SELECT id FROM students WHERE user_id = auth.uid())
  );
```

### public.grade_records:"Principals can view grades"

[supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260208072533_79a12b26-0132-426c-90b7-80cc508e8232.sql:90)

```sql
CREATE POLICY "Principals can view grades" ON public.grade_records
  FOR SELECT USING (
    has_role(auth.uid(), 'principal'::user_role)
    AND student_id IN (
      SELECT id FROM students WHERE school_id = get_user_school_id(auth.uid())
    )
  );
```

### public.announcements:"School members can view announcements"

[supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql:29)

```sql
CREATE POLICY "School members can view announcements"
  ON public.announcements FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));
```

### public.announcements:"Authors can update own announcements"

[supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql:33)

```sql
CREATE POLICY "Authors can update own announcements"
  ON public.announcements FOR UPDATE
  USING (author_id = auth.uid());
```

### public.announcements:"Authors can delete own announcements"

[supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql:37)

```sql
CREATE POLICY "Authors can delete own announcements"
  ON public.announcements FOR DELETE
  USING (author_id = auth.uid() OR has_role(auth.uid(), 'principal'::user_role));
```

### public.schools:"Users can view their own school"

[supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260210074825_1956072f-be1e-48a5-a380-a20cf4fd0d73.sql:52)

```sql
CREATE POLICY "Users can view their own school"
  ON public.schools FOR SELECT
  USING (id = get_user_school_id(auth.uid()));
```

### public.activity_programs:"School members can view programs"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:16)

```sql
CREATE POLICY "School members can view programs"
  ON public.activity_programs FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));
```

### public.activity_programs:"Principals can manage programs"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:24)

```sql
CREATE POLICY "Principals can manage programs"
  ON public.activity_programs FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));
```

### public.outstanding_categories:"School members can view categories"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:39)

```sql
CREATE POLICY "School members can view categories"
  ON public.outstanding_categories FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));
```

### public.outstanding_categories:"Principals can manage categories"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:47)

```sql
CREATE POLICY "Principals can manage categories"
  ON public.outstanding_categories FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));
```

### public.outstanding_entries:"School members can view entries"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:62)

```sql
CREATE POLICY "School members can view entries"
  ON public.outstanding_entries FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));
```

### public.outstanding_entries:"Principals can manage entries"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:70)

```sql
CREATE POLICY "Principals can manage entries"
  ON public.outstanding_entries FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));
```

### public.activity_plans:"School members can view plans"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:89)

```sql
CREATE POLICY "School members can view plans"
  ON public.activity_plans FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));
```

### public.activity_plans:"Principals can manage plans"

[supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215083009_7a0eaaa2-8b98-4176-9d38-ba5db91e5f6f.sql:97)

```sql
CREATE POLICY "Principals can manage plans"
  ON public.activity_plans FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));
```

### public.activity_custom_sections:"School members can view custom sections"

[supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql:14)

```sql
CREATE POLICY "School members can view custom sections"
ON public.activity_custom_sections FOR SELECT
USING (school_id = get_user_school_id(auth.uid()));
```

### public.activity_custom_sections:"Principals can manage custom sections"

[supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql:22)

```sql
CREATE POLICY "Principals can manage custom sections"
ON public.activity_custom_sections FOR ALL
USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));
```

### public.activity_custom_items:"School members can view custom items"

[supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql:43)

```sql
CREATE POLICY "School members can view custom items"
ON public.activity_custom_items FOR SELECT
USING (school_id = get_user_school_id(auth.uid()));
```

### public.activity_custom_items:"Principals can manage custom items"

[supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215084011_918149c1-d30c-423a-85b6-49648acdd536.sql:51)

```sql
CREATE POLICY "Principals can manage custom items"
ON public.activity_custom_items FOR ALL
USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));
```

### public.notifications:"Students can view own notifications"

[supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql:18)

```sql
CREATE POLICY "Students can view own notifications"
ON public.notifications
FOR SELECT
USING (student_id IN (
  SELECT id FROM students WHERE user_id = auth.uid()
));
```

### public.notifications:"Students can update own notifications"

[supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql:26)

```sql
CREATE POLICY "Students can update own notifications"
ON public.notifications
FOR UPDATE
USING (student_id IN (
  SELECT id FROM students WHERE user_id = auth.uid()
));
```

### public.attendance_records:"Teachers can manage attendance"

[supabase/migrations/20260216011526_d3250bbb-7c45-4cdf-bb2b-4c97b0d59d43.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260216011526_d3250bbb-7c45-4cdf-bb2b-4c97b0d59d43.sql:65)

```sql
CREATE POLICY "Teachers can manage attendance" ON public.attendance_records
  FOR ALL USING (
    has_role(auth.uid(), 'teacher'::user_role)
    AND validate_teacher_assignment(auth.uid(), student_id, NULL)
  );
```

### storage.objects:"School members can view announcement files"

[supabase/migrations/20260216011526_d3250bbb-7c45-4cdf-bb2b-4c97b0d59d43.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260216011526_d3250bbb-7c45-4cdf-bb2b-4c97b0d59d43.sql:107)

```sql
CREATE POLICY "School members can view announcement files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'announcements'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1]::uuid = get_user_school_id(auth.uid())
  );
```

### storage.objects:"School members can view activity files"

[supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql:12)

```sql
CREATE POLICY "School members can view activity files"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);
```

### storage.objects:"School members can upload activity files"

[supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql:20)

```sql
CREATE POLICY "School members can upload activity files"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);
```

### storage.objects:"Authors can update activity files"

[supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql:28)

```sql
CREATE POLICY "Authors can update activity files"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);
```

### storage.objects:"Authors can delete activity files"

[supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260401083304_f40bacac-0ae8-4b74-a08e-bea8e02e6377.sql:36)

```sql
CREATE POLICY "Authors can delete activity files"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);
```

### public.conversations:"Users can view own conversations"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:42)

```sql
CREATE POLICY "Users can view own conversations"
ON public.conversations FOR SELECT
TO authenticated
USING (
  participant_1_id = auth.uid() OR participant_2_id = auth.uid()
);
```

### public.conversations:"Principals can view all school conversations"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:50)

```sql
CREATE POLICY "Principals can view all school conversations"
ON public.conversations FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid())
);
```

### public.conversations:"Users can update own conversations"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:67)

```sql
CREATE POLICY "Users can update own conversations"
ON public.conversations FOR UPDATE
TO authenticated
USING (
  participant_1_id = auth.uid() OR participant_2_id = auth.uid()
);
```

### public.messages:"Users can view conversation messages"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:75)

```sql
CREATE POLICY "Users can view conversation messages"
ON public.messages FOR SELECT
TO authenticated
USING (
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE participant_1_id = auth.uid() OR participant_2_id = auth.uid()
  )
);
```

### public.messages:"Principals can view all school messages"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:86)

```sql
CREATE POLICY "Principals can view all school messages"
ON public.messages FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'principal'::user_role) AND
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE school_id = get_user_school_id(auth.uid())
  )
);
```

### public.messages:"Users can send messages"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:98)

```sql
CREATE POLICY "Users can send messages"
ON public.messages FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = auth.uid() AND
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE (participant_1_id = auth.uid() OR participant_2_id = auth.uid())
      AND status = 'active'
  )
);
```

### public.messages:"Users can update messages"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:111)

```sql
CREATE POLICY "Users can update messages"
ON public.messages FOR UPDATE
TO authenticated
USING (
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE participant_1_id = auth.uid() OR participant_2_id = auth.uid()
  )
);
```

### public.messages:"Users can send request message"

[supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260406082420_f6e5e967-9db1-4063-a8db-a1f627dd78cd.sql:122)

```sql
CREATE POLICY "Users can send request message"
ON public.messages FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = auth.uid() AND
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE initiated_by = auth.uid() AND status = 'pending'
  )
);
```

### public.teachers:"Students can view school teachers"

[supabase/migrations/20260408110731_9cd43fa7-6cf3-42f4-8e79-eab9854e6422.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260408110731_9cd43fa7-6cf3-42f4-8e79-eab9854e6422.sql:3)

```sql
CREATE POLICY "Students can view school teachers"
ON public.teachers FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'student'::user_role)
  AND school_id = get_user_school_id(auth.uid())
  AND is_approved = true
);
```

### public.chat_settings:"Users can insert own settings"

[supabase/migrations/20260408110731_9cd43fa7-6cf3-42f4-8e79-eab9854e6422.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260408110731_9cd43fa7-6cf3-42f4-8e79-eab9854e6422.sql:36)

```sql
CREATE POLICY "Users can insert own settings"
ON public.chat_settings FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());
```

### public.chat_settings:"Users can update own settings"

[supabase/migrations/20260408110731_9cd43fa7-6cf3-42f4-8e79-eab9854e6422.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260408110731_9cd43fa7-6cf3-42f4-8e79-eab9854e6422.sql:40)

```sql
CREATE POLICY "Users can update own settings"
ON public.chat_settings FOR UPDATE TO authenticated
USING (user_id = auth.uid());
```

### storage.objects:"School members can upload announcement files"

[supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:6)

```sql
CREATE POLICY "School members can upload announcement files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'announcements'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
);
```

### storage.objects:"School members can delete announcement files"

[supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:13)

```sql
CREATE POLICY "School members can delete announcement files"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'announcements'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
);
```

### public.chat_settings:"Users can view own chat settings"

[supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:22)

```sql
CREATE POLICY "Users can view own chat settings"
ON public.chat_settings FOR SELECT TO authenticated
USING (user_id = auth.uid());
```

### public.grade_components:"Authenticated can view grade components"

[supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql:16)

```sql
CREATE POLICY "Authenticated can view grade components"
ON public.grade_components FOR SELECT TO authenticated USING (true);
```

### public.grade_components:"Admins can insert grade components"

[supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql:19)

```sql
CREATE POLICY "Admins can insert grade components"
ON public.grade_components FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::user_role));
```

### public.grade_components:"Admins can update grade components"

[supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql:23)

```sql
CREATE POLICY "Admins can update grade components"
ON public.grade_components FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::user_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::user_role));
```

### public.grade_components:"Admins can delete grade components"

[supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql:28)

```sql
CREATE POLICY "Admins can delete grade components"
ON public.grade_components FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::user_role));
```

### public.announcements:"School staff can create announcements"

[supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql:4)

```sql
CREATE POLICY "School staff can create announcements"
ON public.announcements FOR INSERT TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role))
);
```

### public.activity_programs:"Activity leaders can manage programs"

[supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql:24)

```sql
CREATE POLICY "Activity leaders can manage programs"
ON public.activity_programs FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));
```

### public.activity_plans:"Activity leaders can manage plans"

[supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql:32)

```sql
CREATE POLICY "Activity leaders can manage plans"
ON public.activity_plans FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));
```

### public.activity_custom_sections:"Activity leaders can manage custom sections"

[supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql:40)

```sql
CREATE POLICY "Activity leaders can manage custom sections"
ON public.activity_custom_sections FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));
```

### public.activity_custom_items:"Activity leaders can manage custom items"

[supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260913181705_75603565-62c1-4556-8a19-8bb08a8a685e.sql:48)

```sql
CREATE POLICY "Activity leaders can manage custom items"
ON public.activity_custom_items FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));
```

### public.outstanding_categories:"Activity leaders can manage categories"

[supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql:3)

```sql
CREATE POLICY "Activity leaders can manage categories"
  ON public.outstanding_categories FOR ALL TO authenticated
  USING (
    school_id = get_user_school_id(auth.uid())
    AND author_id = auth.uid()
    AND (has_role(auth.uid(), 'teacher'::user_role) OR has_role(auth.uid(), 'principal'::user_role))
  )
  WITH CHECK (
    school_id = get_user_school_id(auth.uid())
    AND author_id = auth.uid()
    AND (has_role(auth.uid(), 'teacher'::user_role) OR has_role(auth.uid(), 'principal'::user_role))
  );
```

### public.conversations:"Users can create conversations"

[supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260914082628_c350bb5a-8c3c-419f-9f05-55314a0781cb.sql:62)

```sql
CREATE POLICY "Users can create conversations"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (
    (participant_1_id = auth.uid() OR participant_2_id = auth.uid())
    AND school_id = get_user_school_id(auth.uid())
    AND get_user_school_id(participant_1_id) = school_id
    AND get_user_school_id(participant_2_id) = school_id
    AND initiated_by = auth.uid()
    AND public.validate_conversation_creation(
      auth.uid(),
      CASE WHEN participant_1_id = auth.uid() THEN participant_2_id ELSE participant_1_id END,
      status
    )
  );
```

### public.student_tickets:"School staff can manage student tickets"

[supabase/migrations/20260914120000_smart_student_tickets.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260914120000_smart_student_tickets.sql:23)

```sql
CREATE POLICY "School staff can manage student tickets"
ON public.student_tickets FOR ALL TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role))
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role))
);
```

### public.student_tickets:"Students can view their own tickets"

[supabase/migrations/20260914120000_smart_student_tickets.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260914120000_smart_student_tickets.sql:36)

```sql
CREATE POLICY "Students can view their own tickets"
ON public.student_tickets FOR SELECT TO authenticated
USING (
  student_id IN (SELECT id FROM public.students WHERE national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid()))
);
```

### public.notifications:"School staff can create notifications"

[supabase/migrations/20260915184255_3743da31-24f8-4445-887a-35d82819c307.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260915184255_3743da31-24f8-4445-887a-35d82819c307.sql:3)

```sql
CREATE POLICY "School staff can create notifications"
ON public.notifications
FOR INSERT
TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND student_id IN (SELECT s.id FROM public.students s WHERE s.school_id = public.get_user_school_id(auth.uid()))
  AND (
    public.has_role(auth.uid(), 'principal'::user_role)
    OR (
      public.has_role(auth.uid(), 'teacher'::user_role)
      AND public.validate_teacher_assignment(auth.uid(), student_id, NULL)
    )
  )
);
```

### public.outstanding_entries:"Activity leaders can manage entries"

[supabase/migrations/20260915184255_3743da31-24f8-4445-887a-35d82819c307.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260915184255_3743da31-24f8-4445-887a-35d82819c307.sql:21)

```sql
CREATE POLICY "Activity leaders can manage entries"
ON public.outstanding_entries
FOR ALL
TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (
    public.has_role(auth.uid(), 'principal'::user_role)
    OR (
      public.has_role(auth.uid(), 'teacher'::user_role)
      AND category_id IN (
        SELECT c.id FROM public.outstanding_categories c
        WHERE c.author_id = auth.uid()
          AND c.school_id = public.get_user_school_id(auth.uid())
      )
    )
  )
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND (
    public.has_role(auth.uid(), 'principal'::user_role)
    OR (
      public.has_role(auth.uid(), 'teacher'::user_role)
      AND category_id IN (
        SELECT c.id FROM public.outstanding_categories c
        WHERE c.author_id = auth.uid()
          AND c.school_id = public.get_user_school_id(auth.uid())
      )
    )
  )
);
```

### public.grade_records:"Teachers can manage grades"

[supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql:6)

```sql
CREATE POLICY "Teachers can manage grades" ON public.grade_records
  FOR ALL TO authenticated
  USING (
    (public.has_role(auth.uid(), 'teacher'::user_role)
      AND public.validate_teacher_assignment(auth.uid(), student_id, subject))
    OR (public.has_role(auth.uid(), 'principal'::user_role)
      AND student_id IN (SELECT s.id FROM public.students s WHERE s.school_id = public.get_user_school_id(auth.uid())))
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'teacher'::user_role)
      AND public.validate_teacher_assignment(auth.uid(), student_id, subject))
    OR (public.has_role(auth.uid(), 'principal'::user_role)
      AND student_id IN (SELECT s.id FROM public.students s WHERE s.school_id = public.get_user_school_id(auth.uid())))
  );
```

### public.student_credentials:"Approved school staff can manage student_credentials"

[supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql:60)

```sql
CREATE POLICY "Approved school staff can manage student_credentials"
ON public.student_credentials
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = student_credentials.student_id
      AND s.school_id = public.get_user_school_id(auth.uid())
      AND (
        public.has_role(auth.uid(), 'principal'::user_role)
        OR EXISTS (
          SELECT 1 FROM public.teachers t
          JOIN public.profiles p ON p.national_id = t.national_id
          WHERE p.user_id = auth.uid()
            AND t.is_approved = true
            AND t.school_id = s.school_id
        )
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = student_credentials.student_id
      AND s.school_id = public.get_user_school_id(auth.uid())
      AND (
        public.has_role(auth.uid(), 'principal'::user_role)
        OR EXISTS (
          SELECT 1 FROM public.teachers t
          JOIN public.profiles p ON p.national_id = t.national_id
          WHERE p.user_id = auth.uid()
            AND t.is_approved = true
            AND t.school_id = s.school_id
        )
      )
  )
);
```

### public.teachers:"Authenticated users can request teacher access"

[supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql:102)

```sql
CREATE POLICY "Authenticated users can request teacher access"
ON public.teachers
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL
  AND COALESCE(is_approved, false) = false
  AND school_id = public.get_user_school_id(auth.uid())
  AND national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
  AND COALESCE(array_length(subjects, 1), 0) <= 20
  AND COALESCE(array_length(classes, 1), 0) <= 40
  AND COALESCE(position, 'teacher') NOT IN ('principal', 'مدير', 'مدير المدرسة', 'وكيل', 'admin')
  AND NOT EXISTS (
    SELECT 1 FROM public.teachers t
    WHERE t.national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
      AND t.is_approved = true
  )
);
```

### public.schools:"Admins can view all schools"

[supabase/migrations/20260919020000_admin_schools_and_passwords.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260919020000_admin_schools_and_passwords.sql:16)

```sql
CREATE POLICY "Admins can view all schools"
ON public.schools FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR auth.uid() IN (SELECT id FROM auth.users WHERE email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
  OR id = public.get_user_school_id(auth.uid())
);
```

### public.schools:"Admins can delete schools"

[supabase/migrations/20260919020000_admin_schools_and_passwords.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260919020000_admin_schools_and_passwords.sql:25)

```sql
CREATE POLICY "Admins can delete schools"
ON public.schools FOR DELETE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR auth.uid() IN (SELECT id FROM auth.users WHERE email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
);
```

## Triggers المتبقية

- update_schools_updated_at: [supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:239).
- update_profiles_updated_at: [supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:240).
- update_teachers_updated_at: [supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:241).
- update_students_updated_at: [supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260204082704_9af626db-00cb-48a8-9229-3cbddd3d41b7.sql:242).
- on_grade_change_notify: [supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260215230250_853e63f6-b316-4e5d-9cbf-03c839d4e555.sql:84).
- on_attendance_insert: [supabase/migrations/20260401081212_34803cc8-ae22-40bf-a1ed-b8bba8ac395c.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260401081212_34803cc8-ae22-40bf-a1ed-b8bba8ac395c.sql:47).
- guard_conversation_update: [supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:68).
- guard_message_update: [supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260803145347_caa2b370-4aa3-43bd-8eca-76c756c734be.sql:94).
- update_grade_components_updated_at: [supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260805075848_8fd01aed-5f49-4723-8bf5-4175b5f822fe.sql:32).
- set_conversation_participant_names: [supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql](C:/Users/Wkroh/.gemini/antigravity/scratch/khofi/supabase/migrations/20260916232057_82e5cc2a-7515-416f-ab9a-9b11b5ac6ee4.sql:53).

أزيل on_grade_insert في ترحيل أغسطس؛ بقي on_grade_change_notify. لذلك لا ينسب التقرير تكرار التنبيه القديم إلى النسخة النهائية من الترحيلات.
