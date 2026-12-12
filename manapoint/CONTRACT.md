# Manapoint (tinyjs) frontend/backend contract

Runtime interfaces for the desktop, CLI and companions. See [AGENTS.md](../AGENTS.md) for task entry points.
Validate changes with `pwsh -File scripts/check.ps1` from the repository root.

The backend runs on txiki.js, not Node: no npm packages, no Node builtins.
`src/frontend/` is **not** copied into the backend bundle, so the backend must never
import from it; shared rules are duplicated only when unavoidable and kept pure.

---

## 1. Types

### 1.1 UsageWindowKind

String enum, exactly three values: `"Rolling"` | `"Weekly"` | `"Monthly"`.

### 1.2 UsageWindow

```js
{ kind: "Rolling", percent: 35.5, resetsAt: "2026-09-12T00:00:00Z" | null }
```

`percent` is a float 0–100. `resetsAt` is an RFC 3339 string or `null`.

`quotaGroup?: string` identifies an additional independent quota pool within one
card (`"Argon"` on `antigravity-gemini`; `"Fable"` on `claude-code`;
`"Auto"`, `"API"` or `"團隊共用"` on `cursor`).
Untagged windows retain their existing identity. A weekly Argon or Fable window
and an untagged weekly window are distinct;
deduplication, alerts, trends, archives and companion payloads preserve this field.
The `account` dimension remains independent of the model pool.

Optional `account: "work"` — present only when a provider's routes (its own CLI,
opencode's stored logins, multi-account plugins; see docs/providers.md) turned up
**more than one distinct account** with data. Windows of one account are contiguous
and in priority order. A single-account card never carries it.

Optional `projected: 130` and `runsOutAt: "2026-09-12T03:00:00Z" | null` — the
burn-rate projection (src/lib/trend.js), added by the backend to what it sends the
page, never stored in the snapshot. `projected` is the rounded percent the window
reaches at `resetsAt` on the pace of the last day's samples (at least 30 minutes of
them); `runsOutAt` is when it hits 100%, present only when that comes before the
reset. Both are absent when there is no rising trend or no `resetsAt`.

### 1.3 ProviderDescriptor

```js
{
  id: "claude-code",
  name: "Claude Code",
  kinds: ["Rolling", "Weekly"],
  credentialHint: "Claude Code 登入狀態",
  badge: { icon: "Claude" | null, text: null | "X", background: "#D97757", foreground: "#FFFFFF" }
}
```

`badge.icon` is a key of `ICONS` exported by `src/frontend/icons.js`; `ICONS[key]` has shape
`{ d, rule }` where `rule` is used directly as the SVG `fill-rule`. When `icon` is null,
render `badge.text` instead.

Stable provider ids, display order, supported kinds and companion metadata live in
`src/providers/registry.js`. The two Antigravity ids are one subscription
with independent quota pools. Gemini's base pool and Argon share the Gemini card;
Claude/GPT retains its own card. Both cards share one badge.

### 1.4 CardState

```js
{
  id: "claude-code",
  name: "Claude Code",
  badge: { ... },            // same as 1.3
  windows: [UsageWindow, ...],  // may be empty
  note: "上次數字，更新中" | null,
  error: "連線失敗：503" | null
}
```

When `error` is non-null, `windows` is empty. `note` and `error` are mutually exclusive —
never both non-null.

### 1.5 AppSettings

```js
{
  themeName: "石墨",
  cardsLayout: "Vertical" | "Horizontal",
  panelOpacity: 0.85,        // 0.30-1.0
  enabledProviders: ["opencode-go", ...] | null,   // null = all enabled
  providerOrder: ["opencode-go", ...] | null,
  historyIntervalMinutes: 5,  // integer 1–1440
  alerts: true,               // notify on crossing 80% / 95%, or a reset after being high
  visibleWindows: { [providerId]: UsageWindowKind[] } | null,  // null = all visible; panel and tray obey it, /v1/usage serves full cards
}
```

