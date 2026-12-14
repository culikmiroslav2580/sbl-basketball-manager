import type { PoolClient } from "pg";
import type { Player, Position } from "../../lib/players/types";
import { POSITIONS } from "../../lib/players/types";
import { careerCatalog, type GenerationState } from "../../lib/players/generation";
import type { MatchEvent, MatchPlayer } from "../../lib/simulation/types";
import type { FixtureItem, LeagueInfo, LeaguePage, MarketPaging, MarketPlayer, Notice, Paging, ReplayPlay, Statistics } from "./dto";
import { pageOf, pageWindow, ReadScope, validRef } from "./read-scope";

const label = (year: number) => `${year}/${String(year+1).slice(-2)}`;

export async function marketCatalog(client: PoolClient, leagueId: string): Promise<Player[]> {
  const { rows:[catalog] } = await client.query<{ generation: GenerationState | null; first_year: number | null }>(
    `select g.generation,s.first_year from sbl_private.league_command_contexts g
      left join lateral (select first_year from sbl_private.seasons where league_id=g.league_id order by season_no desc limit 1) s on true
      where g.league_id=$1`,[leagueId],
  );
  return careerCatalog({generation:catalog?.generation ?? undefined, season:catalog?.first_year ? label(catalog.first_year) : undefined});
}

export function marketItem<Context>(scope: ReadScope<Context>, leagueId: string, player: Player, academyClub?: string): MarketPlayer {
  return {
    ref: scope.ref(academyClub ? "academy" : "market",leagueId,player.id,academyClub),
    name: player.fullName, positions:[...player.positions], generated:!!player.generated || !!academyClub,
  };
}

type StandingSource = {
  clubId?: string; club?: {id:string}; rank:number; played:number; wins:number; losses:number; points?:number;
};
type FixtureRow = {
  public_id: string; first_year:number; virtual_day:number; phase:string;
  home:string; away:string; locks_at:Date; home_score:number|null; away_score:number|null; administrative:boolean|null;
};

export class LeagueReads<Context> {
  constructor(private readonly scope: ReadScope<Context>) {}

  overview(context: Context, ref: string): Promise<LeagueInfo | null> {
    return this.scope.league(context,ref,async (client,league) => {
      const { rows:clubs } = await client.query<{id:string;public_id:string;template_id:string;name:string}>(
        "select id,public_id,template_id,name from sbl_private.league_clubs where league_id=$1 order by name,id",[league.id],
      );
      const { rows:[season] } = await client.query<{first_year:number;standings:StandingSource[]|null;champion_club_id:string|null}>(
        `select first_year,standings,champion_club_id from sbl_private.seasons
         where league_id=$1 order by season_no desc limit 1`,[league.id],
      );
      const standing = (season?.standings ?? []).flatMap(row => {
        const club = clubs.find(c => c.template_id===(row.clubId ?? row.club?.id));
        return club ? [{club:club.public_id,rank:row.rank,played:row.played,wins:row.wins,losses:row.losses,points:row.points ?? null}] : [];
      });
      return { ref:league.public_id,name:league.name,phase:league.phase,day:league.virtual_day,calendarRevision:league.calendar_revision,
        season:season ? label(season.first_year) : null, champion:clubs.find(c=>c.id===season?.champion_club_id)?.public_id ?? null,
        clubs:clubs.map(c=>({ref:c.public_id,name:c.name})), standings:standing };
    });
  }

  fixtures(context: Context, ref: string, options: Paging = {}): Promise<LeaguePage<FixtureItem> | null> {
    const page = pageWindow(options);
    if (!page) return Promise.resolve(null);
    return this.scope.league(context,ref,async (client,league) => {
      const {rows} = await client.query<FixtureRow>(
        `select f.public_id,s.first_year,r.virtual_day,r.phase,h.public_id as home,a.public_id as away,
           r.locks_at,m.home_score,m.away_score,m.administrative
         from sbl_private.fixtures f
         join sbl_private.rounds r on (r.league_id,r.season_id,r.id)=(f.league_id,f.season_id,f.round_id)
         join sbl_private.seasons s on (s.league_id,s.id)=(f.league_id,f.season_id)
         join sbl_private.league_clubs h on (h.league_id,h.id)=(f.league_id,f.home_club_id)
         join sbl_private.league_clubs a on (a.league_id,a.id)=(f.league_id,f.away_club_id)
         left join sbl_private.match_results m on (m.league_id,m.season_id,m.fixture_id)=(f.league_id,f.season_id,f.id)
           and r.settled_at is not null
         where f.league_id=$1 and f.fixture_key is not null order by r.virtual_day,f.id limit $2 offset $3`,
        [league.id,page.limit+1,page.offset],
      );
      const items = rows.map(row=>({ref:row.public_id,season:label(row.first_year),day:row.virtual_day,phase:row.phase,
        home:row.home,away:row.away,closesAt:row.locks_at.toISOString(),
        result:row.home_score===null || row.away_score===null ? null : {home:row.home_score,away:row.away_score,administrative:!!row.administrative}}));
      return {...pageOf(items,page),calendarRevision:league.calendar_revision};
    });
  }

