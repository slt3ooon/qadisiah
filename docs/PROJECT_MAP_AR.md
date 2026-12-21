# خريطة مشروع كشوفي

تاريخ المراجعة: 1 أكتوبر 2026. هذه الخريطة مبنية على ملفات النسخة المحلية: المسارات، صفحات التطبيق، استدعاءات البيانات وترحيلات SQL. لا تثبت أن جميع الترحيلات منشورة على قاعدة الإنتاج، ولا تمثل اختبارًا تشغيليًا أو تدقيقًا أمنيًا.

## فكرة المشروع

كشوفي منصة لإدارة السجلات المدرسية: ينظم المدير الطلاب والمعلمين والفصول الدراسية، ويرصد المعلم الحضور والدرجات والملاحظات، ويطلع الطالب على سجله وتنبيهاته. إدارة المنصة تضبط المدارس وبنود التقييم والإعدادات العامة. توجد أيضًا محادثات وأنشطة مدرسية وأداة لاختيار الطلاب ورصد النقاط.

## شجرة الوظائف

```text
كشوفي
├── الواجهة العامة
│   ├── التعريف بالمنصة
│   ├── صفحة سجل متابعة الطلاب التعريفية
│   └── صفحة حوسبة الغياب التعريفية
├── الحسابات
│   ├── دخول الطالب / المعلم / مدير المدرسة
│   ├── تسجيل مدرسة عبر بوابة خاصة
│   ├── تسجيل معلم برمز دعوة المدرسة
│   └── بوابة إدارة المنصة وتسجيل دخول المشرف
├── مدير المدرسة
│   ├── إدارة الطلاب واستيراد البيانات
│   ├── إدارة المعلمين واعتماد طلبات الانضمام
│   ├── السجلات والملاحظات السلوكية
│   ├── الإعلانات والتنبيهات
│   └── الأترام والإجازات
├── المعلم
│   ├── كشف الحضور والغياب
│   ├── الطلاب المسندون إليه
│   ├── الدرجات وبنود التقييم
│   └── الملاحظات والتنبيهات
├── الطالب
│   ├── ملخص السجل
│   ├── سجل الحضور
│   ├── درجات الكشف
│   └── التنبيهات والمعلمون
├── إدارة المنصة
│   ├── المدارس
│   ├── بنود الدرجات
│   └── الأترام والإجازات العامة
└── وظائف مشتركة بحسب الصلاحيات
    ├── المحادثات
    ├── الأنشطة والخطط والمتميزون
    └── أدوات المعلم
```

## البنية التقنية وتدفق البيانات

```mermaid
flowchart TD
    Entry["index.html → src/main.tsx"] --> App["App.tsx: المسارات والثيم والتنبيهات"]
    App --> Pages["pages: لوحات المستخدمين والصفحات"]
    Pages --> Components["components: الحضور والدرجات والمحادثات"]
    Pages --> Lib["lib: الأترام والتواريخ والملفات والمزامنة"]
    Pages --> Client["integrations/supabase/client.ts"]
    Components --> Client
    Lib --> Client
    Client --> Auth["Supabase Auth: الجلسات والحسابات"]
    Client --> DB["Postgres: الجداول وRPC وسياسات RLS"]
    Client --> Storage["Storage: المرفقات"]
    Client --> Realtime["Realtime: تحديثات المحادثات"]
    Pages --> Edge["Edge Functions: التسجيل والدخول وعمليات الحسابات"]
    Edge --> Auth
    Edge --> DB
    Lib --> Local["localStorage: إعدادات مخبأة وطابور عمليات"]
```

- الواجهة: React 18 + TypeScript + Vite، والتنقل باستخدام React Router.
- التصميم: Tailwind CSS ومكونات shadcn/Radix، مع واجهة عربية واتجاه RTL.
- يوجد QueryClientProvider من TanStack Query، لكن كثيرًا من جلب البيانات وإدارة الحالة منفذ مباشرة داخل الصفحات باستخدام hooks وعميل Supabase.
- لا يوجد خادم Express مستقل في الشجرة الحالية؛ منطق الخادم موزع بين Edge Functions ودوال وقواعد قاعدة البيانات.
- ملف App.tsx يعرّف المسارات مباشرة؛ فحوص الدخول والدور موجودة داخل الصفحات، إضافة إلى صلاحيات الخادم. لا توجد طبقة ProtectedRoute مركزية في هذا الملف.

## شجرة الملفات المهمة

