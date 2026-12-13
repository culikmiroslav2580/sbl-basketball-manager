import type { PoolClient } from "pg";
import type { CampaignCareer } from "../../lib/career-state";
import type { CommercialCompetition } from "../../lib/commercial-fixtures";
import { financialLedgers, type LedgerEntry } from "../../lib/financial-ledger";
import { clubSources } from "../commands/club-persistence";
import { materializeClub } from "../commands/league-club-state";
import type { Batch, Fixture } from "./competition";
import type { LockedSide } from "./match-inputs";

export type Season = {
  id: string;
  first_year: number;
  starts_on: number;
  ends_on: number;
  ruleset_id: string;
  engine_version: string;
  match_secret: Buffer | null;
  career_id: string;
  virtual_day: number;
};
export async function activeSeason(client: PoolClient, leagueId: string) {
  const { rows } = await client.query<Season>(
    `select s.id,s.first_year,s.starts_on,s.ends_on,s.ruleset_id,r.engine_version,c.match_secret,l.career_id,l.virtual_day
      from sbl_private.seasons s join sbl_private.leagues l on l.id=s.league_id
      join sbl_private.rulesets r on r.id=s.ruleset_id
      left join sbl_private.season_clocks c on (c.league_id,c.season_id)=(s.league_id,s.id)
      where s.league_id=$1 and s.status='active'`,
    [leagueId],
  );
  if (!rows[0]) throw new Error("No active season for scheduling");
  return rows[0];
}

export const seasonLabel = (year: number) =>
  `${year}/${String(year + 1).slice(-2)}`;

export async function leagueTeams(
  client: PoolClient,
  leagueId: string,
  sport: CommercialCompetition,
) {
  const rows = await clubSources(client, leagueId);
  return new Map(
    rows.map((row) => [
      row.template_id,
      { dbId: row.db_club_id, career: materializeClub(row, sport) },
    ]),
  );
}

export async function scheduleDay(
  client: PoolClient,
  leagueId: string,
  seasonId: string,
  day: number,
) {
  await client.query(
    `insert into sbl_private.scheduled_jobs(league_id,season_id,job_key,status,next_run_at)
      select c.league_id,c.season_id,$3,'pending',c.starts_at+make_interval(secs=>($4-s.starts_on)*c.seconds_per_day)
      from sbl_private.season_clocks c join sbl_private.seasons s on (s.league_id,s.id)=(c.league_id,c.season_id)
      where c.league_id=$1 and c.season_id=$2`,
    [leagueId, seasonId, `day:${day}`, day],
  );
}

export async function scheduleRound(
  client: PoolClient,
  leagueId: string,
  season: Season,
  batch: Batch,
  clubs: ReadonlyMap<string, { dbId: string }>,
) {
  if (batch.day > season.ends_on)
    throw new Error("Round exceeds season calendar");
  const {
    rows: [round],
  } = await client.query<{ id: string }>(
    `insert into sbl_private.rounds(league_id,season_id,phase,round_no,virtual_day,locks_at)
      select $1,$2,$3,$4,$5,c.starts_at+make_interval(secs=>($5::integer-$6::integer)*c.seconds_per_day)
      from sbl_private.season_clocks c where (c.league_id,c.season_id)=($1,$2) returning id`,
    [
      leagueId,
      season.id,
      batch.phase,
      batch.number,
      batch.day,
      season.starts_on,
    ],
  );
  for (const [ordinal, fixture] of batch.fixtures.entries()) {
    const home = clubs.get(fixture.homeId)!.dbId,
      away = clubs.get(fixture.awayId)!.dbId;
    const {
      rows: [stored],
    } = await client.query<{ id: string }>(
      `insert into sbl_private.fixtures(league_id,season_id,round_id,home_club_id,away_club_id,fixture_key,stage,batch_order)
        values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [
        leagueId,
        season.id,
        round.id,
        home,
        away,
        fixture.id,
        fixture.stage,
        ordinal,
      ],
    );
    await client.query(
      `insert into sbl_private.fixture_sides(league_id,season_id,fixture_id,home_club_id,away_club_id,is_home)
        values ($1,$2,$3,$4,$5,true),($1,$2,$3,$4,$5,false)`,
      [leagueId, season.id, stored.id, home, away],
    );
  }
  return round.id;
}

export async function scheduleRoundJob(
  client: PoolClient,
  leagueId: string,
  seasonId: string,
  roundId: string,
) {
  await client.query(
    `insert into sbl_private.scheduled_jobs(league_id,season_id,job_key,status,next_run_at)
     select league_id,season_id,$4,'pending',locks_at from sbl_private.rounds where (league_id,season_id,id)=($1,$2,$3)`,
    [leagueId, seasonId, roundId, `round:${roundId}`],
  );
}

export type Round = {
  id: string;
  phase: Batch["phase"];
  round_no: number;
  virtual_day: number;
  locked_at: Date | null;
  due: boolean;
};
export type StoredFixture = Fixture & {
  dbId: string;
  homeDbId: string;
  awayDbId: string;
};
export async function roundFixtures(
  client: PoolClient,
  leagueId: string,
  seasonId: string,
  roundId: string,
) {
  return (
    await client.query<StoredFixture>(
      `select f.id as "dbId",f.fixture_key as id,f.stage,h.template_id as "homeId",a.template_id as "awayId",
        f.home_club_id as "homeDbId",f.away_club_id as "awayDbId"
      from sbl_private.fixtures f
      join sbl_private.league_clubs h on (h.league_id,h.id)=(f.league_id,f.home_club_id)
      join sbl_private.league_clubs a on (a.league_id,a.id)=(f.league_id,f.away_club_id)
      where f.league_id=$1 and f.season_id=$2 and f.round_id=$3 order by f.batch_order`,
      [leagueId, seasonId, roundId],
    )
  ).rows;
}

export async function lockFixtureSide(
  client: PoolClient,
  leagueId: string,
  seasonId: string,
  fixtureId: string,
  clubId: string,
  side: LockedSide,
) {
  await client.query(
    `insert into sbl_private.locked_lineups(league_id,season_id,fixture_id,club_id,snapshot,default_reason,digest,repair_reason)
      values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      leagueId,
      seasonId,
      fixtureId,
      clubId,
      side.snapshot ? JSON.stringify(side.snapshot) : null,
      side.default_reason,
      side.digest,
      side.repair_reason,
    ],
  );
}

export async function outbox(
  client: PoolClient,
  leagueId: string,
  type: string,
  payload: object,
) {
  await client.query(
    "insert into sbl_private.outbox(league_id,event_id,event_type,payload) values ($1,gen_random_uuid(),$2,$3)",
    [leagueId, type, JSON.stringify(payload)],
  );
}

export function ledgerDelta(
  before: CampaignCareer,
  after: CampaignCareer,
  previous: CommercialCompetition,
  next: CommercialCompetition,
) {
  const prior = new Set(
    financialLedgers(before, previous)
      .get(before.clubId)!
      .entries.map((row) => row.id),
  );
  return financialLedgers(after, next)
    .get(after.clubId)!
    .entries.filter((row) => !prior.has(row.id));
}

export function sportingEntry(
  career: CampaignCareer,
  day: number,
  source: string,
  category: LedgerEntry["category"],
  amountEUR: number,
  direction: LedgerEntry["direction"] = "income",
): LedgerEntry {
  return {
    id: JSON.stringify([category, source]),
    clubId: career.clubId,
    seasonId: career.season,
    day,
    category,
    amountEUR,
    direction,
    source,
    description: category,
  };
}
