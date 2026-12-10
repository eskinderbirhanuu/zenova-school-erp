import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test.describe("Teacher flows", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "teacher@school.com", "password123", /\/(dashboard|teacher)/)
  })

  test("teacher dashboard shows schedule", async ({ page }) => {
    await page.goto("/teacher/dashboard")
    await expect(page.getByText(/timetable|schedule|class/i).first()).toBeVisible({ timeout: 10000 })
  })

  test("attendance marking page loads", async ({ page }) => {
    await page.goto("/teacher/attendance/mark")
    await expect(page.getByText(/attendance|mark|student/i).first()).toBeVisible({ timeout: 10000 })
  })

  test("grade entry page loads", async ({ page }) => {
    await page.goto("/teacher/grades/enter")
    await expect(page.getByText(/grade|score|exam/i).first()).toBeVisible({ timeout: 10000 })
  })
})