```text
khofi/
├── index.html
├── package.json                     أوامر التشغيل واعتماديات المشروع
├── vite.config.ts / tailwind.config.ts / tsconfig*.json
├── public/                          ملفات ثابتة
├── src/
│   ├── main.tsx                     تشغيل React وHelmetProvider
│   ├── App.tsx                      المسارات ومزودات الواجهة وحدود الأخطاء
│   ├── index.css / App.css          التنسيق
│   ├── pages/                       الصفحات ومنطق العمل الرئيسي
│   │   ├── Index.tsx
│   │   ├── AuthLogin.tsx
│   │   ├── PrincipalDashboard.tsx
│   │   ├── TeacherDashboardNew.tsx
│   │   ├── StudentDashboardNew.tsx
│   │   ├── AdminGate.tsx / AdminLogin.tsx / AdminDashboard.tsx
│   │   ├── SecretSchoolRegister.tsx / TeacherRegisterByToken.tsx
│   │   ├── ChatPage.tsx / ActivitiesPage.tsx / ToolsPage.tsx
│   │   ├── StudentTrackingRecord.tsx / HawsebatAlGhiyabPage.tsx
│   │   └── NotFound.tsx
│   ├── components/
│   │   ├── AttendanceSheet.tsx      شبكة الحضور والحفظ والتصدير
│   │   ├── SubjectGradesTable.tsx   عرض بنود درجات المواد
│   │   ├── StudentProfile.tsx       تفاصيل الطالب
│   │   ├── ResetPasswordModal.tsx   واجهة إعادة تعيين كلمة المرور
│   │   ├── Header.tsx / AppSidebar.tsx / Mobile*Nav.tsx
│   │   ├── ThemeProvider.tsx / Seo.tsx / TurnstileCaptcha.tsx
│   │   ├── admin/                  إدارة المدارس وبنود الدرجات والأترام
│   │   ├── chat/                   قائمة المحادثات ونافذة الرسائل
│   │   └── ui/                     عناصر الواجهة الأساسية
│   ├── lib/
│   │   ├── termConfig.ts           الأترام والإجازات والإحصاءات والإعدادات
│   │   ├── schoolConfig.ts         المراحل والمواد
│   │   ├── offlineSync.ts          طابور الرصد وإعادة الإرسال
│   │   ├── storage.ts              فحص الملفات وروابط المرفقات الموقعة
│   │   ├── passwordUtils.ts        أدوات كلمات المرور في العميل
│   │   └── date.ts / utils.ts
│   ├── integrations/
│   │   ├── supabase/client.ts      عميل الاتصال
│   │   ├── supabase/types.ts       أنواع قاعدة البيانات المولدة
│   │   ├── supabase/previewAuthStorage.ts
│   │   └── lovable/index.ts        تكامل مصادقة Lovable
│   ├── hooks/                      أدوات toast والجوال
│   ├── assets/                     الصور والشعار
│   └── test/                       اختبارات الصفحات والتواريخ والأترام والتجزئة
├── supabase/
│   ├── config.toml
│   ├── migrations/                 تاريخ الجداول والدوال والسياسات
│   └── functions/                  وظائف الخادم، موضحة أدناه
└── docs/                           التحليلات السابقة وهذه الخريطة
```

## المسارات الأساسية

| المسار | الملف داخل src/pages | الاستخدام |
|---|---|---|
| `/` | Index.tsx | الصفحة الرئيسية |
| `/auth` | AuthLogin.tsx | دخول طالب أو معلم أو مدير |
| `/principal-dashboard` | PrincipalDashboard.tsx | إدارة المدرسة |
| `/teacher-dashboard-new` | TeacherDashboardNew.tsx | لوحة المعلم |
| `/student-dashboard-new` | StudentDashboardNew.tsx | لوحة الطالب |
| `/teacher-register/:token` | TeacherRegisterByToken.tsx | التسجيل بدعوة |
| `/admin-auth` | AdminLogin.tsx | دخول المشرف |
| `/admin-dashboard` | AdminDashboard.tsx | إدارة المنصة |
| `/chat` | ChatPage.tsx | المحادثات |
| `/activities` | ActivitiesPage.tsx | الأنشطة والخطط |
| `/tools` | ToolsPage.tsx | اختيار الطلاب ورصد النقاط |
| `/student-tracking-record` | StudentTrackingRecord.tsx | صفحة تعريفية، وليست سجل طالب فعليًا |
| `/hawsebat-alghiyab` | HawsebatAlGhiyabPage.tsx | صفحة تعريفية، وليست كشف الحضور الفعلي |
| مسار SECRET_SCHOOL_PATH في App.tsx | SecretSchoolRegister.tsx | بوابة تسجيل المدرسة |
| مسار ADMIN_GATE_PATH في App.tsx | AdminGate.tsx | بوابة إدارة المنصة |
| `*` | NotFound.tsx | صفحة غير موجودة |

