import type { MatchResult } from "../simulation/types";
import type { LeagueGame } from "../competition/league-state";
import type { AILeagueResult } from "../game-world";
import { commercialCompetition } from "../commercial-fixtures";
import { leagueStandings } from "../competition/league-rules";
import { leagueScores } from "../competition/league-state";
import { postseasonView } from "../competition/postseason";
import { seasonHistory } from "../competition/season-history";
import { careerSeason, validSeasonOpening, type SeasonIdentity } from "../competition/season-identity";
import { playerStatistics, type CompetitionFilter } from "../competition/statistics";
import { isGameDay } from "../game-calendar";
import { financialLedgers } from "../financial-ledger";
import { financialSummary } from "../players/economy";
import { allContracts } from "../players/contract-history";
import type { CampaignCareer } from "../career-state";
import { CareerStorageError } from "./career-repository";
import { checksum } from "./storage-checksum";

type Section = "preparation" | "preparation-ai" | "league" | "postseason";
type History = NonNullable<ReturnType<typeof seasonHistory>>;
type Standing = ReturnType<typeof leagueStandings>[number];
type Finance = ReturnType<typeof financialSummary> & { clubId: string; fundsAtStart: number; income: number; expenses: number };
export type ArchiveRef = { seasonId: string; digest: string };
export type ArchiveManifest = {
  version: 1; careerId: string; clubId: string; identity: SeasonIdentity; sourceRevision: number;
  digest: string; directoryDigest: string; coreDigest: string; coreBytes: number; bytes: number;
  summary: { champion: string; finalRank: number; regularRank: number; awards: History["awards"];
    closingCash: number; income: number; expenses: number; matches: number; engines: string[] };
};
export type ArchivedFixture = {
  id: string; day: number; homeId: string; awayId: string; homeScore: number; awayScore: number;
  phase: string; round: number; administrative: boolean; hasReplay: boolean;
};
export type ArchivedMatch = { fixture: ArchivedFixture; result: MatchResult | LeagueGame | AILeagueResult; report: MatchResult | null };
type MatchFrame = ArchivedFixture & { section: Section; offset: number; bytes: number; digest: string };
export type ArchiveDirectory = {
  history: History; playerNames: Record<string, string>; standings: Standing[]; placements: { clubId: string; rank: number }[];
  finances: Finance[]; statistics: Record<CompetitionFilter, ReturnType<typeof playerStatistics>>; matches: MatchFrame[];
};
export type ArchivePackage = { manifest: ArchiveManifest; directory: string; core: string; matches: string[] };

const bytesOf = (text: string) => new TextEncoder().encode(text).length;
export const archiveRef = ({ identity, digest }: ArchiveManifest): ArchiveRef => ({ seasonId: identity.seasonId, digest });
export const archiveKey = (careerId: string, ref: ArchiveRef) => [careerId, ref.seasonId, ref.digest];
const digestPattern = /^[0-9a-f]{64}$/;
export function validArchiveRef(value: ArchiveRef) {
  return !!value && typeof value.seasonId === "string" && value.seasonId.length > 0 && digestPattern.test(value.digest);
}
const invalid = () => new CareerStorageError("invalid-data");

function frozenData(career: CampaignCareer) {
  const post = postseasonView(career);
  const history = seasonHistory(career);
  if (!post?.champion || !history || !career.league || !career.postseason) throw invalid();
  const identity = careerSeason(career, post.played.at(-1)!.fixture.day);
  const standings = leagueStandings(leagueScores(career), career.standingsSeed ?? career.careerId);
  const finalists = [history.champion, history.runnerUp, history.third];
  for (const stage of ["semifinal", "quarterfinal", "play-in"] as const) {
    finalists.push(...history.series.filter(row => row.stage === stage)
      .flatMap(row => row.teams).filter(id => !finalists.includes(id))
      .filter((id, i, all) => all.indexOf(id) === i).sort((a, b) => post.rank.get(a)! - post.rank.get(b)!));
  }
  finalists.push(...standings.map(row => row.clubId).filter(id => !finalists.includes(id)));
  const placements = finalists.map((clubId, i) => ({ clubId, rank: i + 1 }));
  const books = financialLedgers(career);
  const finances = [career, ...(career.world?.clubs ?? [])].map(team => {
    const ledger = books.get(team.clubId)!;
    const total = (direction: "income" | "expense") => ledger.entries
      .reduce((sum, entry) => sum + (entry.direction === direction ? entry.amountEUR : 0), 0);
    return { clubId: team.clubId, fundsAtStart: team.initialBudgetEur, ...financialSummary(team),
      income: total("income"), expenses: total("expense") };
  });
  const own = finances[0];
  const playerNames = Object.fromEntries([career, ...(career.world?.clubs ?? [])].flatMap(team => allContracts(team)
    .flatMap(row => row.instance ? [[row.instance.id, row.fullName]] : [])));
  const statistics = Object.fromEntries((["all", "preseason", "league", "play-in", "playoffs"] as const)
    .map(scope => [scope, playerStatistics(career, scope)])) as ArchiveDirectory["statistics"];
  const fixtures = new Map(commercialCompetition(career).fixtures.map(fixture => [fixture.id, fixture]));
  const games = [
    ...(career.simulation?.results ?? []).map(game => ({ game, id: game.fixtureId, round: game.round, section: "preparation" as const,
      homeScore: game.home ? game.ownScore : game.opponentScore, awayScore: game.home ? game.opponentScore : game.ownScore,
      hasReplay: !!game.events?.length })),
    ...(career.world?.games ?? []).map(game => ({ game, id: game.id, round: career.calendar.matchDays.indexOf(fixtures.get(game.id)!.day) + 1, section: "preparation-ai" as const,
      homeScore: game.homeScore, awayScore: game.awayScore, hasReplay: false })),
    ...(["league", "postseason"] as const).flatMap(section => career[section]!.games.map(game => ({
      game, id: game.id, round: (fixtures.get(game.id) as { round?: number })?.round ?? post.played.find(row => row.fixture.id === game.id)!.fixture.round, section, homeScore: game.homeScore, awayScore: game.awayScore, hasReplay: !!game.replay?.events.length }))),
  ].map(({ game, id, ...entry }) => ({ game, frame: { ...fixtures.get(id)!, ...entry } }));
  const engines = [...new Set([career.league.engineVersion, ...(career.simulation?.results ?? []).map(game => game.engineVersion)])].sort();
  const summary = { champion: history.champion, regularRank: history.rank,
    finalRank: placements.find(row => row.clubId === career.clubId)!.rank, awards: history.awards,
    closingCash: career.budgetEur, income: own.income, expenses: own.expenses, matches: games.length, engines };
  return { identity, summary, games, history, playerNames, standings, placements, finances, statistics };
}

