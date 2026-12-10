import { currentProfile, type PlayerInstance } from "./instances";
import { isDocumentedYoung, resolvePotential, type Potential } from "./potential";
import type { OwnedContract, Player } from "./types";
import { playerWellbeing } from "./wellbeing-state";

export type Highlight = {
  player: Player;
  potential: Potential;
  growth: number | null;
  reason: string;
};

function eligibleProspect(player: Player, potential: Potential) {
  return isDocumentedYoung(player) && potential[3] === 1 && potential[2] >= player.overallRating + 3;
}

function topProspect(players: Highlight[], starId: string | undefined) {
  return players.filter(row => row.player.id !== starId && eligibleProspect(row.player, row.potential))
    .sort((a, b) => b.potential[2] - a.potential[2]
      || (b.potential[2] - b.player.overallRating) - (a.potential[2] - a.player.overallRating)
      || (b.player.confidence ?? 0) - (a.player.confidence ?? 0) || a.player.id.localeCompare(b.player.id))[0] ?? null;
}

function projection(player: Player, current: Player, instance?: PlayerInstance) {
  return { player: current, potential: resolvePotential(player, instance),
    growth: instance ? current.overallRating - instance.baseOVR : null };
}

export function clubHighlights(clubId: string, catalog: readonly Player[]) {
  const roster = catalog.filter(p => p.realWorldClubId === clubId && p.isActive !== false);
  const ranked = roster.sort((a, b) => b.overallRating - a.overallRating || (b.confidence ?? 0) - (a.confidence ?? 0)
    || (b.statsSeason?.minutes ?? 0) - (a.statsSeason?.minutes ?? 0) || a.id.localeCompare(b.id));
  const qualified = ranked.filter(p => p.performance && !p.performance.provisional);
  const star = qualified[0] ?? ranked.find(p => (p.confidence ?? 0) > 0) ?? null;
  const row = topProspect(ranked.map(player => ({ ...projection(player, player),
    reason: "Doložený vek do 23 rokov, dostatočná športová vzorka a najvyššia vhodná hranica herného rozvoja." })), star?.id);
  return { star, prospect: row?.player ?? null, starProvisional: qualified.length === 0 };
}

export function careerHighlights(contracts: readonly OwnedContract[], catalog: readonly Player[]) {
  const players = new Map(catalog.map(player => [player.id, player]));
  const candidates = contracts.flatMap(contract => {
    const source = players.get(contract.playerId);
    if (!source) return [];
    const current = currentProfile(source, contract.instance);
    const ratings = playerWellbeing(contract)[6];
    const recent = ratings.reduce((sum, row) => sum + row[1] - 50, 0) / (ratings.length + 2);
    return [{
      ...projection(source, current, contract.instance),
      rank: current.overallRating + recent * .22,
      reason: ratings.length ? `Výber podľa aktuálneho OVR a posledných ${ratings.length} zápasových známok.`
        : "Výber podľa aktuálneho OVR. Herné zápasové známky sa doplnia po odohraní zápasov.",
    }];
  });
  const star = [...candidates].sort((a, b) => b.rank - a.rank || b.player.overallRating - a.player.overallRating
    || a.player.id.localeCompare(b.player.id))[0] ?? null;
  const prospect = topProspect(candidates, star?.player.id);
  return { star, prospect: prospect ? { ...prospect,
    reason: "Doložený vek do 23 rokov, dostatočná športová vzorka a priestor na rast oproti aktuálnemu OVR." } : null };
}