المسارات القديمة `/student-login` و`/teacher-login` و`/school-login` تحول إلى `/auth` مع نوع المستخدم. والمسارات `/student-dashboard` و`/teacher-dashboard` و`/school-dashboard` تحول إلى اللوحات الحالية. كذلك `/student-absence` يحول إلى صفحة حوسبة الغياب، و`/admin` و`/admin-login` يحولان إلى بوابة المشرف.

## خريطة البيانات

هذه مجموعات وظيفية من المخطط المحلي، وليست رسمًا يثبت وجود مفتاح أجنبي لكل علاقة:

| المجال | الجداول | الوظيفة |
|---|---|---|
| المؤسسة والهوية | schools, profiles, user_roles | المدرسة وملف المستخدم ودوره |
| أفراد المدرسة | teachers, students, student_credentials | المعلم والطالب وبيانات تحقق الطالب |
| الحضور | attendance_records | رصد الحضور والغياب والتأخر |
| التقييم | grade_records, grade_components, subjects | سجل الدرجات وبنودها والمواد |
| المتابعة | student_tickets | الملاحظات السلوكية ومتابعة حالتها |
| الإعلانات | announcements, notifications | إعلانات المدرسة وتنبيهات الطلاب |
| المحادثات | conversations, messages, chat_settings | المحادثة ورسائلها وإعدادات الاستقبال |
| الأنشطة | activity_programs, activity_plans | برامج النشاط والخطط |
| الأقسام المخصصة | activity_custom_sections, activity_custom_items | أقسام النشاط ومحتواها |
| التميز | outstanding_categories, outstanding_entries | فئات وأسماء المتميزين |
| الإعدادات | system_settings, school_settings | إعدادات المنصة والمدرسة والأترام والإجازات |
| ضبط المحاولات | rate_limits | ضبط معدل محاولات العمليات |

يوجد أيضًا العرض `schools_public`. الأدوار المعرّفة في أنواع المشروع: admin وprincipal وteacher وstudent. يوجد حقل `teachers.position` لتفاصيل منصب المعلم.

```mermaid
flowchart LR
    School["المدرسة"] --> People["الطلاب والمعلمون"]
    School --> Settings["إعدادات المدرسة والأترام"]
    School --> Content["الإعلانات والأنشطة"]
    User["حساب Auth"] --> Roles["profiles وuser_roles"]
    Roles --> School
    People --> Records["الحضور والدرجات والملاحظات"]
    People --> Chat["المحادثات والرسائل"]
    Records --> Student["عرض سجل الطالب"]
```

## وظائف الخادم

كل اسم أدناه يقابل مجلدًا داخل `supabase/functions/` يحتوي `index.ts`:

| الوظيفة | المسؤولية |
|---|---|
| student-login | التحقق من دخول الطالب وإصدار الجلسة |
| student-set-password | عمليات كلمة مرور الطالب |
| register-school | تسجيل المدرسة وحسابها |
| validate-teacher-invite | التحقق من دعوة المعلم |
| register-teacher | تسجيل المعلم بالدعوة |
| set-invite-password | تعيين كلمة مرور الدعوة |
| verify-page-password | التحقق من كلمة مرور بوابة |
| reset-user-password | إعادة تعيين كلمات المرور بحسب الطلب والصلاحية |
| admin-school-management | عمليات إدارية على المدرسة والحسابات |
| admin-bootstrap | مسار متقاعد؛ يعيد HTTP 410 |

المجلد `_shared` يضم أدوات أمن مشتركة في `security.ts` وأدوات تجزئة كلمات المرور في `password.ts`. يجب مراجعة الوظيفة الفعلية وترحيلات SQL عند تغيير صلاحية، لأن إخفاء زر في الواجهة وحده لا يحدد الوصول للبيانات.

## أمثلة على دورة العمل

