# Provider 取數對照表

可用卡片與支援的窗口以[服務註冊表](../manapoint/src/providers/registry.js)為準。Antigravity 的兩個主要額度池各一張卡。
優先使用本機既有的登入，不要求帳號密碼。也可為 Go 指定已有訂閱的 workspace 金鑰。
所有用量 endpoint 皆為非公開介面，可能隨對方改版而失效。

## 不安裝 OpenCode 也能取數

- **Grok / Pi**：在 Pi 執行 `/login`，選 xAI 訂閱（SuperGrok 或 X Premium），不是 `XAI_API_KEY`。Manapoint 可在沒有 Pi 視窗時以 Node.js 呼叫 Pi SDK；SDK 負責續期及鎖定寫回，Manapoint 不複製 token。自動模式保留 OpenCode 相容來源；只有同一個 xAI 帳號才會合併，不靠額度的百分比猜測。設 `MANAPOINT_GROK_SOURCE=pi` 可跳過 OpenCode，或設為 `opencode` 只使用舊路線。
- **Go / 直連**：Manapoint 讀取 `MANAPOINT_OPENCODE_GO_API_KEY`，未設才使用 `OPENCODE_API_KEY`（亦為 Pi 支援的變數）。這把 key 必須能讀到目標 workspace 的 Go 訂閱額度；Zen-only 或失效的 key 不行。設 `MANAPOINT_GO_SOURCE=direct` 可完全不讀 OpenCode 檔案。若唯一可用的路線是 OpenCode Console OAuth，先保留原始登入，避免卸載後失去監測。
- **Pi 路徑**：支援 Windows 的 Pi managed 安裝和標準使用者 npm 安裝。自訂位置可用 `PI_CODING_AGENT_DIR`（Pi 帳號目錄）、`MANAPOINT_PI_SDK_ENTRY`（Pi coding-agent SDK 的絕對入口檔路徑）和 `MANAPOINT_NODE_EXE`（Node.js 的絕對執行檔路徑）。修改環境變數後須重新啟動 Manapoint 或其宿主。
- **移除前實測**：在 repo 根目錄執行 `node scripts/check-without-opencode.mjs`（需已安裝 tinyjs，亦可用 `MANAPOINT_TJS_EXE` 指定 `tjs.exe`）。腳本用空白 profile 和不含 OpenCode 的搜尋路徑跑實際 collector，使用目前的 Pi 授權與 Go 環境金鑰，不看快取、不續期、不刪檔。兩張卡都有新窗口才回傳成功；仍須比對 workspace／帳號與原來相同再卸載。

## opencode Go

已驗證（2026-09-05）。

- 憑證（同一把 key 只算一條金鑰路線；可確認同 workspace 的 Console 登入合併）：
  - `opencode.db` 的 `credential` 表（新版 opencode 把登入都存在這裡，auth.json 不再更新）
    裡 `integration_id = 'opencode'` 或 `'opencode-go'` 的列：console 登入（裝置碼 OAuth，
    `value = { type:'oauth', access, refresh, expires, metadata:{ server, accountID, email, orgID, orgName } }`）
    或服務帳號／Go 金鑰（`type:'key'`／`'api'`）。優先於舊版 `auth.json`，避免 `auth.json` 殘留的過期 API Key 蓋過 console 狀態
  - `~/.local/share/opencode/auth.json` → `["opencode-go"].key`（`sk-` 開頭；舊版 `opencode auth login` → OpenCode Go）
  - 同檔 `["opencode"].key`（舊版 `opencode auth login` → OpenCode，也就是 Zen／console 的 API key）。
    伺服器端與 Go 共用同一張 key 表，所以同一個 `/usage` 端點也吃這把 key；
    該 workspace 沒有 Go 訂閱時回 **403**（`EntitlementError`），面板顯示「此帳號沒有 Go 訂閱」而非錯誤
  - `~/.config/opencode/opencode-go-accounts.json`（opencode-go-multi-auth 外掛：
    `{ version: 1, accounts: [{ apiKey, label, enabled }] }`，`enabled: false` 略過）
  - `MANAPOINT_OPENCODE_GO_API_KEY` 或 `OPENCODE_API_KEY`（不需要 OpenCode 安裝或資料目錄）
