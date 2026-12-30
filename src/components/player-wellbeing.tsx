import { INJURY_LEVELS, PLAYER_ROLES, WELLBEING } from "../data/player-wellbeing";
import { gameDate, gameDateLabel } from "../lib/game-calendar";
import { latestInjury, playerWellbeing, returning, unavailable } from "../lib/players/wellbeing-state";
import { playingTimeStatus } from "../lib/players/playing-time";
import type { OwnedContract } from "../lib/players/types";

const moraleReasons = [
  "Zatiaľ bez výraznej zmeny.", "Výhra tímu.", "Prehra tímu.", "Vyššia minutáž vzhľadom na rolu.",
  "Nižšia minutáž vzhľadom na rolu.", "Opakované vynechanie nominácie.",
];
const formReasons = ["Výkon blízky očakávaniu.", "Silný výkon na hernej pozícii.",
  "Slabší výkon na hernej pozícii.", "Minutáž pod očakávaním roly."];

export function healthLabel(contract: OwnedContract, day: number) {
  const injury = latestInjury(contract);
  if (unavailable(contract)) {
    if (!injury) return "Nedostupný · starší záznam bez termínu";
    return `${INJURY_LEVELS[injury[2]].label} zranenie · návrat ${gameDateLabel(injury[1], { dateStyle: "medium" })}`;
  }
  return returning(contract, day) ? "Postupný návrat" : "Spôsobilý";
}

export function PlayerWellbeing({ contract, day, role, compact = false }: { contract: OwnedContract; day: number; role: number; compact?: boolean }) {
  const [, form, morale, , omissions, reason, ratings, , latestMinutes] = playerWellbeing(contract);
  const expected = PLAYER_ROLES[role];
  const last = ratings.at(-1);
  const time=playingTimeStatus(contract);
  const satisfaction = unavailable(contract) ? "Zdravotná absencia" : latestMinutes < 0 ? "Bez hodnotenia"
    : omissions > 0 ? `Mimo nominácie (${omissions}${omissions === WELLBEING.morale.maxOmittedStreak ? "+" : ""})`
      : latestMinutes + WELLBEING.morale.meaningfulChange < expected.minutes ? "Pod očakávaním" : "Napĺňa očakávania";
  return <div className={compact ? "min-w-0" : "mt-5 border-t border-line pt-4"}>
    <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
      {[
        ["Forma", `${form} / 100`], ["Morálka", `${morale} / 100`],
        ["Rola", `${expected.label} · ${expected.minutes} min`],
        ["Zdravotný stav", healthLabel(contract, day)],
        ["Spokojnosť s minutážou", time?`${time.score}/100 · ${time.label}`:satisfaction],
        ...(time?[["Herný čas",`${time.average.toFixed(1)} / ${time.target} min · ${time.count} záp.`]]:[]),
      ].map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-muted">{label}</dt><dd className="mt-1 break-words font-bold text-primary">{value}</dd>
      </div>)}
    </dl>
    {time?.requestDay!==undefined&&<p className="mt-2 text-xs font-bold text-accent-light">Žiadosť o prestup od {gameDateLabel(time.requestDay)}. Tri zápasy s dostatočnou minutážou môžu hráča presvedčiť, aby zostal.</p>}
    <details className="mt-3">
      <summary className="min-h-8 cursor-pointer text-xs font-bold text-primary">Posledných päť hodnotení</summary>
      <p className="text-xs leading-6 text-muted">
        Forma: {last ? (day - last[0] > WELLBEING.form.idleGraceDays ? "Po neaktivite smeruje k 50." : formReasons[last[4]]) : "Zatiaľ bez odohraného zápasu."}
        {" "}Morálka: {moraleReasons[reason] ?? moraleReasons[0]}
      </p>
      {last && <ol className="mt-2 divide-y divide-line">
        {[...ratings].reverse().map(([date, score, minutes, matchRole, why], index) =>
          <li key={index} className="py-2 text-xs leading-6 text-muted">
            <time dateTime={gameDate(date)}>{gameDateLabel(date, { dateStyle: "medium" })}</time>
            {" · "}<strong className="text-primary">{score}/100</strong>
            {" · "}{minutes} min · {PLAYER_ROLES[matchRole].label}. {formReasons[why]}
          </li>)}
      </ol>}
    </details>
  </div>;
}
