import { gameDate, gameDateLabel } from "../lib/game-calendar";
import { attributeLabels } from "../lib/players/labels";
import { milestoneAttributes, type DevelopmentMilestone } from "../lib/players/training-state";

export function DevelopmentHistory({ milestones = [] }: { milestones?: readonly DevelopmentMilestone[] }) {
  if (!milestones.length) return <p className="mt-3 text-xs text-muted">Zatiaľ bez získaných atribútov.</p>;
  return <ol className="mt-3 divide-y divide-line">
    {[...milestones].reverse().map(([day, match, ovr, gained], index) => <li key={index} className="py-2 text-xs leading-6 text-muted">
      <time dateTime={gameDate(day)}>{gameDateLabel(day)}</time>
      {" · "}{match ? "Zápas" : "Tréning"}{" · "}
      <strong className="text-primary">OVR {ovr}</strong>
      <p>{milestoneAttributes(gained).map(key => `${attributeLabels[key]} +1`).join(", ")}</p>
    </li>)}
  </ol>;
}
