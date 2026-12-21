import React from 'react';
import { 
  AlertTriangle, 
  Sparkles, 
  CalendarDays, 
  HeartHandshake, 
  CheckCircle2, 
  BookOpen, 
  TrendingDown, 
  Award, 
  Lightbulb, 
  Clock, 
  Check, 
  ChevronLeft,
  Flame,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface RichMarkdownTextProps {
  content: string;
  className?: string;
}

type SectionType = 'diagnosis' | 'strengths' | 'attendance' | 'action_plan' | 'signature' | 'general';

interface ParsedSection {
  type: SectionType;
  title?: string;
  icon?: React.ReactNode;
  badgeLabel?: string;
  badgeClass?: string;
  cardClass?: string;
  lines: string[];
}

/**
 * Enhanced inline markdown formatter: parses **bold**, chips, and metrics into styled elements
 */
export function formatInlineMarkdown(text: string): React.ReactNode {
  if (!text) return null;

  // Split by bold markdown **...**
  const parts = text.split(/(\*\*[^*]+\*\*)/g);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const boldText = part.slice(2, -2).trim();

      // Check if it's a step label (e.g. الخطوة الأولى: or الخطوة 1:)
      if (boldText.startsWith('الخطوة') || boldText.startsWith('أولاً') || boldText.startsWith('ثانياً')) {
        return (
          <span
            key={idx}
            className="inline-flex items-center gap-1 font-extrabold text-amber-700 dark:text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg text-xs ml-1 shadow-2xs"
          >
            <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
            {boldText}
          </span>
        );
      }

      // Check if it's a subject name (مادة ...)
      if (boldText.includes('مادة') || boldText.includes('رياضيات') || boldText.includes('لغتي') || boldText.includes('علوم') || boldText.includes('إنجليزي') || boldText.includes('إسلامية')) {
        return (
          <span
            key={idx}
            className="inline-flex items-center font-bold text-foreground bg-primary/10 dark:bg-primary/25 border border-primary/30 px-2 py-0.5 rounded-md text-xs sm:text-sm mx-0.5 text-primary shadow-2xs"
          >
            {boldText}
          </span>
        );
      }

      // Check if it's a positive score/grade or percentage (e.g. +5, 100%, كاملة)
      if (boldText.includes('+') || boldText.includes('100%') || boldText.includes('كاملة') || boldText.includes('ممتاز')) {
        return (
          <span
            key={idx}
            className="inline-flex items-center font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded-md text-xs sm:text-sm mx-0.5"
          >
            {boldText}
          </span>
        );
      }

      // Check if it's a negative score or warning (e.g. -3, نقص, تراجع)
      if (boldText.includes('-') || boldText.includes('نقص') || boldText.includes('تراجع') || boldText.includes('متأخر')) {
        return (
          <span
            key={idx}
            className="inline-flex items-center font-extrabold text-rose-700 dark:text-rose-300 bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 rounded-md text-xs sm:text-sm mx-0.5"
          >
            {boldText}
          </span>
        );
      }

      // Standard highlighted emphasis
      return (
        <strong
          key={idx}
          className="font-bold text-foreground bg-muted/80 dark:bg-muted/60 px-1.5 py-0.5 rounded-md inline-block mx-0.5 border border-border/50 text-xs sm:text-sm"
        >
          {boldText}
        </strong>
      );
    }

    return <span key={idx}>{part}</span>;
  });
}

/**
 * Checks if a line represents a section heading in any format Gemini might generate
 */