Opacity constants: `MIN_OPACITY = 0.30`, `SAFE_OPACITY = 0.80`, `MAX_OPACITY = 1.0`.
Below `SAFE_OPACITY` the settings page shows a warning but **must not block** the user.

---

## 2. Backend API (`tiny.api.call`)

The `tiny` global is injected into every page; the frontend needs no packages:

```js
const cards = await tiny.api.call("get_cards");
const off = tiny.api.on("cards", (cards) => { /* payload is the argument itself */ });
```

| Method | Params | Returns |
|---|---|---|
| `get_state` | — | `{ settings: AppSettings, providers: ProviderDescriptor[], autoStart: bool, autoStartSupported: bool, version: string | null, update: UpdateInfo | null }` |
| `get_cards` | — | `CardState[]` (already ordered and filtered by user prefs) |
| `refresh` | — | `CardState[]` |
| `set_theme` | `{ name }` | `AppSettings` |
| `set_opacity` | `{ value }` | `AppSettings` |
| `set_layout` | `{ layout }` | `AppSettings` |
| `set_provider_enabled` | `{ id, enabled }` | `AppSettings` |
| `set_provider_order` | `{ ids }` | `AppSettings` |
| `set_auto_start` | `{ enabled }` | `{ enabled: bool, error: string | null }` |
| `set_alerts` | `{ enabled }` | `AppSettings` |
| `set_visible_windows` | `{ id, kinds: UsageWindowKind[] }` | `AppSettings` |
| `get_usage_history` | — | `Sample[]`, oldest first |
| `set_history_interval` | `{ minutes }` | `AppSettings`, reschedules recording on change |
| `install_herdr_mod` | — | `{ ok: true }` or rejection |
| `get_update` | — | `UpdateInfo | null` |
| `check_update` | — | `{ available: bool, current, latest, notes? }` |
| `install_update` | — | `true`; the app then quits and relaunches as the new version |

`UpdateInfo` is `{ current, latest, notes }` (versions without a leading "v"). tinyjs.json
`"update": { "url", "auto": "daily" }` checks the release manifest at launch and daily;
`scripts/release.ps1` writes that manifest.

`providers` in `get_state` is already in the user's chosen order and includes
unchecked ones (the settings list needs all of them). `autoStartSupported` is false
under `tinyjs dev`: login items register only for a built app.

Window control is **not** part of this API. The panel page drives its own window with
`tiny.win` (size, position, drag, show/minimise), `tiny.app.screens()` (work area),
`tiny.menu.setContext` (right-click menu), `tiny.tray` and `tiny.app.presence`
(taskbar button while minimised), and opens settings with `tiny.win.open`.

**Events** (receive with `tiny.api.on`; the handler gets the payload directly):

| Event | Payload |
|---|---|
| `cards` | `CardState[]` — pushed at startup, after each 5-minute poll, on every restack and after `set_visible_windows`; `refresh` returns its cards without pushing |
| `settings` | `AppSettings` — pushed when settings change in any window |
| `usage_history` | `{ timestamp }` after successful recording |
| `update` | `UpdateInfo` — pushed when a newer release is found |

---

### 2.1 Archive and companions

- `Sample` is `{ timestamp, cards }` (Unix ms). Keep seven days in `%APPDATA%/Manapoint/usage-history.json`, prune on read and recording. Serialize desktop edits and replace atomically. Record on launch and after the configured interval from completion. Join concurrent polls, skip missed intervals.
- Include all windows of enabled cards, even hidden ones. Keep id, name, note/error and window kind, used percent, resetsAt, optional account and quotaGroup. Exclude badges, projections and credentials.
- Panel and tray open one `history.html`. Show remaining percent (100 − used), newest first, 100 rows per page, local times and filters including historical providers.
- Loopback GET `/v1/usage` includes badges and all windows without account labels. `/v1/cards` includes badges and account labels with panel visibility. Neither includes projections. `/v1/history` serves the archive. All three allow cross-origin reads. Set `MANAPOINT_LOCAL_API=0` to disable.
- CLI `--deadline <ms>` (1000–120000, default 25000) returns panel cards plus alerts. It records only when due. `--history` and `--set-enabled-providers <csv>` never poll. Empty CSV disables all. Desktop edits re-read saved preferences before writing. Separate processes have no shared write lock.
- Herdr display filters are independent of desktop collection. A valid empty feed is authoritative.

