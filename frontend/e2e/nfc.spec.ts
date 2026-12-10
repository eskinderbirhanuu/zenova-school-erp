import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test.describe("NFC Card Operations", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "registrar@school.com", "password123", /\/(dashboard|registrar)/)
  })

  test("NFC scanning page loads for registrar", async ({ page }) => {
    await page.goto("/registrar/nfc")
    await expect(page.getByRole("heading", { name: /nfc card management/i })).toBeVisible({ timeout: 15000 })
  })

  test("QR code page loads for registrar", async ({ page }) => {
    await page.goto("/registrar/qr")
    await expect(page.getByRole("heading", { name: /qr code generation/i })).toBeVisible({ timeout: 15000 })
  })
})
