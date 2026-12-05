import { test, expect, type Page } from "@playwright/test";

/**
 * Nowa mapa (spec 2026-11-30-mapa-orb §8): zrzuty do oceny wyglądu, nie snapshoty porównawcze.
 * Vault e2e jest pusty, więc graf idzie z mocka (`?mapMock=1000`).
 */
const SHOTS = "test-results/orb";

async function openOrb(page: Page, mock = 1000, extra = ""): Promise<void> {
  page.on("pageerror", (err) => console.log(`[orb] pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log(`[orb] console: ${msg.text()}`);
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`/dashboard?mapMock=${mock}${extra}`);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20000 });
  // Skróty kart działają dopiero po hydratacji: ponawiamy Alt+8, aż płótno się pojawi.
  await expect(async () => {
    await page.keyboard.press("Alt+8");
    await expect(page.locator('[data-testid="orb-canvas"]')).toBeAttached({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await expect(page.locator('[data-testid="orb-canvas"][data-state="ready"]')).toBeVisible({
    timeout: 30000,
  });
}

/** Szuka kursorem punktu-notatki wokół środka płótna (kursor zmienia się na pointer). */
async function hoverSomeNote(page: Page): Promise<boolean> {
  const box = await page.locator('[data-testid="orb-canvas"]').boundingBox();
  if (!box) return false;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (let r = 0; r < 160; r += 6) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      await page.mouse.move(cx + r * Math.cos(a), cy + r * Math.sin(a));
      const cursor = await page
        .locator('[data-testid="orb-canvas"]')
        .evaluate((el) => (el as HTMLElement).style.cursor);
      if (cursor === "pointer") return true;
    }
  }
  return false;
}

test.describe("Mapa: nowy widok (Orb)", () => {
  // WebGL bez GPU (renderowanie programowe) przy kilku przeglądarkach naraz potrafi przekroczyć 30 s.
  test.describe.configure({ timeout: 60_000 });

  test("kula po intro", async ({ page }) => {
    await openOrb(page);
    await page.waitForTimeout(400);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/01-orb.png` });
    // Kursor nad heksem projektu na pierścieniu (picking).
    await page.waitForTimeout(1500);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/02-rings.png` });
  });

  test("hover pokazuje łuki połączeń", async ({ page }) => {
    await openOrb(page);
    expect(await hoverSomeNote(page)).toBe(true);
    await page.waitForTimeout(300);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/03-effects-hover.png` });
  });

  test("kula przy małym vaulcie (pył wypełnia)", async ({ page }) => {
    await openOrb(page, 260);
    await page.waitForTimeout(400);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/01b-orb-small.png` });
  });

  test("2D circle packing", async ({ page }) => {
    await openOrb(page);
    await page.getByRole("button", { name: "2D Map" }).click();
    await page.waitForTimeout(1600);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/04-circle.png` });
  });

  test("2D force po animowanym przejściu", async ({ page }) => {
    await openOrb(page);
    await page.getByRole("button", { name: "2D Map" }).click();
    await page.waitForTimeout(1400);
    await page.getByRole("button", { name: "Force" }).click();
    await page.waitForTimeout(2500);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/05-force.png` });
  });

  test("wyszukiwanie: / ustawia fokus, trafienia pulsują, Enter otwiera panel", async ({
    page,
  }) => {
    await openOrb(page);
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("/");
    await expect(page.getByRole("searchbox", { name: /Szukaj notatki/ })).toBeFocused();
    await page.keyboard.type("vector");
    await expect(page.getByRole("list", { name: "Wyniki wyszukiwania" })).toBeVisible();
    await page.waitForTimeout(1200);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/06-search.png` });
    await page.keyboard.press("Enter");
    await expect(page.locator(".orb-panel h2")).toContainText("vector");
    await expect(page.locator(".orb-panel__excerpt")).toContainText("Notatka testowa");
    await page.waitForTimeout(900);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/07-panel.png` });
    await page.keyboard.press("Escape");
  });

  test("mózg w środku mapy 2D: ikona, panel, podgląd, Esc", async ({ page }) => {
    // `mapBrain=1`: mock z mózgiem; podgląd w trybie mocka nie woła API.
    await openOrb(page, 1000, "&mapBrain=1");
    const icon = page.getByRole("button", { name: "Mózg: globalny CLAUDE.md" });
    await expect(icon).toBeHidden();
    await page.getByRole("button", { name: "2D Map" }).click();
    await expect(icon).toBeVisible({ timeout: 5000 });
    await icon.click();
    await expect(icon).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".orb-panel h2")).toHaveText("CLAUDE.md · mózg");
    await expect(page.locator(".orb-brain__leaf-label").first()).toBeVisible();
    await page.waitForTimeout(900);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/08-brain.png` });
    await page.locator(".orb-panel").getByRole("button", { name: "Podgląd" }).click();
    const modal = page.getByRole("dialog");
    await expect(modal).toContainText("CLAUDE.md");
    await expect(modal).toContainText("Notatka testowa");
    await modal.getByRole("button", { name: "Zamknij" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".orb-panel")).toBeHidden();
    await expect(icon).toHaveAttribute("aria-pressed", "false");
  });

  test("skille w 2D: bąbel w Circle i Force, pierścień wokół mózgu w Rings", async ({ page }) => {
    await openOrb(page, 1000, "&mapBrain=1");
    const dots = page.locator(".orb-skills__dot");
    await expect(dots.first()).toBeHidden();
    await page.getByRole("button", { name: "2D Map" }).click();
    await expect(dots.first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator(".orb-skills__bubble")).toHaveCSS("opacity", "1");
    await page.waitForTimeout(900);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/08b-skills-circle.png` });
    await page.getByRole("button", { name: "Force" }).click();
    await page.waitForTimeout(1500);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/08c-skills-force.png` });
    await page.getByRole("button", { name: "Rings" }).click();
    await expect(page.locator(".orb-skills__bubble")).toHaveCSS("opacity", "0");
    await page.waitForTimeout(900);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/08d-skills-rings.png` });
    await dots.first().hover();
    await expect(page.locator(".orb-skills__tip")).toBeVisible();
  });

  test("legenda izoluje kategorię", async ({ page }) => {
    await openOrb(page);
    const item = page
      .getByRole("list", { name: /Kategorie mapy/ })
      .getByRole("button", { name: /^testing/ });
    await item.click();
    await expect(item).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(1000);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/06b-isolate.png` });
  });

  test("morfologia 3D → 2D: punkty przelatują z kuli na płaszczyznę", async ({ page }) => {
    await openOrb(page);
    await page.getByRole("button", { name: "2D Map" }).click();
    await page.waitForTimeout(550);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/08-morph-mid.png` });
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "3D Orb" }).click();
    await page.waitForTimeout(1500);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/08-morph-back.png` });
  });

  test("ograniczony ruch: od razu gotowe, Ruch wyłączony", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openOrb(page);
    await expect(page.getByRole("button", { name: "Ruch" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });

  test("2D rings: sektory kategorii z łukami kropek", async ({ page }) => {
    await openOrb(page);
    await page.getByRole("button", { name: "2D Map" }).click();
    await page.waitForTimeout(1400);
    await page.getByRole("button", { name: "Rings" }).click();
    await page.waitForTimeout(1500);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/09-rings.png` });
  });

  test("pomiar klatek (tylko log)", async ({ page }) => {
    await openOrb(page);
    const fps = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let frames = 0;
          const start = performance.now();
          const tick = (now: number) => {
            frames += 1;
            if (now - start < 3000) requestAnimationFrame(tick);
            else resolve((frames * 1000) / (now - start));
          };
          requestAnimationFrame(tick);
        })
    );
    console.log(`[orb] FPS (headless, niemiarodajne): ${fps.toFixed(1)}`);
  });

  test("przycisk Skille pokazuje widok użycia i wraca do mapy", async ({ page }) => {
    await openOrb(page);
    const skillsButton = page.getByRole("button", { name: "Skille", exact: true });
    await skillsButton.click();
    const view = page.locator('[data-testid="skills-view"]');
    await expect(view).toBeVisible();
    // Przekształcenie jak 3D↔2D: to samo tło (widok bez własnego tła), a scena zapada kropki notatek.
    await expect(view).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const canvas = page.locator('[data-testid="orb-canvas"]');
    await expect(canvas).toHaveAttribute("data-skills", "on", { timeout: 5000 });
    await expect(page.locator('[data-testid="skills-summary"]')).toContainText("30");
    await expect(view.getByRole("listitem").first()).toBeVisible();
    await page.getByRole("button", { name: "7 dni" }).click();
    await expect(page.locator('[data-testid="skills-summary"]')).toContainText("Ostatnie 7");
    await page.waitForTimeout(2000);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/skills-view.png` });
    await page.keyboard.press("Escape");
    await expect(view).toBeHidden();
    await expect(canvas).toHaveAttribute("data-skills", "off", { timeout: 5000 });
    await expect(page.locator('[data-testid="orb-canvas"][data-state="ready"]')).toBeVisible();
    // Drugi raz przyciskiem: widok wraca, a ponowny klik zamyka go bez błędu sceny.
    await skillsButton.click();
    await expect(view).toBeVisible();
    await skillsButton.click();
    await expect(view).toBeHidden();
  });

  test("przycisk Rutyny pokazuje listę rutyn, wyklucza się ze Skille i wraca do mapy", async ({
    page,
  }) => {
    await openOrb(page);
    const routinesButton = page.getByRole("button", { name: "Rutyny", exact: true });
    await routinesButton.click();
    const view = page.locator('[data-testid="routines-view"]');
    await expect(view).toBeVisible();
    const canvas = page.locator('[data-testid="orb-canvas"]');
    await expect(canvas).toHaveAttribute("data-skills", "on", { timeout: 5000 });
    await expect(page.locator('[data-testid="routines-summary"]')).toContainText("tok/tydz.");
    await expect(view.getByTestId("routine-row").first()).toBeVisible();
    // Skille zamyka Rutyny (widoki się wykluczają).
    await page.getByRole("button", { name: "Skille", exact: true }).click();
    await expect(page.locator('[data-testid="skills-view"]')).toBeVisible();
    await expect(view).toBeHidden({ timeout: 5000 });
    await routinesButton.click();
    await expect(view).toBeVisible();
    await expect(page.locator('[data-testid="skills-view"]')).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(1500);
    await page.locator(".orb").screenshot({ path: `${SHOTS}/routines-view.png` });
    await page.keyboard.press("Escape");
    await expect(view).toBeHidden();
    await expect(canvas).toHaveAttribute("data-skills", "off", { timeout: 5000 });
  });
});
