// Gemini Smart Advisor for Student Academic Performance & Parent Guidance
// Completely secured via backend proxy (Supabase Edge Function) - No credentials exposed to browser.
import { supabase } from '@/integrations/supabase/client';

export interface StudentAIContext {
  studentId: string;
  studentName: string;
  grade: string;
  className: string;
  modificationsCount: number;
  firstModificationDate?: string | null;
  grades: Array<{
    subject: string;
    originalGrade: number;
    currentGrade: number;
    adjustment: number;
    reason?: string | null;
    date?: string;
  }>;
  attendanceStats: {
    attendanceRate: number | string;
    absentDays: number;
    lateDays: number;
    totalDays: number;
  };
}

export interface StoredAIAnalysis {
  studentId: string;
  analysisText: string;
  generatedAt: string;
  modificationsCount: number;
  modelUsed?: string;
}

const STORAGE_PREFIX = 'khofi_ai_analysis_';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Check if the student is eligible for AI analysis according to the business rules:
 * 1. Must have at least 5 modifications.
 * 2. If > 10 modifications: Instant analysis allowed on entry, but must wait 7 days for next one.
 * 3. If 5-10 modifications: Must have passed 7 days since first grade entry (or previous analysis).
 */
export function checkAIEligibility(
  modCount: number,
  lastAnalysisDate?: string | null,
  firstGradeDate?: string | null
): {
  eligible: boolean;
  status: 'too_few_records' | 'needs_time_wait' | 'ready' | 'cooldown';
  remainingDays?: number;
  message: string;
} {
  if (modCount < 5) {
    return {
      eligible: false,
      status: 'too_few_records',
      message: `يتطلب التحليل الذكي توفر 5 تعديلات درجات على الأقل (تم رصد: ${modCount}/5).`
    };
  }

  const now = Date.now();

  // If already analyzed before, 7 days cooldown applies to all students
  if (lastAnalysisDate) {
    const lastTime = new Date(lastAnalysisDate).getTime();
    if (!isNaN(lastTime)) {
      const elapsed = now - lastTime;
      if (elapsed < SEVEN_DAYS_MS) {
        const remainingDays = Math.ceil((SEVEN_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000));
        return {
          eligible: false,
          status: 'cooldown',
          remainingDays,
          message: `التحليل الحالي محدّث. التحليل الذكي القادم سيكون متاحاً بعد ${remainingDays} أيام.`
        };
      }
    }
  }

  // Fast track for students with more than 10 modifications:
  if (modCount > 10) {
    return {
      eligible: true,
      status: 'ready',
      message: 'مؤشرات الأداء كافية للتحليل الفوري (> 10 تعديلات).'
    };
  }

  // For 5 to 10 modifications: verify that at least 7 days have passed since the first modification
  if (firstGradeDate) {
    const firstTime = new Date(firstGradeDate).getTime();
    if (!isNaN(firstTime)) {
      const elapsed = now - firstTime;
      if (elapsed < SEVEN_DAYS_MS) {
        const remainingDays = Math.ceil((SEVEN_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000));
        return {
          eligible: false,
          status: 'needs_time_wait',
          remainingDays,
          message: `تم رصد ${modCount} تعديلات. يتطلب تفعيل التحليل مرور أسبوع على أول رصد (متبقي: ${remainingDays} أيام).`
        };
      }
    }
  }

  return {
    eligible: true,
    status: 'ready',
    message: 'جاهز لإجراء التحليل الذكي.'
  };
}

/**
 * Load cached analysis from localStorage
 */
export function getStoredStudentAnalysis(studentId: string): StoredAIAnalysis | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${studentId}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoredAIAnalysis;
  } catch {
    return null;
  }
}

/**
 * Save analysis to localStorage
 */
export function saveStudentAnalysis(studentId: string, analysis: StoredAIAnalysis) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${studentId}`, JSON.stringify(analysis));
  } catch {}
}

/**
 * Generate AI Academic Analysis using the secure backend Supabase Edge Function `ai-advisor`.
 * The API keys, prompt engineering, and external Gemini endpoints are strictly protected on the backend.
 */
export async function generateStudentAIAnalysis(context: StudentAIContext): Promise<{
  success: boolean;
  analysisText?: string;
  errorMessage?: string;
  modelUsed?: string;
}> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const headers: Record<string, string> = {};
    if (session?.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
    }

    const { data, error } = await supabase.functions.invoke('ai-advisor', {
      body: {
        studentId: context.studentId,
        studentName: context.studentName,
        grade: context.grade,
        className: context.className,
        modificationsCount: context.modificationsCount,
        grades: context.grades,
        attendanceStats: context.attendanceStats,
      },
      headers,
    });

    let extractedError: string | null = null;
    if (error) {
      console.warn('[GeminiAdvisor] Proxy function error:', error);
      try {
        if ('context' in error && (error as any).context && typeof (error as any).context.json === 'function') {
          const errBody = await (error as any).context.json();
          if (errBody?.error) extractedError = errBody.error;
        }
      } catch {
        // Fallback to error message
      }
      if (!extractedError) extractedError = error.message;
    }

    if (data?.error) {
      extractedError = data.error;
    }

    if (!data?.success || !data?.analysisText) {
      return {
        success: false,
        errorMessage: extractedError || 'تعذر على الذكاء الاصطناعي إجراء التحليل حالياً. يرجى المحاولة لاحقاً.',
      };
    }

    const result: StoredAIAnalysis = {
      studentId: context.studentId,
      analysisText: data.analysisText,
      generatedAt: data.generatedAt || new Date().toISOString(),
      modificationsCount: context.modificationsCount,
      modelUsed: data.modelUsed,
    };

    saveStudentAnalysis(context.studentId, result);

    return {
      success: true,
      analysisText: result.analysisText,
      modelUsed: data.modelUsed,
    };
  } catch (err: any) {
    console.error('[GeminiAdvisor] Client invoke error:', err);
    return {
      success: false,
      errorMessage: err?.message || 'حدث خطأ غير متوقع أثناء معالجة التحليل الذكي.',
    };
  }
}
