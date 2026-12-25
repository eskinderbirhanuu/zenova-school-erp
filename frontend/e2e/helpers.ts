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
 * Fill the credentials and make sure they actually stick before submitting.
 *
 * Why: on a cold `next dev` server the /login chunk can finish compiling AFTER
 * hydration and Next responds with a full page reload. That reload resets the
 * controlled inputs, the form submits empty values, the backend answers 422
 * ("String should have at least 8 characters") and the page never navigates.
 * Verified by logging the backend request: no navigation plus no error banner.
 */
async function fillCredentials(page: Page, email: string, password: string): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.fill('input[name="email"]', email)
    await page.fill('input[name="password"]', password)
    await page.waitForTimeout(150)
    const [emailValue, passwordValue] = await Promise.all([
      page.inputValue('input[name="email"]'),
      page.inputValue('input[name="password"]'),
    ])
    if (emailValue === email && passwordValue === password) return
  }
  throw new Error("login form lost the typed credentials (the page re-rendered mid-fill)")
}

/**
 * Log in through the UI, hydration-safe, and wait for the post-login URL.
 *
 * Retries once or twice: a dev-server compile that lands mid-submit replaces
 * the page, which is indistinguishable from a failed login until it navigates.
 */
export async function login(
  page: Page,
  email: string,
  password: string,
  urlPattern: RegExp = /\/(dashboard|admin)/,
  attempts = 3,
): Promise<void> {
  let lastError: unknown
  for (let attempt = 1; attempt <= attempts; attempt++) {
    await page.goto("/login")
    await waitForHydration(page)
    await fillCredentials(page, email, password)
    await page.click('button[type="submit"]')
    try {
      await page.waitForURL(urlPattern, { timeout: 20_000 })
      return
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}
