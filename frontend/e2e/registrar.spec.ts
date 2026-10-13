import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test.describe("Registrar flows", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "registrar@school.com", "password123", /\/(dashboard|registrar)/)
  })

  test("registrar dashboard shows enrollment stats", async ({ page }) => {
    await page.goto("/registrar/dashboard")
    await expect(page.getByText(/student|enrollment|registration/i).first()).toBeVisible({ timeout: 10000 })
  })

  test("student registration page loads", async ({ page }) => {
    await page.goto("/registrar/students/new")
    await expect(page.getByRole("heading", { name: /register|new student/i })).toBeVisible({ timeout: 10000 })
  })

  test("transfers page loads", async ({ page }) => {
    await page.goto("/registrar/transfers")
    await expect(page.getByText(/transfer/i).first()).toBeVisible({ timeout: 10000 })
  })
})