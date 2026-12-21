import { useState, useMemo } from 'react';
import { ChevronRight, ChevronLeft, Calendar as CalendarIcon, X, Check, Edit3 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface CustomDatePickerProps {
  value?: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  minDate?: string; // YYYY-MM-DD
  maxDate?: string; // YYYY-MM-DD
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

const ARABIC_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

const ARABIC_WEEKDAYS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س']; // الأحد -> السبت

// Local ISO date formatter (guarantees local timezone preservation, preventing UTC midnight shifts!)
function toLocalISOString(year: number, monthZeroBased: number, day: number): string {
  const y = year;
  const m = String(monthZeroBased + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function CustomDatePicker({
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = 'اختر التاريخ...',
  disabled = false,
  className,
}: CustomDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [isManualInput, setIsManualInput] = useState(false);

  // Parsed initial view date (or selected date, or today)
  const initialDate = useMemo(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date();
  }, [value]);

  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth()); // 0-11

  // Keep view aligned when popover opens or value changes
  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [y, m] = value.split('-').map(Number);
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
    setOpen(isOpen);
  };

  // Expanded years range dropdown (-10 to +10 years)
  const yearsList = useMemo(() => {
    const current = new Date().getFullYear();
    const list: number[] = [];
    for (let y = current - 10; y <= current + 10; y++) {
      list.push(y);
    }
    return list;
  }, []);

  // Compute days matrix for viewMonth & viewYear
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const lastDayOfMonth = new Date(viewYear, viewMonth + 1, 0);

    const daysInMonth = lastDayOfMonth.getDate();
    const startingDayOfWeek = firstDayOfMonth.getDay(); // 0 (Sun) to 6 (Sat)

    const days: Array<{ day: number; isCurrentMonth: boolean; dateISO: string; isDisabled: boolean }> = [];

    // Previous month padding
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const prevDate = new Date(viewYear, viewMonth - 1, dayNum);
      const iso = toLocalISOString(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate());
      days.push({ day: dayNum, isCurrentMonth: false, dateISO: iso, isDisabled: false });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toLocalISOString(viewYear, viewMonth, d);

      let isDisabled = false;
      if (minDate && iso < minDate) isDisabled = true;
      if (maxDate && iso > maxDate) isDisabled = true;

      days.push({ day: d, isCurrentMonth: true, dateISO: iso, isDisabled });
    }

    // Next month padding to fill 35 or 42 grid cells
    const totalCells = days.length > 35 ? 42 : 35;
    const remaining = totalCells - days.length;
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(viewYear, viewMonth + 1, d);
      const iso = toLocalISOString(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate());
      days.push({ day: d, isCurrentMonth: false, dateISO: iso, isDisabled: false });
    }

    return days;
  }, [viewYear, viewMonth, minDate, maxDate]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(prev => prev - 1);
    } else {
      setViewMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(prev => prev + 1);
    } else {
      setViewMonth(prev => prev + 1);
    }
  };

  const handleSelectDay = (dateISO: string) => {
    const [y, m] = dateISO.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    onChange(dateISO);
    setOpen(false);
  };

  // Formatted value display label
  const displayLabel = useMemo(() => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return placeholder;
    const [y, m, d] = value.split('-').map(Number);
    return `${d} ${ARABIC_MONTHS[m - 1]} ${y}`;
  }, [value, placeholder]);

  const todayObj = new Date();
  const todayISO = toLocalISOString(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate());

  return (
    <div className="relative w-full">
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            disabled={disabled}
            className={cn(
              "w-full justify-between text-right font-medium rounded-xl border-border/60 bg-background transition-all duration-200 h-10 px-3",
              value ? "text-foreground font-mono-numbers" : "text-muted-foreground",
              open && "border-amber-500 ring-2 ring-amber-500/20 shadow-xs",
              className
            )}
          >
            <div className="flex items-center gap-2 truncate">
              <CalendarIcon className="h-4 w-4 text-amber-500 shrink-0" />
              <span className="truncate">{displayLabel}</span>
            </div>
            {value ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    onChange('');
                  }
                }}
                className="h-4 w-4 rounded-full text-muted-foreground hover:text-foreground flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </span>
            ) : (
              <span className="text-xs text-muted-foreground/50">▼</span>
            )}
          </Button>
        </PopoverTrigger>

        <PopoverContent className="w-80 p-4 rounded-2xl border border-border/80 bg-card shadow-2xl z-50" align="start">
          {/* Header Controls: Direct Native Input Option vs Custom Popover */}
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-border/50">
            <Button
              variant="ghost"
              size="icon"
              onClick={handlePrevMonth}
              className="h-8 w-8 rounded-lg hover:bg-muted"
              title="الشهر السابق"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>

            <div className="flex items-center gap-1.5 flex-1 justify-center">
              {/* Month Select */}
              <Select value={String(viewMonth)} onValueChange={(v) => setViewMonth(Number(v))}>
                <SelectTrigger className="h-8 px-2 text-xs font-bold bg-muted/40 border-0 rounded-lg">
                  <SelectValue>{ARABIC_MONTHS[viewMonth]}</SelectValue>
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  {ARABIC_MONTHS.map((mName, idx) => (
                    <SelectItem key={idx} value={String(idx)} className="text-xs">
                      {mName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Year Select */}
              <Select value={String(viewYear)} onValueChange={(v) => setViewYear(Number(v))}>
                <SelectTrigger className="h-8 px-2 text-xs font-bold font-mono bg-muted/40 border-0 rounded-lg">
                  <SelectValue>{viewYear}</SelectValue>
                </SelectTrigger>
                <SelectContent className="max-h-56 font-mono text-xs">
                  {yearsList.map(y => (
                    <SelectItem key={y} value={String(y)} className="text-xs">
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleNextMonth}
              className="h-8 w-8 rounded-lg hover:bg-muted"
              title="الشهر التالي"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>

          {/* Direct HTML Native Date Input Switcher */}
          {isManualInput ? (
            <div className="p-3 space-y-3 bg-muted/20 rounded-xl border">
              <label className="text-xs font-semibold text-muted-foreground block">إدخال التاريخ بالمتصفح المباشر:</label>
              <Input
                type="date"
                value={value || ''}
                onChange={(e) => {
                  onChange(e.target.value);
                  if (e.target.value && /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                    const [y, m] = e.target.value.split('-').map(Number);
                    setViewYear(y);
                    setViewMonth(m - 1);
                  }
                }}
                className="bg-background font-mono text-sm"
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsManualInput(false)}
                className="w-full text-xs text-primary"
              >
                العودة للتقويم التفاعلي 📅
              </Button>
            </div>
          ) : (
            <>
              {/* Weekday Labels Header */}
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted-foreground mb-2">
                {ARABIC_WEEKDAYS.map((wd, i) => (
                  <div key={i} className="py-1">{wd}</div>
                ))}
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {calendarDays.map((item, idx) => {
                  const isSelected = value === item.dateISO;
                  const isToday = todayISO === item.dateISO;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectDay(item.dateISO)}
                      className={cn(
                        "h-9 w-9 rounded-xl font-mono text-xs flex items-center justify-center transition-all duration-150 mx-auto select-none",
                        !item.isCurrentMonth && "text-muted-foreground/30 hover:bg-muted/50 cursor-pointer",
                        item.isCurrentMonth && !item.isDisabled && "hover:bg-amber-500/10 hover:text-amber-600 font-semibold cursor-pointer",
                        item.isDisabled && item.isCurrentMonth && "text-muted-foreground/40 line-through cursor-not-allowed",
                        isToday && !isSelected && "border border-amber-500/60 font-bold text-amber-500 bg-amber-500/5",
                        isSelected && "bg-gradient-to-r from-amber-500 to-amber-600 text-white font-bold shadow-md scale-105"
                      )}
                    >
                      {item.day}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Footer Quick Actions */}
          <div className="flex items-center justify-between pt-3 mt-3 border-t border-border/50 text-xs">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(todayISO);
                const [y, m] = todayISO.split('-').map(Number);
                setViewYear(y);
                setViewMonth(m - 1);
                setOpen(false);
              }}
              className="h-7 px-2 text-amber-600 font-semibold hover:bg-amber-500/10 text-xs rounded-lg"
            >
              اليوم 📍
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsManualInput(!isManualInput)}
              className="h-7 px-2 text-primary text-xs rounded-lg gap-1"
            >
              <Edit3 className="h-3 w-3" />
              {isManualInput ? 'التقويم' : 'مباشر'}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="h-7 px-2 text-muted-foreground hover:bg-muted text-xs rounded-lg"
            >
              مسح التاريخ
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
