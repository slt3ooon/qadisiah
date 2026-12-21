import { useEffect, useRef } from 'react';

interface TurnstileCaptchaProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
  className?: string;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement | string,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
          size?: 'normal' | 'compact' | 'flexible';
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

export function TurnstileCaptcha({
  onVerify,
  onExpire,
  onError,
  className = '',
}: TurnstileCaptchaProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);
  const onErrorRef = useRef(onError);

  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;
  onErrorRef.current = onError;

  // Official Cloudflare Turnstile Production Site Key:
  const DEFAULT_PROD_SITE_KEY = '0x4AAAAAAFL31i_LcbEoj7R7';
  const configuredSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  const siteKey = (configuredSiteKey && !configuredSiteKey.startsWith('your-'))
    ? configuredSiteKey
    : DEFAULT_PROD_SITE_KEY;

  useEffect(() => {
    let isMounted = true;
    let pollId: number | undefined;
    const timeoutId = window.setTimeout(() => {
      if (pollId) window.clearInterval(pollId);
      if (!widgetIdRef.current) onErrorRef.current?.();
    }, 15000);

    const renderWidget = () => {
      if (!isMounted || !containerRef.current || !window.turnstile || widgetIdRef.current) return;
      try {
        containerRef.current.innerHTML = '';
        const compact = containerRef.current.clientWidth < 300;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'light', // المظهر الفاتح الافتراضي تماماً
          size: compact ? 'compact' : 'normal',
          callback: (token: string) => {
            if (!isMounted) return;
            onVerifyRef.current(token);
          },
          'expired-callback': () => {
            if (!isMounted) return;
            onExpireRef.current?.();
          },
          'error-callback': () => {
            if (!isMounted) return;
            onErrorRef.current?.();
          },
        });
      } catch (err) {
        onErrorRef.current?.();
        console.error('Turnstile render error:', err);
      }
    };

    // Ensure script is loaded
    const existingScript = document.querySelector('script[src*="cloudflare.com/turnstile"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'cf-turnstile-script';
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (isMounted) renderWidget();
      };
      document.head.appendChild(script);
    }

    if (window.turnstile) {
      renderWidget();
    } else {
      pollId = window.setInterval(() => {
        if (window.turnstile) {
          if (pollId) window.clearInterval(pollId);
          renderWidget();
        }
      }, 50);
    }

    return () => {
      isMounted = false;
      window.clearTimeout(timeoutId);
      if (pollId) window.clearInterval(pollId);
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          /* ignore */
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  return (
    <div className={`my-4 flex justify-center ${className}`}>
      <div ref={containerRef} className="flex min-h-[65px] w-full min-w-0 justify-center" />
    </div>
  );
}
