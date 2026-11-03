#!/usr/bin/env node
/**
 * unit-coverage.mjs — mobile unit-test coverage, with the blind spots named.
 *
 * Node's built-in coverage report only lists modules a test actually loaded, so
 * a suite can sit at "100% of all files" while most of `src/` has no unit test
 * at all. That is exactly how a green test count hides untested code. This
 * script runs the same suite as `npm test`, then reports both halves:
 *
 *   1. coverage of the modules the tests do load (with thresholds), and
 *   2. every source module under `src/` that no unit test loads.
 *
 * The percentage gates and the ratchet cover `.ts` modules under `src/` only.
 * `.tsx` screens are now testable too (the `.tsx` transpile hook in
 * `scripts/test/register-hooks.mjs`, rendered through `react-harness.ts`), but
 * they are excluded from this report on purpose: a React file's function count
 * includes every inline handler on every control, so a 95% function gate would
 * mean pressing each one. Screens are verified by their own render tests (the
 * `.test.tsx` files beside them), one behaviour at a time.
 *
 * The suite runs with `scripts/test/register-hooks.mjs`, which teaches Node the
 * extensionless relative imports Metro accepts and stubs `react-native` /
 * `expo-secure-store`. Without it the services that import a sibling module
 * could not load at all, and their "no unit test" listing was unfixable.
 *
 * Hooks are `.ts` too, and `scripts/test/react-harness.ts` mounts them through
 * `react-test-renderer`, so they are counted (and measured) like any service.
 * The `.tsx` exclusion is only about JSX, which Node cannot parse at all.
 *
 * Gates (all env-overridable):
 *   COVERAGE_MIN_LINES        default 95   measured-surface line coverage
 *   COVERAGE_MIN_BRANCHES     default 85   measured-surface branch coverage
 *   COVERAGE_MIN_FUNCTIONS    default 95   measured-surface function coverage
 *   COVERAGE_MIN_TESTED       default 32   modules loaded by a test (a ratchet:
 *                                         deleting a test file fails the build;
 *                                         bump this when you add one)
 *   COVERAGE_MAX_UNTESTED     default -1   cap on modules with no unit test
 *                                         (unset = report only, never fail)
 *
 * Untested modules are REPORTED by default rather than failing, because most of
 * them are thin HTTP wrappers that need a live school server. The cap exists so
 * a stricter repo can turn the list into a ratchet.
 *
 * Usage: npm run coverage [-- --fail-on-untested]
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_ROOT = path.join(APP_ROOT, "src");
/** `.tsx` test files too: the harness renders real screens (see react-harness.ts). */
const TEST_GLOBS = ["src/**/*.test.ts", "src/**/*.test.tsx"];

const num = (value, fallback) => {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const limits = {
  lines: num(process.env.COVERAGE_MIN_LINES, 95),
  branches: num(process.env.COVERAGE_MIN_BRANCHES, 85),
  functions: num(process.env.COVERAGE_MIN_FUNCTIONS, 95),
  tested: num(process.env.COVERAGE_MIN_TESTED, 36),
  // -1 keeps the report informational; `--fail-on-untested` is shorthand for 0.
  maxUntested: process.argv.includes("--fail-on-untested")
    ? num(process.env.COVERAGE_MAX_UNTESTED, 0)
    : num(process.env.COVERAGE_MAX_UNTESTED, -1),
};

/** Every `.ts` module a unit test could plausibly load, repo-relative to app root. */
function sourceModules() {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
        found.push(path.relative(APP_ROOT, full).split(path.sep).join("/"));
      }
    }
  };
  walk(SRC_ROOT);
  return found.sort();
}

/**
 * Node prints the coverage table as an indented tree:
 *
 *   ℹ src                 |
 *   ℹ  services           |
 *   ℹ   staffModel.ts | 100.00 |    92.86 |  100.00 |
 *
 * Directory rows carry no `|`, so they are accumulated into a prefix stack keyed
 * by indentation width. Filenames then resolve to a real path — necessary
 * because basenames alone are ambiguous (`src/config/partners.ts` vs
 * `src/services/partners.ts`).
 */