## 3. Theme object

`src/frontend/themes.js` exports:

```js
export const WARNING_AT = 60;
export const CRITICAL_AT = 85;
export const THEMES = [ /* five, in the order below */ ];
export function themeByName(name) { /* falls back to THEMES[0] */ }
```

Every theme object has these fields — **all required, names must not change**:

```js
{
  name: "石墨",              // also the value stored in settings.themeName
  description: "連續長條，高用量轉色",
  panel: "#1B1E24",
  accent: "#6FA8DC",
  textPrimary: "#E4E9F0",
  textSecondary: "#C8D0DA",
  textMuted: "#B7BBC2",
  track: "#2E333C",
  border: "#3A404A",
  meterStyle: "smooth",      // "smooth" | "segmented" | "text"
  coloring: "status",        // "accent" | "status"
  status: { good: "#6FA8DC", warning: "#FBBF24", critical: "#F87171" },
  monospace: false,
  segmentRadius: 2,          // px
  brackets: false,
  panelWidth: 252,           // px, vertical width of the compact (text) theme only; meter themes use fixed CSS widths (5.2)
  segmentCells: 10,
  segmentWidth: 7            // px
}
```

The five themes, in order: 石墨, 魔力, 終端, 精簡, 紙白. Check contrast with
the test in `test/themes.test.mjs` before changing colours.

---

## 4. Presentation rules

Pure functions exported from `src/frontend/format.js`. No side effects, no DOM.

| Function | Rule |
|---|---|
| `label(kind)` | `Rolling->"5H"`, `Weekly->"WEEK"`, `Monthly->"MONTH"` |
| `shortLabel(kind)` | `Rolling->"5h"`, `Weekly->"7d"`, `Monthly->"30d"` |
| `percentText(percent)` | `0 -> "0%"`; `0 < p < 1 -> "<1%"`; otherwise rounded integer + `"%"` |
| `alertText(percent, coloring)` | `"!"` when `coloring === "status"` and `percent >= CRITICAL_AT`, else `""` |
| `statusColor(theme, percent)` | `theme.coloring === "accent"` -> `theme.accent`; else `>= CRITICAL_AT` -> critical, `>= WARNING_AT` -> warning, else good |
| `litCells(percent, cells)` | `round(percent / 100 * cells)`; **at least 1 when percent > 0**; clamped to `0..cells` |
| `resetsInText(resetsAt, now)` | null -> `""`; already past -> `"now"`; < 1h -> `"{floor min}m"`; < 1d -> `"{floor h}h"`; else `"{floor d}d"` |

| `runOutText(window, now)` | `null` without `runsOutAt`; else `{ short: "≈{resetsInText(runsOutAt)}", title: sentence with both countdowns }` |
| `trayLevel(cards)` | highest percent of any window: `>= CRITICAL_AT` -> `"critical"`, `>= WARNING_AT` -> `"warning"`, else `"good"`; `null` with no windows |
| `trayTooltip(cards)` | one `"{name} {percentText(highest)}"` line per card with windows, joined by `\n`; `"Manapoint"` when no card has windows; longer than 127 chars → first 126 + `"…"` |

`resetsInText`'s `now` is a `Date`; when omitted it defaults to `new Date()`.

---

## 5. Panel DOM skeleton

`src/frontend/panel_renderer.js` generates this structure and these class names.

