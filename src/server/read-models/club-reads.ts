import type { PoolClient } from "pg";
import { ECONOMY_CONFIG } from "../../lib/players/economy";
import { resolveContractPlayer } from "../../lib/players/generation";
import { instanceOverall } from "../../lib/players/instances";
import type { Departure } from "../../lib/players/contract-history";
import type { OwnedContract } from "../../lib/players/types";
import { POSITIONS } from "../../lib/players/types";
import type { TacticsPlan } from "../../lib/tactics";
import { type Payroll, contractEnd, currentWage } from "../../lib/payroll";
import type { Scouting } from "../../lib/scouting";
import { academyRoster, type Academy } from "../../lib/youth-academy";
import { marketCatalog, marketItem } from "./league-reads";
import type { AcademyItem, ClubPage, DepartedPlayer, Finances, LedgerItem, MarketPlayer, OwnLineup, OwnedPlayer, Paging, ScoutEstimate, ScoutItem } from "./dto";
import { type LeagueScope, type OwnScope, ReadScope, pageOf, pageWindow } from "./read-scope";

type Window = NonNullable<ReturnType<typeof pageWindow>>;
type Dates = { payroll?: Payroll; transferStartDay?: number };

function versions(league: LeagueScope, club: OwnScope) {
  return { calendarRevision:league.calendar_revision,clubRevision:club.club_revision };
}

function estimate(task: Scouting["tasks"][number] | undefined, day: number): ScoutEstimate | null {
  const report = task?.report;
  return task && task.due <= day && report ? {overallEstimate:report.overall,potentialRange:[report.low,report.high]} : null;
}

async function targets<Context>(client: PoolClient, scope: ReadScope<Context>, league: LeagueScope, club: OwnScope) {
  const {rows:[row]} = await client.query<{academy: Academy | null}>(
    "select state->'academy' as academy from sbl_private.club_command_states where league_id=$1 and club_id=$2",
    [league.id,club.id],
  );
  const academy = academyRoster({academy:row?.academy ?? undefined,clubId:club.template_id},true);
  const market = await marketCatalog(client,league.id);
  return new Map<string,MarketPlayer>([
    ...market.map(player=>[player.id,marketItem(scope,league.id,player)] as const),
    ...academy.map(({profile})=>[profile.id,marketItem(scope,league.id,profile,club.id)] as const),
  ]);
}

export class ClubReads<Context> {
  constructor(private readonly scope: ReadScope<Context>) {}

  roster(context: Context, league: string, club: string, options: Paging = {}): Promise<ClubPage<OwnedPlayer>|null> {
    return this.contractPage(context,league,club,options,false);
  }

  contractHistory(context: Context, league: string, club: string, options: Paging = {}): Promise<ClubPage<DepartedPlayer>|null> {
    return this.contractPage(context,league,club,options,true);
  }

  private contractPage<H extends boolean>(
    context: Context, leagueRef: string, clubRef: string, options: Paging, history: H,
  ): Promise<ClubPage<H extends true ? DepartedPlayer : OwnedPlayer>|null> {
    const page = pageWindow(options);
    if (!page) return Promise.resolve(null);
    return this.scope.club(context,leagueRef,clubRef,async (client,league,club)=>{
      // Only the requested contracts cross from PostgreSQL, never the full
      // departed array or club snapshot. Dates are the two payroll inputs.
      const {rows} = await client.query<{ item: OwnedContract | Departure; start_day: number|null; assumed: string[]|null; transfer_day:number|null }>(
        `select item,(p.state #>> '{payroll,startDay}')::int as start_day,
           p.state #> '{payroll,assumedPlayers}' as assumed,(p.state->>'transferStartDay')::int as transfer_day
         from sbl_private.club_command_states p
         cross join lateral jsonb_array_elements(p.state->$3::text) with ordinality as records(item,idx)
         where p.league_id=$1 and p.club_id=$2 order by idx ${history?"desc":"asc"} limit $4 offset $5`,
        [league.id,club.id,history?"departed":"contracts",page.limit+1,page.offset],
      );
      const items = rows.map(row=>{
        const departure = "contract" in row.item ? row.item : null;
        const contract = "contract" in row.item ? row.item.contract : row.item;
        const source = resolveContractPlayer(contract);
        const dates: Pick<Dates,"transferStartDay"> & {payroll?: Pick<Payroll,"startDay"|"assumedPlayers">} = {
          transferStartDay:row.transfer_day ?? undefined,
          payroll:row.start_day===null ? undefined : {startDay:row.start_day,assumedPlayers:row.assumed ?? undefined},
        };
        const day = departure?.day ?? league.virtual_day;
        const owned: OwnedPlayer = {
          ref:this.scope.ref("instance",league.id,contract.instance?.id ?? contract.playerId,club.id),
          name:contract.fullName,positions:[...(source?.positions ?? [])],
          overall:contract.instance ? instanceOverall(contract.instance) : source?.overallRating ?? null,
          fitness:contract.fitness,injured:contract.injuryStatus==="injured",
          contract:{signedAt:contract.signedAt,expiresOn:contractEnd(dates,contract,day),
            monthlyWageEUR:currentWage(dates,contract,day),signingFeeEUR:contract.signingFeeEUR},
        };
        return (departure ? {...owned,leftOn:departure.day,reason:departure.reason} : owned) as H extends true ? DepartedPlayer : OwnedPlayer;
      });
      return {...pageOf(items,page),...versions(league,club)};
    });
  }

