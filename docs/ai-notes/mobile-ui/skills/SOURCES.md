# Skill sources (PHASE S)

Cloned with `git clone --depth 1` into `~/skill-study/<repo>` (outside the project).
Pinned to the commit SHA recorded below; no auto-update. No skill scripts were run.

Repo SHAs:

| Repo | Commit SHA |
|---|---|
| expo/skills | `759923e0f388dbdab41d014a47fbf87a74bf6621` |
| vercel-labs/agent-skills | `18e8440f8e9eebe072fe1617bf19af957e942a97` |
| callstackincubator/agent-skills | `59e9d17446a248b21d86f078fcd0bd2d36db1ca4` |
| anthropics/skills | `719bc4d770751e89b8937629f83a2f87bcdef070` |
| obra/superpowers | `522986dabe61efd8bee711a6ffe30df679cf6195` |

| skill | repo | path | commit SHA | read fully? | applies to this project? | notes |
|---|---|---|---|---|---|---|
| expo-native-ui | expo/skills | `plugins/expo/skills/expo-native-ui/SKILL.md` | `759923e` | yes | partly | Platform rules (HIG/Material, 44pt targets, text scaling, four states). Conflicts: recommends `@expo/ui`, `expo-router`, `Color` API, SF Symbols, `boxShadow`; ZENOVA has none of these — the token system and `createThemedStyles` win. |
| expo-ui | expo/skills | `plugins/expo/skills/expo-ui/SKILL.md` | `759923e` | yes | no | `@expo/ui` is not installed and the task allows no new heavy deps. Own `BottomSheet` built on tokens. |
| expo-animation | expo/skills | `plugins/expo/skills/expo-animation/SKILL.md` | `759923e` | partly (sequence, hard rules, timing, press, haptics) | partly | No Reanimated installed (not in package.json). Take the frequency gate, 100–150ms press feedback, transform/opacity only, reduced motion ships with the animation, no entrance animation on routine screens. |
| expo-design-system | expo/skills | `plugins/expo/skills/expo-design-system/SKILL.md` + `references/native-slop.md` | `759923e` | yes (key sections + native-slop fully) | yes | Adopt-before-build: existing `src/theme/tokens.ts` is the source of truth; extend, never add a second system. Component contract (variants/sizes/states/style merged last/a11y). 20 native-slop tells used in the review. |
| expo-router | expo/skills | `plugins/expo/skills/expo-router/SKILL.md` | `759923e` | partly (tabs/sheets/header patterns only) | no | App is a single-stage state machine in `App.tsx`, no router. Do NOT migrate. |
| expo-data-fetching | expo/skills | `plugins/expo/skills/expo-data-fetching/SKILL.md` | `759923e` | partly (~40%) | yes (states) | Four states per data screen; loading ≠ empty; keep stale content on refetch failure; empty is designed; saves preserve work; gate on hydration. |
| expo-dev-client | expo/skills | `plugins/expo/skills/expo-dev-client/SKILL.md` | `759923e` | partly (build/test) | no | EAS/dev-client not used here (no paid services). |
| building-native-ui | expo/skills | — | — | NOT FOUND | — | Renamed to `expo-native-ui` in this repo version. |
| react-native-skills | vercel-labs/agent-skills | `skills/react-native-skills/SKILL.md` (+ rules index) | `18e8440` | partly (SKILL.md fully; REFERENCE.md not fully) | partly | List virtualisation, memoised rows, no inline objects in list items, transform/opacity animation, Pressable feedback, React 19 `use()` / no `forwardRef`. Conflicts: FlashList, Reanimated, Gesture handler not installed — do not add. |
| web-design-guidelines | vercel-labs/agent-skills | `skills/web-design-guidelines/SKILL.md` + `references/command.md` | `18e8440` | partly (SKILL + rules ~60%) | yes (principles) | Labels on icon buttons, keyboard access, touch-action, reduced motion, typography details (`…`, tabular-nums), state deep links. |
| composition-patterns | vercel-labs/agent-skills | `skills/composition-patterns/SKILL.md` | `18e8440` | yes | yes | Avoid boolean-prop proliferation; compound components; children over render props; explicit variants; React 19 no `forwardRef`. |
| emil-design-eng | vercel-labs/agent-skills | — | — | NOT FOUND | — | Not present in the cloned repo. |
| react-native-best-practices | callstackincubator/agent-skills | `skills/react-native-best-practices/SKILL.md` | `59e9d17` | partly (head ~130/238) | partly | Measure before optimising; no speculative memoisation; list perf; bundle size. |
| react-native-testing | callstackincubator/agent-skills | — | — | NOT FOUND | — | Not present in the cloned repo. |
| dogfood | callstackincubator/agent-skills | — | — | NOT FOUND | — | Not present in the cloned repo. |
| agent-device | callstackincubator/agent-skills | — | — | NOT FOUND | — | Not present in the cloned repo. |
| react-devtools | callstackincubator/agent-skills | — | — | NOT FOUND | — | Not present in the cloned repo. |
| frontend-design | anthropics/skills | `skills/frontend-design/SKILL.md` | `719bc4d` | yes | yes | Subject-grounded, deliberate design; type carries personality; structural devices encode information; avoid templated tells (generic card kit, gradients, eyebrow labels). Reference HTML direction wins where it speaks. |
| webapp-testing | anthropics/skills | `skills/webapp-testing/SKILL.md` | `719bc4d` | partly | yes | Playwright recon-then-action for the Expo web build; wait for load before inspecting. |
| verification-before-completion | obra/superpowers | `skills/verification-before-completion/SKILL.md` | `522986d` | yes | yes | No completion claims without fresh command output; report exact numbers. |
| systematic-debugging | obra/superpowers | `skills/systematic-debugging/SKILL.md` | `522986d` | partly (phase 1 full) | yes | Root cause first; reproduce; read errors fully. |
| test-driven-development | obra/superpowers | `skills/test-driven-development/SKILL.md` | `522986d` | partly (red-green-refactor) | yes | Test first, watch it fail, minimal code, then refactor. |

Tool-installed skills that also apply (listed, not cloned): `frontend-design`, `web-design-guidelines`, `minimalist-ui`, `vercel-react-native-skills`, `agent-browser`, `browser`.
