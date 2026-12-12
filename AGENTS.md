# Manapoint agent map

Reply in Traditional Chinese. Write agent guidance and code comments in English.
Use the installed `codebase-memory` skill for structural lookup when available. Check its project and revision against the checkout. Read excluded files such as `.claude/skills` directly.

## Route by task

Paths below start at `manapoint/`. Load only the relevant row and linked sections.

| Task | Start here | Focused tests in `test/` |
|---|---|---|
| Collector or login | [Provider skill](.claude/skills/manapoint-providers/SKILL.md), `src/providers/<vendor>.js` | vendor, `providers`, `accounts`, `tokens`, `agent_sources` |
| Add a card or pool | `src/providers/registry.js`, [types](manapoint/CONTRACT.md#1-types), `src/frontend/icons.js` | `companions`, `quota_groups`, `watch` |
| Poll, settings, history | `src/lib/collection.js`, `settings.js`, `usage_history.js`, then `src/main.js` or `src/cli.js` | `collection`, `core`, `usage_history_wiring` |
| API or window | [contract](manapoint/CONTRACT.md), [Windows skill](.claude/skills/tinyjs-windows/SKILL.md), `src/frontend/panel.js` for host or `panel_renderer.js` for DOM | `contract`, `companions`, `settings`, `themes` |
| Companion or packaging | `src/lib/local_api.js`, `../herdr-mod/shared/`, `../scripts/build-herdr.mjs`, `icue-widget/` | `local_api`, `herdr_install`, `companions` |
| Diagnostics | `src/lib/diagnostics.js`, `../scripts/diagnose-quotas.ps1` | `diagnostics`, `../scripts/diagnose-quotas.test.ps1` |

## Verify from repository root

- Node 22.16+ and PowerShell 7. Target one file with `node --test manapoint/test/collection.test.mjs`. Run `pwsh -NoProfile -File scripts/check.ps1` for offline acceptance. No npm install. Optional Pi integration uses `MANAPOINT_TEST_PI_SDK_ENTRY` pointing to a local SDK and synthetic credentials.
- After catalog or icon edits run `node scripts/sync-icue.mjs`. Herdr modules are assembled during packaging. Never check in generated executables.
- Keep tests disposable. Use synthetic fixtures and isolated profiles. `diagnose.js`, `diagnose-quotas.ps1` and `check-without-opencode.mjs` use real accounts. Exclude them from routine acceptance.
- For packaging see the Windows skill. Preserve `docs/releases/v<version>.md` for the release workflow. Report checks run and distinguish simulated from live results.