  finances(context: Context, leagueRef: string, clubRef: string, options: Paging = {}): Promise<Finances|null> {
    const page = pageWindow(options);
    if (!page) return Promise.resolve(null);
    return this.scope.club(context,leagueRef,clubRef,async (client,league,club)=>{
      const {rows:[balance]} = await client.query<{cash_minor:string;reserved_minor:string;arrears_minor:string}>(
        "select cash_minor,reserved_minor,arrears_minor from sbl_private.club_balances where league_id=$1 and club_id=$2",
        [league.id,club.id],
      );
      if (!balance) return null;
      const {rows} = await client.query<LedgerItem>(
        `select virtual_day as day,category,amount_minor as "amountMinor" from sbl_private.ledger_entries
         where league_id=$1 and club_id=$2 order by virtual_day desc,event_id,leg_no limit $3 offset $4`,
        [league.id,club.id,page.limit+1,page.offset],
      );
      const available = BigInt(balance.cash_minor)-BigInt(balance.reserved_minor)-BigInt(ECONOMY_CONFIG.operatingReserveEUR)*BigInt(100);
      return {...pageOf(rows.map(({day,category,amountMinor})=>({day,category,amountMinor})),page),...versions(league,club),
        cashMinor:balance.cash_minor,reservedMinor:balance.reserved_minor,arrearsMinor:balance.arrears_minor,availableMinor:available.toString()};
    });
  }

  scouting(context: Context, leagueRef: string, clubRef: string, options: Paging = {}): Promise<ClubPage<ScoutItem>|null> {
    const page = pageWindow(options);
    if (!page) return Promise.resolve(null);
    return this.scope.club(context,leagueRef,clubRef,async (client,league,club)=>{
      const known = await targets(client,this.scope,league,club);
      const tasks = await this.scoutTasks(client,league.id,club.id,page,[...known.keys()]);
      const items = tasks.flatMap(task=>{
        const player = known.get(task.playerId);
        return player ? [{player,due:task.due,estimate:estimate(task,league.virtual_day)}] : [];
      });
      return {...pageOf(items,page),...versions(league,club)};
    });
  }

  compare(context: Context, leagueRef: string, clubRef: string, refs: readonly string[]): Promise<{
    clubRevision: string; calendarRevision: string; players: (MarketPlayer & {estimate: ScoutEstimate | null})[];
  }|null> {
    if (!Array.isArray(refs) || !refs.length || refs.length>8 || refs.some(ref=>typeof ref!=="string" || !/^[\w-]{43}$/.test(ref))) return Promise.resolve(null);
    const requested = [...new Set(refs)];
    return this.scope.club(context,leagueRef,clubRef,async (client,league,club)=>{
      const known = await targets(client,this.scope,league,club);
      const byRef = new Map([...known].map(([id,player])=>[player.ref,{id,player}]));
      const selected = requested.map(ref=>byRef.get(ref));
      if (selected.some(row=>!row)) return null;
      const tasks = await this.scoutTasks(client,league.id,club.id,null,selected.map(row=>row!.id),league.virtual_day);
      return {...versions(league,club),players:selected.map(row=>({
        ...row!.player,estimate:estimate(tasks.find(task=>task.playerId===row!.id),league.virtual_day),
      }))};
    });
  }

