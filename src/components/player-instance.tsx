import type { CampaignCareer } from "../lib/career-state";
import { playerCatalog } from "../data/players/catalog";
import { ATTRIBUTE_KEYS, type OwnedContract, type Player } from "../lib/players/types";
import { currentProfile, instanceHistory } from "../lib/players/instances";
import { attributeLabels } from "../lib/players/labels";
import { leagueMatchReports } from "../lib/competition/league-play";

export function PlayerInstancePanel({ player, contract, career }: { player: Player; contract: OwnedContract; career: CampaignCareer }) {
  const source = playerCatalog.find(item => item.id === player.id) ?? player;
  const current = currentProfile(source, contract.instance);
  const games = [...(career.simulation?.results ?? []), ...leagueMatchReports(career)];
  const rounds = new Map(games.map(game => [game.fixtureId, game.round]));
  const history = instanceHistory(contract, games);
  const totals = (["minutes", "points", "assists", "rebounds", "steals", "blocks", "turnovers"] as const)
    .map(key => history.reduce((sum, line) => sum + line[key], 0));
  return <section className="game-panel mt-5 p-5 sm:p-7">
    <h2 className="text-xl font-extrabold text-white">Hráč v tvojej kariére</h2>
    <p className="mt-3 text-sm text-primary">Katalógové OVR {source.overallRating} · Pri podpise {contract.instance?.baseOVR ?? source.overallRating} · Aktuálne herné OVR {current.overallRating}</p>
    <ul className="mt-4 grid grid-cols-2 gap-3 text-xs text-muted sm:grid-cols-4">
      {["Zápasy", "Minúty", "Body", "Asistencie", "Doskoky", "Zisky", "Bloky", "Straty"].map((label, index) =>
        <li key={label} className="border border-line bg-surface p-3">{label}<strong className="mt-2 block text-primary">{index === 0 ? history.length : Number(totals[index - 1].toFixed(2))}</strong></li>)}
    </ul>
    <details className="mt-5"><summary className="cursor-pointer text-sm font-bold text-primary">Herné atribúty a história výkonov</summary>
      <ul className="mt-3 grid gap-2 text-xs text-muted sm:grid-cols-2">{ATTRIBUTE_KEYS.filter(key => key !== "potential").map(key =>
        <li key={key}>{attributeLabels[key]} · katalóg {source.attributes[key].value} · aktuálne {current.attributes[key].value}</li>)}</ul>
      <ol className="mt-4 space-y-2 text-xs text-muted">{history.map(line => <li key={line.fixtureId}>{line.fixtureId.startsWith("league:") ? "Liga" : "Príprava"} · {rounds.get(line.fixtureId)}. kolo · {line.minutes} min · {line.points} bodov · {line.assists} asistencií · {line.rebounds} doskokov · {line.steals} ziskov · {line.blocks} blokov · {line.turnovers} strát</li>)}</ol>
    </details>
  </section>;
}
