/**
 * External Links & Intent Handler for Kashoufi Mobile App
 * Ensures WhatsApp, phone calls, PDFs, and external web URLs open in native apps
 * rather than getting stuck inside the Android WebView.
 */

export function openExternalLink(url: string) {
  if (!url) return;

  try {
    // If running in Capacitor native environment
    if (typeof window !== 'undefined' && window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
      // In native android WebView, window.open with _system opens default browser / native app (WhatsApp, Phone)
      window.open(url, '_system');
      return;
    }

    // Web fallback
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch (err) {
    console.warn('Error opening external link:', err);
    window.open(url, '_blank');
  }
}

/**
 * Open WhatsApp directly with pre-filled message
 */
export function openWhatsApp(phone: string, message?: string) {
  const cleanPhone = phone.replace(/[^\d]/g, '');
  const encodedMsg = message ? encodeURIComponent(message) : '';
  const url = cleanPhone 
    ? `https://wa.me/${cleanPhone}?text=${encodedMsg}`
    : `https://wa.me/?text=${encodedMsg}`;
  openExternalLink(url);
}
