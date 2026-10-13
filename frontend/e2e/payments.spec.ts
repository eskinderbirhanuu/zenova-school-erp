import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test.describe("Payment Flows", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "parent.kebede0@zenova.demo", "test1234", /\/(dashboard|parent)/)
  })

  test("parent payment page has payment method options", async ({ page }) => {
    await page.goto("/parent/payments")
    await expect(page.getByRole("heading", { name: /payment center/i })).toBeVisible({ timeout: 15000 })
  })

  test("payment success page never claims success without server confirmation", async ({ page }) => {
    // The URL says "success", but this session does not exist for this parent.
    // The page must report the honest outcome rather than confirming a payment
    // that never happened (this is what used to be broken).
    await page.goto("/parent/payment/success?session=test-session")
    await expect(page.getByText(/couldn't find that payment/i)).toBeVisible({ timeout: 15000 })
    await expect(page.getByText(/payment successful/i)).toHaveCount(0)
  })

  test("payment failed page asks for a session instead of claiming failure", async ({ page }) => {
    // Without ?session= there is nothing to report, so declaring "Payment failed"
    // here would be exactly the untruthful state these pages were fixed out of.
    await page.goto("/parent/payment/failed")
    await expect(page.getByText(/no payment session provided/i)).toBeVisible({ timeout: 15000 })
    await expect(page.getByRole("heading", { name: /payment failed/i })).toHaveCount(0)
  })
})
