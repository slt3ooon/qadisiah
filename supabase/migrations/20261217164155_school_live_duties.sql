begin;

create table public.school_duty_templates (
  id text primary key,
  title text not null,
  groups jsonb not null,
  records jsonb not null
);

create table public.school_duty_assignments (
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  duty_role text not null references public.school_duty_templates(id),
  primary key (school_id, teacher_id, duty_role),
  check (duty_role <> 'principal')
);

create table public.school_duty_progress (
  school_id uuid not null references public.schools(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  duty_role text not null references public.school_duty_templates(id),
  task_key text not null,
  status text not null check (status in ('todo','in_progress','done')),
  note text not null default '' check (length(note) <= 500),
  primary key (school_id, owner_id, duty_role, task_key)
);

alter table public.school_duty_templates enable row level security;
alter table public.school_duty_assignments enable row level security;
alter table public.school_duty_progress enable row level security;
revoke all on public.school_duty_templates, public.school_duty_assignments, public.school_duty_progress
  from public, anon, authenticated;

-- Duty templates from Qadisiyah Live. Task keys retain the original group and item indices.
insert into public.school_duty_templates(id, title, groups, records) values
  ('principal', 'مدير المدرسة', $groups$[
    {"title":"بداية العام","items":[
      "اعتماد الخطة التشغيلية للمدرسة وأهدافها ومؤشراتها",
      "توزيع المهام والأعباء على منسوبي المدرسة وتشكيل اللجان والمجالس",
      "التأكد من جاهزية المبنى والمرافق والتجهيزات قبل بدء الدراسة",
      "اعتماد الجداول الدراسية وخطة المناوبة والإشراف",
      "اعتماد خطة برنامج التوعية الفكرية",
      "اعتماد ميزانية المدرسة وأوجه صرفها"
    ]},
    {"title":"أسبوعي / مستمر","items":[
      "زيارات صفية للمعلمين وتقديم التغذية الراجعة",
      "متابعة الحضور والانضباط للطلاب والمنسوبين",
      "متابعة التعليم الإلكتروني ومنصة مدرستي",
      "الإشراف على الطابور الصباحي والإذاعة والنشيد الوطني",
      "التنسيق مع المشرفين التربويين وتنفيذ توصياتهم",
      "حوكمة حسابات المدرسة في وسائل التواصل"
    ]},
    {"title":"شهري / فصلي","items":[
      "تحليل نتائج تعلّم الطلاب ووضع خطط التحسين",
      "عقد اجتماعات المجالس واللجان وتوثيق محاضرها",
      "عقد مجالس الآباء والشراكة مع الأسرة",
      "رفع تقارير برنامج التوعية الفكرية لمكتب التعليم"
    ]},
    {"title":"نهاية العام","items":[
      "تقويم أداء المنسوبين وفق مؤشرات الأداء",
      "تقرير إنجاز الخطة التشغيلية ومؤشراتها",
      "إقفال العهد والميزانية ورفع الاحتياجات للعام القادم"
    ]}
  ]$groups$::jsonb, $records$["الخطة التشغيلية","سجل الزيارات الصفية","محاضر المجالس واللجان","سجل التوعية الفكرية","تقويم الأداء الوظيفي"]$records$::jsonb),
  ('vice', 'وكيل المدرسة', $groups$[
    {"title":"شؤون الطلاب","items":[
      "قبول وتسجيل الطلاب ونقل ملفاتهم واستكمال بياناتهم في نور",
      "متابعة الحضور والغياب والتأخر والتواصل مع أولياء الأمور",
      "تطبيق قواعد السلوك والمواظبة ومتابعة المخالفات",
      "توزيع المعلمين على النشاط اللاصفي ومتابعة برامجه",
      "متابعة رصد الدرجات في النظام في مواعيدها",
      "عقد مجالس الآباء بالتنسيق مع الموجه الطلابي"
    ]},
    {"title":"الشؤون التعليمية","items":[
      "إعداد الجداول الدراسية وتوزيع الأنصبة",
      "حصص الانتظار وتغطية غياب المعلمين",
      "متابعة تقويم أداء المعلمين ومؤشراتهم",
      "تحليل نتائج التحصيل وتنفيذ الحصص العلاجية",
      "حصر الاحتياجات التدريبية للمعلمين",
      "متابعة التعليم الإلكتروني وأدوات التقويم"
    ]},
    {"title":"الشؤون المدرسية","items":[
      "ملفات المنسوبين: المباشرة والإجازات والغياب",
      "متابعة الصيانة والنظافة والمقصف والمستودع",
      "متطلبات الأمن والسلامة والتدريب على الإخلاء",
      "الإبلاغ عن الحوادث في نظام بلاغات الأمن والسلامة",
      "متابعة مصادر التعلم والمختبرات والتقنية"
    ]}
  ]$groups$::jsonb, $records$["سجل الغياب والتأخر","سجل حصص الانتظار","ملفات الطلاب","ملفات المنسوبين","سجل الأمن والسلامة"]$records$::jsonb),
  ('activity', 'رائد النشاط', $groups$[
    {"title":"قبل بداية الفصل","items":[
      "إعداد الخطة التشغيلية للنشاط موزعة على الأسابيع الدراسية",
      "إدراج حصص النشاط في منصة مدرستي",
      "إشراك الطلاب في التخطيط للبرامج وحصر ميولهم",
      "تقدير ميزانية النشاط واحتياجاته",
      "تشكيل الأندية الطلابية"
    ]},
    {"title":"خلال الفصل","items":[
      "تنفيذ البرامج والأندية ومتابعتها",
      "التنسيق مع المعلمين في النشاط اللاصفي",
      "تنظيم المسابقات والدوريات والمناسبات الرياضية بين المدارس",
      "إعداد الطلاب للمسابقات الوطنية",
      "تفعيل العمل التطوعي والشراكات المجتمعية",
      "التأكد من اشتراطات السلامة في الأنشطة",
      "المناوبة والإشراف اليومي وحصص الانتظار"
    ]},
    {"title":"نهاية الفصل","items":[
      "رفع تقرير النشاط للوكيل",
      "تقويم البرامج باستبانات رضا",
      "تكريم الطلاب المتميزين في النشاط"
    ]}
  ]$groups$::jsonb, $records$["خطة النشاط","سجل الأندية","تقارير البرامج بالصور","سجل التطوع","استبانات التقويم"]$records$::jsonb),
  ('counselor', 'الموجه الطلابي', $groups$[
    {"title":"بداية العام","items":[
      "إعداد خطة التوجيه السنوية موزعة على الأسابيع",
      "تنفيذ برنامج التهيئة الإرشادية للطلاب المستجدين",
      "تشكيل لجنة التوجيه وعقد اجتماعها الأول"
    ]},
    {"title":"مستمر","items":[
      "متابعة الحالات السلوكية والخاصة",
      "متابعة الغياب والتأخر المتكرر",
      "متابعة المتأخرين دراسياً وإعداد برامج علاجية",
      "الجلسات الإرشادية الفردية والجماعية وملفات الحالات",
      "دراسات الحالة ورفعها للجنة التحصيل",
      "التواصل مع أولياء الأمور واجتماعاتهم",
      "الصحة النفسية بالتنسيق مع الموجه الصحي",
      "اكتشاف الموهوبين بالتنسيق مع معلم الموهوبين",
      "المناوبة والإشراف"
    ]},
    {"title":"برامج","items":[
      "التوجيه التعليمي والمهني (يوم المهنة)",
      "التوعية باختبارات قياس والاختبارات الوطنية",
      "تنفيذ قرارات لجنة التوجيه",
      "تكريم المتفوقين والمتميزين"
    ]},
    {"title":"نهاية العام","items":[
      "التقرير الختامي للجنة التوجيه",
      "التوثيق في نظام نور"
    ]}
  ]$groups$::jsonb, $records$["خطة التوجيه","ملفات الحالات (سرية)","سجل الجلسات","محاضر لجنة التوجيه","سجل التواصل مع الأسر"]$records$::jsonb),
  ('lab', 'محضّر المختبر', $groups$[
    {"title":"يومي / أسبوعي","items":[
      "تجهيز الأجهزة والمواد للتجارب حسب الجدول",
      "جدول التجارب: اليوم والحصة والموضوع",
      "جاهزية المختبر ونظافته بعد كل استخدام",
      "تطبيق إجراءات السلامة واللوحات الإرشادية",
      "الإصلاحات البسيطة للأجهزة ورفع طلبات الصيانة",
      "المناوبة والإشراف"
    ]},
    {"title":"شهري / فصلي","items":[
      "جرد محتويات المختبر ومطابقتها مع السجل",
      "فحص المواد الكيميائية وتخزينها ومتابعة تواريخ الصلاحية",
      "رفع تقرير المختبر واحتياجاته"
    ]}
  ]$groups$::jsonb, $records$["سجل التجارب","سجل الجرد والعهدة","سجل المواد الكيميائية","سجل السلامة"]$records$::jsonb),
  ('admin_staff', 'المساعد الإداري', $groups$[
    {"title":"يومي","items":[
      "أخذ حضور الطلاب وتأخرهم وغيابهم",
      "التواصل مع أولياء الأمور عند التأخر والغياب",
      "إدخال البيانات والوثائق واسترجاعها",
      "استلام المراسلات وفرزها وتوجيهها",
      "تبليغ تعليمات المدير والوكيل للمنسوبين",
      "المناوبة والإشراف اليومي"
    ]},
    {"title":"مستمر","items":[
      "ملفات الطلاب المستجدين والمنقولين واستكمال وثائقهم",
      "تنظيم الاجتماعات وتوثيق محاضرها",
      "إعداد التقارير ورقياً وإلكترونياً",
      "تسليم العهد للمنسوبين واستلامها نهاية العام",
      "تنظيم المستودع وحفظ الكتب والتجهيزات"
    ]}
  ]$groups$::jsonb, $records$["سجل الصادر والوارد","ملفات الطلاب","سجل العهد","محاضر الاجتماعات"]$records$::jsonb),
  ('teacher', 'المعلم', $groups$[
    {"title":"التخطيط","items":[
      "إعداد الخطة الفصلية والأسبوعية واليومية وتغطية المنهج",
      "تحديد احتياجات الطلاب وطلب الدعم عند الحاجة"
    ]},
    {"title":"التدريس والتقويم","items":[
      "استخدام استراتيجيات تدريس حديثة ومتنوعة",
      "تفعيل التعليم الإلكتروني ومتابعة المنصات المعتمدة",
      "التقويم المرحلي وتفعيل أدوات التقويم المتنوعة",
      "خطط علاجية للضعاف وإثرائية للمتقدمين",
      "تهيئة الطلاب للاختبارات الوطنية والدولية",
      "تغذية راجعة منتظمة للطلاب",
      "تفعيل المختبرات ومصادر التعلم"
    ]},
    {"title":"النمو المهني","items":[
      "حضور مجتمعات التعلم المهني والدورات",
      "التعاون مع المشرف التربوي ووكيل الشؤون التعليمية",
      "المناوبة والإشراف حسب الجدول"
    ]}
  ]$groups$::jsonb, $records$["الخطة الفصلية","سجل الدرجات","ملف الإنجاز","سجل الخطط العلاجية"]$records$::jsonb),
  ('health', 'التوجيه الصحي', $groups$[
    {"title":"المتطلبات","items":[
      "متابعة المتطلبات الرسمية العشرة في قسم الصحة المدرسية",
      "حصر الحالات الصحية وتحديثها",
      "تفقد المقصف والبيئة المدرسية"
    ]}
  ]$groups$::jsonb, $records$["يُدار بالكامل من قسم «الصحة المدرسية»"]$records$::jsonb),
  ('digital', 'الخبير الرقمي', $groups$[
    {"title":"بداية الفصل","items":[
      "مطابقة بيانات مدرستي مع نور",
      "إضافة الطلاب والمعلمين للفصول وبناء الجداول في مدرستي",
      "التأكد من جاهزية التقنية في الفصول (عرض، صوت، شبكة)",
      "التأكد من دخول المعلمين إلى Copilot بحساب منصة مدرستي (m365.cloud.microsoft/chat)"
    ]},
    {"title":"Copilot والذكاء الاصطناعي","items":[
      "تدريب المعلمين على واجهة Copilot: محادثة جديدة، مؤشر حماية البيانات، زر (+) لإرفاق الملفات",
      "تدريب المعلمين على Prompt Coach لصياغة الأوامر وتحسينها",
      "تطبيق عملي: إعداد خطة درس بـ Copilot ثم مراجعتها والتحقق منها قبل الاعتماد",
      "نشر حلول المشكلات الشائعة: Copilot لا يظهر، الدخول بحساب غير مؤسسي، زر (+) غير متاح، بطء الاستجابة",
      "التوعية بمستويات الاستعانة بالذكاء الاصطناعي في مهام الطلاب (AI-0 إلى AI-4) والإفصاح عنها",
      "تطبيق شروط الاستخدام المسؤول: الإذن، حماية البيانات الشخصية، الإشراف البشري، التحقق من المخرجات",
      "دعم دمج كفايات البيانات والذكاء الاصطناعي (22 كفاية في 5 مجالات) في الدروس المناسبة للمرحلة المتوسطة"
    ]},
    {"title":"برنامج الخبير الرقمي المتميز (نقله لمعلمي المدرسة)","items":[
      "اليوم 1: تخطيط درس رقمي وفق ADDIE و5E وأحداث جانييه وCPA، بهدف قابل للقياس ومعيار إتقان 70%",
      "اليوم 1: اختبار قبلي تشخيصي من 3 إلى 5 أسئلة، كل بديل خاطئ يكشف خطأً مفاهيمياً، مع سؤال الثقة",
      "اليوم 2: مورد تفاعلي بتغذية راجعة فورية (Forms) ونشاطان علاجي وإثرائي مكيّفان وفق UDL",
      "اليوم 2: توظيف مسرّعات التعلم في واجبات Teams (Reading / Speaker / Math / Search Progress)",
      "اليوم 3: الوكلاء الجاهزون في Copilot (Teach، Learning Coach، Writing Coach، Prompt Coach) مع التحقق وحماية الخصوصية",
      "اليوم 3: نشر القبلي والعلاج والبعدي في مدرستي وحساب مكسب التعلم وكتابة تقرير الأثر",
      "تدريب المعلمين على بناء وكيل تعليمي بدون برمجة في Copilot Studio (مثل وكيل يشرح بالأسئلة التوجيهية أو يجيب أولياء الأمور)"
    ]},
    {"title":"دورة الأثر السداسية (لكل درس مستهدف)","items":[
      "حدِّد: هدف واحد قابل للقياس مع عتبة إتقان 70% تُعلن للطلاب",
      "شخِّص: اختبار قبلي ببدائل مسمّاة وسؤال الثقة",
      "اكشف: نسبة الإتقان لكل طالب والخطأ الأكثر تكراراً ثم قرار التدريس",
      "عالِج: مجموعات مرنة (علاج مكثف، تثبيت، إثراء) من المحسوس إلى المصوّر إلى المجرد",
      "أعِد القياس: اختبار بعدي بنفس المهارة والصعوبة بأرقام وسياقات جديدة",
      "احتفِ ووثّق: احسب مكسب التعلم واحفظ الشاهد في ملف الأداء"
    ]},
    {"title":"مستمر","items":[
      "الدعم الفني للمعلمين وحل مشكلات الدخول",
      "دعم نشر الدروس الرقمية من بوابة عين",
      "التوعية بآداب السلوك الرقمي والأمن السيبراني للطلاب"
    ]},
    {"title":"تقارير","items":[
      "استخراج تقارير وإحصاءات المنصة ورفعها للإدارة",
      "توثيق ورش التدريب على Copilot بالصور وأسماء الحضور",
      "حصر الاحتياجات التقنية"
    ]}
  ]$groups$::jsonb, $records$["سجل الدعم الفني","سجل ورش Copilot والحضور","الاختبارات القبلية والبعدية","تقرير الأثر ومكسب التعلم","حزمة الدرس المتكاملة (المشروع التطبيقي)","تقارير المنصة","حقيبة برنامج الخبير الرقمي المتميز","دليل Copilot Studio","إطار كفايات البيانات والذكاء الاصطناعي"]$records$::jsonb),
  ('gifted', 'رعاية الموهوبين', $groups$[
    {"title":"التخطيط","items":[
      "إعداد الخطة السنوية مع لجنة الموهوبين واعتمادها من مشرف الموهوبين",
      "إعداد الخطة التفصيلية للبرامج الإثرائية",
      "توعية المجتمع المدرسي بالموهبة وطرق الكشف عنها",
      "متابعة الترشيح لبرنامج الكشف الوطني عن الموهوبين (موهبة/قياس)"
    ]},
    {"title":"التنفيذ","items":[
      "تنفيذ البرامج الإثرائية في غرفة مصادر الموهوبين",
      "دعم معلمي المواد بالوحدات الإثرائية",
      "تدريب المعلمين ومراجعة الحقائب الإثرائية",
      "التنسيق مع الموجه الطلابي ورائد النشاط",
      "لجان التسريع والأولمبياد والمسابقات",
      "ورش العمل والشراكات المجتمعية",
      "النشر الإعلامي للبرامج"
    ]},
    {"title":"نهاية العام","items":[
      "المعرض الختامي السنوي",
      "تقويم البرنامج",
      "التقرير الختامي لمدير المدرسة وإدارة الموهوبين"
    ]}
  ]$groups$::jsonb, $records$["ملف البرنامج المنظم (تعاميم، اجتماعات، خطط، نماذج تقويم، حقائب)","سجل الطلاب الموهوبين","توثيق مستمر للبرامج"]$records$::jsonb),
  ('coach', 'مدرب منتخب المدرسة', $groups$[
    {"title":"قبل الموسم","items":[
      "متابعة مواعيد التسجيل في دوري المدارس",
      "اختيار اللاعبين والتحقق من الفئة العمرية والأهلية",
      "موافقة ولي الأمر لكل لاعب",
      "التأكد من اللياقة الطبية بالتنسيق مع الموجه الصحي",
      "تجهيز الأطقم والأدوات الرياضية"
    ]},
    {"title":"خلال الموسم","items":[
      "جدول التدريب الأسبوعي دون التعارض مع الحصص",
      "متابعة المستوى الدراسي والانضباط للاعبين",
      "خطة السلامة أثناء التدريب والإسعافات الأولية",
      "ترتيب النقل والسلامة في المباريات الخارجية بموافقة الإدارة"
    ]},
    {"title":"بعد الموسم","items":[
      "تقرير المشاركة والنتائج للإدارة ورائد النشاط",
      "تكريم اللاعبين وتوثيق الإنجاز في ملف الإنجاز"
    ]}
  ]$groups$::jsonb, $records$["قائمة اللاعبين","موافقات أولياء الأمور","سجل التدريب","سجل المباريات والنتائج"]$records$::jsonb);

create function public.school_duty_position_roles(p_position text)
returns text[]
language sql immutable set search_path = ''
as $$
  select case
    when p_position in ('vice_principal','educational_deputy','student_affairs_deputy','school_affairs_deputy') then array['vice']
    when p_position in ('counselor','student_counselor') then array['counselor']
    when p_position = 'activity_leader' then array['activity']
    when p_position = 'health_coordinator' then array['teacher','health']
    else array['teacher']
  end;
$$;

create function public.school_duty_role_ids(p_viewer jsonb)
returns text[]
language sql stable set search_path = ''
as $$
  select case
    when p_viewer->>'brand' = 'qadisiyah' and p_viewer->>'role' = 'principal' then array['principal']
    when p_viewer->>'brand' = 'qadisiyah' and p_viewer->>'role' = 'teacher' then array(
      select role from public.teachers t
      cross join lateral unnest(public.school_duty_position_roles(t.position)) as base(role)
      where t.id=(p_viewer->>'teacherId')::uuid and t.school_id=(p_viewer->>'schoolId')::uuid and t.is_approved
      union
      select a.duty_role from public.school_duty_assignments a
      where a.teacher_id=(p_viewer->>'teacherId')::uuid and a.school_id=(p_viewer->>'schoolId')::uuid
    )
    else array[]::text[]
  end;
$$;

create function public.school_staff_duties()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  roles text[] := public.school_duty_role_ids(viewer);
begin
  if cardinality(roles)=0 then
    raise exception 'Qadisiyah staff account required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'roles', (select jsonb_agg(to_jsonb(t) order by t.id <> 'teacher', t.title)
      from public.school_duty_templates t where t.id = any(roles)),
    'progress', coalesce((select jsonb_agg(jsonb_build_object(
        'role', p.duty_role, 'task', p.task_key, 'status', p.status, 'note', p.note
      ))
      from public.school_duty_progress p
      where p.school_id=(viewer->>'schoolId')::uuid and p.owner_id=auth.uid() and p.duty_role = any(roles)), '[]'::jsonb)
  );
