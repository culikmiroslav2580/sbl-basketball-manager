import { clubs } from "../../data/clubs";
import { importPlayerText, parseCSV } from "./import";
import { STAT_KEYS, type RawPlayer, type RawStats } from "./types";

export const WORKING_COLUMNS = ["player_id", "name", "club", "nationality_as_listed", "captain_in_game", "captain_status", "captain_wage_multiplier", "captain_market_value_multiplier", "stats_verified", "source"] as const;
export type WorkingRow = Record<typeof WORKING_COLUMNS[number], string>;
export type WorkingCandidate = {
  sourceId: string;
  reported: { fullName: string; clubName: string; nationality: string; source: string };
  mappedClubId: string;
  linkedPlayerId: string | null;
  reviewStatus: "requires-verification";
  birthDate: null;
  heightCm: null;
  positions: [];
  nationality: null;
  foreignPlayerStatus: "unknown";
  stats: RawStats;
  captainMetadata: {
    selected: boolean;
    origin: "listed_in_supplied_roster" | "game_assigned_random" | null;
    wageMultiplier: number;
    marketValueMultiplier: number;
    applied: false;
  };
};
export type WorkingRoster = {
  sourceFile: string;
  candidates: WorkingCandidate[];
  summary: {
    total: number; linked: number; unlinked: number; suppliedStatistics: 0;
    captains: number; captainsListed: number; captainsGameAssigned: number;
    clubs: { id: string; name: string; count: number }[];
  };
};
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("sk");
const clubNames = new Map(clubs.map((club) => [normalize(club.name), club.id]));
clubNames.set(normalize("BK Iskra Svit"), "svit");
clubNames.set(normalize("Inter Basket"), "inter");

function fail(message: string): never { throw new Error(`Pracovný import: ${message}`); }
function boolean(value: string, field: string) {
  if (value !== "true" && value !== "false") fail(`${field} musí byť true alebo false.`);
  return value === "true";
}
function multiplier(value: string, field: string) {
  if (!/^\d+(\.\d+)?$/.test(value)) fail(`${field} musí byť kladné desatinné číslo.`);
  const result = Number(value);
  if (!Number.isFinite(result) || result <= 0 || result > 5) fail(`${field} je mimo rozsahu 0–5.`);
  return result;
}

/** A name+club link is a cross-reference, never approval of the other CSV fields. */
export function reviewWorkingRows(rows: Record<string, string>[], verifiedPlayers: RawPlayer[], sourceFile: string): WorkingRoster {
  if (!sourceFile.trim() || !rows.length) fail("chýba názov zdroja alebo záznamy.");
  const sourceIds = new Set<string>();
  const names = new Set<string>();
  const linkedIds = new Set<string>();
  const captainsPerClub = new Set<string>();
  const candidates = rows.map((row, index): WorkingCandidate => {
    const prefix = `riadok ${index + 2}`;
    if (WORKING_COLUMNS.some((column) => typeof row[column] !== "string")) fail(`${prefix}: chýbajú povinné stĺpce.`);
    const id = row.player_id.trim(), name = row.name.trim(), clubName = row.club.trim();
    if (!/^[a-z0-9-]+$/.test(id) || sourceIds.has(id)) fail(`${prefix}: neplatné alebo duplicitné ID ${id}.`);
    sourceIds.add(id);
    if (!name || !row.source.trim()) fail(`${prefix}: chýba meno alebo údaj o pôvode.`);
    if (names.has(normalize(name))) fail(`${prefix}: duplicitné meno vyžaduje ručné rozlíšenie osôb.`);
    names.add(normalize(name));
    const mappedClubId = clubNames.get(normalize(clubName));
    if (!mappedClubId) fail(`${prefix}: neznámy klub ${clubName}.`);
    if (boolean(row.stats_verified, "stats_verified")) fail(`${prefix}: tento formát neobsahuje štatistiky. Overené štatistiky vyžadujú doložený importný formát.`);
    const selected = boolean(row.captain_in_game, "captain_in_game");
    const origin = row.captain_status.trim();
    if ((selected && !["listed_in_supplied_roster", "game_assigned_random"].includes(origin)) || (!selected && origin !== "")) fail(`${prefix}: neplatný pôvod kapitánskeho označenia.`);
    if (selected && captainsPerClub.has(mappedClubId)) fail(`${prefix}: viac kapitánov jedného klubu vyžaduje revíziu.`);
    if (selected) captainsPerClub.add(mappedClubId);
    const wageMultiplier = multiplier(row.captain_wage_multiplier, "captain_wage_multiplier");
    const marketValueMultiplier = multiplier(row.captain_market_value_multiplier, "captain_market_value_multiplier");
    if (!selected && (wageMultiplier !== 1 || marketValueMultiplier !== 1)) fail(`${prefix}: násobič bez kapitánskeho označenia.`);
    const matches = verifiedPlayers.filter((p) => normalize(p.fullName) === normalize(name) && p.realWorldClubId === mappedClubId);
    if (matches.length > 1) fail(`${prefix}: nejednoznačné prepojenie existujúceho profilu.`);
    // Never fuzzy-match names or migrate existing contract IDs to CSV identifiers.
    const linkedPlayerId = matches[0]?.id ?? null;
    if (linkedPlayerId && linkedIds.has(linkedPlayerId)) fail(`${prefix}: viac riadkov smeruje na rovnaký hráčsky profil.`);
    if (linkedPlayerId) linkedIds.add(linkedPlayerId);
    return {
      sourceId: id, reported: { fullName: name, clubName, nationality: row.nationality_as_listed.trim(), source: row.source.trim() },
      mappedClubId, linkedPlayerId, reviewStatus: "requires-verification",
      birthDate: null, heightCm: null, positions: [], nationality: null, foreignPlayerStatus: "unknown",
      stats: Object.fromEntries(STAT_KEYS.map((key) => [key, null])) as RawStats,
      captainMetadata: { selected, origin: origin ? origin as NonNullable<WorkingCandidate["captainMetadata"]["origin"]> : null, wageMultiplier, marketValueMultiplier, applied: false },
    };
  });
  const linked = candidates.filter((c) => c.linkedPlayerId !== null).length;
  return {
    sourceFile, candidates,
    summary: {
      total: candidates.length, linked, unlinked: candidates.length - linked, suppliedStatistics: 0,
      captains: candidates.filter((c) => c.captainMetadata.selected).length,
      captainsListed: candidates.filter((c) => c.captainMetadata.origin === "listed_in_supplied_roster").length,
      captainsGameAssigned: candidates.filter((c) => c.captainMetadata.origin === "game_assigned_random").length,
      clubs: clubs.map((club) => ({ id: club.id, name: club.name, count: candidates.filter((c) => c.mappedClubId === club.id).length })),
    },
  };
}

export function reviewWorkingCSV(text: string, verifiedPlayers: RawPlayer[], sourceFile: string) {
  return reviewWorkingRows(parseCSV(text), verifiedPlayers, sourceFile);
}

/** Strict verified imports and working rosters remain distinct result types. */
export function inspectPlayerImport(text: string, format: "json" | "csv", verifiedPlayers: RawPlayer[], sourceFile: string) {
  if (format === "csv") {
    const rows = parseCSV(text);
    if (rows.length && WORKING_COLUMNS.every((column) => column in rows[0])) {
      return { kind: "working-roster" as const, roster: reviewWorkingRows(rows, verifiedPlayers, sourceFile) };
    }
  }
  return { kind: "verified-catalog" as const, catalog: importPlayerText(text, format) };
}
