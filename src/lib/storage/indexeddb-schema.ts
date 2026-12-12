import { allContracts } from "../players/contract-history";
import { transferEntries } from "../players/transfers";
import { commercialCompetition } from "../commercial-fixtures";
import { commercialEntries } from "../commercial-state";
import { postseasonView } from "../competition/postseason";
import type { CampaignCareer } from "../career-state";

export const CAREER_DATABASE_NAME = "sbl-manager";
export const CAREER_DATABASE_VERSION = 4;

export const projectionStores = ["playerInstances", "matchArchives", "seasonArchives", "financialRecords"] as const;
export type ProjectionStore = typeof projectionStores[number];
export const immutableStores = ["sealedSeasons", "seasonDirectories", "seasonFrames"] as const;
export const activeStores = ["careers", "activeState", ...projectionStores];

export function upgradeSchema(db: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) {
    const careers = db.createObjectStore("careers", { keyPath: "careerId" });
    careers.createIndex("byUpdatedAt", "updatedAt");
    db.createObjectStore("activeState", { keyPath: "careerId" });
    const backups = db.createObjectStore("backups", { keyPath: "backupId" });
    backups.createIndex("byCareer", "careerId");
    backups.createIndex("byCareerRevision", ["careerId", "revision"]);
  }
  if (oldVersion < 2) {
    const keys = {
      playerInstances: ["careerId", "seasonId", "instanceId"],
      matchArchives: ["careerId", "seasonId", "fixtureId"],
      seasonArchives: ["careerId", "seasonId"],
      financialRecords: ["careerId", "seasonId", "recordId"],
    };
    for (const name of projectionStores) {
      const store = db.createObjectStore(name, { keyPath: keys[name] });
      store.createIndex("byCareer", "careerId");
      store.createIndex("byCareerSeason", ["careerId", "seasonId"]);
      if (name === "matchArchives" || name === "financialRecords") store.createIndex("byFixture", "fixtureId");
      if (name === "playerInstances" || name === "financialRecords") store.createIndex("byCareerClub", ["careerId", "clubId"]);
    }
  }
  if (oldVersion < 3) db.createObjectStore("production");
  if (oldVersion < 4) for (const store of immutableStores) db.createObjectStore(store);
}

/** Lightweight indexes into the authoritative snapshot, with no copied payloads. */
export function projectCareer(career: CampaignCareer): Record<ProjectionStore, object[]> {
  const scope = { careerId: career.careerId, seasonId: career.season };
  const teams = [career, ...(career.world?.clubs ?? [])];
  const playerInstances = teams.flatMap(team => allContracts(team).flatMap(({ instance, playerId }) =>
    instance ? [{ ...scope, instanceId: instance.id, clubId: team.clubId, playerId }] : []));
  const postseason = postseasonView(career);
  const matchArchives = [
    ...(career.simulation?.results ?? []).map(({ fixtureId }) => ({ ...scope, fixtureId, phase: "preparation" })),
    ...(career.world?.games ?? []).map(({ id }) => ({ ...scope, fixtureId: id, phase: "preparation-ai" })),
    ...(career.league?.games ?? []).map(({ id }) => ({ ...scope, fixtureId: id, phase: "league" })),
    ...(postseason?.played ?? []).map(({ fixture }) => ({ ...scope, fixtureId: fixture.id, phase: fixture.stage })),
  ];
  type FinancialIndex = typeof scope & { clubId?: string; fixtureId?: string; recordId: string; kind: string };
  const financialRecords: FinancialIndex[] = teams.flatMap(team => [
    ...(team.academy?.payments ?? []).filter(([day]) => day > (team.seasonAccounting?.throughDay ?? -1))
      .map(([day]) => ({ ...scope, clubId: team.clubId, recordId: `${team.clubId}:academy:${day}`, kind:"academyOperations" })),
    ...(team.scouting?.tasks ?? []).filter(task=>task.start>(team.seasonAccounting?.throughDay??-1))
      .map(task=>({ ...scope, clubId:team.clubId, recordId:`scouting:${task.id}`, kind:"scouting" })),
    ...transferEntries(team).map(entry => ({ ...scope, clubId: team.clubId, recordId: JSON.stringify([team.clubId, entry.category, entry.source]), kind: entry.category })),
    ...(team.payroll?.payments ?? []).flatMap(([day, players, staff]) => ([
      ["player-wages", players], ["staff-wages", staff],
    ] as const).flatMap(([kind, amount]) => amount ? [{ ...scope, clubId: team.clubId,
      recordId: `${team.clubId}:${kind}:${day}`, kind }] : [])),
    ...allContracts(team).map(({ playerId, generation }) => ({ ...scope, clubId: team.clubId, recordId: `${team.clubId}:player:${playerId}${generation ? `:${generation}` : ""}`, kind: "player-signing" })),
    ...(team.staff?.hires ?? []).map(([coachId]) => ({ ...scope, clubId: team.clubId, recordId: `${team.clubId}:coach:${coachId}`, kind: "coach-signing" })),
    ...(team.development?.purchases ?? []).map(({ upgradeId, level }) =>
      ({ ...scope, clubId: team.clubId, recordId: `${team.clubId}:upgrade:${upgradeId}:${level}`, kind: "upgrade" })),
  ]);
  const clubId = career.clubId;
  financialRecords.push(...(career.economy?.settlements ?? []).map(({ fixtureId }) => ({
    ...scope, clubId, fixtureId, recordId: `${clubId}:prep:${fixtureId}`, kind: "preparation-settlement",
  })));
  if (career.economy?.placement) financialRecords.push({
    ...scope, clubId, recordId: `${clubId}:placement:${career.economy.placement.competitionId}`, kind: "placement",
  });
  financialRecords.push(...matchArchives.filter(({ phase }) => phase !== "preparation").map(({ fixtureId }) => ({
    ...scope, fixtureId, recordId: `competition:${fixtureId}`, kind: "competition-result",
  })));
  if (career.commercial) {
    const sport = commercialCompetition(career);
    for (const team of teams) if (team.commercial) {
      for (const entry of commercialEntries(team.commercial, team.clubId, career.calendar.day, sport)) {
        const fixtureId = entry.category === "tickets" ? entry.source
          : entry.category === "merchandise" ? entry.source.slice(0, entry.source.lastIndexOf(":")) : undefined;
        financialRecords.push({ ...scope, clubId: team.clubId, ...(fixtureId ? { fixtureId } : {}),
          recordId: JSON.stringify([team.clubId, entry.category, entry.source]), kind: entry.category });
      }
    }
  }
  const seasonArchives = [{
    ...scope, completed: Boolean(postseason?.champion), champion: postseason?.champion ?? null, fixtures: matchArchives.length,
  }];
  return { playerInstances, matchArchives, seasonArchives, financialRecords };
}
