import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // This codebase intentionally colocates shadcn variants/helpers with their
      // components; the restriction only affects hot-module replacement.
      "react-refresh/only-export-components": "off",
      "@typescript-eslint/no-unused-vars": "off",
      // Supabase's generated client types and Edge Function payloads still use
      // deliberate escape hatches. Runtime validation and `tsc --noEmit`
      // remain the authoritative safety checks for those boundaries.
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
);
