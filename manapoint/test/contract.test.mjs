import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { api } from "../src/main.js";
import { defaults } from "../src/lib/settings.js";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const contract = read("CONTRACT.md");
const pages = ["panel", "settings", "history"].map((page) => read("src/frontend/" + page + ".js")).join("\n");
const names = (text, regex) => [...new Set([...text.matchAll(regex)].map((m) => m[1]))].sort();
const [methods, events] = contract.split("## 2. ")[1].split("### 2.1")[0].split("**Events**");
const row = /^\| `(\w+)` \|/gm;

it("documents exported API methods and implements all literal page calls", () => {
  assert.deepEqual(names(methods, row), Object.keys(api).sort());
  for (const name of names(pages, /\b(?:invoke|call)\("(\w+)"/g)) assert.ok(Object.hasOwn(api, name), name);
});

it("matches published events, page subscriptions and settings keys", () => {
  const documented = names(events, row);
  assert.deepEqual(names(read("src/main.js"), /\.push\("(\w+)"/g), documented);
  assert.deepEqual(names(pages, /tiny\.api\.on\("(\w+)"/g), documented);
  const settings = contract.split("### 1.5 ")[1].split("## 2. ")[0];
  assert.deepEqual(names(settings, /^  (\w+):/gm), Object.keys(defaults()).sort());
});
