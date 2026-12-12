# Antigravity: HTTP 200 with a missing body in the Windows desktop app

Both quota cards share an Antigravity summary request. If the token requires renewal, they also share the OAuth request that precedes it. Either response losing its body can leave both cards stuck on the last successful snapshot. `remainingFraction: 1` is a valid 0%-used reading; an empty body is not.

## What distinguished this from an API or account problem

- On the affected Windows installation, tinyjs v0.76.1 (txiki.js 26.11.0) in the desktop app returned HTTP 200 from the quota endpoint, with `Content-Encoding: gzip` and `Content-Length: 645`, but `Response.text()` returned zero characters. The same request sent through Windows system curl immediately afterward returned a parseable summary. The same GUI process updated both cards and the snapshot.
- In a separate desktop run, the default tinyjs request failed again (200, gzip, 646 advertised bytes, zero characters). On the same endpoint with the same POST and `Accept-Encoding: identity`, tinyjs returned valid JSON.
- A loopback HTTP/1.1 server with synthetic JSON worked with both native txiki fetch and the tinyjs bridge, including gzip with a fixed length, split body, and chunked framing. The live failure is therefore not evidence of a universally broken gzip decoder. We did not isolate an upstream protocol, TLS or decompressor bug. The observations also do not establish rate limiting, a bad login, or a Google outage as the cause.
- For OAuth, a separate packaged GUI verification build treated the local keyring entry as expired in memory without writing to it. Windows curl returned a valid OAuth result and then a valid quota summary in the same startup round; both cards received fresh readings. Verification recorded only the operation, transport, HTTP status, validity, and time.

## Current policy

See [the collector policy](providers.md#antigravity) and `manapoint/src/providers/antigravity_http.js`.
The original packaged desktop verification checked both cards, two manual refreshes outside the summary TTL and a later scheduled poll. A standalone CLI can also update the snapshot, so keep it stopped during desktop verification.

## Rechecking on Windows with an authorized test account

1. Build with `tinyjs build`, install the portable `Manapoint.exe` and `launcher.exe` together, and start the desktop app.
2. Confirm both Antigravity cards have data without a warning in the panel and its app-owned loopback feed (`GET /v1/cards`, `source: app`; transient warnings may be in `note` even when `error` is null).
3. After the 30-second summary-sharing window, use the panel context menu's refresh. Confirm both collection timestamps advance in `%APPDATA%\Manapoint\usage-snapshot.json` and both cards remain warning-free. Do not run the headless CLI during this check: it also writes the snapshot.
4. Run `node --test manapoint/test/antigravity.test.mjs` from the repository root for synthetic coverage of Windows transport selection, credentials scoped to stdin, one shared request per round, genuine 0%, empty responses, 429, and OAuth renewal.
