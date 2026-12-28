import { test, expect } from "@playwright/test";

test("Smart Profit core navigation and disclosure banner", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Smart Profit")).toBeVisible();
  await expect(page.getByText(/SAMPLE DATASET/i)).toBeVisible();

  await page.getByRole("link", { name: /Futures OI Analysis/i }).click();
  await expect(page).toHaveURL(/\/futures-oi/);
  await expect(page.getByRole("heading", { name: /Futures OI Analysis/i })).toBeVisible();

  await page.getByRole("link", { name: /Option Chain/i }).click();
  await expect(page).toHaveURL(/\/option-chain/);
  await expect(page.getByRole("heading", { name: /Option Chain/i })).toBeVisible();

  await page.getByRole("link", { name: /Settings & Health/i }).click();
  await expect(page).toHaveURL(/\/settings/);
  await expect(page.getByText(/Market Data Provider Diagnostics/i)).toBeVisible();
});

