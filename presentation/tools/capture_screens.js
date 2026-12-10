/**
 * ZENOVA presentation screenshot capture.
 *
 * Logs into the live local stack with the seeded demo accounts and captures
 * 1920x1080 screenshots of real, verified screens into
 * presentation/assets/screenshots/.
 *
 * Run from the project root:
 *   NODE_PATH="$PWD/frontend/node_modules" node presentation/tools/capture_screens.js
 *
 * Demo accounts are seeded by backend/scripts/seed_local_demo.py (1 active user
 * per role, shared demo password defined in that script's header).
 */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");

const ERP = process.env.ERP_URL || "http://localhost:54148";
const CC = process.env.CC_URL || "http://localhost:3001";
const OUT = path.resolve(__dirname, "..", "assets", "screenshots");
const DEMO_PASSWORD = "DryrunTest123!";

const results = [];

async function shot(page, name) {
  const outPath = path.join(OUT, name + ".png");
  if (fs.existsSync(outPath)) {
    results.push(name);
    console.log("skipped (exists):", name);
    return;
  }
  try {
    await page.waitForLoadState("networkidle", { timeout: 9000 });
  } catch (_) {
    /* long-lived connections keep network busy; that's fine */
  }
  await page.waitForTimeout(1400); // let charts, fonts and skeletons settle
  await page.screenshot({ path: path.join(OUT, name + ".png") });
  results.push(name);
  console.log("captured:", name);
}

async function goto(page, route) {
  await page.goto(ERP + route, { waitUntil: "domcontentloaded", timeout: 60000 });
  try {
    await page.waitForLoadState("networkidle", { timeout: 8000 });
  } catch (_) {
    /* HMR socket keeps network busy; that's fine */
  }
  await page.waitForTimeout(1200);
}

async function login(page, email, { captureFilled = false, filledName = "" } = {}) {
  await goto(page, "/login");
  // Wait for React hydration before interacting — otherwise the form falls
  // back to native GET submission and login never completes.
  try {
    await page.waitForLoadState("networkidle", { timeout: 15000 });
  } catch (_) {
    /* HMR socket keeps network busy; that's fine */
  }
  await page.waitForTimeout(3000);
  const emailInput = page.locator('input[type="email"], input[type="text"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await emailInput.waitFor({ state: "visible", timeout: 30000 });
  await emailInput.fill(email);
  await passInput.fill(DEMO_PASSWORD);
  if (captureFilled) await shot(page, filledName);
  await page.locator('button[type="submit"]:has-text("Sign In")').first().click();
  await page.waitForURL((u) => !String(u.pathname).startsWith("/login"), { timeout: 60000 });
  console.log("logged in:", email, "->", page.url());
  await page.waitForTimeout(800);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();

  // ---- Scene 1: login (blank + filled) ----
  await goto(page, "/login");
  await shot(page, "01_login");
  await login(page, "roleadmin@zenova.app", { captureFilled: true, filledName: "02_login_filled" });

  // ---- Scene: ADMIN / DIRECTOR surface ----
  await shot(page, "03_admin_dashboard");
  await goto(page, "/admin/students");
  await shot(page, "04_admin_students");
  await goto(page, "/admin/register");
  await shot(page, "05_admin_register");
  await goto(page, "/academic/exams");
  await shot(page, "06_admin_exams");
  await goto(page, "/admin/report-cards");
  await shot(page, "07_admin_report_cards");
  await goto(page, "/admin/announcements");
  await shot(page, "08_admin_announcements");
  await goto(page, "/admin/audit");
  await shot(page, "09_admin_audit");

  // ---- TEACHER (fresh session to respect login rate limit) ----
  await page.waitForTimeout(8000);
  await login(page, "roleteacher@zenova.app");
  await shot(page, "10_teacher_dashboard");
  await goto(page, "/teacher/attendance");
  await shot(page, "11_teacher_attendance");
  await goto(page, "/teacher/timetable");
  await shot(page, "12_teacher_timetable");
  await goto(page, "/teacher/results");
  await shot(page, "13_teacher_results");

  // ---- PARENT + RBAC demo ----
  await page.waitForTimeout(8000);
  await login(page, "roleparent@zenova.app");
  await shot(page, "14_parent_dashboard");
  await goto(page, "/parent/results");
  await shot(page, "15_parent_results");
  await goto(page, "/parent/payments");
  await shot(page, "16_parent_payments");
  await goto(page, "/admin/students"); // wrong role -> /unauthorized
  await shot(page, "17_rbac_unauthorized");

  // ---- FINANCE ----
  await page.waitForTimeout(8000);
  await login(page, "rolefinance@zenova.app");
  await shot(page, "18_finance_dashboard");
  await goto(page, "/finance/invoices");
  await shot(page, "19_finance_invoices");
  await goto(page, "/finance/payments");
  await shot(page, "20_finance_payments");

  // ---- REGISTRAR (Excel import) ----
  await page.waitForTimeout(8000);
  await login(page, "roleregistrar@zenova.app");
  await goto(page, "/registrar/students/import");
  await shot(page, "21_registrar_import");

  // ---- LIBRARY ----
  await page.waitForTimeout(8000);
  await login(page, "rolelibrary@zenova.app");
  await shot(page, "22_library_dashboard");
  await goto(page, "/library/returns");
  await shot(page, "23_library_returns");

  // ---- INVENTORY ----
  await page.waitForTimeout(8000);
  await login(page, "roleinventory@zenova.app");
  await shot(page, "24_inventory_dashboard");

  // ---- CAFETERIA ----
  await page.waitForTimeout(8000);
  await login(page, "rolecafeteria@zenova.app");
  await goto(page, "/cafeteria/pos");
  await shot(page, "25_cafeteria_pos");

  // ---- AUDITOR ----
  await page.waitForTimeout(8000);
  await login(page, "roleauditor@zenova.app");
  await goto(page, "/audit/dashboard");
  await shot(page, "26_auditor_dashboard");

  // ---- Control Center (separate app on :3001; login requires operator creds) ----
  const ccPage = await ctx.newPage();
  await ccPage.goto(CC + "/super-admin/login", { waitUntil: "domcontentloaded", timeout: 60000 });
  await ccPage.waitForTimeout(1000);
  await shot(ccPage, "27_cc_login");

  await browser.close();
  console.log("DONE. Captured", results.length, "screenshots into", OUT);
}

main().catch((err) => {
  console.error("CAPTURE FAILED:", err.message);
  console.error("Captured so far:", results.join(", "));
  process.exit(1);
});
