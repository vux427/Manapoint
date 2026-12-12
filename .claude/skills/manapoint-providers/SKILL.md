---
name: manapoint-providers
description: Add or debug Manapoint usage collectors, login sources, quota windows, retries and multi-account merging. Use for collector or quota changes in this repository.
---

# Collector changes

Use repository-root paths. Read the relevant section of [provider reference](../../../docs/providers.md) and the matching module in `manapoint/src/providers/`. See [wire types](../../../manapoint/CONTRACT.md#1-types) for fields.

1. Start at `registry.js`. Keep existing ids stable. Add supported `kinds` and Herdr styling here, badge marks in `src/frontend/icons.js` and Herdr SVGs in `herdr-mod/shared/icons/`. Run `node scripts/sync-icue.mjs`.
2. Keep parsing independent of IO. Use `model.js`, `lib/values.js` and `lib/errors.js`. Match keys or window duration, preserve genuine zero, omit absent optional windows. Missing required measurements must never manufacture a percentage. A known absence of quota can return a note with no windows.
3. Use `lib/accounts.js` for independent routes. Prioritize real readings over notes and partial failures. Strip private identity before returning. Match known identities first. Go direct and Grok/Pi disable window fingerprint merging (`matchWindows: false`). Account and `quotaGroup` are independent, including for alerts, trends and history.
4. Follow the source's refresh and write-back policy. Read only the relevant token module. Preserve rotated credentials in their owning store when required. Pi owns SDK refresh. Cursor and Muse are read-only. Antigravity keyring and plugin refreshes stay in memory. See [source options](../../../docs/providers.md#不安裝-opencode-也能取數).
5. `NotReady` and `Transient` retain last good numbers. `Failed` clears the current card. Use actionable Traditional Chinese messages and check `kind` across bundles. Never forward response bodies, parser excerpts, raw labels or credential material into diagnostics.

Test synthetic success, absent and malformed values, status handling, and the vendor's retry limit. For Windows Antigravity transport see [incident](../../../docs/antigravity-transport.md). Cursor live subscription behavior needs independent confirmation. Muse missing `subs_usage` is unknown usage. Use [offline checks](../../../AGENTS.md#verify-from-repository-root).
