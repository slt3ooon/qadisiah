import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn() } }));
import { checkAIEligibility } from '@/lib/geminiAdvisor';
import {
  DEFAULT_ROLE_TEMPLATES,
  resolveTeacherPermissions,
  type StaffPermissionsMap,
} from '@/lib/staffPermissions';
import {
  submitAbsenceExcuse,
  reviewAbsenceExcuse,
  fetchSchoolAbsenceExcuses,
} from '@/lib/absenceExcuses';

describe('AI Advisor Eligibility Rules', () => {
  it('blocks analysis if student has fewer than 5 grade modifications', () => {
    const res = checkAIEligibility(3, null, null);
    expect(res.eligible).toBe(false);
    expect(res.status).toBe('too_few_records');
    expect(res.message).toContain('5 تعديلات');
  });

  it('allows instant analysis if student has more than 10 modifications (> 10)', () => {
    const res = checkAIEligibility(12, null, null);
    expect(res.eligible).toBe(true);
    expect(res.status).toBe('ready');
  });

  it('enforces 7-day cooldown if analysis was generated recently', () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const res = checkAIEligibility(12, twoDaysAgo, null);
    expect(res.eligible).toBe(false);
    expect(res.status).toBe('cooldown');
    expect(res.remainingDays).toBe(5);
  });

  it('allows analysis for 5 to 10 modifications only after 7 days have passed since first grade', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const resWaiting = checkAIEligibility(6, null, threeDaysAgo);
    expect(resWaiting.eligible).toBe(false);
    expect(resWaiting.status).toBe('needs_time_wait');

    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    const resReady = checkAIEligibility(6, null, tenDaysAgo);
    expect(resReady.eligible).toBe(true);
    expect(resReady.status).toBe('ready');
  });
});

describe('Staff Granular Permissions', () => {
  it('assigns correct default template when position is student_affairs_deputy (وكيل شؤون طلاب)', () => {
    const perms = resolveTeacherPermissions('teacher-1', 'student_affairs_deputy', null);
    expect(perms.can_view_all_students).toBe(true);
    expect(perms.can_post_student_announcements).toBe(true);
    expect(perms.can_post_teacher_announcements).toBe(true);
    expect(perms.can_approve_excuses).toBe(true);
    expect(perms.can_manage_tickets).toBe(true);
    expect(perms.can_post_activities).toBe(false);
  });

  it('allows custom checkbox override for a standard teacher', () => {
    // Normal teacher defaults
    const normal = resolveTeacherPermissions('teacher-2', 'teacher', null);
    expect(normal.can_view_all_students).toBe(false);
    expect(normal.can_post_student_announcements).toBe(false);
    expect(normal.can_post_teacher_announcements).toBe(false);
    expect(normal.can_approve_excuses).toBe(false);
    expect(normal.can_manage_tickets).toBe(false);
    expect(normal.can_post_activities).toBe(false);

    // Custom override applied by principal
    const customMap: StaffPermissionsMap = {
      'teacher-2': {
        can_post_student_announcements: true,
        can_approve_excuses: true,
        can_post_activities: true,
      },
    };

    const customized = resolveTeacherPermissions('teacher-2', 'teacher', customMap);
    expect(customized.can_post_student_announcements).toBe(true);
    expect(customized.can_approve_excuses).toBe(true);
    expect(customized.can_post_activities).toBe(true);
    expect(customized.can_view_all_students).toBe(false);
    expect(customized.can_manage_tickets).toBe(false);
  });
});

describe('Absence Excuse Flow', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('submits excuse with pending status and allows review', async () => {
    const schoolId = 'test-school-123';
    const entry = { id: 'request', status: 'pending', reason: 'عذر مرضي مع تقرير طبي' };
    const rpc = vi.mocked(supabase.rpc);
    rpc.mockResolvedValueOnce({ data: entry, error: null } as never)
      .mockResolvedValueOnce({ data: [entry], error: null } as never)
      .mockResolvedValueOnce({ data: { ...entry, status: 'approved' }, error: null } as never);
    const subRes = await submitAbsenceExcuse({
      schoolId,
      absenceDate: '2026-09-20',
      reason: 'عذر مرضي مع تقرير طبي',
    });

    expect(subRes.success).toBe(true);
    expect(subRes.excuse?.status).toBe('pending');

    const list = await fetchSchoolAbsenceExcuses(schoolId);
    expect(list.length).toBe(1);
    expect(list[0].reason).toBe('عذر مرضي مع تقرير طبي');

    // Review and approve
    const reviewRes = await reviewAbsenceExcuse({
      schoolId,
      excuseId: list[0].id,
      status: 'approved',
    });

    expect(reviewRes.success).toBe(true);
    expect(reviewRes.updatedExcuse?.status).toBe('approved');
    expect(localStorage.length).toBe(0);
  });

  it('does not report success or cache private data when the server refuses an excuse', async () => {
    vi.mocked(supabase.rpc).mockResolvedValueOnce({ data: null, error: { code: '42501' } } as never);
    const result = await submitAbsenceExcuse({ schoolId: 'school', absenceDate: '2026-09-20', reason: 'اختبار' });
    expect(result.success).toBe(false);
    expect(localStorage.length).toBe(0);
  });
});

describe('Arabic Role and Position Labeling', () => {
  it('converts English role slugs to official Arabic titles', async () => {
    const { getPositionLabel } = await import('@/lib/schoolConfig');
    expect(getPositionLabel('student_affairs_deputy')).toBe('وكيل شؤون الطلاب');
    expect(getPositionLabel('counselor')).toBe('المرشد الطلابي');
    expect(getPositionLabel('student_counselor')).toBe('المرشد الطلابي');
    expect(getPositionLabel('educational_deputy')).toBe('وكيل الشؤون التعليمية والمدرسية');
    expect(getPositionLabel('activity_leader')).toBe('رائد النشاط');
    expect(getPositionLabel('teacher')).toBe('معلم');
    expect(getPositionLabel(null)).toBe('معلم');
    expect(getPositionLabel(undefined)).toBe('معلم');
    expect(getPositionLabel('')).toBe('معلم');
    expect(getPositionLabel('معلم')).toBe('معلم');
  });
});

