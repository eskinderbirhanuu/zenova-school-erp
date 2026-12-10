import { test, expect } from "@playwright/test"
import { login } from "./helpers"

test.describe("Student flows", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "student@school.com", "password123", /\/(dashboard|student)/)
  })

  test("student dashboard shows schedule", async ({ page }) => {
    await page.goto("/student/dashboard")
    await expect(page.getByText(/schedule|timetable|class/i).first()).toBeVisible({ timeout: 10000 })
  })

  test("student grades page loads", async ({ page }) => {
    await page.goto("/student/results")
    await expect(page.getByText(/grade|result|score|subject/i).first()).toBeVisible({ timeout: 10000 })
  })

  test("student attendance page loads", async ({ page }) => {
    await page.goto("/student/attendance")
    await expect(page.getByText(/attendance|present|absent/i).first()).toBeVisible({ timeout: 10000 })
  })
})