import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

export interface MobileTabItem {
  value: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  badge?: number | string | React.ReactNode;
}

interface MobileTabNavProps {
  items: MobileTabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  activeColorClass?: string;
}

export function MobileTabNav({
  items,
  value,
  onChange,
  className,
  activeColorClass = 'bg-primary text-primary-foreground shadow-xs',
}: MobileTabNavProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (activeBtnRef.current && containerRef.current) {
      activeBtnRef.current.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [value]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'sm:hidden flex items-center gap-1.5 overflow-x-auto pb-1.5 pt-0.5 px-1 max-w-full no-scrollbar select-none overscroll-x-contain',
        className
      )}
      dir="rtl"
    >
      {items.map((item) => {
        const isActive = item.value === value;
        return (
          <button
            key={item.value}
            ref={isActive ? activeBtnRef : undefined}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(item.value)}
            className={cn(
              'flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-bold transition-all shrink-0 active:scale-95 touch-manipulation',
              isActive
                ? activeColorClass
                : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground border border-border/50 shadow-2xs'
            )}
          >
            {item.icon && <span className="shrink-0">{item.icon}</span>}
            <span className="whitespace-nowrap">{item.label}</span>
            {item.badge !== undefined && item.badge !== null && item.badge !== '' && (
              <span className="shrink-0">
                {typeof item.badge === 'number' || typeof item.badge === 'string' ? (
                  <Badge
                    variant={isActive ? 'secondary' : 'default'}
                    className={cn(
                      'h-4 min-w-4 px-1 text-[10px] font-bold rounded-full flex items-center justify-center',
                      isActive ? 'bg-background/25 text-current' : 'bg-primary text-primary-foreground'
                    )}
                  >
                    {item.badge}
                  </Badge>
                ) : (
                  item.badge
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
