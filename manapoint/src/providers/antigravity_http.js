import { env, request, requestNoOrigin } from "../lib/io.js";

/** Shared transport for quota summaries and OAuth renewals. On Windows, the
 * tinyjs/txiki fetch used by the packaged app can return HTTP 200
 * with zero characters even when Content-Length advertises a gzipped body.
 * Start with system curl instead of issuing a fetch we might need to replay.
 * requestNoOrigin keeps the bearer and form off the command line (stdin only). */
export function requestAntigravity(url, options) {
  if (env("OS") !== "Windows_NT") return request(url, options);
  return requestNoOrigin(url, {
    ...options,
    headers: { ...options.headers, "Accept-Encoding": "identity" },
  });
}