  market(context: Context, ref: string, options: MarketPaging = {}): Promise<LeaguePage<MarketPlayer> | null> {
    const page = pageWindow(options);
    if (!page || Object.keys(options).some(key=>!["name","position","page","limit"].includes(key))
      || (options.name!==undefined && (typeof options.name!=="string" || options.name.length>80))
      || (options.position!==undefined && !POSITIONS.includes(options.position as Position))) return Promise.resolve(null);
    return this.scope.league(context,ref,async (client,league)=>{
      const players = (await marketCatalog(client,league.id)).map(p=>marketItem(this.scope,league.id,p));
      const search = options.name?.toLocaleLowerCase("sk");
      const items = players.filter(p=>(!search || p.name.toLocaleLowerCase("sk").includes(search))
        && (!options.position || p.positions.includes(options.position)))
        .sort((a,b)=>a.name.localeCompare(b.name,"sk") || a.ref.localeCompare(b.ref));
      return {...pageOf(items.slice(page.offset,page.offset+page.limit+1),page),calendarRevision:league.calendar_revision};
    });
  }

  statistics(context: Context, ref: string, fixtureRef: string, options: Paging = {}): Promise<LeaguePage<Statistics> | null> {
    const page = pageWindow(options);
    if (!page || !validRef(fixtureRef)) return Promise.resolve(null);
    return this.scope.league(context,ref,async (client,league)=>{
      const match = await publishedFixture(client,league.id,fixtureRef);
      if (!match) return null;
      const {rows} = await client.query<{club_id:string;club_ref:string;instance_key:string;statistics:MatchPlayer}>(
        `select p.club_id,c.public_id as club_ref,i.instance_key,p.statistics
         from sbl_private.match_player_lines p
         join sbl_private.match_instance_refs i on (i.league_id,i.club_id,i.id)=(p.league_id,p.club_id,p.player_instance_id)
         join sbl_private.league_clubs c on (c.league_id,c.id)=(p.league_id,p.club_id)
         where (p.league_id,p.season_id,p.fixture_id)=($1,$2,$3)
         order by p.player_instance_id limit $4 offset $5`,[league.id,match.season_id,match.id,page.limit+1,page.offset],
      );
      const items = rows.map(({club_id,club_ref,instance_key,statistics:s})=>({
        player:this.scope.ref("instance",league.id,instance_key,club_id),club:club_ref,name:s.fullName,minutes:s.minutes,
        points:s.points,assists:s.assists,rebounds:s.rebounds,steals:s.steals,blocks:s.blocks,turnovers:s.turnovers,
      }));
      return {...pageOf(items,page),calendarRevision:league.calendar_revision};
    });
  }

  replay(context: Context, ref: string, fixtureRef: string, options: Paging = {}): Promise<LeaguePage<ReplayPlay> | null> {
    const page = pageWindow(options);
    if (!page || !validRef(fixtureRef)) return Promise.resolve(null);
    return this.scope.league(context,ref,async (client,league)=>{
      const match = await publishedFixture(client,league.id,fixtureRef);
      if (!match) return null;
      const {rows} = await client.query<{play:MatchEvent}>(
        `select play from sbl_private.match_results m
         cross join lateral jsonb_array_elements(m.replay) with ordinality as event(play,ordinal)
         where (m.league_id,m.season_id,m.fixture_id)=($1,$2,$3)
         order by ordinal limit $4 offset $5`,[league.id,match.season_id,match.id,page.limit+1,page.offset],
      );
      const items = rows.map(({play})=>{
        const home = play.side==="own";
        return {period:play.period,elapsedSeconds:play.elapsedSeconds,side:home ? "home" as const : "away" as const,
          kind:play.kind,points:play.points,homeScore:play.ownScore,awayScore:play.opponentScore,
          player:play.instanceId ? this.scope.ref("instance",league.id,play.instanceId,home ? match.home_club_id : match.away_club_id) : null};
      });
      return {...pageOf(items,page),calendarRevision:league.calendar_revision};
    });
  }

  notices(context: Context, ref: string, options: Paging = {}): Promise<LeaguePage<Notice> | null> {
    const page = pageWindow(options);
    if (!page) return Promise.resolve(null);
    return this.scope.league(context,ref,async (client,league)=>{
      const {rows} = await client.query<{event_id:string;kind:Notice["kind"];occurred_at:Date}>(
        `select event_id,kind,occurred_at from sbl_private.read_notices
         where league_id=$1 order by occurred_at desc,event_id limit $2 offset $3`,[league.id,page.limit+1,page.offset],
      );
      const items = rows.map(row=>({ref:this.scope.ref("notice",league.id,row.event_id),kind:row.kind,occurredAt:row.occurred_at.toISOString()}));
      return {...pageOf(items,page),calendarRevision:league.calendar_revision};
    });
  }
}

async function publishedFixture(client: PoolClient, leagueId: string, ref: string) {
  const {rows:[match]} = await client.query<{id:string;season_id:string;home_club_id:string;away_club_id:string}>(
    `select f.id,f.season_id,f.home_club_id,f.away_club_id from sbl_private.fixtures f
     join sbl_private.rounds r on (r.league_id,r.season_id,r.id)=(f.league_id,f.season_id,f.round_id)
     join sbl_private.match_results m on (m.league_id,m.season_id,m.fixture_id)=(f.league_id,f.season_id,f.id)
     where f.league_id=$1 and f.public_id=$2 and r.settled_at is not null and f.fixture_key is not null`,[leagueId,ref],
  );
  return match;
}
