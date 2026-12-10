// Node module-resolution hook for importing the app's TypeScript sources.
//
// Metro (the app's bundler) resolves extensionless relative imports and .tsx
// files; Node's ESM resolver only resolves exact paths, so `import
// { controlCenterUrl } from "../config/app"` inside src/services/config.ts
// fails with ERR_MODULE_NOT_FOUND. The E2E suites import the app's REAL
// modules (not a re-implementation), so this hook mirrors Metro for the cases
// they hit — relative, extensionless specifiers.
import { existsSync } from 'node:fs'
import { dirname, extname, resolve as pathResolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs']

export async function resolve(specifier, context, nextResolve) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !extname(specifier)) {
    const parentDir = context.parentURL ? dirname(fileURLToPath(context.parentURL)) : process.cwd()
    for (const ext of EXTENSIONS) {
      const candidate = pathResolve(parentDir, specifier + ext)
      if (existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true }
    }
  }
  return nextResolve(specifier, context)
}