function isSectionHeading(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;

  // 1. Markdown heading (#, ##, ###, ####)
  if (/^#{1,4}\s+/.test(trimmed)) return true;

  // 2. Numbered heading: 1., 2., 3., 4., ١., ٢., ٣., ٤. (with or without bold asterisks)
  if (/^(\*{0,2}(?:[1-4]|[١-٤])[\.\-\)]\s*)/.test(trimmed)) return true;

  // 3. Section keyword match at the line beginning
  const clean = trimmed.replace(/[*#_~`]/g, '').trim();
  if (
    clean.startsWith('التشخيص') ||
    clean.startsWith('نقاط القوة') ||
    clean.startsWith('أثر المواظبة') ||
    clean.startsWith('أثر الحضور') ||
    clean.startsWith('خطة الدعم')
  ) {
    return true;
  }

  return false;
}

/**
 * Classifies section type and configures its theme styling
 */
function getSectionConfig(rawTitle: string): {
  type: SectionType;
  title: string;
  icon: React.ReactNode;
  badgeLabel: string;
  badgeClass: string;
  cardClass: string;
} {
  // Clean emojis, leading markdown symbols, and numbers
  const cleanTitle = rawTitle
    .replace(/^#+\s*/, '')
    .replace(/^\*{0,2}(?:[1-4]|[١-٤])[\.\-\)]\s*/, '')
    .replace(/[*_~`]/g, '')
    .replace(/^[🔍🌟⏱️💡📌🏆⚠️]\s*/, '')
    .trim();

  const lower = cleanTitle.toLowerCase();

  // 1. Diagnosis Section
  if (
    lower.includes('تشخيص') ||
    lower.includes('نقص') ||
    lower.includes('تراجع') ||
    lower.includes('ضعف') ||
    rawTitle.includes('1.') ||
    rawTitle.includes('١.')
  ) {
    return {
      type: 'diagnosis',
      title: cleanTitle || 'التشخيص الأكاديمي الصريح',
      icon: <TrendingDown className="h-4 w-4 text-rose-500" />,
      badgeLabel: 'تشخيص النواقص والمواد المتراجعة',
      badgeClass: 'bg-rose-500/10 text-rose-600 border-rose-500/30 dark:text-rose-400',
      cardClass: 'border-rose-500/25 bg-gradient-to-br from-rose-500/[0.04] via-card to-card dark:from-rose-500/[0.08]',
    };
  }

  // 2. Strengths Section
  if (
    lower.includes('تميز') ||
    lower.includes('قوة') ||
    lower.includes('تفوق') ||
    lower.includes('ثبات') ||
    rawTitle.includes('2.') ||
    rawTitle.includes('٢.')
  ) {
    return {
      type: 'strengths',
      title: cleanTitle || 'نقاط القوة والتميز الأكاديمي',
      icon: <Award className="h-4 w-4 text-emerald-500" />,
      badgeLabel: 'مواد التميز والتفوق',
      badgeClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400',
      cardClass: 'border-emerald-500/25 bg-gradient-to-br from-emerald-500/[0.04] via-card to-card dark:from-emerald-500/[0.08]',
    };
  }

  // 3. Attendance Section
  if (
    lower.includes('مواظبة') ||
    lower.includes('غياب') ||
    lower.includes('حضور') ||
    lower.includes('انضباط') ||
    rawTitle.includes('3.') ||
    rawTitle.includes('٣.')
  ) {
    return {
      type: 'attendance',
      title: cleanTitle || 'أثر الحضور والمواظبة على التحصيل',
      icon: <CalendarDays className="h-4 w-4 text-sky-500" />,
      badgeLabel: 'الانضباط والمواظبة',
      badgeClass: 'bg-sky-500/10 text-sky-600 border-sky-500/30 dark:text-sky-400',
      cardClass: 'border-sky-500/25 bg-gradient-to-br from-sky-500/[0.04] via-card to-card dark:from-sky-500/[0.08]',
    };
  }

  // 4. Action Plan for Parent/Guardian
  if (
    lower.includes('منزل') ||
    lower.includes('نصيح') ||
    lower.includes('دعم') ||
    lower.includes('خطة') ||
    lower.includes('ولي') ||
    rawTitle.includes('4.') ||
    rawTitle.includes('٤.')
  ) {
    return {
      type: 'action_plan',
      title: cleanTitle || 'خطة الدعم المنزلي لولي الأمر',
      icon: <HeartHandshake className="h-4 w-4 text-amber-500" />,
      badgeLabel: 'خطة الدعم المنزلي لولي الأمر',
      badgeClass: 'bg-amber-500/10 text-amber-600 border-amber-500/30 dark:text-amber-400',
      cardClass: 'border-amber-500/30 bg-gradient-to-br from-amber-500/[0.06] via-card to-card dark:from-amber-500/[0.1] shadow-xs',
    };
  }

  // Fallback / General Section
  return {
    type: 'general',
    title: cleanTitle,
    icon: <BookOpen className="h-4 w-4 text-primary" />,
    badgeLabel: 'توجيه تربوي',
    badgeClass: 'bg-primary/10 text-primary border-primary/20',
    cardClass: 'border-border/60 bg-card/60',
  };
}

/**
 * Rich Formatter for AI Educational Advisor Report
 */
export function RichMarkdownText({ content, className }: RichMarkdownTextProps) {
  if (!content) return null;

  const rawLines = content.split('\n').map(l => l.trimEnd());
  const sections: ParsedSection[] = [];
  let currentSection: ParsedSection = { type: 'general', lines: [] };
  let signatureLine: string | null = null;

  rawLines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Detect signature line (e.g. المستشار التربوي الذكي - كشوفي)
    if (trimmed.includes('المستشار التربوي') || trimmed.includes('كشوفي') && (trimmed.startsWith('المستشار') || trimmed.startsWith('توقيع'))) {
      signatureLine = trimmed.replace(/[*_~`]/g, '');
      return;
    }

    if (isSectionHeading(line)) {
      if (currentSection.lines.length > 0 || currentSection.title) {
        sections.push(currentSection);
      }

      const conf = getSectionConfig(line);
      currentSection = {
        type: conf.type,
        title: conf.title,
        icon: conf.icon,
        badgeLabel: conf.badgeLabel,
        badgeClass: conf.badgeClass,
        cardClass: conf.cardClass,
        lines: [],
      };
    } else {
      currentSection.lines.push(line);
    }
  });

  if (currentSection.lines.length > 0 || currentSection.title) {
    sections.push(currentSection);
  }

  return (
    <div className={cn("space-y-4", className)}>
      {sections.map((section, sIdx) => {
        const validLines = section.lines.filter(l => l.trim().length > 0);
        if (!section.title && validLines.length === 0) return null;

        return (
          <div
            key={sIdx}
            className={cn(
              "rounded-2xl border p-4 sm:p-5 transition-all duration-300 shadow-xs",
              section.cardClass || "bg-card border-border/70"
            )}
          >
            {/* Section Header */}
            {section.title && (
              <div className="flex items-center justify-between gap-3 mb-3.5 pb-3 border-b border-border/50 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-background border border-border/60 shadow-xs shrink-0">
                    {section.icon}
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-foreground">
                    {section.title}
                  </h4>
                </div>
                {section.badgeLabel && (
                  <Badge variant="outline" className={cn("text-[11px] font-bold py-0.5 px-2.5 shadow-2xs", section.badgeClass)}>
                    {section.badgeLabel}
                  </Badge>
                )}
              </div>
            )}

            {/* Section Content Items */}
            <div className="space-y-2.5">
              {validLines.map((line, lIdx) => {
                const trimmed = line.trim();
                const isBullet = trimmed.startsWith('*') || trimmed.startsWith('-') || /^[0-9]+[.-]/.test(trimmed) || /^[١-٩]+[.-]/.test(trimmed);
                const cleanLine = trimmed
                  .replace(/^[*•-]\s*/, '')
                  .replace(/^[0-9]+[.-]\s*/, '')
                  .replace(/^[١-٩]+[.-]\s*/, '');

                // Case 1: Action Plan Steps rendering
                if (section.type === 'action_plan' && isBullet) {
                  const stepNumber = lIdx + 1;
                  return (
                    <div
                      key={lIdx}
                      className="flex items-start gap-3 p-3.5 rounded-xl bg-background/80 border border-amber-500/25 shadow-2xs hover:border-amber-500/40 transition-colors"
                    >
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white font-black text-xs shadow-xs mt-0.5">
                        {stepNumber === 1 ? '١' : stepNumber === 2 ? '٢' : stepNumber}
                      </div>
                      <div className="flex-1 text-xs sm:text-sm leading-relaxed text-foreground">
                        {formatInlineMarkdown(cleanLine)}
                      </div>
                    </div>
                  );
                }

                // Case 2: Diagnosis Items rendering (Deficit items)
                if (section.type === 'diagnosis' && isBullet) {
                  return (
                    <div
                      key={lIdx}
                      className="flex items-start gap-3 p-3 rounded-xl bg-rose-500/[0.04] dark:bg-rose-500/[0.08] border border-rose-500/20 shadow-2xs"
                    >
                      <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                      <div className="flex-1 text-xs sm:text-sm leading-relaxed text-foreground">
                        {formatInlineMarkdown(cleanLine)}
                      </div>
                    </div>
                  );
                }

                // Case 3: Strengths Items rendering
                if (section.type === 'strengths' && isBullet) {
                  return (
                    <div
                      key={lIdx}
                      className="flex items-start gap-3 p-3 rounded-xl bg-emerald-500/[0.04] dark:bg-emerald-500/[0.08] border border-emerald-500/20 shadow-2xs"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <div className="flex-1 text-xs sm:text-sm leading-relaxed text-foreground">
                        {formatInlineMarkdown(cleanLine)}
                      </div>
                    </div>
                  );
                }

                // Case 4: Attendance Items rendering
                if (section.type === 'attendance' && isBullet) {
                  return (
                    <div
                      key={lIdx}
                      className="flex items-start gap-3 p-3 rounded-xl bg-sky-500/[0.04] dark:bg-sky-500/[0.08] border border-sky-500/20 shadow-2xs"
                    >
                      <Clock className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
                      <div className="flex-1 text-xs sm:text-sm leading-relaxed text-foreground">
                        {formatInlineMarkdown(cleanLine)}
                      </div>
                    </div>
                  );
                }

                // Default standard line
                return (
                  <div
                    key={lIdx}
                    className={cn(
                      "text-xs sm:text-sm leading-relaxed text-foreground/90",
                      isBullet && "flex items-start gap-2.5 bg-background/50 p-2.5 rounded-xl border border-border/40"
                    )}
                  >
                    {isBullet && (
                      <div className="h-2 w-2 rounded-full bg-primary/80 mt-1.5 shrink-0" />
                    )}
                    <div className="flex-1">
                      {formatInlineMarkdown(cleanLine)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Official Verified AI Footer Seal */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-primary/10 via-card to-indigo-500/10 border border-primary/20 shadow-xs mt-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-indigo-600 text-white shadow-xs shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-foreground">
              {signatureLine || 'المستشار التربوي الذكي · منصة كشوفي'}
            </p>
            <p className="text-[11px] text-muted-foreground">
              تحليل دوري معتمد بالذكاء الاصطناعي موجه لدعم ولي الأمر والارتقاء بالمستوى الدراسي
            </p>
          </div>
        </div>
        <Badge variant="outline" className="text-[11px] font-bold border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 gap-1.5 py-1 px-3 shrink-0">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          مرآة ولي الأمر المعتمدة
        </Badge>
      </div>
    </div>
  );
}
