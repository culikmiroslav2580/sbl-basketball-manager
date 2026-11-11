import gameEligibility from "./game-eligibility.json";
import { verifiedSeed } from "./verified-seed";
import { workingRoster } from "./working-roster";
import { RATING_AS_OF, RATING_MODEL_VERSION, ratePlayer } from "../../lib/players/ratings";
import { quotePlayer } from "../../lib/players/economy";
import type { Player, RawPlayer } from "../../lib/players/types";

export const PLAYER_CATALOG_VERSION = "sbl-2026-27-roster-2.1";
// User-confirmed roster facts are separate from publicly sourced statistics.
// Existing profile/contract IDs win; original CSV IDs remain available as sourceRosterId.
const ratedPlayers: Player[] = workingRoster.candidates.map((candidate) => {
  const sourced = verifiedSeed.players.find(player => player.id === candidate.linkedPlayerId);
  const raw: RawPlayer = sourced ?? {
    id: candidate.sourceId, fullName: candidate.reported.fullName,
    birthDate: null, nationality: candidate.reported.nationality || null,
    foreignPlayerStatus: { status: "unknown", sourceReferenceId: null },
    heightCm: null, positions: [], realWorldClubId: candidate.mappedClubId, season: "2026/27",
    sourceReferences: [], stats: candidate.stats, statsContext: null,
    notes: ["Meno, klub a národnosť: používateľom potvrdený CSV podklad. Verejné zdroje štatistík zatiaľ nedoplnené."],
  };
  const identity = {
    ...raw, fullName: candidate.reported.fullName, realWorldClubId: candidate.mappedClubId,
    gameEligibility: gameEligibility[candidate.sourceId as keyof typeof gameEligibility] as Player["gameEligibility"],
    sourceRosterId: candidate.sourceId, rosterConfidence: "user-confirmed" as const,
    // Preserve publicly sourced nationality on existing profiles; retain CSV spelling in the source artifact.
    captain: { selected: candidate.captainMetadata.selected, origin: candidate.captainMetadata.origin },
  };
  const ratings = ratePlayer(identity);
  return { ...identity, ...ratings, ...quotePlayer({ ...identity, ...ratings }),
    modelVersion: RATING_MODEL_VERSION, catalogVersion: PLAYER_CATALOG_VERSION,
    ratingAsOf: RATING_AS_OF, morale: 70, fitness: 90, injuryStatus: "unknown" };
});

// Resolve equal negotiating demands in stable ID order, independent of rendered sort or career.
// Adjust only unrounded BASES. Captain premiums are still applied exactly once by quotePlayer.
const usedValues = new Set<number>();
const usedWages = new Set<number>();
export const playerCatalog: Player[] = [...ratedPlayers].sort((a, b) => a.id.localeCompare(b.id, "en")).map(player => {
  const pricingAdjustment = { valueEUR: 0, wageEUR: 0 };
  let quote = quotePlayer({ ...player, pricingAdjustment });
  while (usedValues.has(quote.marketValueEUR)) {
    pricingAdjustment.valueEUR += 1;
    quote = quotePlayer({ ...player, pricingAdjustment });
  }
  while (usedWages.has(quote.monthlyWageEUR)) {
    pricingAdjustment.wageEUR += 10;
    quote = quotePlayer({ ...player, pricingAdjustment });
  }
  usedValues.add(quote.marketValueEUR); usedWages.add(quote.monthlyWageEUR);
  return { ...player, pricingAdjustment, ...quote };
});
