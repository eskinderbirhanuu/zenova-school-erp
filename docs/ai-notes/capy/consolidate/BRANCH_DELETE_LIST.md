# BRANCH_DELETE_LIST — which branches can be deleted (after main = 74f9c853)

Proof for every row: `git merge-base --is-ancestor origin/<branch> origin/main` is true, equivalently the branch tip
commit is reachable from `origin/main` (computed with `git rev-list origin/main`). Tested on 2027-01-01T10:14:30Z.

## LIST A — SAFE TO DELETE NOW (Capy's own branches, fully contained in main, archive tag created)

Count: **100**. Each has an archive tag `archive/<branch-name>` on GitHub pointing at the same tip.

| branch | tip | last commit | archive tag |
|---|---|---|---|
| capy/final-2026-12-30 | 1fd3d669 | 2026-12-30 | `archive/capy/final-2026-12-30` |
| capy/i18n-a | e0fc0730 | 2026-12-28 | `archive/capy/i18n-a` |
| capy/i18n-aa | dd018c48 | 2026-12-28 | `archive/capy/i18n-aa` |
| capy/i18n-ab | e539e8cf | 2026-12-28 | `archive/capy/i18n-ab` |
| capy/i18n-ac | e4e9ce2b | 2026-12-28 | `archive/capy/i18n-ac` |
| capy/i18n-ad | acf62910 | 2026-12-28 | `archive/capy/i18n-ad` |
| capy/i18n-ae | df1307e6 | 2026-12-28 | `archive/capy/i18n-ae` |
| capy/i18n-af | e5c01da6 | 2026-12-28 | `archive/capy/i18n-af` |
| capy/i18n-ag | 158eb800 | 2026-12-29 | `archive/capy/i18n-ag` |
| capy/i18n-ah | f917f431 | 2026-12-29 | `archive/capy/i18n-ah` |
| capy/i18n-ai | 171e201b | 2026-12-29 | `archive/capy/i18n-ai` |
| capy/i18n-aj | 3cf8cc0b | 2026-12-29 | `archive/capy/i18n-aj` |
| capy/i18n-ak | 1d991676 | 2026-12-29 | `archive/capy/i18n-ak` |
| capy/i18n-al | d03bfe2e | 2026-12-29 | `archive/capy/i18n-al` |
| capy/i18n-am | bb220dd8 | 2026-12-29 | `archive/capy/i18n-am` |
| capy/i18n-an | adb80658 | 2026-12-29 | `archive/capy/i18n-an` |
| capy/i18n-ao | 34f0048a | 2026-12-29 | `archive/capy/i18n-ao` |
| capy/i18n-ap | 93736962 | 2026-12-29 | `archive/capy/i18n-ap` |
| capy/i18n-aq | 89680b84 | 2026-12-29 | `archive/capy/i18n-aq` |
| capy/i18n-ar | 20404fcc | 2026-12-29 | `archive/capy/i18n-ar` |
| capy/i18n-as | 95cf0692 | 2026-12-29 | `archive/capy/i18n-as` |
| capy/i18n-at | c375e58b | 2026-12-29 | `archive/capy/i18n-at` |
| capy/i18n-au | 94e6ca78 | 2026-12-29 | `archive/capy/i18n-au` |
| capy/i18n-av | db619a3f | 2026-12-29 | `archive/capy/i18n-av` |
| capy/i18n-aw | 8868b984 | 2026-12-29 | `archive/capy/i18n-aw` |
| capy/i18n-ax | 5de215dc | 2026-12-29 | `archive/capy/i18n-ax` |
| capy/i18n-ay | 1e866de8 | 2026-12-29 | `archive/capy/i18n-ay` |
| capy/i18n-az | ab88fd1e | 2026-12-29 | `archive/capy/i18n-az` |
| capy/i18n-b | 73bdee7b | 2026-12-28 | `archive/capy/i18n-b` |
| capy/i18n-ba | e1952475 | 2026-12-29 | `archive/capy/i18n-ba` |
| capy/i18n-bb | 9ce16a71 | 2026-12-29 | `archive/capy/i18n-bb` |
| capy/i18n-bc | e60ede59 | 2026-12-29 | `archive/capy/i18n-bc` |
| capy/i18n-c | 3df81b9d | 2026-12-28 | `archive/capy/i18n-c` |
| capy/i18n-ca | 38f0c536 | 2026-12-29 | `archive/capy/i18n-ca` |
| capy/i18n-cb | 0c075311 | 2026-12-29 | `archive/capy/i18n-cb` |
| capy/i18n-cc | 35a829d5 | 2026-12-29 | `archive/capy/i18n-cc` |
| capy/i18n-d | f3df8031 | 2026-12-28 | `archive/capy/i18n-d` |
| capy/i18n-e | 564bb1c2 | 2026-12-28 | `archive/capy/i18n-e` |
| capy/i18n-f | 1a39f32a | 2026-12-28 | `archive/capy/i18n-f` |
| capy/i18n-g | a13d64fa | 2026-12-28 | `archive/capy/i18n-g` |
| capy/i18n-h | 8563de48 | 2026-12-28 | `archive/capy/i18n-h` |
| capy/i18n-i | f9c23e58 | 2026-12-28 | `archive/capy/i18n-i` |
| capy/i18n-j | a8714344 | 2026-12-28 | `archive/capy/i18n-j` |
| capy/i18n-k | f11d1958 | 2026-12-28 | `archive/capy/i18n-k` |
| capy/i18n-l | 89f198ae | 2026-12-28 | `archive/capy/i18n-l` |
| capy/i18n-m | 63d3c8c7 | 2026-12-28 | `archive/capy/i18n-m` |
| capy/i18n-n | 530e73b8 | 2026-12-28 | `archive/capy/i18n-n` |
| capy/i18n-o | 30f9ed28 | 2026-12-28 | `archive/capy/i18n-o` |
| capy/i18n-p | 4619b00c | 2026-12-28 | `archive/capy/i18n-p` |
| capy/i18n-q | fa678c72 | 2026-12-28 | `archive/capy/i18n-q` |
| capy/i18n-r | 25fd92ae | 2026-12-28 | `archive/capy/i18n-r` |
| capy/i18n-s | 84876ec7 | 2026-12-28 | `archive/capy/i18n-s` |
| capy/i18n-t | b46bba48 | 2026-12-28 | `archive/capy/i18n-t` |
| capy/i18n-ti-01 | bf2a4296 | 2026-12-29 | `archive/capy/i18n-ti-01` |
| capy/i18n-ti-02 | 4270e076 | 2026-12-29 | `archive/capy/i18n-ti-02` |
| capy/i18n-ti-03 | 5fce3f5f | 2026-12-29 | `archive/capy/i18n-ti-03` |
| capy/i18n-ti-04 | c613e1b1 | 2026-12-29 | `archive/capy/i18n-ti-04` |
| capy/i18n-ti-05 | f8f74448 | 2026-12-29 | `archive/capy/i18n-ti-05` |
| capy/i18n-ti-06 | 09dcefb2 | 2026-12-29 | `archive/capy/i18n-ti-06` |
| capy/i18n-ti-07 | 71df7a03 | 2026-12-29 | `archive/capy/i18n-ti-07` |
| capy/i18n-ti-08 | 90491248 | 2026-12-29 | `archive/capy/i18n-ti-08` |
| capy/i18n-ti-09 | bf3e281d | 2026-12-29 | `archive/capy/i18n-ti-09` |
| capy/i18n-ti-10 | 59485875 | 2026-12-29 | `archive/capy/i18n-ti-10` |
| capy/i18n-ti-11 | 536903b0 | 2026-12-29 | `archive/capy/i18n-ti-11` |
| capy/i18n-ti-12 | 1e84b87b | 2026-12-29 | `archive/capy/i18n-ti-12` |
| capy/i18n-ti-13 | bd191b1c | 2026-12-29 | `archive/capy/i18n-ti-13` |
| capy/i18n-ti-14 | 1d7197bc | 2026-12-29 | `archive/capy/i18n-ti-14` |
| capy/i18n-ti-15 | 816538c1 | 2026-12-29 | `archive/capy/i18n-ti-15` |
| capy/i18n-ti-16 | 140c4e48 | 2026-12-29 | `archive/capy/i18n-ti-16` |
| capy/i18n-ti-17 | b4302c05 | 2026-12-29 | `archive/capy/i18n-ti-17` |
| capy/i18n-ti-18 | 70feefc3 | 2026-12-29 | `archive/capy/i18n-ti-18` |
| capy/i18n-ti-19 | 5f84d2b3 | 2026-12-29 | `archive/capy/i18n-ti-19` |
| capy/i18n-ti-20 | 972b512b | 2026-12-29 | `archive/capy/i18n-ti-20` |
| capy/i18n-ti-21 | d804d6b5 | 2026-12-29 | `archive/capy/i18n-ti-21` |
| capy/i18n-ti-22 | 980a19fa | 2026-12-29 | `archive/capy/i18n-ti-22` |
| capy/i18n-ti-23 | 9f5ae8ef | 2026-12-29 | `archive/capy/i18n-ti-23` |
| capy/i18n-ti-24 | 82b0aaf3 | 2026-12-29 | `archive/capy/i18n-ti-24` |
| capy/i18n-ti-25 | 77348c47 | 2026-12-29 | `archive/capy/i18n-ti-25` |
| capy/i18n-ti-26 | f7a37b3c | 2026-12-29 | `archive/capy/i18n-ti-26` |
| capy/i18n-ti-27 | a4912610 | 2026-12-29 | `archive/capy/i18n-ti-27` |
| capy/i18n-ti-28 | c8fd39cf | 2026-12-29 | `archive/capy/i18n-ti-28` |
| capy/i18n-ti-29 | 957d05f6 | 2026-12-29 | `archive/capy/i18n-ti-29` |
| capy/i18n-ti-30 | f5f157a8 | 2026-12-29 | `archive/capy/i18n-ti-30` |
| capy/i18n-ti-31 | 9df0a735 | 2026-12-29 | `archive/capy/i18n-ti-31` |
| capy/i18n-ti-32 | 173eccdc | 2026-12-29 | `archive/capy/i18n-ti-32` |
| capy/i18n-ti-33 | a7b06728 | 2026-12-29 | `archive/capy/i18n-ti-33` |
| capy/i18n-ti-34 | 8bddc1e9 | 2026-12-29 | `archive/capy/i18n-ti-34` |
| capy/i18n-ti-35 | 177a4d67 | 2026-12-29 | `archive/capy/i18n-ti-35` |
| capy/i18n-ti-36 | 78ad1a86 | 2026-12-29 | `archive/capy/i18n-ti-36` |
| capy/i18n-ti-mobile | 41f8f196 | 2026-12-29 | `archive/capy/i18n-ti-mobile` |
| capy/i18n-u | feea305b | 2026-12-28 | `archive/capy/i18n-u` |
| capy/i18n-v | d4540e83 | 2026-12-28 | `archive/capy/i18n-v` |
| capy/i18n-w | b0c4a4ee | 2026-12-28 | `archive/capy/i18n-w` |
| capy/i18n-x | a1ce2257 | 2026-12-28 | `archive/capy/i18n-x` |
| capy/i18n-y | ef010452 | 2026-12-28 | `archive/capy/i18n-y` |
| capy/i18n-z | 74ba703a | 2026-12-28 | `archive/capy/i18n-z` |
| capy/mobile-pro-2026-12-31 | 472e968d | 2026-12-31 | `archive/capy/mobile-pro-2026-12-31` |
| capy/portals-i18n-2026-12-27 | 3e3b1314 | 2026-12-29 | `archive/capy/portals-i18n-2026-12-27` |
| capy/role-dashboards-2026-12-31 | 10413200 | 2026-12-31 | `archive/capy/role-dashboards-2026-12-31` |
| integration/capy-licence-2026-12-30 | 19ca15f4 | 2026-12-31 | `archive/integration/capy-licence-2026-12-30` |