1. **دخول الطالب:** AuthLogin يستدعي student-login عبر fetch، ثم يحفظ جلسة Supabase باستخدام setSession، وبعدها تعتمد لوحة الطالب على بيانات حسابه وسجله.
2. **دخول المعلم والمدير:** AuthLogin يستخدم signInWithPassword ويقرأ بيانات الدور والملف وما يلزم للتوجيه.
3. **رصد الحضور:** TeacherDashboardNew يعرض AttendanceSheet، الذي يستدعي save_attendance_batch؛ يوجد أيضًا منطق بديل للوصول إلى attendance_records.
4. **الدرجات والملاحظات:** لوحة المعلم تكتب grade_records وstudent_tickets؛ تعرض لوحة الطالب الدرجات، وتستخدم لوحة المدير سجلات المدرسة والمتابعة.
5. **انقطاع الاتصال:** offlineSync يخزن عمليات الحضور والدرجات والملاحظات في localStorage تحت معرف المستخدم، ويحاول إعادة إرسالها. هذا دعم لعمليات محددة، وليس إثباتًا أن التطبيق كاملًا يعمل دون اتصال.
6. **الأترام:** termConfig يقرأ ويكتب الإعدادات عبر RPC أو جداول الإعدادات، مع نسخ محلية احتياطية. لذلك ينبغي تتبع مصدر القيمة عند تشخيص اختلاف التقويم بين الأجهزة.
7. **المحادثات:** ChatPage يدير المحادثات والصلاحيات، وChatWindow يعرض الرسائل ويرسلها ويشترك في التحديثات.

## أين أبدأ عند طلب تعديل؟

| المطلوب | نقطة البداية | الأجزاء المرتبطة |
|---|---|---|
| تغيير المسارات | src/App.tsx | روابط التنقل وHeader |
| تعديل الدخول | src/pages/AuthLogin.tsx | functions/student-login ومصادقة Supabase |
| الحضور والغياب | src/components/AttendanceSheet.tsx | termConfig وofflineSync وRPC في الترحيلات |
| الدرجات | src/pages/TeacherDashboardNew.tsx | SubjectGradesTable وGradeComponentsManager وgrade_records |
| إدارة الطلاب والمعلمين | src/pages/PrincipalDashboard.tsx | StudentProfile وResetPasswordModal ووظائف الحسابات |
| الأترام والإجازات | src/lib/termConfig.ts | components/admin/TermsManager.tsx وschool_settings وsystem_settings |
| المحادثات | src/pages/ChatPage.tsx | components/chat وسياسات الرسائل |
| المرفقات والأنشطة | src/pages/ActivitiesPage.tsx | src/lib/storage.ts وسياسات Storage |
| إدارة المنصة | src/pages/AdminDashboard.tsx | components/admin ووظيفة admin-school-management |
| المظهر العام | src/index.css وtailwind.config.ts | components/ui وThemeProvider |
| تعديل قاعدة البيانات | supabase/migrations | types.ts واستدعاءات الواجهة والوظائف |

## ملاحظات لفهم النسخة الحالية

- صفحات المدير والمعلم والطالب كبيرة وتجمع العرض والحالة وطلبات البيانات؛ هذه أهم نقاط قراءة المنطق الحالي، ولا توجد طبقة services مستقلة تجمع كل عمليات التطبيق.
- التوثيق القديم داخل docs مفيد كخلفية، لكنه يحتوي معلومات تجاوزها الكود، منها وصف لوحات قديمة على أنها صفحات مستقلة ووصف admin-bootstrap على أنه مسار تهيئة نشط. المرجع عند التعارض هو الكود الحالي مع أحدث ترحيلات SQL، ثم حالة النشر عند التحقق منها.
- وجود ملف types.ts مولد لا يغني عن مراجعة الترحيلات؛ بعض الاستدعاءات في التطبيق تستخدم تحويلات any أو never.
- أحدث ترحيل محلي بتاريخ 20261001103333 يغير سياسات الوصول إلى system_settings وschool_settings، لذا لا ينبغي استنتاج الصلاحيات الحالية من أول تعريف للجداول فقط.

## أوامر المشروع والتحقق

```sh
npm run dev
npm run build
npm run lint
npm test
```

الاختبارات الحالية تغطي أجزاء من عرض الصفحات والتواريخ وإحصاءات الحضور والأترام والإجازات وتجزئة كلمات المرور. إعداد هذه الخريطة اقتصر على مراجعة الملفات؛ لم يشمل تشغيل الاختبارات أو الاتصال بقاعدة البيانات الحية.