- console 帳號的用量不在 `/zen`（實測 2026-09-26）：
  1. `GET {server}/api/config`（`Authorization: Bearer <console access>`、`x-org-id: <orgID>`）
     回 `config.provider["opencode-go"]`：`api` = `https://opencode.ai/inference/go/openai/v1`、
     `options.headers` = `{ "x-opencode-org-id": … }`；`options.apiKey` 只是樣板
     `{env:OPENCODE_CONSOLE_TOKEN}`，也就是 console access token 本身
  2. `GET https://opencode.ai/inference/go/v1/usage`，帶同一個 token 與 `x-opencode-org-id`，
     回應形狀與 `/zen/go/v1/usage` 相同
- console token 約 30 天到期；到期前以 `POST {server}/auth/device/token`
  （`{grant_type:"refresh_token", refresh_token, client_id:"opencode-cli"}`）換發並寫回該列
- 請求：`GET https://opencode.ai/zen/go/v1/usage`
- 認證：`Authorization: Bearer <key>`
- 成本：純讀，不消耗配額

回傳：

```json
{ "usage": {
    "rolling": { "status": "ok", "percent": 0,  "resetsAt": "2026-09-05T13:38:32.096Z" },
    "weekly":  { "status": "ok", "percent": 15, "resetsAt": "2026-09-07T00:00:00.096Z" },
    "monthly": { "status": "ok", "percent": 24, "resetsAt": "2026-09-10T06:10:40.096Z" }
} }
```

窗口對應 Go 方案的三層金額上限：

| 欄位 | 窗口 | 上限 |
|---|---|---|
| `rolling` | 每 5 小時 | $12 |
| `weekly`  | 每週 | $30 |
| `monthly` | 每月 | $60 |

`percent` 是已用百分比，`resetsAt` 為 ISO8601 UTC。

備註：gateway 對 chat/completions 不回 `x-ratelimit-*` header，
CLI 本身也不輪詢配額，只在撞上限時處理 `account_rate_limit` 錯誤。
此 `/usage` 路徑未見於官方文件，是探測得出的。

## Claude Code

> 所有 Anthropic 請求改走系統 `curl.exe`（URL、header、body 經 stdin 設定檔傳入，不上命令列）：
> tinyjs 後端的 fetch 一定會帶 `Origin` header，Anthropic 視為瀏覽器 CORS 請求，
> 組織設定不允許時直接回 401「CORS requests are not allowed for this Organization」，
> 加 `anthropic-dangerous-direct-browser-access` 也無效。

已驗證（2026-09-05 取數；換發流程對照 MIT 授權的 riah-usage `lib/pull-claude.py`）。

- 憑證：`~/.claude/.credentials.json` → `claudeAiOauth`（`accessToken`、`refreshToken`、`expiresAt` 毫秒）
- 換發：`POST https://platform.claude.com/v1/oauth/token`
  （`grant_type=refresh_token`，client_id 為 Claude Code 公開值
  `9d1c250a-e61b-44d9-88ed-5944d1962f5e`；回 `access_token`／輪換的
  `refresh_token`／`expires_in` 秒）
- 請求：`GET https://api.anthropic.com/api/oauth/usage`，附
  `anthropic-beta: oauth-2025-04-20`
