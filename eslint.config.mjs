import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier/flat";
import vitest from "@vitest/eslint-plugin";

export default defineConfig([
  ...nextVitals,
  {
    // Reguły React Compilera z eslint-plugin-react-hooks 7.1 (nowe w eslint-config-next 16).
    // Wyłączone do osobnego zadania (tasks.md projektu): przeróbki komponentów nie należą do PR zależności.
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/immutability": "off",
      "react-hooks/preserve-manual-memoization": "off",
    },
  },
  {
    // Jak w dawnym .eslintrc.json: z typescript-eslint tylko dwie jawne reguły (bez eslint-config-next/typescript).
    files: ["**/*.ts", "**/*.tsx"],
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": false,
          "ts-expect-error": "allow-with-description",
          minimumDescriptionLength: 10,
        },
      ],
    },
  },
  {
    files: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    plugins: { "@vitest": vitest },
    rules: {
      "@vitest/no-focused-tests": "error",
      "@vitest/no-disabled-tests": "error",
      "@vitest/no-commented-out-tests": "error",
      "@vitest/valid-expect": ["error", { alwaysAwait: true, maxArgs: 2 }],
      "@vitest/no-conditional-expect": "error",
    },
  },
  prettier,
  // Domyślne ignorowane eslint-config-next plus katalogi spoza kodu źródłowego.
  globalIgnores([
    ".next/**",
    ".next-*/**",
    "out/**",
    "build/**",
    "coverage/**",
    ".worktrees/**",
    "next-env.d.ts",
  ]),
]);
