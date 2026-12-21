import { isQadisiyahProjectId, mergedQadisiyahProject, originalQadisiyahProject } from './supabase/functions/_shared/school-project.ts';
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { readFileSync } from "node:fs";

function schoolEnvironment(mode: string) {
  const env = loadEnv(mode, process.cwd(), 'VITE_SUPABASE_');
  const url = env.VITE_SUPABASE_URL || ('https://' + originalQadisiyahProject + '.supabase.co');
  const project = new URL(url).hostname.split('.')[0];
  const publicKeys: Record<string, string> = {
    [originalQadisiyahProject]: 'sb_publishable_qxXBhd_GbAJ66HB8UbBupA_V_9L9haP',
    [mergedQadisiyahProject]: 'sb_publishable_5DjMXSZtDHXNx5HGWCgoBg_butOdHif',
  };
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || publicKeys[project];
  if (!key || (env.VITE_SUPABASE_PROJECT_ID && env.VITE_SUPABASE_PROJECT_ID !== project)) {
    throw new Error('Configure the URL and publishable key for a single Supabase project.');
  }
  return { project, define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(key),
    'import.meta.env.VITE_SUPABASE_PROJECT_ID': JSON.stringify(project),
  } };
}
export default defineConfig(({ mode }) => {
  const { project, define } = schoolEnvironment(mode);
  return {
  server: {
    host: "127.0.0.1",
    port: 8080,
    strictPort: true,
    hmr: {
      overlay: false,
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
  plugins: [react(), isQadisiyahProjectId(project) && {
    name: 'school-head',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const head = readFileSync('src/features/school-life/qadisiyah-head.html', 'utf8');
        return html.replace(/<!-- school-head:start -->[\s\S]*?<!-- school-head:end -->/, head.trim());
      },
    },
  }],
  resolve: {
    alias: {
      "@": path.resolve(process.cwd(), "./src"),
      "next-themes": path.resolve(process.cwd(), "./src/components/ThemeProvider.tsx"),
      react: path.resolve(process.cwd(), "./node_modules/react"),
      "react-dom": path.resolve(process.cwd(), "./node_modules/react-dom"),
    },
    dedupe: ["react", "react-dom", "react-router-dom", "@tanstack/react-query"],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-helmet-async",
      "react-router-dom",
      "@tanstack/react-query",
      "motion",
      "motion/react",
      "lucide-react",
      "recharts",
      "date-fns",
      "cmdk",
      "embla-carousel-react",
      "vaul",
      "input-otp",
      "react-day-picker",
      "react-hook-form",
      "@hookform/resolvers/zod",
      "zod",
      "clsx",
      "tailwind-merge",
      "class-variance-authority",
      "sonner",
      "gsap",
      "qrcode",
      "@supabase/supabase-js",
      "@lovable.dev/cloud-auth-js",
      "@hugeicons/react",
      "@hugeicons/core-free-icons",
      "react-resizable-panels",
      "read-excel-file/browser",
      "write-excel-file/browser",
      "@radix-ui/react-accordion",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-aspect-ratio",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-collapsible",
      "@radix-ui/react-context-menu",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-hover-card",
      "@radix-ui/react-label",
      "@radix-ui/react-menubar",
      "@radix-ui/react-navigation-menu",
      "@radix-ui/react-popover",
      "@radix-ui/react-progress",
      "@radix-ui/react-radio-group",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slider",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-toast",
      "@radix-ui/react-toggle",
      "@radix-ui/react-toggle-group",
      "@radix-ui/react-tooltip",
    ],
  },
  define,
  };
});
