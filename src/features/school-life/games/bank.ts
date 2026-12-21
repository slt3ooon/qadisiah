export type SubjectId = 'english' | 'math' | 'science' | 'arabic' | 'islamic' | 'digital';

export interface Question { q: string; options: string[]; answer: number }
export interface Pair { term: string; meaning: string }
export interface Subject {
  id: SubjectId; name: string; emoji: string; color: string; tint: string;
  questions: Question[]; pairs: Pair[]; words: string[];
}

export const SUBJECTS: Subject[] = [
  {
    id: 'english', name: 'اللغة الإنجليزية', emoji: '🔤', color: '#5B2A4E', tint: '#F2E2D1',
    questions: [
      { q: 'Choose the correct word: She ___ to school every day.', options: ['go', 'goes', 'going', 'gone'], answer: 1 },
      { q: 'What is the opposite of "big"?', options: ['small', 'tall', 'long', 'fast'], answer: 0 },
      { q: 'Which one is a fruit?', options: ['chair', 'apple', 'pencil', 'door'], answer: 1 },
      { q: 'Choose: They ___ playing football now.', options: ['is', 'am', 'are', 'be'], answer: 2 },
      { q: 'The plural of "child" is …', options: ['childs', 'childes', 'children', 'childrens'], answer: 2 },
      { q: 'What does "library" mean؟', options: ['مطعم', 'مكتبة', 'مستشفى', 'ملعب'], answer: 1 },
      { q: 'Past tense of "write" is …', options: ['writed', 'wrote', 'written', 'writes'], answer: 1 },
      { q: 'Choose the correct article: I have ___ umbrella.', options: ['a', 'an', 'the', 'two'], answer: 1 },
      { q: 'Which word is a verb?', options: ['happy', 'run', 'blue', 'table'], answer: 1 },
      { q: 'How do you spell the number 12?', options: ['twelf', 'twelve', 'twelv', 'tweleve'], answer: 1 },
      { q: 'What is the day after Monday?', options: ['Sunday', 'Tuesday', 'Friday', 'Wednesday'], answer: 1 },
      { q: '"There ___ three books on the desk."', options: ['is', 'are', 'am', 'be'], answer: 1 },
    ],
    pairs: [
      { term: 'brave', meaning: 'شجاع' }, { term: 'island', meaning: 'جزيرة' }, { term: 'planet', meaning: 'كوكب' },
      { term: 'journey', meaning: 'رحلة' }, { term: 'healthy', meaning: 'صحي' }, { term: 'neighbor', meaning: 'جار' },
    ],
    words: ['school', 'teacher', 'market', 'summer', 'family', 'animal', 'bridge', 'garden'],
  },
  {
    id: 'math', name: 'الرياضيات', emoji: '➗', color: '#382F42', tint: '#B0A8CC',
    questions: [
      { q: 'ما ناتج 7 × 8؟', options: ['54', '56', '48', '64'], answer: 1 },
      { q: 'ما ناتج (-5) + 9؟', options: ['-4', '14', '4', '-14'], answer: 2 },
      { q: 'ما قيمة x في: x + 12 = 20؟', options: ['6', '8', '32', '10'], answer: 1 },
      { q: 'ما العدد الأولي من بين هذه؟', options: ['9', '15', '17', '21'], answer: 2 },
      { q: 'مساحة مستطيل طوله 6 وعرضه 4؟', options: ['10', '20', '24', '48'], answer: 2 },
      { q: 'ما الكسر المكافئ لـ ½؟', options: ['2/3', '3/6', '1/3', '2/5'], answer: 1 },
      { q: 'ناتج 3² + 4²؟', options: ['25', '49', '14', '19'], answer: 0 },
      { q: '50% من 80 يساوي؟', options: ['20', '30', '40', '60'], answer: 2 },
      { q: 'مجموع زوايا المثلث؟', options: ['90°', '180°', '270°', '360°'], answer: 1 },
      { q: 'ناتج (-3) × (-4)؟', options: ['-12', '12', '-7', '7'], answer: 1 },
      { q: 'العامل المشترك الأكبر لـ 12 و18؟', options: ['2', '3', '6', '9'], answer: 2 },
      { q: 'محيط مربع طول ضلعه 5؟', options: ['10', '15', '20', '25'], answer: 2 },
    ],
    pairs: [
      { term: 'مثلث', meaning: '3 أضلاع' }, { term: 'مربع', meaning: '4 أضلاع متساوية' }, { term: 'مضاعف', meaning: 'ناتج الضرب في عدد' },
      { term: 'عامل', meaning: 'عدد يقسم عددًا آخر' }, { term: 'متوسط', meaning: 'المجموع ÷ العدد' }, { term: 'قطر', meaning: 'يمر بمركز الدائرة' },
    ],
    words: ['جمع', 'طرح', 'ضرب', 'قسمة', 'كسر', 'زاوية', 'محيط', 'مساحة'],
  },
  {
    id: 'science', name: 'العلوم', emoji: '🔬', color: '#9388B8', tint: '#F2E2D1',
    questions: [
      { q: 'ما الغاز الذي تحتاجه النباتات في البناء الضوئي؟', options: ['الأكسجين', 'ثاني أكسيد الكربون', 'النيتروجين', 'الهيدروجين'], answer: 1 },
      { q: 'أقرب كوكب إلى الشمس؟', options: ['الزهرة', 'الأرض', 'عطارد', 'المريخ'], answer: 2 },
      { q: 'وحدة قياس القوة؟', options: ['الجول', 'النيوتن', 'الواط', 'الأوم'], answer: 1 },
      { q: 'الحالة التي لا يكون لها شكل ثابت وحجمها ثابت؟', options: ['صلبة', 'سائلة', 'غازية', 'بلازما'], answer: 1 },
      { q: 'العضو المسؤول عن ضخ الدم؟', options: ['الرئتان', 'الكبد', 'القلب', 'الكلية'], answer: 2 },
      { q: 'درجة غليان الماء بالمستوى المعتاد؟', options: ['50°م', '90°م', '100°م', '120°م'], answer: 2 },
      { q: 'أي مما يلي موصل جيد للكهرباء؟', options: ['الخشب', 'النحاس', 'البلاستيك', 'المطاط'], answer: 1 },
      { q: 'الصخور الناتجة عن تبريد الصهارة تسمى؟', options: ['رسوبية', 'متحولة', 'نارية', 'كلسية'], answer: 2 },
      { q: 'الذرة تتكون من بروتونات ونيوترونات و…؟', options: ['جزيئات', 'إلكترونات', 'خلايا', 'أيونات'], answer: 1 },
      { q: 'ما سبب حدوث الليل والنهار؟', options: ['دوران الأرض حول نفسها', 'دورانها حول الشمس', 'دوران القمر', 'ميل الشمس'], answer: 0 },
      { q: 'الجهاز المسؤول عن الدفاع ضد الأمراض؟', options: ['الهضمي', 'المناعي', 'العصبي', 'الهيكلي'], answer: 1 },
      { q: 'انتقال الحرارة في المواد الصلبة يسمى؟', options: ['الحمل', 'الإشعاع', 'التوصيل', 'التبخر'], answer: 2 },
    ],
    pairs: [
      { term: 'ذرة', meaning: 'أصغر وحدة بناء للمادة' }, { term: 'خلية', meaning: 'وحدة بناء الكائن الحي' }, { term: 'تبخر', meaning: 'سائل ← غاز' },
      { term: 'احتكاك', meaning: 'قوة تعيق الحركة' }, { term: 'نيوتن', meaning: 'وحدة القوة' }, { term: 'نظام شمسي', meaning: 'الشمس وكواكبها' },
    ],
    words: ['طاقة', 'مادة', 'قوة', 'حركة', 'ذرة', 'خلية', 'صخور', 'مناعة'],
  },
  {
    id: 'arabic', name: 'اللغة العربية', emoji: '📜', color: '#5B2A4E', tint: '#B0A8CC',
    questions: [
      { q: 'ما إعراب "الطالبُ" في: جاء الطالبُ؟', options: ['مفعول به', 'فاعل', 'مبتدأ', 'خبر'], answer: 1 },
      { q: 'ضد كلمة "كريم"؟', options: ['بخيل', 'شجاع', 'ذكي', 'قوي'], answer: 0 },
      { q: 'جمع كلمة "كتاب"؟', options: ['كتابات', 'كتب', 'كاتبون', 'أكتاب'], answer: 1 },
      { q: 'أي الكلمات اسم؟', options: ['يكتب', 'مدرسة', 'اذهب', 'سوف'], answer: 1 },
      { q: 'مرادف كلمة "سرور"؟', options: ['حزن', 'فرح', 'غضب', 'خوف'], answer: 1 },
      { q: 'الفعل المضارع من "كتب"؟', options: ['اكتب', 'كاتب', 'يكتب', 'مكتوب'], answer: 2 },
      { q: 'أي الجمل جملة اسمية؟', options: ['ذهب علي', 'العلمُ نورٌ', 'يلعب الولد', 'كتبتُ الدرس'], answer: 1 },
      { q: 'ما مثنى كلمة "معلم"؟', options: ['معلمون', 'معلمان', 'معلمات', 'معلمين'], answer: 1 },
      { q: 'علامة نصب جمع المذكر السالم؟', options: ['الواو', 'الألف', 'الياء', 'الكسرة'], answer: 2 },
      { q: 'همزة "أخذ" همزة…؟', options: ['وصل', 'قطع', 'متوسطة', 'متطرفة'], answer: 1 },
      { q: 'ما معنى "الصدق منجاة"؟', options: ['يضر', 'ينجي صاحبه', 'يتعب', 'يُنسى'], answer: 1 },
      { q: 'الحرف الذي ينصب الاسم ويرفع الخبر؟', options: ['كان', 'إنّ', 'لم', 'في'], answer: 1 },
    ],
    pairs: [
      { term: 'فاعل', meaning: 'من قام بالفعل' }, { term: 'مبتدأ', meaning: 'اسم مرفوع في أول الجملة الاسمية' },
      { term: 'مضاف', meaning: 'اسم يأتي بعده اسم مجرور' }, { term: 'جمع', meaning: 'أكثر من اثنين' },
      { term: 'مرادف', meaning: 'كلمة بمعنى كلمة' }, { term: 'ضد', meaning: 'كلمة بمعنى معاكس' },
    ],
    words: ['مدرسة', 'معلم', 'كتاب', 'قلم', 'مكتبة', 'حديقة', 'صديق', 'وطن'],
  },
  {
    id: 'islamic', name: 'الدراسات الإسلامية', emoji: '🌙', color: '#382F42', tint: '#F2E2D1',
    questions: [
      { q: 'كم عدد أركان الإسلام؟', options: ['3', '4', '5', '6'], answer: 2 },
      { q: 'أول سورة في القرآن الكريم ترتيبًا؟', options: ['البقرة', 'الفاتحة', 'الناس', 'الإخلاص'], answer: 1 },
      { q: 'كم عدد الصلوات المفروضة في اليوم؟', options: ['3', '4', '5', '6'], answer: 2 },
      { q: 'شهر الصيام؟', options: ['شعبان', 'رمضان', 'شوال', 'محرم'], answer: 1 },
      { q: 'الركن الذي يؤدى في مكة المكرمة؟', options: ['الصوم', 'الزكاة', 'الحج', 'الشهادتان'], answer: 2 },
      { q: 'من هو خاتم الأنبياء والمرسلين؟', options: ['موسى', 'عيسى', 'محمد ﷺ', 'إبراهيم'], answer: 2 },
      { q: 'كم عدد ركعات صلاة الفجر؟', options: ['2', '3', '4', '5'], answer: 0 },
      { q: 'أي خلق أمرنا به الإسلام في التعامل؟', options: ['الغش', 'الصدق', 'الكذب', 'الغيبة'], answer: 1 },
      { q: 'أول من أسلم من الصبيان؟', options: ['علي بن أبي طالب', 'أنس', 'ابن عباس', 'معاذ'], answer: 0 },
      { q: 'مفتاح الجنة هو؟', options: ['الصلاة', 'الصدقة', 'الصيام', 'الحج'], answer: 0 },
      { q: 'كم عدد أجزاء القرآن الكريم؟', options: ['20', '25', '30', '40'], answer: 2 },
      { q: 'الوضوء شرط لصحة…؟', options: ['الصلاة', 'الأكل', 'السفر', 'النوم'], answer: 0 },
    ],
    pairs: [
      { term: 'الزكاة', meaning: 'حق مالي للفقراء' }, { term: 'الصوم', meaning: 'الإمساك عن المفطرات' }, { term: 'الحج', meaning: 'قصد بيت الله الحرام' },
      { term: 'التوحيد', meaning: 'إفراد الله بالعبادة' }, { term: 'الأمانة', meaning: 'أداء الحقوق لأهلها' }, { term: 'البر', meaning: 'الإحسان للوالدين' },
    ],
    words: ['صلاة', 'زكاة', 'صيام', 'قرآن', 'أمانة', 'صدق', 'رحمة', 'إيمان'],
  },
  {
    id: 'digital', name: 'المهارات الرقمية', emoji: '💻', color: '#9388B8', tint: '#382F42',
    questions: [
      { q: 'ما اختصار وحدة المعالجة المركزية؟', options: ['GPU', 'CPU', 'RAM', 'USB'], answer: 1 },
      { q: 'أي مما يلي جهاز إدخال؟', options: ['الطابعة', 'الشاشة', 'لوحة المفاتيح', 'السماعة'], answer: 2 },
      { q: 'ما الامتداد الشائع لملفات الصور؟', options: ['.mp3', '.jpg', '.exe', '.docx'], answer: 1 },
      { q: 'أي كلمة مرور هي الأقوى؟', options: ['123456', 'password', 'Qd#9xT!2', 'ahmed'], answer: 2 },
      { q: 'ماذا نفعل مع رسالة مجهولة تطلب بياناتك؟', options: ['نرد بالبيانات', 'نتجاهلها ونبلغ', 'نشاركها', 'نفتح الرابط'], answer: 1 },
      { q: 'برنامج لإعداد العروض التقديمية؟', options: ['Excel', 'PowerPoint', 'Paint', 'Notepad'], answer: 1 },
      { q: 'ما وحدة قياس سعة التخزين الأكبر؟', options: ['KB', 'MB', 'GB', 'Byte'], answer: 2 },
      { q: 'ما الذي يحمي الجهاز من الفيروسات؟', options: ['مضاد الفيروسات', 'المروحة', 'الفأرة', 'الطابعة'], answer: 0 },
      { q: 'الرمز المستخدم في بريد إلكتروني قبل اسم النطاق؟', options: ['#', '@', '%', '&'], answer: 1 },
      { q: 'في البرمجة، الحلقة التكرارية تسمى؟', options: ['if', 'loop', 'print', 'int'], answer: 1 },
      { q: 'ما الذي يمثله الرقم الثنائي؟', options: ['0 و1', '0 إلى 9', 'A و B', '1 إلى 5'], answer: 0 },
      { q: 'عند النشر عبر الإنترنت يجب أن…؟', options: ['ننشر كل شيء', 'نحمي الخصوصية', 'نشارك كلمة المرور', 'نكتب الاسم الكامل والعنوان'], answer: 1 },
    ],
    pairs: [
      { term: 'متصفح', meaning: 'برنامج لتصفح الإنترنت' }, { term: 'خوارزمية', meaning: 'خطوات لحل مشكلة' }, { term: 'ملف', meaning: 'وعاء لحفظ البيانات' },
      { term: 'شبكة', meaning: 'أجهزة مترابطة' }, { term: 'تشفير', meaning: 'إخفاء البيانات بالرموز' }, { term: 'نسخ احتياطي', meaning: 'حفظ نسخة إضافية' },
    ],
    words: ['شبكة', 'ملف', 'برنامج', 'شاشة', 'حاسوب', 'خادم', 'رمز', 'بيانات'],
  },
];

export function subjectById(id: SubjectId): Subject {
  return SUBJECTS.find((s) => s.id === id) ?? SUBJECTS[0];
}
