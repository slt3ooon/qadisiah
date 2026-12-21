// School level types and configuration

export type SchoolLevel = 'elementary' | 'middle' | 'high';

export const schoolLevelLabels: Record<SchoolLevel, string> = {
  elementary: 'ابتدائي',
  middle: 'متوسط',
  high: 'ثانوي',
};

export const schoolLevelOptions: { value: SchoolLevel; label: string }[] = [
  { value: 'elementary', label: 'المرحلة الابتدائية' },
  { value: 'middle', label: 'المرحلة المتوسطة' },
  { value: 'high', label: 'المرحلة الثانوية' },
];

// Grades per level
export function getGradesByLevel(level: SchoolLevel): string[] {
  const levelLabel = schoolLevelLabels[level];
  switch (level) {
    case 'elementary':
      return [
        `الأول ${levelLabel}`, `الثاني ${levelLabel}`, `الثالث ${levelLabel}`,
        `الرابع ${levelLabel}`, `الخامس ${levelLabel}`, `السادس ${levelLabel}`,
      ];
    case 'middle':
      return [
        `الأول ${levelLabel}`, `الثاني ${levelLabel}`, `الثالث ${levelLabel}`,
      ];
    case 'high':
      return [
        `الأول ${levelLabel}`, `الثاني ${levelLabel}`, `الثالث ${levelLabel}`,
      ];
  }
}

// Sections (فصول) - simple numbers 1-6
export function getSections(): string[] {
  return ['1', '2', '3', '4', '5', '6'];
}

// Legacy: get all class combos (kept for backward compatibility)
export function getClassesByLevel(level: SchoolLevel): string[] {
  return getSections();
}

// Subjects per level
export const subjectsByLevel: Record<SchoolLevel, string[]> = {
  elementary: [
    'القرآن الكريم والدراسات الإسلامية',
    'اللغة العربية',
    'الرياضيات',
    'العلوم',
    'اللغة الإنجليزية',
    'الدراسات الاجتماعية',
    'التربية الفنية',
    'التربية البدنية والدفاع عن النفس',
    'المهارات الحياتية والأسرية',
    'المهارات الرقمية',
  ],
  middle: [
    'القرآن الكريم والدراسات الإسلامية',
    'اللغة العربية',
    'الرياضيات',
    'العلوم',
    'اللغة الإنجليزية',
    'الدراسات الاجتماعية',
    'التفكير الناقد',
    'المهارات الرقمية',
    'المهارات الحياتية والأسرية',
    'التربية الفنية',
    'التربية البدنية والدفاع عن النفس',
  ],
  high: [
    'القرآن الكريم',
    'الدراسات الإسلامية',
    'اللغة العربية',
    'اللغة الإنجليزية',
    'الرياضيات',
    'الدراسات الاجتماعية',
    'التفكير الناقد',
    'الأحياء',
    'الكيمياء',
    'الفيزياء',
    'المهارات الرقمية',
    'المهارات الحياتية',
  ],
};

// Teacher positions
export const teacherPositions = [
  { value: 'teacher', label: 'معلم' },
  { value: 'student_affairs_deputy', label: 'وكيل شؤون الطلاب' },
  { value: 'educational_deputy', label: 'وكيل الشؤون التعليمية والمدرسية' },
  { value: 'counselor', label: 'المرشد الطلابي' },
  { value: 'health_coordinator', label: 'الموجّه الصحي' },
  { value: 'activity_leader', label: 'رائد النشاط' },
];

const POSITION_ARABIC_MAP: Record<string, string> = {
  teacher: 'معلم',
  counselor: 'المرشد الطلابي',
  student_counselor: 'المرشد الطلابي',
  student_affairs_deputy: 'وكيل شؤون الطلاب',
  educational_deputy: 'وكيل الشؤون التعليمية والمدرسية',
  activity_leader: 'رائد النشاط',
  health_coordinator: 'الموجّه الصحي',
  principal: 'مدير المدرسة',
  vice_principal: 'وكيل المدرسة',
  admin: 'مسؤول النظام',
  supervisor: 'مشرف تربوي',
};

export function getPositionLabel(position: string | null | undefined): string {
  if (!position) return 'معلم';
  const trimmed = position.trim();
  if (!trimmed) return 'معلم';
  if (POSITION_ARABIC_MAP[trimmed.toLowerCase()]) {
    return POSITION_ARABIC_MAP[trimmed.toLowerCase()];
  }
  const found = teacherPositions.find(p => p.value.toLowerCase() === trimmed.toLowerCase());
  if (found) return found.label;
  return trimmed;
}

// Teacher class helpers - format: "grade|section" e.g. "الأول متوسط|1"
export function parseTeacherClass(cls: string): { grade: string; section: string } | null {
  const parts = cls.split('|');
  if (parts.length === 2) return { grade: parts[0], section: parts[1] };
  return null;
}

export function formatTeacherClass(cls: string): string {
  const parsed = parseTeacherClass(cls);
  if (parsed) return `${parsed.grade} - فصل ${parsed.section}`;
  return `فصل ${cls}`;
}

export function matchesTeacherClass(studentGrade: string, studentClass: string, teacherClass: string): boolean {
  const parsed = parseTeacherClass(teacherClass);
  if (parsed) return studentGrade === parsed.grade && studentClass === parsed.section;
  return studentClass === teacherClass;
}

const gradeOrder = schoolLevelOptions.flatMap(({ value }) => getGradesByLevel(value));

export function getTeacherClassGroups(classes: string[]): { grade: string; section: string; key: string }[] {
  return [...new Set(classes)]
    .map(cls => {
      const parsed = parseTeacherClass(cls);
      if (parsed) return { grade: parsed.grade, section: parsed.section, key: cls };
      return { grade: '', section: cls, key: cls };
    })
    .sort((a, b) => gradeOrder.indexOf(a.grade) - gradeOrder.indexOf(b.grade)
      || a.grade.localeCompare(b.grade, 'ar') || a.section.localeCompare(b.section, 'ar', { numeric: true }));
}
