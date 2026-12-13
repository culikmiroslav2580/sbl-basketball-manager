import { createHash, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { clubs } from "../../data/clubs";
import { INITIAL_BUDGET_EUR } from "../../data/game-config";
import { createBaseCampaign } from "../../lib/career-state";
import { careerSeason } from "../../lib/competition/season-identity";
import { prepareClubForCommands } from "../../lib/domain/game-commands";
import { gameDate, GAME_START_DAY } from "../../lib/game-calendar";
import { newGeneration } from "../../lib/players/generation";
import { isUuid, type ActorResolver } from "./command-service";
import { clubState } from "./league-club-state";
import { minorUnits } from "./postgres-command-store";
import { postgresTransaction } from "./postgres-transaction";

const RULESET = "sbl-league-aggregate-v1";

type LeagueInitialization =
  | { ok: false; code: "forbidden" | "invalid-request" | "conflict" }
  | {
      ok: true;
      leagueId: string;
      careerId: string;
      clubs: { clubId: string; templateId: string }[];
    };

export class LeagueInitializer<Context> {
  constructor(
    private readonly pool: Pick<Pool, "connect">,
    private readonly resolveOwner: ActorResolver<Context>,
  ) {}

  async initialize(
    context: Context,
    input: unknown,
  ): Promise<LeagueInitialization> {
    const owner = await this.resolveOwner(context);
    if (!owner || !isUuid(owner)) return { ok: false, code: "forbidden" };
    if (
      !input ||
      typeof input !== "object" ||
      Object.keys(input).some((key) => key !== "requestId" && key !== "name") ||
      !("requestId" in input) ||
      typeof input.requestId !== "string" ||
      !isUuid(input.requestId) ||
      !("name" in input) ||
      typeof input.name !== "string" ||
      input.name.includes("\0") ||
      !input.name.trim() ||
      Array.from(input.name.trim()).length > 120
    ) {
      return { ok: false, code: "invalid-request" };
    }
    const requestId = input.requestId;
    const name = input.name.trim();
    const digest = createHash("sha256").update(name).digest();
    let leagueId: string = randomUUID();

    return postgresTransaction(this.pool, async (client) => {
      const inserted = await client.query(
        `insert into sbl_private.league_initializations(owner_id,request_id,input_digest,league_id)
         values ($1,$2,$3,$4) on conflict (owner_id,request_id) do nothing`,
        [owner, requestId, digest, leagueId],
      );
      if (!inserted.rowCount) {
        const { rows } = await client.query<{
          input_digest: Buffer;
          league_id: string;
        }>(
          "select input_digest,league_id from sbl_private.league_initializations where owner_id=$1 and request_id=$2",
          [owner, requestId],
        );
        if (!rows[0]?.input_digest.equals(digest))
          return { ok: false, code: "conflict" };
        leagueId = rows[0].league_id;
      } else {
        const careerId = randomUUID();
        const startedAt = new Date().toISOString();
        const sample = createBaseCampaign(clubs[0].id, careerId, startedAt);
        const season = careerSeason(sample);
        const seasonId = randomUUID();
        await client.query(
          "insert into sbl_api.careers(id,owner_id,name,mode,provenance) values ($1,$2,$3,'competitive','server')",
          [careerId, owner, name],
        );
        await client.query(
          "insert into sbl_private.leagues(id,career_id,name,phase,virtual_day,ruleset_id) values ($1,$2,$3,'preparation',$4,$5)",
          [leagueId, careerId, name, GAME_START_DAY, RULESET],
        );
        // Initial season window ends before the next anniversary of the start.
        const endDay =
          Date.parse(`${season.endYear}${gameDate(season.startDay).slice(4)}`) /
            86_400_000 -
          1;
        await client.query(
          `insert into sbl_private.seasons(league_id,id,season_no,first_year,starts_on,ends_on,status,ruleset_id)
           values ($1,$2,$3,$4,$5,$6,'active',$7)`,
          [
            leagueId,
            seasonId,
            season.ordinal,
            season.startYear,
            season.startDay,
            endDay,
            RULESET,
          ],
        );
        await client.query(
          `insert into sbl_private.league_command_contexts(league_id,catalog_version,generation,started_at,preparation_days)
           values ($1,$2,$3,$4,$5)`,
          [
            leagueId,
            sample.catalogVersion,
            JSON.stringify(newGeneration(randomUUID(), season.endYear)),
            startedAt,
            sample.calendar.matchDays,
          ],
        );
        await client.query(
          "insert into sbl_private.league_memberships(league_id,user_id,role) values ($1,$2,'commissioner')",
          [leagueId, owner],
        );

        for (const template of clubs) {
          const clubId = randomUUID();
          const club = prepareClubForCommands(
            createBaseCampaign(template.id, careerId, startedAt),
          );
          await client.query(
            "insert into sbl_private.league_clubs(league_id,id,template_id,name) values ($1,$2,$3,$4)",
            [leagueId, clubId, template.id, template.name],
          );
          await client.query(
            "insert into sbl_private.club_balances(league_id,club_id) values ($1,$2)",
            [leagueId, clubId],
          );
          await client.query(
            `insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
             values ($1,$2,gen_random_uuid(),0,$3,$4,'opening',$5)`,
            [
              leagueId,
              clubId,
              seasonId,
              GAME_START_DAY,
              minorUnits(INITIAL_BUDGET_EUR).toString(),
            ],
          );
          await client.query(
            "insert into sbl_private.club_command_states(league_id,club_id,state) values ($1,$2,$3)",
            [leagueId, clubId, JSON.stringify(clubState(club))],
          );
        }
      }

      const {
        rows: [league],
      } = await client.query<{ career_id: string }>(
        "select career_id from sbl_private.leagues where id=$1",
        [leagueId],
      );
      const { rows: teams } = await client.query<{
        clubId: string;
        templateId: string;
      }>(
        'select id as "clubId",template_id as "templateId" from sbl_private.league_clubs where league_id=$1 order by template_id',
        [leagueId],
      );
      return { ok: true, leagueId, careerId: league.career_id, clubs: teams };
    });
  }
}
