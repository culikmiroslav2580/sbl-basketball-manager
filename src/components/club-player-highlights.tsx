import { visiblePotential } from "../lib/scouting";
import Link from "next/link";
import { careerRosterCatalog } from "../lib/players/generation";
import { playerCatalog } from "../data/players/catalog";
import { careerHighlights, clubHighlights, type Highlight } from "../lib/players/club-highlights";
import { documentedPlayerAge, potentialLabel, resolvePotential } from "../lib/players/potential";
import type { CampaignCareer } from "../lib/career-state";
import type { Player } from "../lib/players/types";
import { PlayerJersey } from "./player-jersey";

function catalogEntry(player: Player | null, reason: string): Highlight | null {
  return player && { player, potential: resolvePotential(player), growth: null, reason };
}

function Highlights({ catalog, star, prospect }: { catalog: boolean; star: Highlight | null; prospect: Highlight | null }) {
  const title = catalog ? "Katalógový klub" : "Tvoje mužstvo";
  return <section aria-label={title} className="mt-6">
    <h2 className="text-xl font-extrabold text-white">{title}</h2>
    <p className="mt-2 text-xs leading-6 text-muted">{catalog
      ? "Výber z potvrdenej reálnej súpisky a dostupných športových štatistík."
      : "Výber zo zmluvných hráčov tejto kariéry."}</p>
    <div className="mt-4 grid gap-4 xl:grid-cols-2">
      {([{ kind: "star", name: "Star Player", entry: star }, { kind: "prospect", name: "Top Prospect", entry: prospect }] as const)
        .map(({ kind, name, entry }) => <article key={kind} {...(catalog ? { "data-club-highlight": kind } : { "data-career-highlight": kind })}
          className="game-panel min-w-0 border-t-2 border-t-brand p-5 sm:p-7">
          <h3 className="eyebrow text-accent-light">{name}</h3>
          {!entry ? <p className="mt-4 text-sm leading-7 text-muted">{kind === "prospect"
            ? "Prospekt zatiaľ neurčený. Výber vyžaduje doložený vek do 23 rokov a dostatočné údaje pre herný model."
            : "Hviezda zatiaľ neurčená."}</p> : <HighlightContent entry={entry} catalog={catalog} />}
        </article>)}
    </div>
  </section>;
}

function HighlightContent({ entry, catalog }: { entry: Highlight; catalog: boolean }) {
  const { player, potential, growth, reason } = entry;
  const age = documentedPlayerAge(player);
  return <>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <PlayerJersey name={player.fullName} />
      <div className="min-w-0 flex-1">
        <Link href={`/hra/hraci/${player.id}`} className="break-words text-lg font-extrabold text-white hover:underline">{player.fullName}</Link>
        <p className="mt-1 text-xs text-muted">{age === null ? "Vek neoverený" : `${age} rokov pri štarte sezóny`}</p>
      </div>
    </div>
    <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-line py-3 text-xs">
      <div><dt className="text-muted">{catalog ? "Katalógové OVR" : "Aktuálne OVR"}</dt><dd className="mt-1 text-lg font-bold text-white">{player.overallRating}</dd></div>
      <div><dt className="text-muted">Herný potenciál</dt><dd className="mt-1 font-bold text-primary">{potentialLabel(potential)}</dd></div>
      {growth !== null && <div><dt className="text-muted">Progres od podpisu</dt><dd className="mt-1 font-bold text-primary">{growth >= 0 ? "+" : ""}{growth} OVR</dd></div>}
    </dl>
    <p className="mt-3 text-xs leading-6 text-muted">{reason}</p>
    {catalog && !!player.statsSeason?.gamesPlayed && <dl className="mt-3 grid grid-cols-3 gap-3 text-xs">
      {([["points", "Body"], ["rebounds", "Doskoky"], ["assists", "Asistencie"]] as const).map(([field, label]) => {
        const value = player.statsSeason?.[field];
        return <div key={field}><dt className="text-muted">{label} / zápas</dt>
          <dd className="mt-1 font-bold text-primary">{value == null ? "—" : (value / player.statsSeason!.gamesPlayed!).toFixed(1)}</dd></div>;
      })}
    </dl>}
  </>;
}

export function ClubPlayerHighlights({ clubId }: { clubId: string }) {
  const selection = clubHighlights(clubId, playerCatalog);
  return <Highlights catalog
    star={catalogEntry(selection.star, selection.starProvisional
      ? "Predbežný výber podľa najvyššieho dostupného katalógového OVR."
      : "Najvyššie OVR medzi hráčmi s dostatočnou športovou vzorkou.")}
    prospect={catalogEntry(selection.prospect, "Doložený vek do 23 rokov a najvyššia vhodná hranica herného rozvoja.")} />;
}

export function CareerPlayerHighlights({ career, compact = false }: { career: CampaignCareer; compact?: boolean }) {
  const selection=careerHighlights(career.contracts,careerRosterCatalog(career));
  for (const entry of [selection.star,selection.prospect]) if(entry) entry.potential=visiblePotential(career,entry.player);
  if (compact) return <section className="manager-panel" aria-labelledby="manager-players">
    <div className="manager-panel-heading">
      <h2 id="manager-players" className="manager-panel-title">Tvoje mužstvo</h2>
      <Link href="/hra/supiska" className="manager-text-link">Súpiska a trh</Link>
    </div>
    <div className="manager-highlight-list">
      {([{kind:"star", title:"Hviezda tímu", entry:selection.star},
        {kind:"prospect", title:"Talent na rozvoj", entry:selection.prospect}] as const).map(({kind,title,entry}) =>
        <article className="manager-highlight" key={kind} data-career-highlight={kind}>
          <h3>{title}</h3>
          {entry ? <>
            <div className="manager-highlight-player">
              <div>
                <Link href={`/hra/hraci/${entry.player.id}`}>{entry.player.fullName}</Link>
                <p>{entry.player.positions.join(" / ")}</p>
              </div>
              <p className="manager-rating"><strong>{entry.player.overallRating}</strong><span>OVR</span></p>
            </div>
            <p className="manager-highlight-detail">{kind === "prospect" ? `Herný potenciál ${potentialLabel(entry.potential)}` : entry.reason}</p>
            {entry.growth !== null && entry.growth !== 0 && <p className="manager-highlight-detail">Od podpisu {entry.growth >= 0 ? "+" : ""}{entry.growth} OVR</p>}
          </> : <p className="manager-highlight-detail">{kind === "prospect" ? "Zatiaľ bez vhodného hráča s doloženým vekom." : "Hviezda tímu zatiaľ neurčená."}</p>}
        </article>)}
    </div>
  </section>;
  return <Highlights catalog={false} {...selection} />;
}
