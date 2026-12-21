import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { streamResponse, GatewayError } from 'npm:@lovable.dev/ai-gateway@0.2.1'
import type {} from '../_shared/ai-gateway/models.d.ts'
import { consumeRateLimit, getClientIp, sha256Identifier } from '../_shared/security.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

    if (!url || !serviceKey) {
      return json({ error: 'خدمة التحليل الذكي غير مهيأة بالسيرفر' }, 503)
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

    // 1. Authenticate caller (Must be a valid logged in user)
    const authHeader = req.headers.get('authorization') || ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!token) {
      return json({ error: 'غير مصرح: يجب تسجيل الدخول للوصول إلى المستشار الذكي' }, 401)
    }

    const { data: { user }, error: authError } = await admin.auth.getUser(token)
    if (authError || !user) {
      return json({ error: 'جلسة الدخول غير صالحة أو منتهية' }, 401)
    }

    // Check user role to apply suitable rate limits
    const { data: userRoleData } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .maybeSingle()

    const isStaff = userRoleData?.role === 'teacher' || userRoleData?.role === 'principal' || userRoleData?.role === 'admin'
    const maxUserRequests = isStaff ? 60 : 10
    const maxIpRequests = isStaff ? 100 : 20

    // 2. IP and User-level Rate Limiting (Anti-Abuse & DDoS Protection)
    const clientIp = getClientIp(req)
    const clientKey = await sha256Identifier(clientIp)
    
    const ipRateKey = `ai_rate_ip:${clientKey}`
    const ipRate = await consumeRateLimit(admin, ipRateKey, maxIpRequests, 3600, 3600)
    if (!ipRate.allowed) {
      return json({
        error: 'تم تجاوز الحد المسموح للاستعلامات الذكية لهذا الجهاز مؤقتاً. يرجى الانتظار والمحاولة لاحقاً.',
        retry_after: ipRate.retry_after_seconds,
      }, 429)
    }

    const userKey = await sha256Identifier(user.id)
    const userRateKey = `ai_rate_user:${userKey}`
    const userRate = await consumeRateLimit(admin, userRateKey, maxUserRequests, 3600, 3600)
    if (!userRate.allowed) {
      return json({
        error: 'تم تجاوز الحد الأقصى للتحليلات المتاحة لحسابك خلال هذه الساعة.',
        retry_after: userRate.retry_after_seconds,
      }, 429)
    }

    // 3. Parse and sanitize context
    const body = await req.json().catch(() => ({}))
    const {
      studentId,
      studentName,
      grade,
      className,
      modificationsCount = 0,
      grades = [],
      attendanceStats = { attendanceRate: 100, absentDays: 0, lateDays: 0, totalDays: 0 }
    } = body

    if (!studentId || typeof studentId !== 'string') {
      return json({ error: 'معرّف الطالب مطلوب لإجراء التحليل' }, 400)
    }

    // 4. Construct the prompt securely on the server (Protected from client-side prompt manipulation)
    const cleanStudentName = typeof studentName === 'string' ? studentName.slice(0, 80) : 'الطالب'
    const cleanGrade = typeof grade === 'string' ? grade.slice(0, 30) : ''
    const cleanClass = typeof className === 'string' ? className.slice(0, 30) : ''
    const cleanModCount = Number(modificationsCount) || grades.length || 0

    const prompt = `أنت مستشار تربوي وأكاديمي خبير في المدارس السعودية مخصص لمنصة "كشوفي".
مهمتك كتابة تقرير تحليلي استراتيجي احترافي وشامل وموجز لولي الأمر ليكون كمرآة صادقة تعكس مستوى الطالب وتطوره الأكاديمي الحقيقي.

بيانات الطالب:
- الاسم: ${cleanStudentName} (${cleanGrade} - ${cleanClass})
- إجمالي التعديلات على الدرجات: ${cleanModCount} تعديلاً
- نسبة المواظبة والحضور: ${attendanceStats?.attendanceRate ?? 100}% (أيام الغياب: ${attendanceStats?.absentDays ?? 0}، أيام التأخر: ${attendanceStats?.lateDays ?? 0})
- سجل المواد وأحدث التعديلات:
${Array.isArray(grades) ? grades.slice(0, 20).map((g: any) => `- مادة ${g.subject || 'مادة'}: الدرجة المرصودة ${g.currentGrade ?? g.current_grade ?? 0} (التعديل: ${(g.adjustment ?? 0) > 0 ? '+' + (g.adjustment ?? 0) : (g.adjustment ?? 0)}) ${g.reason ? '- الملاحظة: ' + g.reason : ''}`).join('\n') : 'لا توجد تفاصيل مواد'}

يرجى صياغة التقرير بدقة فائقة عبر 4 أقسام رئيسية باستخدام عناوين الماركداون الثلاثية (###) ونقاط محددة:

### 1. 🔍 التشخيص الأكاديمي الصريح
- حدد بوضوح وشفافية المواد التي يعاني فيها الطالب من نقص أو تراجع في الدرجات (مثلاً: "الطالب متأخر في **مادة كذا** بسبب...").
- ركز على المواد التي تحتاج معالجة عاجلة لرفع المعدل التراكمي.

### 2. 🌟 نقاط القوة والتميز الأكاديمي
- أبرز المواد التي حقق فيها درجات كاملة أو أظهر ثباتاً واستقراراً وتفوقاً.
- عبارات تحفيزية لتعزيز دافعية الطالب وإنجازه.

### 3. ⏱️ أثر المواظبة والحضور
- تحليل دقيق لكيفية تأثير نسبة الحضور (${attendanceStats?.attendanceRate ?? 100}%) والغياب أو التأخير على تركيز الطالب واستيعابه للحصص.

### 4. 💡 خطة الدعم المنزلي لولي الأمر
- **الخطوة الأولى:** إجراء عملي محدد يمكن لولي الأمر تطبيقه هذا الأسبوع لرفع درجات الطالب في المواد المتراجعة.
- **الخطوة الثانية:** أسلوب متابعة وتحفيز يومي في المنزل لترسيخ المفاهيم وتعزيز الانضباط.

قواعد التنسيق الإلزامية:
1. استخدم التنسيق النقطي (-) في كل قسم لتسهيل القراءة السريعة.
2. ضع أسماء المواد والدرجات والخطوات المهمة بين نجمتين مزدوجتين **مثل هذا** لإبرازها بوضوح.
3. التزم بلغة تربوية راقية وشفافة ومباشرة بدون حشو.
4. اختم التقرير بتوقيع مستقل في سطر منفصل:
المستشار التربوي الذكي - كشوفي`

    // 5. Query the Lovable AI Gateway (ChatGPT)
    let generatedText = ''
    try {
      const stream = await streamResponse({
        model: 'openai/gpt-6-astra',
        input: prompt,
        reasoning: { effort: 'low' },
        max_output_tokens: 1500,
      })
      for await (const event of stream) {
        if (event.type === 'response.output_text.delta') generatedText += event.delta
      }
    } catch (err) {
      if (err instanceof GatewayError) {
        console.error('ai-advisor gateway error:', err.code, err.httpStatus)
        if (err.httpStatus === 429) return json({ error: 'الخدمة مشغولة حالياً، حاول بعد قليل.' }, 429)
        if (err.httpStatus === 402) return json({ error: 'نفد رصيد الذكاء الاصطناعي مؤقتاً.' }, 402)
      } else throw err
    }
    generatedText = generatedText.trim()
    if (!generatedText) {
      return json({ error: 'تعذر توليد التحليل الذكي حالياً. يرجى المحاولة لاحقاً.' }, 502)
    }
    const modelSuccess = 'ChatGPT'

    // 6. Return response to client without exposing any API keys, models internal URLs or sensitive headers
    return json({
      success: true,
      analysisText: generatedText,
      modelUsed: modelSuccess || 'AI Advisor',
      generatedAt: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error('ai-advisor error:', error?.message)
    return json({ error: 'حدث خطأ أثناء معالجة التحليل الذكي' }, 500)
  }
})
