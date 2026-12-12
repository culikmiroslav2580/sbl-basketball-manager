import { visiblePotential } from "../lib/scouting";
import type { CampaignCareer } from "../lib/career-state";
import { resolveCatalogPlayer } from "../lib/players/generation";
import { ATTRIBUTE_KEYS, type OwnedContract, type Player } from "../lib/players/types";
import { currentProfile, instanceHistory } from "../lib/players/instances";
import { attributeLabels } from "../lib/players/labels";
import { potentialLabel } from "../lib/players/potential";
import { playerRoles } from "../lib/players/wellbeing";
import { PlayerWellbeing } from "./player-wellbeing";
import { DevelopmentHistory } from "./development-history";
import { leagueMatchReports } from "../lib/competition/league-play";

export function PlayerInstancePanel({ player, contract, career }: { player: Player; contract: OwnedContract; career: CampaignCareer }) {
  const source = resolveCatalogPlayer(player.id) ?? player;
  const current = currentProfile(source, contract.instance);
  const games = [...(career.simulation?.results ?? []), ...leagueMatchReports(career)];
  const rounds = new Map(games.map(game => [game.fixtureId, game.round]));
  const history = instanceHistory(contract, games);
  const totals = (["minutes", "points", "assists", "rebounds", "steals", "blocks", "turnovers"] as const)
    .map(key => history.reduce((sum, line) => sum + line[key], 0));
  return <section className="game-panel mt-5 p-5 sm:p-7">
    <h2 className="text-xl font-extrabold text-white">Hráč v tvojej kariére</h2>
    <p className="mt-3 text-sm text-primary">Katalógové OVR {source.overallRating} · Pri podpise {contract.instance?.baseOVR ?? source.overallRating} · Aktuálne herné OVR {current.overallRating}</p>
    <p className="mt-2 text-sm text-muted">Herný potenciál inštancie {potentialLabel(visiblePotential(career, source))}. Odhad budúceho vývoja je neistý.</p>
    <ul className="mt-4 grid grid-cols-2 gap-3 text-xs text-muted sm:grid-cols-4">
      {["Zápasy", "Minúty", "Body", "Asistencie", "Doskoky", "Zisky", "Bloky", "Straty"].map((label, index) =>
        <li key={label} className="border border-line bg-surface p-3">{label}<strong className="mt-2 block text-primary">{index === 0 ? history.length : Number(totals[index - 1].toFixed(2))}</strong></li>)}
    </ul>
    <PlayerWellbeing contract={contract} day={career.calendar.day} role={playerRoles(career.contracts).get(contract.playerId) ?? 4} />
    <details className="mt-5"><summary className="cursor-pointer text-sm font-bold text-primary">Rozvoj atribútov a vývoj OVR</summary>
      <table className="mt-3 w-full table-fixed text-left text-xs text-muted">
        <thead><tr className="border-b border-line text-primary"><th scope="col" className="w-2/5 py-2">Atribút</th><th scope="col">Pri podpise</th><th scope="col">Teraz</th><th scope="col">Rozdiel</th></tr></thead>
        <tbody>{ATTRIBUTE_KEYS.map((key, index) => {
          if (key === "potential") return null;
          const base = contract.instance?.base[index] ?? source.attributes[key].value;
          const value = current.attributes[key].value;
          const delta = value - base;
          return <tr key={key} className="border-b border-line"><th scope="row" className="py-2 font-medium">{attributeLabels[key]}</th>
            <td>{base}</td><td>{value}</td><td className={delta > 0 ? "text-success" : undefined}>{delta > 0 ? "+" : ""}{delta}</td></tr>;
        })}</tbody>
      </table>
      <DevelopmentHistory milestones={contract.instance?.development?.training?.milestones} />
    </details>
    <details className="mt-5"><summary className="cursor-pointer text-sm font-bold text-primary">História výkonov</summary>
      <ol className="mt-4 space-y-2 text-xs text-muted">{history.map(line => <li key={line.fixtureId}>{line.fixtureId.startsWith("league:") ? "Liga" : "Príprava"} · {rounds.get(line.fixtureId)}. kolo · {line.minutes} min · {line.points} bodov · {line.assists} asistencií · {line.rebounds} doskokov · {line.steals} ziskov · {line.blocks} blokov · {line.turnovers} strát</li>)}</ol>
    </details>
  </section>;
}
