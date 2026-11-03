// Entry point for `node --import ./scripts/test/register-hooks.mjs`.
//
// `node:module`'s register() must reference the hooks module by URL; it cannot
// register the file currently executing. Hence this two-line shim.
import { register } from "node:module";

register("./hooks.mjs", import.meta.url);
