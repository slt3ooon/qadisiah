// Electronic Absence Excuse Management Service
import { supabase } from '@/integrations/supabase/client';

export type ExcuseStatus = 'pending' | 'approved' | 'rejected';

export interface AbsenceExcuse {
  id: string;
  student_id: string;
  student_name: string;
  student_national_id?: string;
  grade?: string;
  class_name?: string;
  school_id: string;
  attendance_id?: string;
  absence_date: string; // YYYY-MM-DD
  reason: string;
  attachment_path?: string | null;
  status: ExcuseStatus;
  review_notes?: string;
  created_at: string;
  reviewed_at?: string;
  reviewed_by?: string;
  reviewer_name?: string;
}

type Params = {
  p_action: 'list' | 'submit' | 'approved' | 'rejected';
  p_school: string;
  p_id?: string;
  p_day?: string;
  p_text?: string;
  p_attachment?: string;
};

async function request(args: Params) {
  const rpc = supabase.rpc.bind(supabase) as unknown as (name: 'school_absence_workflow', params: Params) =>
    PromiseLike<{ data: AbsenceExcuse[] | AbsenceExcuse | null; error: { code: string } | null }>;
  const { data, error } = await rpc('school_absence_workflow', args);
  if (error || !data) {
    if (error?.code === '40001') throw new Error('تغيّرت حالة الطلب. حدّث السجل قبل المحاولة مجددًا.');
    if (error?.code === '42501') throw new Error('تعذّر التحقق من صلاحية الحساب أو المرفق.');
    if (error?.code === '22023') throw new Error('لم يُعثر على غياب مسجّل بهذا التاريخ.');
    throw new Error('تعذّر الاتصال بسجل الأعذار. حاول مرة أخرى.');
  }
  return data;
}

export async function fetchSchoolAbsenceExcuses(schoolId: string): Promise<AbsenceExcuse[]> {
  const data = await request({ p_action: 'list', p_school: schoolId });
  if (!Array.isArray(data)) throw new Error('تعذّر تحميل الطلبات.');
  return data;
}

export async function submitAbsenceExcuse(params: {
  schoolId: string;
  attendanceId?: string;
  absenceDate: string;
  reason: string;
  attachmentPath?: string;
}): Promise<{ success: boolean; excuse?: AbsenceExcuse; error?: string }> {
  try {
    const excuse = await request({
      p_action: 'submit', p_school: params.schoolId, p_id: params.attendanceId,
      p_day: params.absenceDate, p_text: params.reason.trim(), p_attachment: params.attachmentPath,
    });
    if (Array.isArray(excuse) || excuse.status !== 'pending' || !excuse.id) throw new Error('تعذّر تأكيد الإرسال.');
    return { success: true, excuse };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'تعذّر إرسال الطلب.' };
  }
}

export async function reviewAbsenceExcuse(params: {
  schoolId: string;
  excuseId: string;
  status: 'approved' | 'rejected';
  reviewNotes?: string;
}): Promise<{ success: boolean; updatedExcuse?: AbsenceExcuse; error?: string }> {
  try {
    const updatedExcuse = await request({
      p_school: params.schoolId, p_id: params.excuseId, p_action: params.status, p_text: params.reviewNotes?.trim(),
    });
    if (Array.isArray(updatedExcuse) || updatedExcuse.id !== params.excuseId || updatedExcuse.status !== params.status) {
      throw new Error('تعذّر تأكيد قرار المراجعة.');
    }
    return { success: true, updatedExcuse };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'تعذّر تحديث الطلب.' };
  }
}