export async function makeSeasonArchive(career: CampaignCareer): Promise<ArchivePackage> {
  const { identity, summary, games, ...data } = frozenData(career);
  const core = JSON.stringify({ ...career,
    ...(career.simulation ? { simulation: { ...career.simulation, results: [] } } : {}),
    ...(career.world ? { world: { ...career.world, games: [] } } : {}),
    league: { ...career.league!, games: [] }, postseason: { ...career.postseason!, games: [] } });
  const matches = games.map(({ game }) => JSON.stringify(game));
  const coreBytes = bytesOf(core);
  let offset = coreBytes;
  const frames = await Promise.all(games.map(async ({ frame }, index) => {
    const bytes = bytesOf(matches[index]);
    const start = offset;
    offset += bytes;
    return { ...frame, offset: start, bytes, digest: await checksum(matches[index]) };
  }));
  const directory = JSON.stringify({ ...data, matches: frames } satisfies ArchiveDirectory);
  const head = { version: 1 as const, careerId: career.careerId, clubId: career.clubId, identity,
    sourceRevision: career.revision, directoryDigest: await checksum(directory), coreDigest: await checksum(core),
    coreBytes, bytes: offset, summary };
  return { manifest: { ...head, digest: await checksum(JSON.stringify(head)) }, directory, core, matches };
}

export async function verifyManifest(manifest: ArchiveManifest, careerId: string, ref: ArchiveRef) {
  if (!manifest || manifest.version !== 1 || manifest.careerId !== careerId || manifest.identity?.seasonId !== ref.seasonId
    || !validSeasonOpening(manifest.identity) || !isGameDay(manifest.identity.endDay) || manifest.identity.endDay < manifest.identity.startDay
    || manifest.identity.status !== "completed" || manifest.digest !== ref.digest) throw invalid();
  const { digest, ...body } = manifest;
  if (await checksum(JSON.stringify(body)) !== digest) throw invalid();
  return manifest;
}

export async function verifyDirectory(manifest: ArchiveManifest, text: string): Promise<ArchiveDirectory> {
  if (typeof text !== "string" || await checksum(text) !== manifest.directoryDigest) throw invalid();
  const directory = JSON.parse(text) as ArchiveDirectory;
  if (!directory || !Array.isArray(directory.matches) || directory.matches.length !== manifest.summary.matches) throw invalid();
  let end = manifest.coreBytes;
  const seen = new Set<string>();
  for (const frame of directory.matches) {
    if (!frame || typeof frame.id !== "string" || seen.has(frame.id) || frame.offset !== end
      || !Number.isSafeInteger(frame.bytes) || frame.bytes <= 0 || !digestPattern.test(frame.digest)
      || !["preparation", "preparation-ai", "league", "postseason"].includes(frame.section)) throw invalid();
    end += frame.bytes;
    seen.add(frame.id);
  }
  if (end !== manifest.bytes) throw invalid();
  return directory;
}

export async function verifiedFrame(text: string, bytes: number, digest: string) {
  if (typeof text !== "string" || bytesOf(text) !== bytes || await checksum(text) !== digest) throw invalid();
}

export async function restoreSeasonState(pack: ArchivePackage): Promise<string> {
  const { manifest, matches, core } = pack;
  const directory = await verifyDirectory(manifest, pack.directory);
  if (!Array.isArray(matches) || matches.length !== directory.matches.length) throw invalid();
  await Promise.all([verifiedFrame(core, manifest.coreBytes, manifest.coreDigest),
    ...directory.matches.map((frame, i) => verifiedFrame(matches[i], frame.bytes, frame.digest))]);
  const career = JSON.parse(core) as CampaignCareer;
  const model = { "preparation": career.simulation?.results, "preparation-ai": career.world?.games,
    league: career.league?.games, postseason: career.postseason?.games };
  if (Object.values(model).some(rows => rows !== undefined && (!Array.isArray(rows) || rows.length))) throw invalid();
  directory.matches.forEach((frame, i) => {
    const row = JSON.parse(matches[i]);
    if ((row?.id ?? row?.fixtureId) !== frame.id || !model[frame.section]) throw invalid();
    (model[frame.section] as unknown[]).push(row);
  });
  return JSON.stringify(career);
}
