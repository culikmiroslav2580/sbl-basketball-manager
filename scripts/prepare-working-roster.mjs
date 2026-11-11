// Reproducible local staging. No network calls; never modifies the active catalog.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { reviewWorkingCSV } = load("../src/lib/players/working-import.ts");
const { parseCSV } = load("../src/lib/players/import.ts");
const { verifiedSeed } = load("../src/data/players/verified-seed.ts");
const playerCatalog = verifiedSeed.players;
try {
  const filename = process.argv[2];
  if (!filename || !filename.toLowerCase().endsWith(".csv") || process.argv.slice(3).some((arg) => arg !== "--write")) throw new Error("Použitie: node scripts/prepare-working-roster.mjs subor.csv [--write]");
  const bytes = readFileSync(filename), text = bytes.toString("utf8");
  const sourceFile = basename(filename);
  const roster = reviewWorkingCSV(text, playerCatalog, sourceFile);
  const sourceSha256 = createHash("sha256").update(bytes).digest("hex");
  console.log(JSON.stringify({ sourceFile, sourceSha256, ...roster.summary }, null, 2));
  if (process.argv.includes("--write")) {
    const directory = new URL("../src/data/players/imports/", import.meta.url);
    mkdirSync(directory, { recursive: true });
    const destination = new URL("working-roster.csv", directory);
    if (resolve(filename) !== fileURLToPath(destination)) copyFileSync(filename, destination);
    writeFileSync(new URL("working-roster.json", directory), JSON.stringify({ schemaVersion: 1, sourceFile, sourceSha256, rows: parseCSV(text) }, null, 2) + "\n");
    console.log("Pracovný podklad uložený. Aktívny katalóg, ceny ani kariéry neboli zmenené.");
  }
} catch (error) { console.error(error instanceof Error ? error.message : "Neplatný pracovný import."); process.exitCode = 1; }