## LIST B — KEEP (do not delete)

| branch | tip | why keep |
|---|---|---|
| capy/rescue-cc-teams-2027-01-01 | e96ef7c8 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-feature-round2-live-verify-2027-01-01 | 3e8dc569 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-fix-license-activation-hmac-2027-01-01 | 637218f7 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-local-main-2027-01-01 | 3aef31c5 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-merge-arena-uiux-2027-01-01 | a0880fd0 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-opencode-cc-license-hardening-2027-01-01 | 2f65adc5 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-opencode-mobile-app-check-2027-01-01 | 9b5107bf | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-wip-freebuff-2026-12-26-2027-01-01 | 3b2829ee | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-zenova-audit-2027-01-01 | fca440c3 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-zenova-hi-2027-01-01 | f27ea38a | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-zenova-main-2027-01-01 | 25a804b8 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-zenova-opencode-2027-01-01 | 86e1807d | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-zenova-opencode-app-2027-01-01 | c4b7bcf7 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-zenova-round2-live-2027-01-01 | e8e60c78 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| capy/rescue-zenova-ui-2027-01-01 | a8f09013 | rescue branch holding uncommitted / unpushed work that is NOT in main yet |
| mobile-v2/capy-2027-01-01 | 406c401e | the consolidated tip itself — kept as the provenance of this merge |

