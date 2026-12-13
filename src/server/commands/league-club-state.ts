import { PLAYER_CATALOG_VERSION } from "../../data/players/catalog";
import { CURRENT_ECONOMY_RULES } from "../../data/economy-calibration";
import { parseCampaign, type CampaignCareer, type SharedCareerCompetition } from "../../lib/career-state";
import { allContracts } from "../../lib/players/contract-history";
import type { GenerationState } from "../../lib/players/generation";

const clubFields = [
  "contracts",
  "departed",
  "confirmedMatchday",
  "tactics",
  "payroll",
  "commercial",
  "transferStartDay",
  "lifecycleStart",
  "development",
  "academy",
  "scouting",
  "staff",
  "economy",
  "condition",
] as const;

export type ClubState = Pick<CampaignCareer, (typeof clubFields)[number]> & {
  teamEnergy: number;
};

export function clubState(career: CampaignCareer): ClubState {
  return Object.assign(
    { teamEnergy: career.calendar.teamEnergy },
    Object.fromEntries(clubFields.map((key) => [key, career[key]])),
  ) as ClubState;
}

export type ClubCommandSource = {
  state: ClubState;
  career_id: string;
  template_id: string;
  phase: string;
  virtual_day: number;
  season_id: string | null;
  first_year: number | null;
  calendar_revision: string;
  club_revision: string;
  catalog_version: string;
  economy_version: string | null;
  generation: GenerationState | null;
  started_at: Date;
  preparation_days: number[];
  cash_minor: string;
  opening_minor: string;
  match_cash_minor?: string;
};

export function euros(minor: string): number {
  const cents = BigInt(minor);
  const amount = Number(cents / BigInt(100));
  if (cents % BigInt(100) !== BigInt(0) || !Number.isSafeInteger(amount)) {
    throw new Error("Club cash is outside the domain currency format");
  }
  return amount;
}

export function materializeClub(source: ClubCommandSource, sport?: SharedCareerCompetition["sport"]): CampaignCareer {
  if (
    source.first_year === null ||
    source.catalog_version !== PLAYER_CATALOG_VERSION ||
    source.economy_version !== `economy${CURRENT_ECONOMY_RULES}`
  ) {
    throw new Error("Unsupported league catalog, season or economy version");
  }
  const { teamEnergy, ...club } = source.state;
  const revision = Number(source.club_revision);
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new Error("Invalid club revision");
  const career = parseCampaign(
    JSON.stringify({
      ...club,
      version: 3,
      mode: "campaign",
      careerId: source.career_id,
      clubId: source.template_id,
      revision,
      season: `${source.first_year}/${String(source.first_year + 1).slice(-2)}`,
      ...(source.generation && source.generation.firstYear <= source.first_year
        ? { generation: source.generation }
        : {}),
      initialBudgetEur: euros(source.opening_minor),
      budgetEur: euros(source.cash_minor),
      startedAt: source.started_at.toISOString(),
      catalogVersion: source.catalog_version,
      economyRules: CURRENT_ECONOMY_RULES,
      calendar: {
        version: 1,
        day: source.virtual_day,
        teamEnergy,
        matchDays: source.preparation_days,
      },
      transactions: allContracts(club).map(
        ({ playerId, signingFeeEUR, signedAt }) => ({
          type: "signing",
          playerId,
          amountEUR: signingFeeEUR,
          date: signedAt,
        }),
      ),
    }),
    sport && { sport, matchCashEUR: euros(source.match_cash_minor ?? "0") },
  );
  if (
    !career?.payroll ||
    !career.commercial ||
    career.transferStartDay === undefined
  ) {
    throw new Error("Invalid authoritative league club");
  }
  return career;
}
