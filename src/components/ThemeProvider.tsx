import React, { createContext, useContext, useEffect, useState, useRef } from "react";

export type Theme = "dark" | "light" | "system";

export interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
  attribute?: string;
  enableSystem?: boolean;
}

export interface ThemeProviderState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme?: "dark" | "light";
  systemTheme?: "dark" | "light";
  themes?: string[];
}

const initialState: ThemeProviderState = {
  theme: "light",
  setTheme: () => null,
  resolvedTheme: "light",
  systemTheme: "light",
  themes: ["light", "dark", "system"],
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({
  children,
  defaultTheme = "light",
  storageKey = "vite-ui-theme",
  enableSystem = true,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      if (typeof window !== "undefined") {
        return (localStorage.getItem(storageKey) as Theme) || defaultTheme;
      }
    } catch {}
    return defaultTheme;
  });

  const [resolvedTheme, setResolvedTheme] = useState<"dark" | "light">("light");
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  // Track the exact origin point of user clicks / taps for the circular wave animation
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if ("clientX" in e) {
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
      } else if (e.touches && e.touches[0]) {
        lastPointerRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", handlePointerDown, { capture: true });
  }, []);

  // Sync initial root class and listener for system theme changes
  useEffect(() => {
    if (typeof window === "undefined") return;
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");

    let resolved: "dark" | "light" = "light";

    if (theme === "system" && enableSystem) {
      const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      resolved = isDark ? "dark" : "light";
    } else {
      resolved = theme === "dark" ? "dark" : "light";
    }

    root.classList.add(resolved);
    setResolvedTheme(resolved);
  }, [theme, enableSystem]);

  const setTheme = (newTheme: Theme) => {
    if (typeof window === "undefined") return;

    const doc = document as any;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let targetResolved: "dark" | "light" = "light";
    if (newTheme === "system" && enableSystem) {
      targetResolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } else {
      targetResolved = newTheme === "dark" ? "dark" : "light";
    }

    const applyThemeChange = () => {
      try {
        localStorage.setItem(storageKey, newTheme);
      } catch {}

      const root = window.document.documentElement;
      root.classList.remove("light", "dark");
      root.classList.add(targetResolved);

      setThemeState(newTheme);
      setResolvedTheme(targetResolved);
    };

    // If browser doesn't support View Transitions or user prefers reduced motion, update instantly
    if (typeof doc.startViewTransition !== "function" || prefersReducedMotion) {
      applyThemeChange();
      return;
    }

    // Determine circular expansion coordinates (from button click or screen center)
    const { x, y } = lastPointerRef.current ?? {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    };

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    // Trigger View Transition circular reveal
    const transition = doc.startViewTransition(() => {
      applyThemeChange();
    });

    transition.ready.then(() => {
      const clipPath = [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${endRadius}px at ${x}px ${y}px)`,
      ];

      doc.documentElement.animate(
        {
          clipPath,
        },
        {
          duration: 520,
          easing: "cubic-bezier(0.25, 1, 0.5, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    });
  };

  const value: ThemeProviderState = {
    theme,
    setTheme,
    resolvedTheme,
    systemTheme: typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    themes: ["light", "dark", "system"],
  };

  return (
    <ThemeProviderContext.Provider value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);
  if (!context) {
    return initialState;
  }
  return context;
};
