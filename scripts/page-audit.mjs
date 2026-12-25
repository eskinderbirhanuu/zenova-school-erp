#!/usr/bin/env node
/**
 * Static page inventory for the Next.js app.
 *
 * Reads every page.tsx and follows local component imports (up to 2 levels)
 * so that pages which delegate their data work to a component are not
 * misreported as "UI only".
 *
 * Signals checked: API/service calls, react-query hooks, forms, tables,
 * loading states, empty states, error handling, toasts, hardcoded arrays.
 *
 * Usage:  node scripts/page-audit.mjs [--csv|--summary]
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";

const APP = "frontend/src/app";
const SRC = "frontend/src";

const SIGNALS = {
  api: /\b(get|post|put|patch|del(ete)?[A-Z]\w*|request)\s*\(|services\/api|useApi\b|axios/,
  hook: /use[A-Z]\w*Query\s*\(|use[A-Z]\w*Mutation\s*\(|useFeatures\s*\(/,
  form: /<form|useForm|onSubmit/,
  table: /<table|<Table\b|DataTable/,
  loading: /isLoading|isPending|loading|Skeleton|Spinner/,
  // Empty state = any "nothing here" branch or copy, in the many wordings the
  // codebase uses (EmptyState component, `=== 0 ?`, "No … found/yet",
  // "nothing to …"). Kept deliberately broad: a false hit only means a page is
  // not flagged, while a false miss sends someone to fix a page that is fine.
  empty: /isEmpty|length === 0|=== 0\s*\?|\bNo\b[\w .,'–-]{0,40}?\b(found|yet|results|records|data|to)\b|EmptyState|empty-state|emptyTitle|!\s*data\b/i,
  errorState: /isError|\berror\s*&&|catch\s*\(|handleError|ErrorState|onError/,
  toast: /toast\(/,
  staticArray: /const\s+(data|rows|items|stats|metrics)\s*=\s*\[/i,
};

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry === "page.tsx") out.push(full);
  }
  return out;
}

/** Resolve a local import specifier to a source file, if it exists. */
function resolveLocal(spec, fromFile) {
  let base = null;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(fromFile), spec);
  if (!base) return null;
  const candidates = [
    base.endsWith(".tsx") || base.endsWith(".ts") ? base : null,
    base + ".tsx",
    base + ".ts",
    join(base, "index.tsx"),
    join(base, "index.ts"),
  ].filter(Boolean);
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) || null;
}

/** Collect the page source plus local component/service sources (2 levels). */
function collectSource(file) {
  const seen = new Set();
  const parts = [];
  const queue = [{ file, depth: 0 }];
  while (queue.length) {
    const { file: cur, depth } = queue.shift();
    if (seen.has(cur)) continue;
    seen.add(cur);
    let src;
    try {
      src = readFileSync(cur, "utf8");
    } catch {
      continue;
    }
    parts.push(src);
    if (depth >= 2) continue;
    for (const m of src.matchAll(/from\s+["']([^"']+)["']/g)) {
      const target = resolveLocal(m[1], cur);
      if (target) queue.push({ file: target, depth: depth + 1 });
    }
  }
  return parts.join("\n");
}

const rows = [];
for (const file of walk(APP)) {
  const src = collectSource(file);
  const route = "/" + relative(APP, file).replace(/\\/g, "/").replace(/\/?page\.tsx$/, "");
  const flags = {};
  for (const [k, re] of Object.entries(SIGNALS)) flags[k] = re.test(src);
  const hasData = flags.api || flags.hook;

  // Redirect-only and static marketing pages are legitimately data-free.
  const redirectOnly = /redirect\(/.test(src) && src.split("\n").length < 15;

  let status;
  if (redirectOnly) status = "REDIRECT";
  else if (!hasData) status = "NO-DATA-CALL";
  else if (flags.loading && flags.empty) status = "WORKING";
  else if (!flags.loading && !flags.empty) status = "NO-STATES";
  else status = "PARTIAL";

  rows.push({ route, status, flags });
}

const MODE = process.argv.includes("--summary") ? "summary" : "csv";

if (MODE === "csv") {
  console.log("route,status,api,hook,form,table,loading,empty,error,toast,staticArray");
  for (const r of rows.sort((a, b) => a.route.localeCompare(b.route))) {
    const f = r.flags;
    console.log(
      `"${r.route}","${r.status}",${f.api},${f.hook},${f.form},${f.table},${f.loading},${f.empty},${f.errorState},${f.toast},${f.staticArray}`
    );
  }
}

const counts = rows.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
console.error("\n=== SUMMARY (pages: " + rows.length + ") ===");
for (const [k, v] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.error(`  ${k}: ${v}`);

const flagged = rows.filter((r) => r.status === "NO-DATA-CALL" || r.status === "NO-STATES");
console.error("\n=== NEEDS REVIEW (" + flagged.length + ") ===");
for (const r of flagged.sort((a, b) => a.route.localeCompare(b.route))) {
  console.error(`  [${r.status}] ${r.route}${r.flags.staticArray ? "  <- hardcoded array" : ""}`);
}
