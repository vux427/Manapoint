# Manapoint
[English version](README-en.md)

> 作為一個擁有超能力的 Agentic 工程師，魔力就是你的超能力根源，你需要隨時掌控好他們。

![Manapoint](docs/images/screenshot.webp)

用一個懸浮面板查看 AI 訂閱用量。

Manapoint 是用 [tinyjs](https://tinyjs.app) 寫的桌面小工具（前後端都是 JavaScript），常駐顯示
opencode Go、Claude Code、Codex、Grok、Antigravity、Muse Code（Meta）、Cursor 的用量窗口（5 小時 / 每週 / 每月），
右鍵可重新整理、開設定、結束。

## 下載

到 [Releases](https://github.com/vux427/Manapoint/releases) 抓 `Manapoint-<版本>-win.zip`，
解壓到哪都行，雙擊裡面的 `Manapoint.exe` 就跑——不用安裝、不用管理員權限、桌面核心不需要 .NET 或 Node.js。透過 Pi 讀取 Grok 時需要 Node.js 和 Pi SDK。
同資料夾的 `launcher.exe` 是負責視窗的那一半，兩個檔案要放在一起。

Windows 11 已內建需要的 WebView2 執行階段；Windows 10 若還沒有，第一次執行會提示安裝。

想改東西才需要整包 clone，見下面的建置與測試。

### 被防毒軟體攔下來的話

若 Windows 顯示警告，請核對下載檔與 Releases 頁面同版本的 SHA-256。數值不符時請勿執行。

```powershell
Get-FileHash .\Manapoint-*-win.zip -Algorithm SHA256
```

服務查詢與登入續期的原始碼在 [providers](manapoint/src/providers/)。懷疑誤判時可向[微軟提交檔案](https://www.microsoft.com/en-us/wdsi/filesubmission)。

## 風格一覽

| 石墨 | 魔力 |
|---|---|
| <img src="docs/images/theme-graphite.png" width="252"> | <img src="docs/images/theme-vitals.png" width="252"> |

| 終端 | 紙白 |
|---|---|
| <img src="docs/images/theme-terminal.png" width="252"> | <img src="docs/images/theme-paper.png" width="252"> |

| 精簡 |
|---|
| <img src="docs/images/theme-compact.png" width="196"> |

### 橫向排列

精簡風格橫向時把各家壓成一列：

<img src="docs/images/theme-compact-h.png" width="440">

其他風格橫向時每家一欄，標題在上：

<img src="docs/images/theme-graphite-h.png" width="760">

<img src="docs/images/theme-vitals-h.png" width="760">

## 特色

- 使用本機各家 CLI 既有的登入，可選擇為 Go 提供 workspace 金鑰。Grok 支援 Pi 的 xAI 訂閱登入，不必安裝 OpenCode；見[取數來源與卸載前測試](docs/providers.md#不安裝-opencode-也能取數)
- 五種面板風格：石墨、魔力、終端、精簡、紙白
- 直向、橫向兩種排列，每種風格都有各自的橫向版面（精簡風格橫向時擠成一列）
- 訂閱顯示順序可在設定頁拖曳調整（有插入線指示）
- 拖曳時即時磁吸螢幕邊緣與四角，離開門檻就放手，不影響手感
- 依服務與設定選擇登入來源，合併相同帳號，分組顯示不同帳號的額度
- Antigravity Gemini：共用池與 Gemini 4 Argon 週額度合併在同一張卡分組顯示；精簡主題維持單列
- 暫時失敗或未登入時顯示原因，有快取則保留上次數字
- Muse Code：讀取 `muse login` 的本機登入，顯示 5 小時與每週額度；可在設定頁啟用。Meta 未回傳用量時顯示說明，登入失效時提示重新登入
- Cursor：讀取 Cursor CLI 或桌面程式的本機登入，顯示每月訂閱已用比例與帳期重置倒數；支援多帳號與 Auto/API 分池。既有使用者請在設定頁勾選 Cursor。介面依上游與合成回應驗證，尚未以真實訂閱帳號實測
- 用量提醒：任一額度超過 80%、95% 或用滿後重置時發系統通知（設定頁可關）
- 用量歷史：預設每 5 分鐘儲存各服務與帳號的額度，設定可調整為 1～1440 分鐘；只保留最近 7 天，可從面板或托盤右鍵選單查閱、篩選剩餘額度（桌面版或獨立 CLI 取數時記錄）
- Herdr 終端內嵌：在 [Herdr](https://herdr.dev) 桌面終端底部狀態列直接顯示各家 AI 訂閱額度與官方向量 Logo，點擊彈出完整面板（含用量歷史與提供者切換），支援獨立 CLI 取數，見 [Herdr Desktop 內嵌版](#herdr-desktop-內嵌版mod)
- 鍵盤 LCD：在 iCUE 有 LCD 的鍵盤（VANGUARD 96 等）上顯示用量，見 `manapoint/icue-widget/`（需 Manapoint 在本機執行，提供 loopback 唯讀端點）
- 右鍵選單可最小化到托盤；托盤圖示依最緊的額度變黃或紅，滑鼠停上去列出各家用量
- 自動更新：每天檢查 GitHub 上的新版本，有新版時右鍵選單會多出「更新到 x.y.z」，點了就下載、驗證並重啟
- 可設定開機自動啟動

## Herdr Desktop 內嵌版（Mod）

如果你使用 [Herdr](https://herdr.dev) 桌面終端，可以把 Manapoint 的 AI 訂閱額度直接內嵌在 Herdr 底部狀態列中：

- **底部狀態列品牌 Logo 即時指示**：顯示各家官方向量 Logo（Claude、OpenAI、Grok、OpenCode、Muse、Cursor、Gemini、Antigravity）與最緊用量百分比。
- **三段色彩預警**：綠色（<60% 充裕）、黃色（60%～84% 偏高）、紅色（≥85% 緊繃）。
- **滑鼠停留即時預覽（Tooltip）**：查看各家所有窗口（5H、WEEK、MONTH）與重置倒數時間。
- **點擊彈出多功能管理面板**：
  1. **📊 用量**：即時進度條、重置倒數、獨立帳號與多模型分組（如 Antigravity Argon）。
  2. **📜 歷史**：完整用量歷史紀錄，支援 24 小時 / 3 天 / 7 天範圍、Provider 標籤篩選與分頁。
  3. **⚙ 設定**只控制 Herdr 狀態列的顯示。取數服務請在 Manapoint 設定。
- 優先讀取桌面端點，空清單有效。端點無法使用時才執行套件內的 `manapoint-cli.exe`。

### 安裝方式

在 Windows PowerShell 中執行一鍵安裝指令（無論是否下載過原始碼皆可直接安裝）：

```powershell
irm https://raw.githubusercontent.com/vux427/Manapoint/master/herdr-mod/install.ps1 | iex
```

從原始碼安裝時，請先在儲存庫根目錄建置本機套件。已解壓縮的發布版可直接執行第二行。

```powershell
pwsh -File scripts/release.ps1
powershell -ExecutionPolicy Bypass -File .\herdr-mod\install.ps1
```

安裝腳本會自動將模組與佈局安裝至 `~/.config/herdr-app/`，並自動將 Herdr 視窗切換至 `manapoint` 佈局。

### 切換佈局（Layout）

隨時可以在 Herdr 視窗中：
- 按快捷鍵 `Ctrl+Shift+L` 在各佈局間輪替切換。
- 或按 `Ctrl+Shift+P` 開啟命令選擇區，輸入 `layout.switch` 並選擇 `manapoint`。

## 建置與測試

離線檢查使用 Node.js 22.16 以上和 PowerShell 7。建置另需 tinyjs 0.76.1，與 [Windows 發版流程](.github/workflows/release.yml) 一致。從儲存庫根目錄執行。

```powershell
pwsh -NoProfile -File scripts/check.ps1
pwsh -NoProfile -File scripts/release.ps1  # 本機建置及打包
```

使用 `tinyjs dev` 可在 `manapoint/` 內開發。測試資料與分項指令見 [AGENTS.md](AGENTS.md)。

診斷會使用真實登入、連線查詢並可能續期。輸出只列登入檔狀態、窗口數量與錯誤分類等摘要。分享前仍請檢查，移除個資，不要上傳登入檔。

```powershell
cd manapoint
& "$env:LOCALAPPDATA\tinyjs\bin\tjs.exe" run diagnose.js
```

### 發布

`scripts/release.ps1` 會跑測試、建置、簽章 `launcher.exe`（設好憑證時）、將桌面程式、Herdr 模組與 CLI 打包成
`dist/Manapoint-<版本>-win.zip`，並印出 SHA-256 給發布說明用；同時產生 `dist/manifest.json`（自動更新讀的檔案），要和 zip 一起上傳到 release。本機打包時會顯示簽章狀態。

```powershell
# 例：Azure Trusted Signing，{} 會換成要簽的檔案
$env:MANAPOINT_SIGN_CMD = 'signtool sign /v /fd SHA256 /tr http://timestamp.acs.microsoft.com /td SHA256 /dlib "C:\ats\Azure.CodeSigning.Dlib.dll" /dmdf "C:\ats\metadata.json" "{}"'
pwsh -File scripts\release.ps1
```

## 文件

- [Provider 取數對照表](docs/providers.md)：各家 endpoint、憑證位置、窗口定義
- [前後端合約](manapoint/CONTRACT.md)：型別、API、版面規則
