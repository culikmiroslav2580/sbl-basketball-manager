import { findClub } from "../../data/clubs";
import { RATING_AS_OF } from "./ratings";
import { POSITIONS, STAT_KEYS, type RawPlayer, type SourceReference } from "./types";

type Obj = Record<string, unknown>;
function fail(message: string): never { throw new Error(`Import hráčov: ${message}`); }
function object(value: unknown, label: string): Obj {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${label} musí byť objekt.`);
  return value as Obj;
}
function text(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) fail(`${label} musí byť neprázdny text.`);
  return value.trim();
}
export function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
function date(value: unknown, label: string) { if (!validDate(value)) fail(`${label}: neplatný dátum ISO.`); return value; }
function nullableNumber(value: unknown, label: string, integer = true) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (integer && !Number.isInteger(value))) fail(`${label}: očakávané nezáporné číslo alebo null.`);
  return value;
}
function stringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) fail(`${label}: očakávané textové pole.`);
  return value;
}

export function validatePlayerCatalog(input: unknown): { schemaVersion: 1; catalogVersion: string; players: RawPlayer[] } {
  const root = object(input, "katalóg");
  if (root.schemaVersion !== 1 || !Array.isArray(root.players)) fail("nepodporovaná schéma katalógu.");
  const catalogVersion = text(root.catalogVersion, "catalogVersion");
  const ids = new Set<string>();
  const players = root.players.map((item, index): RawPlayer => {
    const row = object(item, `hráč ${index + 1}`);
    const id = text(row.id, "id");
    if (!/^[a-z0-9-]+$/.test(id) || ids.has(id)) fail(`neplatné alebo duplicitné ID ${id}.`);
    ids.add(id);
    if (!Array.isArray(row.sourceReferences) || !row.sourceReferences.length) fail(`${id}: chýba zdroj.`);
    const refs: SourceReference[] = row.sourceReferences.map((entry) => {
      const ref = object(entry, "zdroj");
      const url = text(ref.url, "url");
      try { if (new URL(url).protocol !== "https:") fail("zdroj musí používať HTTPS."); } catch { fail("neplatná URL zdroja."); }
      return { id: text(ref.id, "source id"), title: text(ref.title, "source title"), url, accessedAt: date(ref.accessedAt, "accessedAt"), fields: stringArray(ref.fields, "source fields") };
    });
    if (new Set(refs.map((ref) => ref.id)).size !== refs.length) fail(`${id}: duplicitné ID zdrojov.`);
    function supported(field: string) {
      if (!refs.some((ref) => ref.fields.includes(field) || (field.startsWith("stats.") && ref.fields.includes("stats")))) fail(`${id}: pole ${field} nemá zdroj.`);
    }
    const positions = stringArray(row.positions, "positions");
    if (positions.some((p) => !POSITIONS.includes(p as typeof POSITIONS[number])) || new Set(positions).size !== positions.length) fail(`${id}: neplatná pozícia.`);
    const birthYear = row.birthYear;
    if (birthYear !== undefined && (typeof birthYear !== "number" || !Number.isInteger(birthYear) || birthYear < 1900 || birthYear > Number(RATING_AS_OF.slice(0, 4)))) fail(`${id}: neplatný rok narodenia.`);
    if (birthYear !== undefined) supported("birthYear");
    const birthDate = row.birthDate == null ? null : date(row.birthDate, "birthDate");
    if (birthDate && birthDate > RATING_AS_OF) fail(`${id}: dátum narodenia je po referenčnom dátume hry.`);
    const nationality = row.nationality == null ? null : text(row.nationality, "nationality");
    if (nationality && !/^[A-Z]{3}$/.test(nationality)) fail(`${id}: štátna príslušnosť musí byť ISO alpha-3.`);
    const realWorldClubId = row.realWorldClubId == null ? null : text(row.realWorldClubId, "realWorldClubId");
    if (realWorldClubId && !findClub(realWorldClubId)) fail(`${id}: neznáme ID klubu.`);
    const heightCm = nullableNumber(row.heightCm, "heightCm");
    if (heightCm !== null && (heightCm < 120 || heightCm > 260)) fail(`${id}: neplatná výška.`);
    const statsRow = object(row.stats, "stats");
    const stats = Object.fromEntries(STAT_KEYS.map((key) => [key, nullableNumber(statsRow[key], `stats.${key}`, key !== "minutes")])) as RawPlayer["stats"];
    for (const [made, attempted] of [["twoPointMade", "twoPointAttempted"], ["threePointMade", "threePointAttempted"], ["freeThrowMade", "freeThrowAttempted"]] as const) {
      if (stats[made] !== null && stats[attempted] !== null && stats[made]! > stats[attempted]!) fail(`${id}: zásahy prevyšujú pokusy.`);
    }
    if (stats.points !== null && stats.twoPointMade !== null && stats.threePointMade !== null && stats.freeThrowMade !== null && stats.points !== 2 * stats.twoPointMade + 3 * stats.threePointMade + stats.freeThrowMade) fail(`${id}: body nesúhlasia so streľbou.`);
    const context = row.statsContext == null ? null : object(row.statsContext, "statsContext");
    let statsContext: RawPlayer["statsContext"] = null;
    if (context) {
      if (context.minutesPrecision !== "exact" && context.minutesPrecision !== "rounded") fail(`${id}: neplatná presnosť minút.`);
      statsContext = { competition: text(context.competition, "competition"), sample: text(context.sample, "sample"), throughDate: date(context.throughDate, "throughDate"), minutesPrecision: context.minutesPrecision };
    }
    if (STAT_KEYS.some((key) => stats[key] !== null) && !statsContext) fail(`${id}: štatistiky musia mať kontext vzorky.`);
    const foreign = object(row.foreignPlayerStatus, "foreignPlayerStatus");
    if (!["domestic", "foreign", "unknown"].includes(String(foreign.status))) fail(`${id}: neplatná spôsobilosť.`);
    const foreignPlayerStatus = { status: foreign.status as RawPlayer["foreignPlayerStatus"]["status"], sourceReferenceId: foreign.sourceReferenceId == null ? null : text(foreign.sourceReferenceId, "sourceReferenceId") };
    if (foreignPlayerStatus.status !== "unknown" && !refs.some((ref) => ref.id === foreignPlayerStatus.sourceReferenceId && ref.fields.includes("foreignPlayerStatus"))) fail(`${id}: spôsobilosť vyžaduje samostatný overený zdroj.`);
    const player: RawPlayer = {
      id, fullName: text(row.fullName, "fullName"), birthDate, ...(typeof birthYear === "number" ? { birthYear } : {}), nationality, foreignPlayerStatus,
      heightCm, positions: positions as RawPlayer["positions"], realWorldClubId,
      season: text(row.season, "season"), sourceReferences: refs, stats, statsContext,
      notes: stringArray(row.notes ?? [], "notes"),
    };
    for (const key of ["fullName", "birthDate", "nationality", "heightCm", "realWorldClubId", "season"] as const) if (player[key] !== null) supported(key);
    if (positions.length) supported("positions");
    for (const key of STAT_KEYS) if (stats[key] !== null) supported(`stats.${key}`);
    return player;
  });
  return { schemaVersion: 1, catalogVersion, players };
}

/** RFC4180-style quoting, commas and embedded newlines. No remote fetch or scraping. */
export function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') { field += '"'; i++; }
      else if (quoted) quoted = false;
      else if (field === "") quoted = true;
      else fail("neplatné úvodzovky CSV.");
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(field); field = "";
      if (c === "\n") { rows.push(row); row = []; }
    } else if (c !== "\r" || quoted) field += c;
  }
  if (quoted) fail("neukončené úvodzovky CSV.");
  if (field || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift();
  if (!headers?.length || new Set(headers).size !== headers.length) fail("CSV musí mať jedinečné hlavičky.");
  return rows.filter((r) => r.some((v) => v.trim())).map((r) => {
    if (r.length !== headers.length) fail("CSV má nerovnaký počet stĺpcov.");
    return Object.fromEntries(headers.map((header, i) => [header, r[i]]));
  });
}

export function importPlayerText(text: string, format: "json" | "csv") {
  if (format === "json") return validatePlayerCatalog(JSON.parse(text));
  const rows = parseCSV(text);
  if (rows.length && "player_id" in rows[0] && "nationality_as_listed" in rows[0]) fail("pracovný CSV nie je overený katalóg. Použi pracovný import a manuálnu revíziu zdrojov.");
  const players = rows.map((r) => ({
    id: r.id, fullName: r.fullName, birthDate: r.birthDate || null,
    nationality: r.nationality || null, heightCm: r.heightCm ? Number(r.heightCm) : null,
    positions: r.positions ? r.positions.split("|") : [], realWorldClubId: r.realWorldClubId || null,
    season: r.season, sourceReferences: JSON.parse(r.sourceReferences),
    foreignPlayerStatus: JSON.parse(r.foreignPlayerStatus),
    statsContext: r.statsContext ? JSON.parse(r.statsContext) : null,
    notes: r.notes ? JSON.parse(r.notes) : [],
    stats: Object.fromEntries(STAT_KEYS.map((key) => [key, r[`stats.${key}`] ? Number(r[`stats.${key}`]) : null])),
  }));
  return validatePlayerCatalog({ schemaVersion: 1, catalogVersion: "manual-csv-1", players });
}
