import { test, expect } from "@playwright/test"
import { login } from "./helpers"

/**
 * Parent wallet + payments pages with child-scoping privacy assertions.
 *
 * Depends on scripts/seed-e2e-users.py (repo root — also wired into CI's
 * e2e.yml seeding step):
 *   - roleparent@zenova.app / DryrunTest123! (PARENT role, MFA disabled)
 *   - linked children DSTU0001 (Abebe Kebede) + DSTU0002 (Tigist Hailu)
 *   - invoice INV-2025-00002 for Tigist (partial, Registration Fee)
 *   - foreign students in the SAME school/class used as privacy probes:
 *     Dawit Lemma (DSTU0003), Meron Tesfaye (DSTU0004) — their names and
 *     invoices must NEVER render on any parent page for this account.
 */
test.describe("Parent Wallet & Payments (child-scoping privacy)", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "roleparent@zenova.app", "DryrunTest123!", /\/parent/)
  })

  test("dashboard shows only linked children", async ({ page }) => {
    await page.goto("/parent/dashboard")
    // The dashboard greets the signed-in parent by name; the old "Parent Portal"
    // heading no longer exists (asserting it made this test stale, not the UI wrong).
    await expect(
      page.getByRole("heading", { name: /^Welcome,\s+.*parent/i }),
    ).toBeVisible({ timeout: 15_000 })
    // linked child visible. The spotlight h3 shows whichever child is
    // SELECTED (the API's link order is not guaranteed, so don't hardcode
    // the default) — click Tigist's selector button first, then assert the
    // heading updated to her. Role-scoped because "Tigist Hailu" also
    // matches the selector button + section description text.
    const tigistButton = page.getByRole("button", { name: /Tigist\s+Hailu/ })
    await expect(tigistButton).toBeVisible({ timeout: 15_000 })
    await tigistButton.click()
    await expect(
      page.getByRole("heading", { name: /Tigist\s+Hailu/ }),
    ).toBeVisible()
    // foreign students from the same class must never leak
    await expect(page.getByText("Dawit Lemma")).toHaveCount(0)
    await expect(page.getByText("Meron Tesfaye")).toHaveCount(0)
  })

  test("wallet page uses the ownership-scoped endpoint (200, not 403)", async ({
    page,
  }) => {
    // Only the wallet page hits /wallet/my/transactions; wait for a 200
    // response (a 403 would leave this waiting and fail the test).
    const scoped = page.waitForResponse(
      (r) =>
        r.url().includes("/wallet/my/transactions") &&
        r.request().method() === "GET" &&
        r.status() === 200,
    )
    await page.goto("/parent/wallet")
    const resp = await scoped
    expect(resp.status()).toBe(200)
    // page rendered, no permission error surfaced
    await expect(
      page.getByRole("heading", { name: /^wallet$/i }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/PERM_001/i)).toHaveCount(0)
    await expect(page.getByText(/missing one of/i)).toHaveCount(0)
    // renders either the empty state or transaction rows — never an error card
    await expect(
      page
        .getByRole("heading", { name: /no transactions/i })
        .or(page.locator("table tbody tr").first()),
    ).toBeVisible()
  })

  test("payments center shows only linked children's invoices", async ({
    page,
  }) => {
    await page.goto("/parent/payments")
    await expect(
      page.getByRole("heading", { name: /payment center/i }),
    ).toBeVisible({ timeout: 15_000 })
    // Tigist's invoice (INV-2025-00002) visible in the default Invoices tab
    await expect(page.getByText("Tigist Hailu")).toBeVisible()
    await expect(page.getByText("INV-2025-00002")).toBeVisible()
    // foreign students / their invoices must never leak
    await expect(page.getByText("Dawit Lemma")).toHaveCount(0)
    await expect(page.getByText("Meron Tesfaye")).toHaveCount(0)
    await expect(page.getByText("INV-2025-00003")).toHaveCount(0)
    await expect(page.getByText("INV-2025-00004")).toHaveCount(0)
  })

  test("payments Children tab shows exactly the two linked children", async ({
    page,
  }) => {
    await page.goto("/parent/payments")
    await expect(
      page.getByRole("heading", { name: /payment center/i }),
    ).toBeVisible({ timeout: 15_000 })
    await page.getByRole("tab", { name: "Children" }).click()
    await expect(
      page.getByRole("heading", { name: "Abebe Kebede" }),
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Tigist Hailu" }),
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Dawit Lemma" }),
    ).toHaveCount(0)
    await expect(
      page.getByRole("heading", { name: "Meron Tesfaye" }),
    ).toHaveCount(0)
  })
})
