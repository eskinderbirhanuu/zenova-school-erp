import type { Page } from "@playwright/test"

/**
 * Wait until React hydration has attached its props/handlers to the login
 * form inputs.
 *
 * Why: Playwright's fill() can run before hydration finishes (dev-server
 * chunk compiles can delay hydration well past `load`). Filling a controlled
 * input pre-hydration sets the DOM value, but hydration then resets it to
 * the component's (empty) state — the form submits empty credentials, the
 * backend returns a validation error, and navigation never happens.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const el = document.querySelector('input[name="email"]')
      return (
        !!el &&
        Object.keys(el).some(
          (k) => k.startsWith("__reactProps") || k.startsWith("__reactFiber"),
        )
      )
    },
    undefined,
    { timeout: 30_000 },
  )
}

/**
 * Log in through the UI, hydration-safe, and wait for the post-login URL.
 */
export async function login(
  page: Page,
  email: string,
  password: string,
  urlPattern: RegExp = /\/(dashboard|admin)/,
): Promise<void> {
  await page.goto("/login")
  await waitForHydration(page)
  await page.fill('input[name="email"]', email)
  await page.fill('input[name="password"]', password)
  await page.click('button[type="submit"]')
  await page.waitForURL(urlPattern)
}
