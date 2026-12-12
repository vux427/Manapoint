// Assemble independent mod directories. Only release output contains a collector.
import { copyFileSync, cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { all } from "../manapoint/src/providers/registry.js";

const src = resolve(import.meta.dirname, "../herdr-mod");

export function buildHerdr(destination, cli) {
  const mods = join(destination, "mods");
  mkdirSync(mods, { recursive: true });
  for (const file of ["README.md", "install.ps1", "layouts"]) {
    cpSync(join(src, file), join(destination, file), { recursive: true });
  }
  for (const mod of ["manapoint-status", "manapoint-popup"]) {
    const folder = join(mods, mod);
    mkdirSync(folder);
    const files = ["main.js", "mod.json"];
    if (mod === "manapoint-status") files.push("icon.svg");
    for (const file of files) copyFileSync(join(src, "mods", mod, file), join(folder, file));
    cpSync(join(src, "shared"), folder, { recursive: true });
    const providers = all().map(({ id, name, badge, herdr }) => ({
      id, name, ...herdr, icon: "mods/" + mod + "/icons/" + herdr.icon + ".svg",
      bg: badge.background, fg: badge.foreground,
    }));
    writeFileSync(join(folder, "providers.js"), "export const ALL_PROVIDERS = " + JSON.stringify(providers, null, 2) + ";\n");
  }
  const bin = join(mods, "manapoint-status", "bin");
  mkdirSync(bin);
  copyFileSync(cli, join(bin, "manapoint-cli.exe"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildHerdr(process.argv[2], process.argv[3]);
}
