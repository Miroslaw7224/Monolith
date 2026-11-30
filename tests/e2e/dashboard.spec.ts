import { test, expect } from "@playwright/test";

test.describe("Dashboard", () => {
  test("pokazuje shell i nawigację Planowania", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 20000 });
    // Powłoka: szyna kart, na starcie aktywna karta Kokpit.
    const rail = page.getByRole("navigation", { name: /^(Karty|Cards)$/ });
    await expect(rail.getByRole("button", { name: /^(Kokpit|Cockpit)$/ })).toHaveAttribute(
      "aria-current",
      "page",
      { timeout: 20000 }
    );

    await rail.getByRole("button", { name: /^(Zadania|Tasks)$/ }).click();
    await expect(page.getByPlaceholder(/nazwa zadania|task name/i)).toBeVisible({
      timeout: 15000,
    });

    await rail.getByRole("button", { name: /^(Notatki|Notes)$/ }).click();
    await expect(page.getByRole("button", { name: /nowa notatka|new note/i })).toBeVisible({
      timeout: 15000,
    });
  });
});