## LIST C — OTHER TOOLS' BRANCHES (never deleted by Capy)

| branch | tip | in main? | recommendation |
|---|---|---|---|
| arena/1b90da18-zenova-school-erp | 36477bef | yes | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
| arena/1c540f59-zenova-school-erp | 539f3652 | no | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
| arena/27e7c7b8-zenova-school-erp | 8f75912b | no | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
| arena/3cbc5e22-zenova-school-erp | 16c3cdf2 | no | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
| arena/849b259d-zenova-school-erp | b2dbcfa9 | yes | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
| cc-teams/freebuff-2027-01-01 | 8c60fd64 | no | merged into main on 2027-01-01 — Freebuff may delete it after confirming |
| feature/mobile-design-audit-cleanup | ad1b1e11 | yes | contained in main via Capy's integration line — owner may delete after confirming |
| feature/round3-real-school | 7ccbcd44 | no | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
| feature/two-machine-license-test | 91fd45a2 | yes | contained in main via Capy's integration line — owner may delete after confirming |
| feature/ui-integration-2026-12-26 | b1987dc1 | no | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
| freebuff/deploy-2026-12-27 | 88a4dd97 | yes | contained in main via Capy's integration line — owner may delete after confirming |
| integration/2026-12-26 | b88db0cf | yes | contained in main via Capy's integration line — owner may delete after confirming |
| integration/main-candidate-2027-01-01 | 74f9c853 | yes | contained in main via Capy's integration line — owner may delete after confirming |
| licence-remote/particle1-2026-12-28 | 54cc921a | yes | contained in main via Capy's integration line — owner may delete after confirming |
| mobile-ui/freebuff-2026-12-29 | c50bef29 | yes | contained in main via Capy's integration line — owner may delete after confirming |
| review/particle1-2026-12-27 | 11cd7fc8 | no | NOT merged (conflicts) — its owner must rebase onto the new main, then merge |