end;
$$;

create function public.school_staff_save_duty(p_role text, p_task text, p_status text, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
  note text := btrim(coalesce(p_note, ''));
begin
  if not coalesce(p_role = any(public.school_duty_role_ids(viewer)), false) then
    raise exception 'Staff assignment required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(school::text, 6));
  viewer := public.school_live_profile();
  if (viewer->>'schoolId')::uuid is distinct from school or not (p_role = any(public.school_duty_role_ids(viewer))) then
    raise exception 'Staff assignment required' using errcode = '42501';
  end if;
  if p_task is null or p_task !~ '^(0|[1-9][0-9]?)\.(0|[1-9][0-9]?)$'
    or p_status is null or p_status not in ('todo','in_progress','done') or length(note) > 500 then
    raise exception 'Invalid task details' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.school_duty_templates t
    where t.id=p_role and t.groups -> split_part(p_task,'.',1)::int -> 'items' -> split_part(p_task,'.',2)::int is not null
  ) then
    raise exception 'Unknown duty task' using errcode = '22023';
  end if;

  if p_status='todo' and note='' then
    delete from public.school_duty_progress
    where school_id=school and owner_id=auth.uid() and duty_role=p_role and task_key=p_task;
  else
    insert into public.school_duty_progress(school_id, owner_id, duty_role, task_key, status, note)
    values(school, auth.uid(), p_role, p_task, p_status, note)
    on conflict(school_id, owner_id, duty_role, task_key) do update set status=excluded.status, note=excluded.note;
  end if;
