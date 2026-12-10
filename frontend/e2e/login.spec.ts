import { test, expect } from "@playwright/test"
import { login, waitForHydration } from "./helpers"

test.describe("Login flow", () => {
  test("shows login form", async ({ page }) => {
    await page.goto("/login")
    await expect(page.locator('input[name="email"]')).toBeVisible()
    await expect(page.locator('input[name="password"]')).toBeVisible()
    await expect(page.locator('button[type="submit"]')).toBeVisible()
  })

  test("rejects invalid credentials", async ({ page }) => {
    await page.goto("/login")
    await waitForHydration(page)
    await page.fill('input[name="email"]', "wrong@email.com")
    await page.fill('input[name="password"]', "wrongpassword")
    await page.click('button[type="submit"]')
    await expect(page.locator("text=Invalid credentials").or(page.locator("[role='alert']"))).toBeVisible({ timeout: 10000 })
  })

  test("redirects to dashboard on success", async ({ page }) => {
    await login(page, "admin@zenova.app", "admin123", /\/dashboard/)
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 30000 })
  })
})