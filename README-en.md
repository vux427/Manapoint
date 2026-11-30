# Manapoint
[繁體中文](README.md)

> As an agentic engineer with superpowers, mana is where those powers come from. You need to keep an eye on it.

![Manapoint](docs/images/screenshot.webp)

Six AI subscriptions, one floating panel.

Manapoint is a desktop widget built with [tinyjs](https://tinyjs.app) — JavaScript on both
sides — that keeps opencode Go, Claude Code, Codex, Grok, Antigravity, Meta Muse Code and Cursor usage windows
(5-hour / weekly / monthly) on screen. Right-click to refresh, open settings, or quit.

## Download

Grab `Manapoint-<version>-win.zip` from [Releases](https://github.com/vux427/Manapoint/releases),
unzip it anywhere, and double-click `Manapoint.exe`. No installer, no admin rights, no .NET or
Node to install first. The `launcher.exe` beside it is the half that owns the window, so keep
the two files together.

Windows 11 already ships the WebView2 runtime it needs; on Windows 10 without it, the first
run offers to install it.

Clone the repo only if you want to change something — see Build and test below.

### If your antivirus blocks it

Manapoint does not carry a paid code signing certificate yet. Windows Defender and
SmartScreen warn about unsigned executables that few people have downloaded, and sometimes
call them outright malware — that is a false positive. To check the file you have was not
tampered with, compare it against the SHA-256 listed on the Releases page:

```powershell
Get-FileHash .\Manapoint-0.3.1-win.zip -Algorithm SHA256
```

Manapoint only reads the sign-in state each vendor's CLI already stores on your machine and
calls the vendors' official APIs. The whole collection path lives in
`manapoint/src/providers/` and the source is all in this repo. If it stays blocked, you can
report the file at [Microsoft's false positive form](https://www.microsoft.com/en-us/wdsi/filesubmission);
it is usually cleared within a few days.

## Themes

| Graphite | Vitals |
|---|---|
| <img src="docs/images/theme-graphite.png" width="252"> | <img src="docs/images/theme-vitals.png" width="252"> |

| Terminal | Paper |
|---|---|
| <img src="docs/images/theme-terminal.png" width="252"> | <img src="docs/images/theme-paper.png" width="252"> |

| Compact |
|---|
| <img src="docs/images/theme-compact.png" width="196"> |

### Horizontal arrangement

The Compact theme collapses every provider onto a single row:

<img src="docs/images/theme-compact-h.png" width="440">

The other themes give each provider its own column, header on top:

<img src="docs/images/theme-graphite-h.png" width="760">

<img src="docs/images/theme-vitals-h.png" width="760">

## Features

- Muse Code: reads the local `muse login` credential and shows five-hour and weekly quota. Enable it in settings; missing quota and expired logins get explicit messages.
- Cursor: reads local Cursor CLI or desktop sign-in and shows monthly subscription usage and the billing reset, with multiple accounts and separate Auto/API pools when reported. Existing users can enable Cursor in settings. Validated against upstream sources and synthetic responses; not yet verified with a live subscription.
- Uses existing local CLI logins or an optional Go workspace key. Grok can use Pi's xAI subscription login without installing OpenCode; see [source setup and uninstall preflight](docs/providers.md#不安裝-opencode-也能取數).
- Five panel themes: Graphite, Vitals, Terminal, Compact, Paper
- Vertical and horizontal arrangements, each theme designed for both (the Compact theme
  collapses to a single row when horizontal)
- Drag to reorder providers in the settings window, with an insertion line
- Live edge and corner snapping while you drag — it grips when you get close and lets go
  the moment you pull away, so it never fights your hand
- Every route, one answer: each provider tries every login it can find (its own CLI,
  logins opencode holds — console login included — and multi-account plugins); any
  route with data wins, and it only errors when all fail. Distinct accounts get one
  group of bars each
- Antigravity Gemini groups its shared pool and Gemini 4 Argon's weekly balance
  in one card; the Compact theme keeps them on a single row
- Failures explain themselves and keep the last known numbers instead of going blank
- Usage alerts: a system notification when any window crosses 80% or 95%, or resets
  after being high (can be turned off in settings)
- Usage history: saves each service and account's quota every 5 minutes by default
  (configurable from 1 to 1440 minutes), retaining only the last 7 days. View and
  filter remaining quota from the panel or tray context menu; recording runs while
  the app is open.
- Herdr Terminal Embedded: embed AI subscription usage directly in [Herdr](https://herdr.dev)
  desktop status bar with official brand icons, hover countdowns, and full popup panel (including history and provider toggles); supports both
  app feed and headless CLI modes, see [Herdr Desktop Mod](#herdr-desktop-mod)
- Keyboard LCD: show usage on an iCUE LCD keyboard (VANGUARD 96 etc.), see
  `manapoint/icue-widget/` (needs Manapoint running locally for its loopback endpoint)
- Minimise to the tray from the context menu; the tray icon turns amber or red with the
  tightest window, and its tooltip lists every provider
- Auto-update: checks GitHub for a new release daily; the context menu then offers
  "更新到 x.y.z", which downloads, verifies and restarts
- Optional start-at-login

## Herdr Desktop Mod

If you use the [Herdr](https://herdr.dev) desktop terminal, you can embed Manapoint's AI quotas directly into Herdr's bottom status bar:

- **Status Bar Brand Logos**: Official SVG logos (Claude, OpenAI, Grok, OpenCode, Muse, Cursor, Gemini, Antigravity) with tightest usage percentage.
- **Three-Tier Warning Colors**: Green (<60%), Amber (60%–84%), Red (≥85%).
- **Hover Tooltips**: Inspect all windows (5H, WEEK, MONTH) and reset countdowns.
- **Clickable Multi-Tab Popup**:
  1. **📊 Usage**: Real-time progress bars, reset countdowns, independent accounts and grouped sub-models (like Antigravity Argon).
  2. **📜 History**: Full usage history tab with 24h / 3d / 7d range filters, provider tags, and pagination.
  3. **⚙ Settings**: Toggle visibility of AI providers directly from the Herdr interface.
- **Dual-Mode Operation**:
  - Automatically reads from local loopback API when `Manapoint.exe` is running (<10ms).
  - Falls back to built-in `manapoint-cli.exe` in headless mode when `Manapoint.exe` is closed.

### Installation

Run this one-liner in Windows PowerShell (no git clone required):

```powershell
irm https://raw.githubusercontent.com/vux427/Manapoint/master/herdr-mod/install.ps1 | iex
```

Or from a local clone of this repository:

```powershell
powershell -ExecutionPolicy Bypass -File .\herdr-mod\install.ps1
```

The installer copies the mods and layout to `~/.config/herdr-app/` and switches Herdr to the `manapoint` layout automatically.

### Switching Layouts

In Herdr, you can switch layouts anytime:
- Press `Ctrl+Shift+L` to cycle through available layouts.
- Or press `Ctrl+Shift+P`, type `layout.switch`, and select `manapoint`.

## Build and test

Install tinyjs 0.76.1+ (`irm https://tinyjs.app/install.ps1 | iex`) and Node 18+ (Node only
runs the tests; the app has zero npm dependencies).

```sh
cd manapoint
node --test test/*.test.mjs   # parsers, token rules, snapping geometry, theme contrast
tinyjs dev                    # dev run; frontend edits apply live
tinyjs build                  # dist/Manapoint.exe + dist/launcher.exe
```

A release is about 6.7 MB in total (5.8 MB txiki.js runtime + 0.9 MB WebView2 launcher);
rendering goes through the system WebView2.

When a card shows an error, the diagnostics script says why. It prints only whether files
exist, field names, expiry times and error messages — never a token — so its output is safe
to paste into an issue:

```powershell
cd manapoint
& "$env:LOCALAPPDATA\tinyjs\bin\tjs.exe" run diagnose.js
```

### Releasing

`scripts/release.ps1` runs the tests, builds, signs `launcher.exe` (when a certificate is
configured), zips both executables into `dist/Manapoint-<version>-win.zip` and prints the
SHA-256 for the release notes. It also writes `dist/manifest.json`, the file auto-update
reads — upload it to the release together with the zip. It warns when the build is unsigned — an unsigned executable
is almost certain to be flagged by Defender, so it never passes quietly.

```powershell
# Example: Azure Trusted Signing. {} is replaced with the file to sign.
$env:MANAPOINT_SIGN_CMD = 'signtool sign /v /fd SHA256 /tr http://timestamp.acs.microsoft.com /td SHA256 /dlib "C:\ats\Azure.CodeSigning.Dlib.dll" /dmdf "C:\ats\metadata.json" "{}"'
pwsh -File scripts\release.ps1
```

## Layout

```
manapoint/
  tinyjs.json          window chrome (frameless, transparent, tray-style) and version
  CONTRACT.md          frontend/backend contract: API, events, DOM, layout rules
  diagnose.js          diagnostics (never prints a secret)
  src/
    main.js            backend entry: API, settings, snapshot, five-minute polling
    providers/         collectors, parsers and token refresh, pure where it counts
    lib/               shared: error kinds, file/network IO, Windows Credential Manager (FFI)
    frontend/          panel and settings pages; panel.js also owns window geometry,
                       drag snapping, the tray and the context menu
  test/                node --test suites
```

## Docs

- [Provider reference](docs/providers.md): endpoints, credential paths, window definitions
- [Frontend/backend contract](manapoint/CONTRACT.md): types, API, layout rules
