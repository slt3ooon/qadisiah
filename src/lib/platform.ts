/**
 * Platform Detection & Mobile Native Utilities for Kashoufi
 * Distinguishes between Web Browser and Native Android/iOS App (Capacitor/WebView)
 */

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

/**
 * Checks if the current session is running inside a Native Android App (APK / Capacitor / WebView)
 */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;

  // 1. Capacitor native bridge check (active inside real APK)
  if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function') {
    if (window.Capacitor.isNativePlatform()) return true;
  }

  // 2. Explicit temporary preview param for developers only (never persisted to localStorage)
  if (window.location && window.location.search) {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('preview_native_app') === '1') {
      return true;
    }
  }

  // 3. Android WebView User-Agent signature (inside native app webview container)
  const userAgent = navigator.userAgent || '';
  const isAndroid = /android/i.test(userAgent);
  const isWebView = isAndroid && (/wv/i.test(userAgent) || /Version\/[\d.]+/i.test(userAgent));
  if (isWebView) return true;

  return false;
}

/**
 * Get current running platform
 */
export function getPlatformType(): 'android' | 'ios' | 'web' {
  if (typeof window === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  return 'web';
}

/**
 * Hook to handle Android Hardware Back Button navigation safely.
 * Prevents app from abruptly terminating when pressing back inside pages.
 */
export function setupAndroidBackButton(onNavigateBack: () => boolean | void) {
  if (typeof window === 'undefined') return () => {};

  const handlePopState = (event: PopStateEvent) => {
    const handled = onNavigateBack();
    if (handled === true) {
      event.preventDefault();
    }
  };

  window.addEventListener('popstate', handlePopState);
  return () => window.removeEventListener('popstate', handlePopState);
}
