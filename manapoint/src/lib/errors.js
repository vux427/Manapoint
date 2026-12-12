// Why a collection failed, which decides whether the card keeps its last numbers:
// NotReady and Transient keep them and add a line of explanation, Failed clears them.

export const NOT_READY = "NotReady"; // not installed, not signed in, or expired — the
// message is shown verbatim, so it has to be an instruction the user can act on
export const TRANSIENT = "Transient"; // rate limited, timed out, dropped; next poll recovers
export const FAILED = "Failed"; // unexpected response shape or status code

export class CollectError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }

  /** A stale number beats a column of red while the provider is only temporarily out. */
  get keepsLastGood() {
    return this.kind === NOT_READY || this.kind === TRANSIENT;
  }
}

export const notReady = (message) => new CollectError(NOT_READY, message);
export const transient = (message) => new CollectError(TRANSIENT, message);
export const failed = (message) => new CollectError(FAILED, message);

/** Anything thrown that is not ours (a bug, a runtime error) reads as a hard failure. */
export function asCollectError(err) {
  // Duck-typed on purpose: the backend runtime can load this module twice under two
  // path spellings (../lib/errors.js vs ./errors.js), and then instanceof fails for
  // a perfectly good CollectError, silently downgrading NotReady to Failed.
  if (err && typeof err.kind === "string" && typeof err.message === "string") {
    if (!("keepsLastGood" in err)) {
      Object.defineProperty(err, "keepsLastGood", { get: () => err.kind === NOT_READY || err.kind === TRANSIENT });
    }
    return err;
  }
  return failed("讀取用量時發生未預期的錯誤");
}

/** Timeouts, connection problems and 429 are temporary; any other status is hard. */
export function statusError(status) {
  const err =
    status === 429
      ? transient("請求太頻繁，顯示上次數字，稍後自動重試")
      : failed(`連線失敗：${status}`);
  err.status = status;
  err.detail = null;
  return err;
}

/** A malformed response breaks one card, not the whole poll. Empty or truncated
 * bodies mean the network cut the response short: keep last numbers and retry. */
export function parseJson(text) {
  if (typeof text !== "string" || !text.trim()) {
    const err = transient("額度暫時讀不到，顯示上次數字，稍後自動重試");
    err.detail = "HTTP 200 with empty body";
    throw err;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    if (/unexpected end of json input/i.test(err?.message ?? "")) {
      const truncated = transient("額度讀取中斷，顯示上次數字，稍後自動重試");
      truncated.detail = "Unexpected end of JSON input";
      throw truncated;
    }
    throw failed("回應格式不符");
  }
}

/** OAuth responses may contain secrets even when the body is malformed. */
export function parseRefreshJson(provider, text) {
  try {
    return JSON.parse(text);
  } catch {
    throw transient(`${provider} 換發回應異常，稍後自動重試`);
  }
}
