import Link from "next/link";
import { useState } from "react";
import type { CampaignCareer } from "../lib/career-state";
import { careerNextAction } from "../lib/career-next-action";
import { dispatchCareerCommand } from "../lib/career";
import { Icon } from "./ui";

export function ManagerNextAction({ career }: { career: CampaignCareer }) {
  const action = careerNextAction(career);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  async function run() {
    if (!action.command || pending) return;
    setPending(true); setError("");
    try { await dispatchCareerCommand(career,action.command); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Zmenu sa nepodarilo uložiť."); }
    finally { setPending(false); }
  }
  const alert = ["recruit","lineup","forfeit"].includes(action.kind);
  return <section className="manager-next-action" data-action={action.kind} data-attention={alert} aria-labelledby="manager-next-heading">
    <div className="manager-next-icon" aria-hidden="true"><Icon name={action.kind==="match"?"court":action.kind==="recruit"||action.kind==="forfeit"?"people":action.kind==="lineup"?"tactics":"calendar"} className="size-6" /></div>
    <div className="manager-next-copy">
      <span className="manager-caption">Ďalší krok</span>
      <h2 id="manager-next-heading">{action.title}</h2>
      <p>{action.detail}</p>
    </div>
    <div className="manager-next-buttons">
      {action.command ? <button type="button" className="button-primary" disabled={pending} onClick={run}>{pending?"Ukladám…":action.label}<span aria-hidden="true">→</span></button>
        : action.href ? <Link className="button-primary" href={action.href}>{action.label}<span aria-hidden="true">→</span></Link> : null}
      {action.kind==="forfeit" && <Link className="button-secondary" href="/hra/zapasy">Zápasové centrum</Link>}
      {action.kind==="lineup" && <Link className="manager-text-link" href="/hra/taktika">Nastaviť ručne</Link>}
    </div>
    {error && <p role="alert" className="manager-next-error">{error}</p>}
  </section>;
}
