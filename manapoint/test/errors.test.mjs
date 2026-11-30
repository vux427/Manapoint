import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseJson } from "../src/lib/errors.js";

describe("parseJson user-facing errors", () => {
  it("empty or blank bodies stay transient, keep last numbers, and read calm", () => {
    for (const text of ["", "   ", "\n\t "]) {
      assert.throws(() => parseJson(text), (err) =>
        err.kind === "Transient" && err.keepsLastGood &&
        /顯示上次數字/.test(err.message) &&
        !/Unexpected|回應格式不符|空回應/.test(err.message));
    }
  });

  it("truncated bodies stay transient without leaking English into the card", () => {
    assert.throws(() => parseJson('{"a":'), (err) =>
      err.kind === "Transient" && err.keepsLastGood &&
      /顯示上次數字/.test(err.message) &&
      !/Unexpected end/.test(err.message) &&
      /Unexpected end/.test(err.detail ?? ""));
  });

  it("genuinely malformed bodies still fail hard", () => {
    assert.throws(() => parseJson("<html>not json</html>"), (err) =>
      err.kind === "Failed" && !err.keepsLastGood);
  });

  it("valid JSON still parses", () => {
    assert.deepEqual(parseJson('{"groups":[]}'), { groups: [] });
  });
});