end;
$$;

create function public.school_staff_duty_assignments()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
begin
  if coalesce(viewer->>'brand','') <> 'qadisiyah' or coalesce(viewer->>'role','') <> 'principal' then
    raise exception 'Qadisiyah principal required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'roles', (select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title) order by r.title)
      from public.school_duty_templates r where r.id <> 'principal'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'name', t.full_name, 'baseRoles', public.school_duty_position_roles(t.position),
      'extraRoles', array(select a.duty_role from public.school_duty_assignments a
        where a.school_id=school and a.teacher_id=t.id order by a.duty_role)
    ) order by t.full_name, t.id) from public.teachers t where t.school_id=school and t.is_approved), '[]'::jsonb)
  );
end;
$$;

create function public.school_staff_set_duty_assignment(p_teacher_id uuid, p_role text, p_enabled boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
begin
  if coalesce(viewer->>'brand','') <> 'qadisiyah' or coalesce(viewer->>'role','') <> 'principal' then
    raise exception 'Qadisiyah principal required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(school::text, 6));
  if p_enabled is null or p_role='principal'
    or not exists (select 1 from public.school_duty_templates where id=p_role)
    or not exists (select 1 from public.teachers t where t.id=p_teacher_id and t.school_id=school and t.is_approved) then
    raise exception 'Invalid duty assignment' using errcode = '22023';
  end if;
  if p_enabled then
    insert into public.school_duty_assignments(school_id, teacher_id, duty_role)
    values(school, p_teacher_id, p_role) on conflict do nothing;
  else
    delete from public.school_duty_assignments where school_id=school and teacher_id=p_teacher_id and duty_role=p_role;
  end if;
end;
$$;

revoke all on function public.school_duty_position_roles(text), public.school_duty_role_ids(jsonb),
  public.school_staff_duties(), public.school_staff_save_duty(text,text,text,text),
  public.school_staff_duty_assignments(), public.school_staff_set_duty_assignment(uuid,text,boolean)
  from public, anon, authenticated;
grant execute on function public.school_staff_duties(), public.school_staff_save_duty(text,text,text,text),
  public.school_staff_duty_assignments(), public.school_staff_set_duty_assignment(uuid,text,boolean) to authenticated;

commit;
