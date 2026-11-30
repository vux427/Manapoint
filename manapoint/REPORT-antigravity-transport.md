# Antigravity: HTTP 200 with a missing body in the Windows desktop app

Both quota cards share an Antigravity summary request. If the token requires renewal, they also share the OAuth request that precedes it. Either response losing its body can leave both cards stuck on the last successful snapshot. `remainingFraction: 1` is a valid 0%-used reading; an empty body is not.

## What distinguished this from an API or account problem

- On the affected Windows installation, tinyjs v0.76.1 (txiki.js 26.11.0) in the desktop app returned HTTP 200 from the quota endpoint, with `Content-Encoding: gzip` and `Content-Length: 645`, but `Response.text()` returned zero characters. The same request sent through Windows system curl immediately afterward returned a parseable summary. The same GUI process updated both cards and the snapshot.
- In a separate desktop run, the default tinyjs request failed again (200, gzip, 646 advertised bytes, zero characters). On the same endpoint with the same POST and `Accept-Encoding: identity`, tinyjs returned valid JSON.
- A loopback HTTP/1.1 server with synthetic JSON worked with both native txiki fetch and the tinyjs bridge, including gzip with a fixed length, split body, and chunked framing. The live failure is therefore not evidence of a universally broken gzip decoder. We did not isolate an upstream protocol, TLS or decompressor bug. The observations also do not establish rate limiting, a bad login, or a Google outage as the cause.
- For OAuth, a separate packaged GUI verification build treated the local keyring entry as expired in memory without writing to it. Windows curl returned a valid OAuth result and then a valid quota summary in the same startup round; both cards received fresh readings. Verification recorded only the operation, transport, HTTP status, validity, and time.

## App fix

On Windows, both Antigravity requests start on the same system curl transport with `Accept-Encoding: identity` rather than waiting for native fetch to fail. The executable is resolved under `System32`; it ignores user curl config, uses normal TLS validation, and receives request credentials only through stdin. Other providers do not switch transports.

Remove the old burst of same-host retries, project guessing, and token renewal triggered solely by an empty quota response. An empty success is transient and preserves the last numbers; HTTP 429 ends the round rather than moving to another host. The existing host/agent fallbacks still cover incompatible summary shapes, and an explicit quota 401/403 can request one OAuth renewal. An OAuth error does not reveal response content or parser text, and a new login is only requested for an invalid grant or a missing login.

## Verification on the affected Windows desktop

The clean local build replaced both installed binaries and the desktop process was restarted. The app-owned feed and snapshot agreed: both cards received fresh readings at 17:59:29 UTC, then advanced to 18:00:26 and 18:00:59 UTC on two separate invocations of the panel's Refresh item (each outside the summary cache TTL). Neither card had an error or a stale note. The actual panel showed Gemini at 10% / 3% and Claude/GPT at 0% / 0% after the second refresh. The scheduled desktop poll also advanced both readings at 18:04:31 UTC, still without a warning. No headless CLI ran during these checks.

## Rechecking on Windows

1. Build with `tinyjs build`, install the portable `Manapoint.exe` and `launcher.exe` together, and start the desktop app.
2. Confirm both Antigravity cards have data without a warning in the panel and its app-owned loopback feed (`GET /v1/cards`, `source: app`; transient warnings may be in `note` even when `error` is null).
3. After the 30-second summary-sharing window, use the panel context menu's refresh. Confirm both collection timestamps advance in `%APPDATA%\Manapoint\usage-snapshot.json` and both cards remain warning-free. Do not run the headless CLI during this check: it also writes the snapshot.
4. Run `node --test test/*.mjs` from `manapoint` for synthetic coverage of Windows transport selection, credentials scoped to stdin, one shared request per round, genuine 0%, empty responses, 429, and OAuth renewal.