  academy(context: Context, leagueRef: string, clubRef: string, options: Paging = {}): Promise<ClubPage<AcademyItem>|null> {
    const page = pageWindow(options);
    if (!page) return Promise.resolve(null);
    return this.scope.club(context,leagueRef,clubRef,async (client,league,club)=>{
      const {rows:[row]} = await client.query<{academy:Academy|null}>(
        "select state->'academy' as academy from sbl_private.club_command_states where league_id=$1 and club_id=$2",[league.id,club.id],
      );
      const roster = academyRoster({clubId:club.template_id,academy:row?.academy ?? undefined}).slice(page.offset,page.offset+page.limit+1);
      const tasks = await this.scoutTasks(client,league.id,club.id,null,roster.map(p=>p.profile.id),league.virtual_day);
      const items = roster.map(p=>({...marketItem(this.scope,league.id,p.profile,club.id),fitness:p.fitness,injured:p.injuryStatus==="injured",
        estimate:estimate(tasks.find(task=>task.playerId===p.profile.id),league.virtual_day)}));
      return {...pageOf(items,page),...versions(league,club)};
    });
  }

  lineup(context: Context, leagueRef: string, clubRef: string): Promise<OwnLineup|null> {
    return this.scope.club(context,leagueRef,clubRef,async (client,league,club)=>{
      const {rows:[row]} = await client.query<{nominated:string[];tactics:TacticsPlan|null;ids:{playerId:string;instanceId:string|null}[]}>(
        `select p.state->'confirmedMatchday' as nominated,p.state->'tactics' as tactics,
          (select coalesce(jsonb_agg(jsonb_build_object('playerId',c->>'playerId','instanceId',c #>> '{instance,id}')),'[]')
           from jsonb_array_elements(p.state->'contracts') c) as ids
         from sbl_private.club_command_states p where p.league_id=$1 and p.club_id=$2`,[league.id,club.id],
      );
      if (!row) return null;
      const refs = new Map(row.ids.map(c=>[c.playerId,this.scope.ref("instance",league.id,c.instanceId ?? c.playerId,club.id)]));
      const tactics = row.tactics;
      const {tempo,offense,defense,intensity} = tactics?.settings ?? {};
      return {...versions(league,club),nominated:row.nominated.flatMap(id=>refs.has(id)?[refs.get(id)!]:[]),tactics:tactics ? {
        settings:{tempo:tempo!,offense:offense!,defense:defense!,intensity:intensity!},
        starters:Object.fromEntries(POSITIONS.map(position=>[position,refs.get(tactics.starters[position]) ?? null])) as NonNullable<OwnLineup["tactics"]>["starters"],
        rotation:tactics.rotation.flatMap(entry=>{
          const player = refs.get(entry.playerId);
          const {PG,SG,SF,PF,C} = entry.minutes;
          return player ? [{player,minutes:{PG,SG,SF,PF,C}}] : [];
        }),
      }:null};
    });
  }

  private async scoutTasks(client: PoolClient, leagueId: string, clubId: string, page: Window|null, ids: string[], completedDay?: number) {
    // When comparing, return at most the latest completed task for each
    // requested identity. Pending reports enter the ordinary scouting page.
    const {rows} = await client.query<{task:Scouting["tasks"][number]}>(
      `select task from sbl_private.club_command_states p
       cross join lateral jsonb_array_elements(p.state #> '{scouting,tasks}') with ordinality as t(task,idx)
       where p.league_id=$1 and p.club_id=$2 and task->>'playerId'=any($3::text[])
        ${completedDay!==undefined ? "and task ? 'report' and (task->>'due')::int <= $6" : ""}
       ${page ? "order by idx desc limit $4 offset $5" :
         "and not exists (select 1 from jsonb_array_elements(p.state #> '{scouting,tasks}') with ordinality newer(item,n) where n>idx and item->>'playerId'=task->>'playerId' and item ? 'report' and (item->>'due')::int <= $6) order by idx desc limit $4 offset $5"}`,
      completedDay!==undefined ? [leagueId,clubId,ids,ids.length,0,completedDay] :
        [leagueId,clubId,ids,page!.limit+1,page!.offset],
    );
    return rows.map(row=>row.task);
  }
}
