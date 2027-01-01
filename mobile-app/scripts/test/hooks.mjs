// Node module-resolution hooks for the mobile unit suite.
//
// Three things stop `node --test` from loading most of `src/`:
//
//  1. Metro resolves extensionless relative imports (and `.tsx`), Node's ESM
//     resolver does not. `import { controlCenterUrl } from "../config/app"`
//     fails with ERR_MODULE_NOT_FOUND, so any module with a runtime import of a
//     sibling could never be unit-tested. This hook mirrors Metro for relative,
//     extensionless specifiers, including a directory import (`"../i18n"` →
//     `../i18n/index.tsx`).
//
//  2. A few modules reach for React Native / Expo APIs that need a device. Those
//     get in-memory stubs under `stubs/`, each with its globalThis test handle.
//     The suite also has a React renderer harness
//     (scripts/test/react-harness.ts), so hooks can be exercised directly.
//     Anything else stays unloadable on purpose: a future test that needs more
//     RN surface should fail loudly here rather than silently get `undefined`.
//
//  3. `.tsx` cannot be parsed by Node's type stripping (it does not understand
//     JSX). The `load` hook below transpiles those files with the TypeScript
//     compiler that is already a devDependency — no new dependency, and screens,
//     components and `.tsx` test files load as real code instead of stubs. The
//     compiler is imported lazily, so suites that never touch a `.tsx` file pay
//     nothing for it.
//
// The E2E suites have their own hook (scripts/e2e/ts-hooks.mjs); they need no
// stubs and six green suites depend on them, so that file is deliberately left
// alone.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const APP_ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** Metro's default extension order, limited to what this repo ships. */
const EXTENSIONS = [".ts", ".tsx", ".js", ".mjs"];

/** Bare specifiers that cannot load on Node, mapped to in-repo stubs. */
const STUBS = new Map([
  ["react-native", new URL("./stubs/react-native.mjs", import.meta.url).href],
  ["expo-secure-store", new URL("./stubs/expo-secure-store.mjs", import.meta.url).href],
  ["expo-font", new URL("./stubs/expo-font.mjs", import.meta.url).href],
  ["expo-device", new URL("./stubs/expo-device.mjs", import.meta.url).href],
  ["expo", new URL("./stubs/expo.mjs", import.meta.url).href],
  ["expo-camera", new URL("./stubs/expo-camera.mjs", import.meta.url).href],
  ["react-native-qrcode-svg", new URL("./stubs/react-native-qrcode-svg.mjs", import.meta.url).href],
  ["react-native-svg", new URL("./stubs/react-native-svg.mjs", import.meta.url).href],
]);

/** First existing file among the Metro extension candidates for `base`. */
function firstFile(base) {
  for (const extension of EXTENSIONS) {
    const candidate = base + extension;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  const stub = STUBS.get(specifier);
  if (stub) return { url: stub, shortCircuit: true };

  const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
  if (isRelative && !extname(specifier)) {
    const parentDir = context.parentURL
      ? dirname(fileURLToPath(context.parentURL))
      : process.cwd();
    const base = resolvePath(parentDir, specifier);
    const file = firstFile(base);
    if (file) return { url: pathToFileURL(file).href, shortCircuit: true };

    // A directory import (`import { I18nProvider } from "../i18n"`).
    if (existsSync(base) && statSync(base).isDirectory()) {
      const index = firstFile(resolvePath(base, "index"));
      if (index) return { url: pathToFileURL(index).href, shortCircuit: true };
    }
  }

  return nextResolve(specifier, context);
}

/** Compiled lazily: importing `typescript` costs ~0.5s per test process. */
let typescript = null;

async function transpileTsx(path) {
  if (!typescript) typescript = (await import("typescript")).default;
  const source = readFileSync(path, "utf8");
  const { outputText } = typescript.transpileModule(source, {
    fileName: path,
    compilerOptions: {
      // The React 17+ automatic runtime, which is what Expo/Babel emit, so a
      // screen needs no `import React` of its own.
      jsx: typescript.JsxEmit.ReactJSX,
      target: typescript.ScriptTarget.ES2022,
      module: typescript.ModuleKind.ESNext,
      esModuleInterop: true,
      inlineSourceMap: false,
    },
  });
  return outputText;
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && url.endsWith(".tsx")) {
    const path = fileURLToPath(url);
    if (path.startsWith(APP_ROOT)) {
      return { format: "module", source: await transpileTsx(path), shortCircuit: true };
    }
  }
  return nextLoad(url, context);
}
