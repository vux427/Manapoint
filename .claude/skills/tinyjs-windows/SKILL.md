---
name: tinyjs-windows
description: Develop or verify Manapoint on Windows with tinyjs, txiki.js and WebView2. Use for window, tray, frontend bridge, native IO, build or updater changes.
---

# Windows app changes

- Toolchain pin in [release workflow](../../../.github/workflows/release.yml), currently tinyjs 0.76.1. Start with [offline checks](../../../AGENTS.md#verify-from-repository-root).
- Backend `manapoint/src/main.js` and CLI run in txiki.js. Pages in `src/frontend/` ship separately. Keep native ES modules on their own side of the [bridge](../../../manapoint/CONTRACT.md#2-backend-api-tinyapicall). No Node builtins, npm runtime dependencies, CDN or cross-bundle imports.
- Different import spellings can instantiate a module twice. Check errors by `kind`. Share runtime hooks through `globalThis[Symbol.for(...)]` as in `src/lib/io.js`.
- For UI tests use `test/companions.test.mjs` and `test/fixtures/{multi-account,projection}.json`. `MANAPOINT_FIXTURE` takes an absolute path to a card array. Relative `resetInMinutes` and `runOutInMinutes` resolve at load. Use disposable app data and `MANAPOINT_LOCAL_API=0`. Fixture mode skips desktop collectors but can still write history.
- For host behavior, read only the relevant [Windows notes](references/windows.md). For a local package run `pwsh -NoProfile -File scripts/release.ps1` from the checkout root with signing unset. This runs checks and builds the desktop, CLI, Herdr mods, zip and manifest. Keep publishing separate.
