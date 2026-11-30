import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
    },
  },
  // Vite 8 (oxc) bierze ustawienie JSX z tsconfig, a to ustawienie zmienia Next (Next 14: `preserve`,
  // przy którym JSX w testach zostawał nieprzekształcony; Next 16: `react-jsx`). Testy przypinają
  // zwykły runtime React niezależnie od tego, co Next wpisze do tsconfig.
  oxc: {
    jsx: { runtime: "automatic" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    clearMocks: true,
    passWithNoTests: true,
    // Pełny zestaw (270+ plików jsdom) spowalnia pojedyncze testy kilkukrotnie
    // (CalendarView: 0,8 s osobno, 3,5 s w całości), więc domyślne 5 s bywa za mało.
    testTimeout: 15_000,
    exclude: ["**/node_modules/**", "**/dist/**", "**/tests/e2e/**", "**/.worktrees/**"],
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "contexts/**/*.ts"],
      reportsDirectory: "./coverage",
      thresholds: {
        "lib/**/*.ts": {
          statements: 55,
          lines: 55,
          functions: 45,
          branches: 40,
        },
      },
    },
  },
});
