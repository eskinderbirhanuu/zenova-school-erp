import { test as setup, expect } from "@playwright/test"
import { login } from "./helpers"

const AUTH_FILE = ".auth/user.json"

setup("authenticate as super admin", async ({ page }) => {
  setup.setTimeout(120000)
  const email = process.env.E2E_EMAIL || "admin@zenova.app"
  const password = process.env.E2E_PASSWORD || "admin123"

  await login(page, email, password, /\/dashboard/)

  await expect(page.locator("text=Dashboard").first()).toBeVisible({ timeout: 30000 })
  await page.context().storageState({ path: AUTH_FILE })
})
