# Manapoint
[繁體中文](README.md)

> As an agentic engineer with superpowers, mana is where those powers come from. You need to keep an eye on it.

![Manapoint](docs/images/screenshot.webp)

AI subscription usage in one floating panel.

Manapoint is a desktop widget built with [tinyjs](https://tinyjs.app) — JavaScript on both
sides — that keeps opencode Go, Claude Code, Codex, Grok, Antigravity, Meta Muse Code and Cursor usage windows
(5-hour / weekly / monthly) on screen. Right-click to refresh, open settings, or quit.

## Download

Grab `Manapoint-<version>-win.zip` from [Releases](https://github.com/vux427/Manapoint/releases),
unzip it anywhere, and double-click `Manapoint.exe`. Keep `launcher.exe` beside it.
The desktop core requires no installer, admin rights, .NET or Node.js.
The Grok integration through Pi requires Node.js and the Pi SDK.

Windows 11 already ships the WebView2 runtime it needs; on Windows 10 without it, the first
run offers to install it.

Clone the repo only if you want to change something — see Build and test below.

### If your antivirus blocks it

If Windows flags a download, compare its SHA-256 with the value listed for the same version on the Releases page. Stop if the hashes differ.

```powershell
Get-FileHash .\Manapoint-*-win.zip -Algorithm SHA256
```

See [collector sources](manapoint/src/providers/) for API calls and sign-in renewal. Suspected false positives can be [submitted to Microsoft](https://www.microsoft.com/en-us/wdsi/filesubmission).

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
- Combines readings from configured sources and groups distinct accounts separately
- Antigravity Gemini groups its shared pool and Gemini 4 Argon's weekly balance
  in one card; the Compact theme keeps them on a single row
- Temporary failures and missing logins preserve cached readings with an explanation
- Usage alerts: a system notification when any window crosses 80% or 95%, or resets
  after being high (can be turned off in settings)
- Usage history: saves each service and account's quota every 5 minutes by default
  (configurable from 1 to 1440 minutes), retaining only the last 7 days. View and
  filter remaining quota from the panel or tray context menu. The desktop app and standalone CLI both record samples.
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
  3. **⚙ Settings** controls the Herdr status bar only. Choose which services to collect in Manapoint.
- Herdr accepts an empty desktop feed and runs the bundled CLI only if the feed is unavailable or invalid.

### Installation

Run this one-liner in Windows PowerShell (no git clone required):

```powershell
irm https://raw.githubusercontent.com/vux427/Manapoint/master/herdr-mod/install.ps1 | iex
```

From a checkout, build the local package first. From an extracted release, run only the second command.

```powershell
pwsh -File scripts/release.ps1
powershell -ExecutionPolicy Bypass -File .\herdr-mod\install.ps1
```

The installer copies the mods and layout to `~/.config/herdr-app/` and switches Herdr to the `manapoint` layout automatically.

### Switching Layouts

In Herdr, you can switch layouts anytime:
- Press `Ctrl+Shift+L` to cycle through available layouts.
- Or press `Ctrl+Shift+P`, type `layout.switch`, and select `manapoint`.

## Build and test

Use Node.js 22.16+ and PowerShell 7 for offline checks. Packaging also requires tinyjs 0.76.1 as pinned in the [Windows workflow](.github/workflows/release.yml). From the repository root run

```powershell
pwsh -NoProfile -File scripts/check.ps1
pwsh -NoProfile -File scripts/release.ps1  # local build and packaging
```

Run `tinyjs dev` inside `manapoint/` for live development. See [AGENTS.md](AGENTS.md) for fixtures and focused tests.

Diagnostics use real logins, contact providers and can renew credentials. They summarize file states, window counts and error categories. Review and redact output before sharing. Never upload login files.

```powershell
cd manapoint
& "$env:LOCALAPPDATA\tinyjs\bin\tjs.exe" run diagnose.js
```

### Releasing

`scripts/release.ps1` runs the tests, builds, signs `launcher.exe` (when a certificate is
configured), packages the desktop, Herdr mods and CLI into `dist/Manapoint-<version>-win.zip` and prints the
SHA-256 for the release notes. It also writes `dist/manifest.json`, the file auto-update
reads. Upload both files together. Local packaging reports the signing status.

```powershell
# Example: Azure Trusted Signing. {} is replaced with the file to sign.
$env:MANAPOINT_SIGN_CMD = 'signtool sign /v /fd SHA256 /tr http://timestamp.acs.microsoft.com /td SHA256 /dlib "C:\ats\Azure.CodeSigning.Dlib.dll" /dmdf "C:\ats\metadata.json" "{}"'
pwsh -File scripts\release.ps1
```

## Docs

- [Provider reference](docs/providers.md): endpoints, credential paths, window definitions
- [Frontend/backend contract](manapoint/CONTRACT.md): types, API, layout rules
