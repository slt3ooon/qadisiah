import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import "./features/school-life/surfaces.css";
import "./features/school-life/rosters.css";
import "./features/school-life/interactions.css";
import { MotionConfig } from "motion/react";

// Clean up any external Lovable badges or watermarks
if (typeof window !== 'undefined') {
  const purgeLovable = () => {
    try {
      document.querySelectorAll('#lovable-badge, [id*="lovable-badge"], [class*="lovable-badge"], a[href*="lovable.dev"], a[href*="lovable.app"]').forEach((el) => {
        el.remove();
      });
      document.querySelectorAll('body > div, body > a').forEach((el) => {
        if (el.textContent && /built with lovable|build with lovable/i.test(el.textContent)) {
          el.remove();
        }
      });
    } catch {
      /* ignore */
    }
  };
  purgeLovable();
  window.addEventListener('DOMContentLoaded', purgeLovable);
  window.addEventListener('load', purgeLovable);
  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(purgeLovable);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
}

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <MotionConfig reducedMotion="user"><App /></MotionConfig>
  </HelmetProvider>
);
