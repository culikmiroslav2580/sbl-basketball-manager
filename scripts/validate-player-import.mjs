// Offline validator only: never fetches, scrapes or overwrites data.
import { createRequire } from "node:module";
import { basename } from "node:path";
import { readFileSync } from "node:fs";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { inspectPlayerImport } = load("../src/lib/players/working-import.ts");
const { verifiedSeed } = load("../src/data/players/verified-seed.ts");
const playerCatalog = verifiedSeed.players;
try {
  const filename = process.argv[2];
  if (!filename || !/\.(json|csv)$/i.test(filename)) throw new Error("Použitie: node scripts/validate-player-import.mjs cesta.json alebo cesta.csv");
  const result = inspectPlayerImport(readFileSync(filename, "utf8"), filename.toLowerCase().endsWith(".csv") ? "csv" : "json", playerCatalog, basename(filename));
  if (result.kind === "working-roster") {
    console.log(`Pracovný CSV: ${result.roster.summary.total} záznamov, ${result.roster.summary.linked} prepojení na existujúce profily. Štatistiky nedodané.`);
    console.log("Záznamy vyžadujú overenie. Žiadny hráč, kapitánsky násobič ani národnosť neboli automaticky aktivované.");
  } else console.log(`Overenie schémy úspešné: ${result.catalog.players.length} hráčov, katalóg ${result.catalog.catalogVersion}.`);
  console.log("Schéma nepotvrdzuje pravdivosť ani práva na údaje. Pred zaradením je potrebná manuálna kontrola zdrojov.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Neplatný import.");
  process.exitCode = 1;
}
