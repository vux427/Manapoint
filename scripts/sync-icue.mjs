// iCUE requires static markup and classic scripts. Keep the widget standalone.
import { readFileSync, writeFileSync } from "node:fs";
import { all } from "../manapoint/src/providers/registry.js";
import { ICONS } from "../manapoint/src/frontend/icons.js";
import { label } from "../manapoint/src/frontend/format.js";

const check = process.argv.includes("--check");
function sync(file, render) {
  const path = new URL("../manapoint/icue-widget/" + file, import.meta.url);
  const raw = readFileSync(path, "utf8");
  const original = raw.replaceAll("\r\n", "\n");
  const updated = render(original);
  if (original === updated) return;
  if (check) throw new Error(file + " is stale. Run node scripts/sync-icue.mjs");
  writeFileSync(path, raw.includes("\r\n") ? updated.replaceAll("\n", "\r\n") : updated);
}

const switches = [];
const groups = [{ title: "tr('Settings')", properties: ["endpointUrl", "refreshSec"] }];
for (const { id, name, kinds } of all()) {
  const properties = kinds.map((kind) => {
    const key = "show_" + id.replaceAll("-", "_") + "_" + kind.toLowerCase();
    switches.push(`  <meta name="x-icue-property" content="${key}" data-label="'${label(kind)}'" data-type="switch" data-default="true" />`);
    return key;
  });
  groups.push({ title: `tr('${name}')`, properties });
}

function replace(text, pattern, value) {
  if (!pattern.test(text)) throw new Error("Missing generated section " + pattern);
  return text.replace(pattern, () => value);
}

sync("index.html", (html) => {
  const rows = groups.map(({ title, properties }) =>
    `      { "title": ${JSON.stringify(title)}, "properties": [${properties.map((k) => JSON.stringify(k)).join(", ")}] }`);
  const markup = [...switches, '  <script id="x-icue-groups" type="application/json">', "    [", rows.join(",\n"), "    ]", "  </script>"];
  return replace(html, /  <meta name="x-icue-property" content="show_[\s\S]*?<\/script>/, markup.join("\n"));
});
sync("translation.json", (text) => {
  const locales = JSON.parse(text);
  for (const { translation } of Object.values(locales)) {
    for (const { name } of all()) translation[name] ??= name;
  }
  return JSON.stringify(locales, null, 2) + "\n";
});
sync("scripts/main.js", (js) => {
  const entries = Object.entries(ICONS).map(([key, icon]) => `  ${key}: { d: "${icon.d}", rule: "${icon.rule}" },`);
  return replace(js, /var ICONS = \{[\s\S]*?\n\};/, ["var ICONS = {", ...entries, "};"].join("\n"));
});