```html
<div id="panel"
     data-layout="vertical|horizontal"
     data-meter="smooth|segmented|text"
     data-mono="true|false">
  <div id="cards">

    <!-- meter themes (smooth / segmented) -->
    <article class="card" data-provider="claude-code">
      <header class="card__head">
        <span class="badge"><svg class="badge__icon" viewBox="0 0 24 24">...</svg></span>
        <h2 class="card__name">Claude Code</h2>
      </header>
      <p class="card__error">連線失敗：503</p>       <!-- omitted when absent -->
      <p class="card__note">此帳號沒有訂閱額度</p>    <!-- omitted when absent -->
      <ul class="meters">                            <!-- omitted when the card has no windows -->
        <li class="meter-group">work</li>   <!-- multi-account cards only: one caption per account, before its meters -->
        <li class="meter" data-kind="Rolling">
          <span class="meter__label">5H</span>
          <!-- smooth themes emit this -->
          <div class="meter__track"><div class="meter__fill"></div></div>
          <!-- segmented themes emit this (no __bracket when brackets is false) -->
          <div class="meter__cells">
            <span class="meter__bracket">[</span>
            <i class="cell is-lit"></i><i class="cell"></i>...
            <span class="meter__bracket">]</span>
          </div>
          <span class="meter__value"><b class="meter__alert">!</b>35%</span>  <!-- meter__alert omitted when alertText is "" -->
          <span class="meter__reset">4h</span>
        </li>
      </ul>
    </article>

    <!-- compact (text) theme -->
    <article class="card card--compact" data-provider="codex">
      <span class="badge">...</span>
      <span class="compact__slot" data-kind="Rolling"><i>5h</i><b>12%</b></span>
      <span class="compact__slot" data-kind="Weekly"><i>7d</i><b>4%</b></span>
      <span class="compact__slot is-empty" data-kind="Monthly"></span>
      <span class="compact__note">—</span>              <!-- omitted when absent -->
    </article>
    <!-- multi-account compact cards: one article per account, same columns,
         data-account="<label>" and title="<name> · <label>"; the note sits on the first,
         rows after the first also carry "is-account-sequel" -->
    <article class="card card--compact" data-provider="opencode-go" data-account="work">
      <span class="badge">...</span>
      <span class="compact__slot" data-kind="Rolling"><i>5h</i><b>3%</b></span>
      ...
    </article>

  </div>
</div>
```

### 5.1 CSS custom properties (set inline on `#panel` by panel_renderer.js)

```
--panel, --panel-alpha, --accent, --text-primary, --text-secondary,
--text-muted, --track, --border, --segment-radius, --segment-width,
--panel-width, --font, --critical
```

Projection is hover-only: when `runsOutAt` is set, the meter's `title` carries the
`runOutText` sentence; the meter itself renders exactly as it would without one.

Multi-account dividers are CSS-only hairlines: `.meter-group:not(:first-child)`
in meter themes, `.card--compact.is-account-sequel` in vertical compact
(horizontal compact already separates its segments). No extra DOM.

Per-meter fill colour is set as `--meter-fill` on `.meter` and on each filled `.compact__slot`.
`.badge` carries `--badge-bg` and `--badge-fg`.

When an account has windows carrying `quotaGroup`, meter themes render one
`li.quota-row` per pool within the existing card. The pool label precedes a nested
`ul.quota-row__windows`; five-hour and weekly `li.meter.meter--mini` windows sit side
by side, with reset/projection details in their tooltips. Untagged windows form
the `共用` row. A pool with only one window spans the full available row width.
Compact themes fill unused columns with additional pool windows,
labelled with the pool name, so Gemini 5h + weekly + Argon weekly occupies one row.

### 5.2 Layout rules

| `data-layout` | `data-meter` | Layout |
|---|---|---|
| `vertical` | any | Cards stack top to bottom. Panel width fixed: `--panel-width` for `text`, 224px for meter themes (236px with `data-mono="true"`) |
| `horizontal` | `text` | **All cards on ONE single row**: `#cards` is a row, each `.card--compact` is one segment of that row, with a divider between segments. Panel width follows content |
| `horizontal` | `smooth` / `segmented` | **One column per provider** side by side: `#cards` is a row, each `.card` is a fixed 224px column (236px for monospace `segmented`) with the header on top and meters stacked below. Panel width follows content |

Panel chrome: 10px radius, 1px border (`--border`), padding `13px 11px`,
background `--panel` at `--panel-alpha` opacity (`color-mix` or rgba, either is fine).
`body` must be fully transparent — the window itself is transparent and undecorated.