- 提供 5 小時 / 每週總用量，另從 `limits[]` 取 Fable 的獨立每週額度：
  沒有 5 小時上限的方案會省略 `five_hour` 或回傳 `null`，此時只隱藏 5H 窗口、保留每週（與 Fable）額度；`seven_day` 仍為必要欄位。
  `kind: "weekly_scoped"`、`group: "weekly"`，模型名稱為
  `scope.model.display_name`（`Fable` 或帶版本的 Fable 名稱），用量為 `percent`
  （已是 0–100，無須乘 100），重置時間為 `resets_at`。
  轉為 `Weekly` ＋ `quotaGroup: "Fable"`，在 Claude 卡片下另列一行；
  精簡主題使用第三欄，歷史紀錄、趨勢、提醒與 iCUE 保留此分組。
  每週顯示開關同時控制總用量與 Fable；未回傳 Fable 時不顯示空額度，
  畸形或重複的可選項目不影響總用量。
  格式來源（2026-11-16 查閱）：
  [Claude Code issue #93107](https://github.com/anthropics/claude-code/issues/93107)、
  [CodexBar scoped weekly mapper](https://github.com/steipete/CodexBar/blob/main/Sources/CodexBarCore/Providers/Claude/ClaudeScopedWeeklyLimitMapper.swift)。
- 本機 `expiresAt` 只當提示：到期前 5 分鐘主動換發並寫回同一個憑證檔
  （只動 `claudeAiOauth` 的三個 token 欄位，保留 scopes 等中繼資料）；
  用量 API 回 401/403 時再換發重試一次，仍失敗才顯示登入指示

## Codex

已驗證（2026-09-05）。

- 憑證：`~/.codex/auth.json` → `tokens.access_token`、`tokens.account_id`
- 換發：`POST https://auth.openai.com/oauth/token`（JSON body：
  `client_id` 為 Codex 公開值 `app_EMoamEEZ73f0CkXaXp7hrann`、
  `grant_type=refresh_token`、`refresh_token`；沿用 Codex 自己的
  `CODEX_REFRESH_TOKEN_URL_OVERRIDE`／`CODEX_APP_SERVER_LOGIN_CLIENT_ID`
  覆寫；回 `access_token`／輪換的 `refresh_token`／`id_token`）
  並寫回同一個憑證檔（只動 `tokens` 與 `last_refresh`）
- 到期前 5 分鐘（JWT `exp`）或閒置超過 8 天（`last_refresh`）主動換發，
  與 CLI 本體一致；用量 API 回 401/403 時再換發重試一次
- 請求：`GET https://chatgpt.com/backend-api/wham/usage`
- 認證：`Authorization: Bearer <access_token>` 加 `chatgpt-account-id: <account_id>`

回傳（節錄，已略去帳號個資）：

```json
{ "rate_limit": {
    "primary_window":   { "used_percent": 0,  "limit_window_seconds": 18000,  "reset_at": 1788617477 },
    "secondary_window": { "used_percent": 98, "limit_window_seconds": 604800, "reset_at": 1788756101 }
} }
```

窗口類型**依 `limit_window_seconds` 判斷，不依欄位順序**：
18000 秒為 5 小時、604800 秒為 7 天。`reset_at` 是 Unix 秒。
部分方案沒有 5 小時窗口（premium）或沒有 `secondary_window`。讀不到的窗口直接略過。

注意：回應含 email、user_id、account_id 等個資，解析時只取用量欄位，其餘不保留。

## Grok

已驗證（2026-09-05，credits 形狀 2026-09-06）。

- 憑證：Pi 的 xAI 訂閱 OAuth（由本機 Pi SDK 解析與續期），或 OpenCode 的 `xai` 登入（SQLite 優先，其次舊 `auth.json`）。**不需要安裝 Grok CLI，也不必安裝 OpenCode 才能用 Pi 路線。**
- 請求：`GET https://cli-chat-proxy.grok.com/v1/billing?format=credits`
- 認證：`Authorization: Bearer <access>`
  加 `x-xai-token-auth: xai-grok-cli` 與 `accept: application/json`
 （Grok CLI 本身也是這組 header）

回傳的 `config` 有三種訊號，每週池優先順序為
`creditUsagePercent` → `productUsage[].usagePercent` 取最大：

- credits 形狀：`creditUsagePercent` 為每週點數池已用百分比，
  重置時間先看 `currentPeriod.end`，沒有才退回 `billingPeriodEnd`。
  實測確認：opencode 授權在某些帳號上月結額度為 0，
  但這個每週百分比有數字——這就是之前顯示「沒有額度」的原因：
  舊版只問了月結形狀。
- SuperGrok（統一帳單）形狀：`isUnifiedBillingUser: true` 且
  `currentPeriod.type` 為 `USAGE_PERIOD_TYPE_WEEKLY` 的帳號，
  有時省略頂層 `creditUsagePercent`，改以
  `productUsage: [{"product": "GrokBuild", "usagePercent": n}]`
  逐產品回報（沒有數字的產品如 `{"product": "GrokChat"}` 直接略過）。
- 原形狀：`monthlyLimit.val`／`used.val`（皆包在 `{ "val": n }` 裡）。
  只有 `monthlyLimit > 0` 才算得出比例，此時多顯示一欄 MONTH。

三種訊號都沒有時顯示說明文字而非畫一條 0%，但有一個例外：
xAI 會省略零值的百分比欄位，因此統一帳單加每週週期、
且所有金額（`monthlyLimit`／`used`／`onDemandCap`／`onDemandUsed`／
`prepaidBalance`）全為零時，視為全新未用池，顯示 Weekly 0% 並附
「本週期尚無用量」（實測 2026-09-10 的 SuperGrok 新週期即如此）。
任一金額非零卻無百分比時仍只顯示
「SuperGrok 統一帳單，帳務端未回傳用量百分比（下次重置 YYYY-MM-DD）」，
絕不合成 0%——帳務端沒給數字不代表訂閱不存在，
Opencode 聊天走的是同一個 token 的 chat 通道，不受此影響。

注意：`/v1/user` 回應含 email、姓名、userId 等個資，本專案不呼叫該端點。

## Muse Code（Meta）

介面與回應形狀對照 [CodexBar 的 Muse provider](https://github.com/steipete/CodexBar/blob/main/Sources/CodexBarCore/Resources/Plugins/muse.ts)（2026-10-14）；尚未以真實訂閱帳號實機驗證。
Windows 憑證位置對照 [Meta 官方 SDK issue #38](https://github.com/meta-models/muse-code-sdk/issues/38)：Muse Code 1.4.1 起恢復使用檔案儲存登入。

- 憑證：`~/.config/muse/auth.json` → `providers.meta.access_token`，必須是非空的 `dca:` 裝置登入 token（`muse login` 產生）
- 路徑：`MUSE_AUTH_PATH` 優先，其次 `$XDG_CONFIG_HOME/muse/auth.json`，預設上述位置（Windows 的 `~` 為 `%USERPROFILE%`）
- `api_key`、`META_API_KEY` 與 `LLM_`／`LLM|` 推論 key 無法查詢此訂閱用量，不代替裝置登入 token
- 請求：`POST https://api.meta.ai/muse-code/key`，JSON body 為 `{}`
- 認證：`Authorization: Bearer <dca token>`、`x-api-version: 1.0.0`、`User-Agent: Manapoint`
- 只呼叫登入／額度介面，不發模型推論請求；回應中的推論 key、email、方案名稱與付款資訊全部丟棄，不存入快取、歷史或診斷錯誤
- token 不換發、不寫回。每次輪詢重讀 CLI 登入檔；401/403 提示執行 `muse login`，保留上次成功的數字。沒有已知的裝置 token 換發介面

回應形狀（合成示例，已省略憑證與帳號欄位）：

```json
{
  "is_subs_active": true,
  "require_payment": false,
  "subs_usage": {
    "window": { "window_duration_mins": 300, "used_percent": 12.5, "resets_at": 1791946800 },
    "weekly": { "used_percent": 63, "resets_at": 1792454400 }
  }
}
```

`window` 為 5 小時池、`weekly` 為每週池；`used_percent` 是已用百分比，`resets_at` 為 Unix 秒。
百分比限制於 0–100；重置時間缺少或無效時保留百分比、不顯示倒數。
短期窗口長度必須是 300 分鐘，以免其他長度被現有面板誤標為 5H。

- `require_payment: true`：提示至 dev.meta.ai 完成付款設定
- `is_subs_active: false`：顯示沒有有效訂閱，不畫 0% bar
- 已訂閱但 `subs_usage` 缺少或為 null：顯示「此登入回應未提供用量」。2026-10-16 在真實訂閱帳號實測：回應只有訂閱狀態、方案名稱與 `api_key`，沒有 `subs_usage`；muse 1.4.7 執行檔內的欄位清單與解析結構（`SubscriptionUsageSnapshot`: window／weekly／tier）和我們一致，所以這是伺服器端沒給，不是解析錯。`dev.meta.ai` portal 端點（`/api/auth/me`、`/api/portal/teams`）對裝置 token 回 401，只認瀏覽器 cookie，本專案不走這條路。Meta 在短期窗口閒置時可能省略整份用量，即使每週已有消耗，也不能據此推算為 0%
- `subs_usage` 存在但窗口或百分比格式不符：回應格式錯誤，不合成數字

本版本讀取 Windows／Linux 的 CLI 檔案登入，不讀 macOS Keychain，也不讀瀏覽器 cookie 或自動挑選 dev.meta.ai 的 team。
尚未自訂啟用清單時預設顯示；既有使用者已設定清單時，請到設定頁勾選 Muse Code。

## Cursor

2026-11-10 對照上游實作與合成回應驗證，尚未以真實 Cursor 訂閱帳號實機驗證。

- [opencode-cursor 的 auth.ts](https://github.com/Nomadcxx/opencode-cursor/blob/main/src/auth.ts) 提供 CLI 登入檔的搜尋位置；其 [usage.ts](https://github.com/Nomadcxx/opencode-cursor/blob/main/src/usage.ts) 解析的是每次生成的 token／成本，並非訂閱總額度，不能直接換算訂閱百分比
- 訂閱介面與 session 組法另參考 [CodexBar 的 Cursor provider](https://github.com/steipete/CodexBar/tree/main/Sources/CodexBarCore/Providers/Cursor)：`CursorAppAuth.swift`、`CursorStatusProbe.swift` 與 `CursorStatusProbe+UsageSummary.swift`。本專案獨立實作，未複製其程式碼
- CLI 憑證：`$XDG_CONFIG_HOME/cursor/`、`~/.config/cursor/`、`~/.cursor/` 中的 `cli-config.json`／`auth.json` → `accessToken`。支援 opencode-cursor 的 `CURSOR_ACP_HOME_DIR`，用於替換 CLI 搜尋的 `~`
- 桌面憑證：Windows `%APPDATA%/Cursor/User/globalStorage/state.vscdb`，Linux `$XDG_CONFIG_HOME/Cursor/User/globalStorage/state.vscdb`（預設 `~/.config`）；以唯讀 SQLite 連線讀取 `ItemTable` 的 `cursorAuth/accessToken`
- 桌面程式若將 token 以 `cursor-safe-storage:` 加密儲存，本版本不解密、不讀瀏覽器 cookie；請改用 `cursor-agent login` 的檔案登入。未提供 macOS Keychain 整合
- `CURSOR_API_KEY`、OpenCode `cursor-agent`／`cursor-auth` 等佔位 key 不當成訂閱登入
- 請求：`GET https://cursor.com/api/usage-summary`
- 認證：由本機 access JWT 的 `sub` 取最後一段使用者 id，組成 `Cookie: WorkosCursorSessionToken=<id>%3A%3A<accessToken>`；JWT claims 僅協助分辨帳號，認證由伺服器判定
- 每次輪詢重讀登入，不換發、不寫回。401/403 時重讀該來源一次，若 Cursor 已輪替 token 則重試；否則提示重新登入並保留上次數字。429 同樣保留數字；未知格式不畫 0%

回應形狀（合成示例，已省略帳號資訊）：

```json
{
  "billingCycleEnd": "2026-12-01T00:00:00Z",
  "individualUsage": {
    "plan": {
      "enabled": true,
      "used": 250,
      "limit": 2000,
      "totalPercentUsed": 12.5,
      "autoPercentUsed": 4,
      "apiPercentUsed": 21
    }
  }
}
```

- 月用量優先取 `individualUsage.plan.totalPercentUsed`；百分比已是 0–100 單位，`0.36` 是 0.36%，不再乘 100
- 無總百分比時用 `plan.used / plan.limit * 100`，兩者皆以美分計價；`breakdown.total` 是已用額度，不是額度上限
- 只有 `autoPercentUsed`／`apiPercentUsed` 時各自以 `quotaGroup: Auto / API` 顯示，不能平均或加總為訂閱總百分比
- 個人方案未提供數字時依序支援 `individualUsage.overall` 的個人上限及 `teamUsage.pooled` 的共用池；團隊池明確標成「團隊共用」，不冒充個人額度
- 無有限上限／停用池只顯示說明；正上限卻缺少 `used`、數值變成字串或未知回應視為格式錯誤
- `billingCycleEnd` 為可選重置時間；缺少時仍顯示有效百分比。只顯示此介面回報的每月訂閱池，不以單次推論 token、隨用隨付金額或方案售價反推額度。舊式按次數計算的方案與其他介面的週額度尚未整合

快取、歷史與本機 API 僅保留用量欄位；access token、email、方案及帳單原始回應不保留，錯誤回應本文也不輸出。
主面板、iCUE、Herdr 均可顯示 Cursor；尚未設定啟用清單時預設顯示，既有清單請到設定頁勾選 Cursor。

## Antigravity

初次實機驗證（2026-09-09）；2026-10-16 補強新版回應相容處理。
Antigravity CLI 的執行檔是 `agy`。新版相容性依上游解析器與合成 fixture 驗證，
尚未以使用者帳號的原始回應驗證。

- 憑證：**不是檔案**，是 OS keyring。`agy` 透過 go-keyring 存在 service `gemini`、
  account `antigravity-unified`（新版統一登入）或 `antigravity`（舊版）底下；
  Windows 上對應憑證管理員的一般認證 `gemini:antigravity-unified`（優先）與
  `gemini:antigravity`，blob 是 UTF-8 JSON（新版另含 `unified`、`id_token_email` 等欄位）：

  ```json
  { "token": { "access_token": "ya29…", "token_type": "Bearer",
               "refresh_token": "1//…", "expiry": "2026-09-09T00:37:23.75+08:00" },
    "auth_method": "consumer" }
  ```

- 換發：`POST https://oauth2.googleapis.com/token`（form：`client_id`／
  `client_secret`／`refresh_token`／`grant_type=refresh_token`）。兩組 client 都是
  Antigravity 夾在 `agy` 執行檔裡的公開 installed-app OAuth client，不是使用者的祕密：
  新版統一登入（`unified: true`）用
  `884354919052-36trc1jjb3tguiac32ov6cod268c5blh.apps.googleusercontent.com`，
  舊版（`gemini:antigravity`、opencode、外掛）用
  `1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com`。
  keyring 來源若收到 HTTP 400/401 `unauthorized_client`，會改用另一組公開 client
  再試一次。Google 的流程要求連 secret 一起送——installed-app client 的 secret
  本質上無法保密。
- **換發到的 token 不寫回 keyring。** 那裡是 `agy` 自己的登入狀態，Google 的
  refresh token 又會輪換，寫進去可能把 CLI 踢出它自己的 session。新 token 只留在
  Manapoint 的行程記憶體裡（常駐程式，一次換發夠用很多輪；重啟就再換一次），
  這同時守住下面「不寫出 token」那條。
- 到期前 5 分鐘主動換發；用量 API 回 401/403 時再換發重試一次。
- `POST /v1internal:retrieveUserQuotaSummary` 使用 Bearer token 與客戶端 User-Agent；憑證的 `auth_method` 為 `consumer` 時一併帶上 `X-Aicode-Account-Track: consumer`（避免新版統一登入回傳沒有窗口的 `All Models` 清單）。依序嘗試 daily 主機搭配 CLI、daily 搭配 hub、一般主機搭配 CLI。版本與主機以 [ATTEMPTS](../manapoint/src/providers/antigravity.js) 為準。
- 同帳號兩張卡共用進行中的請求與 30 秒快取。先解析再快取。遇不相容格式或缺少額度池時嘗試下一組，保留可用的部分結果。備援結果缺 Argon 時可再向 daily 搭配 CLI 補讀，失敗仍保留基礎數字。
- 空白的成功回應與 429 會停止換主機，不因此換發 token。沒有新讀數時保留上次數字。`remainingFraction: 1` 是有效的 0% 已用。
- Windows 的額度與 OAuth 請求優先使用系統 curl 和 `Accept-Encoding: identity`。詳見[傳輸驗證紀錄](antigravity-transport.md)。

回傳：

```json
{ "groups": [
    { "displayName": "Gemini Models",
      "description": "Models within this group: Gemini Flash, Gemini Pro",
      "buckets": [
        { "bucketId": "gemini-weekly", "window": "weekly",
          "resetTime": "2026-09-15T16:02:03Z", "remainingFraction": 1 },
        { "bucketId": "gemini-5h", "window": "5h",
          "resetTime": "2026-09-08T21:02:03Z", "remainingFraction": 1 }
      ] },
    { "displayName": "Claude and GPT models",
      "description": "Models within this group: Claude Opus, Claude Sonnet, GPT-OSS",
      "buckets": [
        { "bucketId": "3p-weekly",  "window": "weekly", "remainingFraction": 0.93986666 },
        { "bucketId": "3p-5h",      "window": "5h",     "remainingFraction": 0.8302704  }
      ] } ] }
```

原本四個 bucket 分兩池，**同池共用一組 5 小時與每週上限**：

| bucketId | 池 | 窗口 | Manapoint 的卡 |
|---|---|---|---|
| `gemini-5h`     | Gemini Models        | 5 小時 | Antigravity Gemini |
| `gemini-weekly` | Gemini Models        | 每週   | Antigravity Gemini |
| `3p-5h`         | Claude and GPT models| 5 小時 | Antigravity Claude/GPT |
| `3p-weekly`     | Claude and GPT models| 每週   | Antigravity Claude/GPT |

兩池的上限與重置時刻各自獨立（實測連 reset 秒數都不同），一張卡只有 5H 與 WEEK
兩格放不下四個數字，所以拆成兩張卡。解析不看順序：舊版 `bucketId` 仍可用，
新版 ID 改名時以 `groups[].displayName`／`name` 辨識模型池，以 `window` 辨識窗口。
未提供 `window` 時才參考 bucket ID／`displayName`／`name`；支援 `5h`、
`five hour`、`5-hour`、`session`、`weekly`、`7d` 等明確窗口名稱。
明確回傳未知窗口時會報格式錯誤，不猜成 5 小時。

回應可位於根節點、`response` 或 `summary`；分組未提供可辨識模型池時，亦支援
根節點的 `buckets`。剩餘比例可位於 `remainingFraction`、
`remaining.remainingFraction` 或 protobuf oneof 的
`remaining: { case: "remainingFraction", value: 0.5 }`。
`remainingAmount` 不會當成比例；缺少比例仍是格式錯誤，不能假造 0%。
`disabled: true` 的窗口不畫 bar，只提供每週窗口的方案不會補造 5H。

`remainingFraction` 是「剩下」的比例，面板已用量是 `1 - remainingFraction`。
另一模型池已有可辨識額度、但此池未提供時才顯示「此帳號沒有這組模型的額度」。
空的 `groups` 或完全無法辨識的回應會視為暫時無法取得，保留上次數字；
不再直接斷言帳號沒有額度。相同模型池同時提供重複窗口時會報錯，避免選錯餘額。

2026-10-16 使用者提供的 agy `/usage` 畫面另有 **Gemini 4 Argon** 獨立週額度；
它與原本 Gemini 共用池放在同一張卡，以 `quotaGroup: "Argon"` 區分，不覆蓋
原本 Gemini 的週額度。一般主題以「共用／Argon」兩列顯示，共用池 5H／WEEK 並排，
Argon 的單一週額度則以整列寬度顯示；
精簡主題將 Argon 放進原本空白的第三格，維持單列。每個池的提醒、趨勢與歷史紀錄
各自獨立，設定中的每週窗口開關會同時控制兩個池的週額度。

---

Claude / Codex / Grok 三家的 endpoint 出處為 MIT 授權的
[RiahStudio/riah-usage](https://github.com/RiahStudio/riah-usage)
（`collect-usage.js`、`lib/pull-claude.py`、`lib/parse-grok-billing.js`）。
Antigravity 的 endpoint 與 OAuth client 出處為 MIT 授權的
[lamchun1110/UsageDeck](https://github.com/lamchun1110/UsageDeck)
（`src-tauri/src/providers/antigravity`），憑證位置與回應形狀本專案另行實機驗證。
新版 envelope、別名與 `remaining` oneof 的相容性參考
[steipete/CodexBar 的解析器](https://github.com/steipete/CodexBar/blob/main/Sources/CodexBarCore/Providers/Antigravity/AntigravityQuotaSummaryParser.swift)
及其 [quota summary 測試](https://github.com/steipete/CodexBar/blob/main/Tests/CodexBarTests/AntigravityQuotaSummaryTests.swift)。
本專案為獨立實作，未複製其程式碼。

---

## 取數途徑與多帳號

[多來源合併](../manapoint/src/lib/accounts.js)依服務與設定選擇登入途徑。各途徑並行取數，優先顯示有效數字，其次為無額度等說明。全部失敗時使用優先途徑的錯誤。

雙方都有識別碼時以識別碼判別。缺少識別碼時，部分服務會比對額度池、週期、用量與重置分鐘。**Grok 和 Go 停用數值比對**，避免不同帳號或 workspace 同時歸零而誤合併。帳號標籤和 `quotaGroup` 分開處理。

| 服務 | 登入來源 |
|---|---|
| opencode Go | opencode.db Console 登入／服務金鑰、auth.json、外掛與直連金鑰。`direct` 僅使用環境金鑰 |
| Claude Code | `~/.claude/.credentials.json`；opencode 的 `anthropic` 登入（opencode.db 或 auth.json） |
| Codex | `~/.codex/auth.json`；opencode 的 `openai` 登入（帳號 id 取自登入或 JWT） |
| Grok | OpenCode 的 `xai`（SQLite 優先）與 Pi SDK。可指定單一來源 |
| Muse Code | Muse CLI auth.json 的 `providers.meta.access_token`（Windows／Linux 檔案登入） |
| Cursor | Cursor CLI 的 `accessToken`；Cursor 桌面程式的唯讀 state.vscdb 登入 |
| Antigravity | agy keyring；opencode 的 `google` 登入；opencode-antigravity-multi-auth 外掛 |

支援寫回的 OpenCode OAuth 登入換發後寫回原處（opencode.db 以交易合併該列 `value`；auth.json 只動該節點），
因為這些廠商會輪換 refresh token，不寫回會把 opencode 登出。

同一家找到兩個以上帳號時，卡片內每個帳號一組 bar，組前有小標（帳號標籤）；
精簡風格則每個帳號一列。只有一個帳號時畫面與單帳號版完全相同。

多帳號外掛來源為 `~/.config/opencode/opencode-go-accounts.json` 與 `%APPDATA%/opencode/antigravity-accounts.json`。Antigravity 外掛換發的 token 只保存在記憶體。

---

## 憑證政策

Manapoint 使用本機既有登入或使用者提供的 Go 金鑰。Pi 的續期與寫回由 Pi SDK 管理。

- **token 過期會自動換發。** 用各家公開的 OAuth 換發流程，只動同機同使用者、
  該 CLI 自己管理的同一個憑證檔，並處理 refresh token 輪換與並發寫入。
  Claude Code、Codex、OpenCode xAI 與 Console 登入各自處理續期，
  換發失敗時保留上次數字並顯示指示。
  Antigravity 的憑證在 OS keyring 而非檔案，換發到的 token
  只留在記憶體，不寫回 keyring（理由見上）。
  Muse Code 沒有已知的裝置 token 換發介面，登入失效時提示使用者執行 `muse login`。
  Cursor 的登入由原程式管理，Manapoint 僅重讀、不換發或寫回，失效時提示重新登入。
- Go 直連可選用已有的 workspace 金鑰。無須提供帳號密碼。
- 快取與歷史不保存 token。帳號標籤可能包含 email，分享前請檢查。

因此每個人在自己的機器上只會看到自己的用量，不需要 Manapoint 端的帳號系統。
