// Manapoint diagnostics: why is a card red? Run from this directory:
//
//   %LOCALAPPDATA%\tinyjs\bin\tjs.exe run diagnose.js
//
// Live check. Collectors can refresh credentials. Review before sharing.

import { fileSummary, providerSummary } from "./src/lib/diagnostics.js";
import { readText, exists } from "./src/lib/io.js";
import * as opencodeDb from "./src/lib/opencode_db.js";
import { claudeCredentials, codexAuth, cursorAuthPaths, cursorStateDb, museAuth, opencodeAuth } from "./src/lib/paths.js";
import { readGeneric } from "./src/lib/keyring.js";
import { KEYRING_TARGETS } from "./src/providers/antigravity_token.js";
import * as registry from "./src/providers/registry.js";

async function inspect(path) {
  return (await exists(path)) ? fileSummary(await readText(path)) : "missing";
}

const files = {
  opencode: await inspect(opencodeAuth()),
  claude: await inspect(claudeCredentials()),
  codex: await inspect(codexAuth()),
  muse: await inspect(museAuth()),
  cursorCli: await Promise.all(cursorAuthPaths().map(inspect)),
  cursorDesktop: await exists(cursorStateDb()),
  opencodeDb: await exists(opencodeDb.dbPath()),
};
try {
  let blob = null;
  for (const target of KEYRING_TARGETS) {
    blob = await readGeneric(target);
    if (blob) break;
  }
  files.antigravity = blob ? fileSummary(new TextDecoder().decode(blob)) : "missing";
} catch {
  files.antigravity = "unavailable";
}

const providers = {};
for (const p of registry.all()) providers[p.id] = await providerSummary(p);
console.log(JSON.stringify({ files, providers }, null, 2));
