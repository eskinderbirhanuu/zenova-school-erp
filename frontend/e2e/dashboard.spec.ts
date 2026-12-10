import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test.describe("Dashboard smoke tests", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin@zenova.app", "admin123", /\/(dashboard|admin)/)
  })

  test("loads dashboard with KPIs", async ({ page }) => {
    await page.goto("/admin/dashboard")
    await expect(page.getByRole("heading", { name: /control center/i })).toBeVisible()
  })

  test("sidebar navigation works", async ({ page }) => {
    await page.goto("/admin/dashboard")
    const nav = page.getByRole("navigation", { name: "Main navigation" })
    await expect(nav).toBeVisible()
  })
})