function parseCoverageTable(output) {
  const files = [];
  const summary = { lines: null, branches: null, functions: null };
  let inTable = false;
  /** prefix stack: { indent, name } */
  let stack = [];

  for (const rawLine of output.split(/\r?\n/)) {
    const marker = rawLine.indexOf(" start of coverage report");
    if (marker !== -1) {
      inTable = true;
      continue;
    }
    if (!inTable) continue;
    if (rawLine.includes(" end of coverage report")) break;

    let content = rawLine;
    // Strip the leading "ℹ " info marker Node prefixes on every line.
    const infoIdx = content.indexOf("\u2139");
    if (infoIdx !== -1) content = content.slice(infoIdx + 1);
    content = content.replace(/\s+$/, "");
    if (!content.trim() || content.includes("---")) continue;

    const columns = content.split("|");
    const name = columns[0].trim();
    const indent = content.length - content.trimStart().length;
    // Column header ("file | line % | ...") — never a data row.
    if (/^file$/i.test(name)) continue;
    // Directory rows carry the same column separators as file rows, but with
    // empty numeric cells — indentation is the only reliable discriminator.
    const isFileRow =
      columns.length >= 4 &&
      columns[1].trim() !== "" &&
      Number.isFinite(Number(columns[1].trim()));

    if (isFileRow) {
      const lines = Number(columns[1].trim());
      const branches = Number(columns[2].trim());
      const functions = Number(columns[3].trim());

      if (/^all files$/i.test(name)) {
        summary.lines = lines;
        summary.branches = branches;
        summary.functions = functions;
      } else {
        const dir = stack.map((entry) => entry.name).join("/");
        files.push({
          path: `${dir}/${name}`.replace(/\/+/g, "/"),
          lines,
          branches,
          functions,
        });
      }
      continue;
    }

    // Directory row: indentation encodes depth.
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    stack.push({ indent, name });
  }

  return { files, summary };
}

function run() {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "./scripts/test/register-hooks.mjs",
      "--test",
      "--experimental-test-coverage",
      // Screens are covered by render tests, not by these percentages — see the
      // header comment for why the gate stops at `.ts`.
      "--test-coverage-exclude=**/*.tsx",
      ...TEST_GLOBS,
    ],
    { cwd: APP_ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );

  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  process.stdout.write(output);

  if (result.error) {
    console.error(`\ncoverage: could not run the test suite — ${result.error.message}`);
    return 1;
  }

  const { files, summary } = parseCoverageTable(output);
  // The table also holds `.tsx` screens/components a test rendered, and the
  // harness itself; the ratchet is about `src/**/*.ts`, so scope it to those.
  const measuredFiles = new Set(files.map((file) => file.path));
  const modules = sourceModules();
  const covered = new Set(modules.filter((module) => measuredFiles.has(module)));
  const untested = modules.filter((module) => !covered.has(module));

  console.log("");
  console.log("=".repeat(72));
  console.log("UNIT COVERAGE SUMMARY");
  console.log("=".repeat(72));
  console.log(`source .ts modules        ${modules.length}`);
  console.log(`  loaded by a unit test   ${covered.size}`);
  console.log(`  no unit test at all     ${untested.length}`);
  console.log(".tsx screens are excluded from these percentages (render-tested separately)");

  if (untested.length) {
    console.log("");
    console.log("Modules no unit test loads (not measured by the % above):");
    for (const module of untested) console.log(`  - ${module}`);
  }

  // The test suite itself failed: report why we got here, but never mask it.
  if (result.status !== 0) {
    console.error(`\ncoverage: the unit suite exited ${result.status}; coverage is unreliable.`);
    return result.status ?? 1;
  }

  const failures = [];
  const check = (label, actual, minimum) => {
    if (actual === null) {
      failures.push(`${label}: not reported by Node`);
    } else if (actual + 1e-9 < minimum) {
      failures.push(`${label}: ${actual.toFixed(2)}% < required ${minimum}%`);
    }
  };
  check("line coverage", summary.lines, limits.lines);
  check("branch coverage", summary.branches, limits.branches);
  check("function coverage", summary.functions, limits.functions);

  if (covered.size < limits.tested) {
    failures.push(
      `modules with a unit test: ${covered.size} < required ${limits.tested} ` +
        "(a test file was removed or stopped loading its module)",
    );
  }
  if (limits.maxUntested >= 0 && untested.length > limits.maxUntested) {
    failures.push(
      `modules without a unit test: ${untested.length} > allowed ${limits.maxUntested}`,
    );
  }

  console.log("");
  if (failures.length) {
    console.error("RESULT: FAILED");
    for (const failure of failures) console.error(`  - ${failure}`);
    return 1;
  }

  const measured = `lines ${summary.lines.toFixed(2)}% / branches ${summary.branches.toFixed(
    2,
  )}% / functions ${summary.functions.toFixed(2)}%`;
  console.log(`RESULT: PASSED (${measured} across ${covered.size} modules)`);
  if (untested.length) {
    console.log(`${untested.length} module(s) still have no unit test — see the list above.`);
  }
  return 0;
}

process.exitCode = run();
