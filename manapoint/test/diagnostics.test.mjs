import { it } from "node:test";
import assert from "node:assert/strict";
import { fileSummary, providerSummary } from "../src/lib/diagnostics.js";
import { asCollectError, parseRefreshJson, statusError, parseJson } from "../src/lib/errors.js";

it("keeps arbitrary metadata, errors and HTTP bodies out of diagnostic summaries", async () => {
  const secret = "synthetic-secret";
  const summarize = (error) => providerSummary({ collect() { throw error; } });
  const http = statusError(503, secret);
  assert.equal(http.detail, null);
  assert.deepEqual(await summarize(http), { kind: "Failed", status: 503 });
  assert.deepEqual(await summarize({ kind: secret, message: secret, detail: secret, status: secret }), { kind: "Error" });
  assert.throws(() => parseJson(secret), (e) => !JSON.stringify(e).includes(secret) && !e.message.includes(secret));
  assert.equal(fileSummary(secret), "invalid-json");
  assert.equal(fileSummary(JSON.stringify({ [secret]: secret })), "json");
  const collect = () => ({ note: secret, windows: [{ account: secret, kind: secret }] });
  assert.deepEqual(await providerSummary({ collect }), { windows: 1, hasNote: true });
});

it("does not relay malformed refresh bodies or native errors to cards and archives", () => {
  const secret = "synthetic-secret";
  assert.throws(() => parseRefreshJson("test", secret), (e) => e.kind === "Transient" && !e.message.includes(secret));
  assert.ok(!asCollectError(new Error(secret)).message.includes(secret));
});
