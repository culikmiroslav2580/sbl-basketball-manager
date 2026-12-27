"use client";

import Link from "next/link";
import { useState } from "react";
import { careerRosterCatalog, resolveCatalogPlayer } from "../lib/players/generation";
import { dispatchCareerCommand } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import { POSITIONS, type Position } from "../lib/players/types";
import { automaticRotation, recommendStarters, emptyMinutes, emptyTactics, TACTICS_OPTIONS, validateTactics, type TacticsPlan, type TacticsSettings, type RotationPreference } from "../lib/tactics";
import { energySnapshot } from "../lib/simulation/energy";
import { LineupCourt } from "./lineup-court";
import { CareerScreen } from "./career-screen";

const control = "mt-2 min-h-11 w-full min-w-0 rounded-sm border border-line bg-panel px-3 py-2 text-sm text-primary";
const settingsCopy: Record<keyof TacticsSettings, { label: string; description: string }> = {
  tempo: { label: "Tempo", description: "Počet držaní lopty, únava a schopnosť hrať v prechode." },
  offense: { label: "Útočné zameranie", description: "Rozdelenie streľby; v novom engine rozhodujú silné stránky päťky a slabiny obrany." },
  defense: { label: "Obrana", description: "Zóna chráni kôš, ale necháva viac priestoru na obvode." },
  intensity: { label: "Intenzita", description: "Obranné úsilie, únava a riziko faulov." },
};
function Editor({ career, clubName }: { career: CampaignCareer; clubName: string }) {
  const energy = energySnapshot(career);
  const profiles=career.matchRules===2?careerRosterCatalog(career):undefined;
  const [base, setBase] = useState(career);
  const [preference, setPreference] = useState<RotationPreference | "saved">(career.tactics ? "saved" : "balanced");
  const [plan, setPlan] = useState<TacticsPlan>(() => {
    if (career.tactics) return structuredClone(career.tactics);
    const initial = emptyTactics();
    initial.starters = recommendStarters(career.confirmedMatchday, careerRosterCatalog(career), energy.players,career.matchRules===2);
    initial.rotation = automaticRotation(initial.starters, career.confirmedMatchday, "balanced", energy.players,profiles);
    return initial;
  });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const result = validateTactics(plan, career, careerRosterCatalog(career));
  const stale = base.revision !== career.revision;
  const dirty = JSON.stringify(plan) !== JSON.stringify(base.tactics ?? emptyTactics());
  const rows = [...new Set([...career.confirmedMatchday, ...plan.rotation.map(row => row.playerId)])];
  const name = (id: string) => career.contracts.find(c => c.playerId === id)?.fullName ?? resolveCatalogPlayer(id)?.fullName ?? id;
  function edit(next: TacticsPlan) { setPlan(next); setError(""); setNotice(""); }
  function recommend() {
    if (preference === "saved") setPreference("balanced");
    const starters = recommendStarters(career.confirmedMatchday, careerRosterCatalog(career), energy.players,career.matchRules===2);
    edit({ ...plan, starters, rotation: automaticRotation(starters, career.confirmedMatchday, preference === "saved" ? "balanced" : preference, energy.players,profiles) });
  }
  function starter(role: Position, id: string) {
    if (preference === "saved") setPreference("balanced");
    const starters = { ...plan.starters, [role]: id };
    const otherRole = POSITIONS.find(other => other !== role && id && plan.starters[other] === id);
    if (otherRole) starters[otherRole] = plan.starters[role];
    edit({ ...plan, starters, rotation: automaticRotation(starters, career.confirmedMatchday, preference === "saved" ? "balanced" : preference, energy.players,profiles) });
  }
  function distribute(value: RotationPreference) {
    setPreference(value);
    edit({ ...plan, rotation: automaticRotation(plan.starters, career.confirmedMatchday, value, energy.players,profiles) });
  }
  function minutes(id: string, role: Position, value: number) {
    setPreference("saved");
    const existing = plan.rotation.find(row => row.playerId === id);
    const row = { playerId: id, minutes: { ...(existing?.minutes ?? emptyMinutes()), [role]: value } };
    edit({ ...plan, rotation: existing ? plan.rotation.map(item => item.playerId === id ? row : item) : [...plan.rotation, row] });
  }
  function reset() { setPreference(career.tactics ? "saved" : "balanced"); setPlan(structuredClone(career.tactics ?? emptyTactics())); setBase(career); setError(""); setNotice("Načítaný aktuálny uložený plán. Neuložené zmeny boli vrátené."); }
  async function save() {
    setPending(true); setError("");
    try {
      await dispatchCareerCommand(base, { type:"saveTactics", tactics:plan });
      setBase({ ...career, revision: base.revision + 1, tactics: structuredClone(plan) });
      setNotice("Taktika a rotácie boli uložené. Nominácia a financie zostali zachované.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Taktiku sa nepodarilo uložiť."); }
    finally { setPending(false); }
  }
  return <>
    <header className="flex flex-wrap items-start justify-between gap-5"><div><p className="eyebrow text-accent-light">MANAŽÉRSKA LAVIČKA · {career.season}</p><h1 className="section-title mt-3">Taktika a rotácie</h1><p className="mt-3 text-sm text-muted">{clubName} · Vyber päťku, zvoľ štýl a ulož. Minúty rozdelíme za teba.</p></div><div className="flex flex-wrap gap-3"><Link href="/hra/zapasy" className="button-primary">ZÁPASY A ENERGIA →</Link><Link href="/hra/supiska" className="button-secondary">SÚPISKA A NOMINÁCIA →</Link></div></header>
    <p className="mt-6 border-l-2 border-accent bg-panel p-4 text-xs leading-6 text-muted">Stačia tri kroky: 1. vyber päťku, 2. zvoľ rotáciu a herný štýl, 3. ulož taktiku. Odporúčanie využíva herné hodnotenia a energiu; nejde o overený skautský posudok.</p>
    <section aria-label="Stav taktického plánu" className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">{[["Potvrdená nominácia", `${career.confirmedMatchday.length} / 12`], ["Legionárske miesta", `${result.slots.used} / 6`], ["Rozdelené minúty", `${result.totalMinutes} / 200`], ["Uloženie", stale ? "Kariéra sa zmenila" : dirty ? "Neuložené zmeny" : career.tactics ? "Uložený plán" : "Plán zatiaľ chýba"]].map(([label, value]) => <div key={label} className="game-panel p-4 sm:p-5"><p className="text-[11px] text-muted">{label}</p><p className="mt-3 text-base font-extrabold text-primary">{value}</p></div>)}</section>
    {!career.confirmedMatchday.length && <section className="mt-6 border border-line bg-panel p-6"><h2 className="text-lg font-bold text-primary">Najprv potvrď zápasovú nomináciu</h2><p className="mt-3 text-sm leading-7 text-muted">Na súpiske vyber 5 až 12 vlastných hráčov a potvrď nomináciu. Tu použijeme rovnakých hráčov. Slovenskí hráči z potvrdenej súpisky sú v hre domáci a nečerpajú legionárske miesto.</p><Link href="/hra/supiska" className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-primary underline">Otvoriť súpisku →</Link></section>}
    {stale && <div role="alert" className="mt-6 border border-accent/30 bg-panel p-5 text-sm leading-7 text-primary">Kariéra sa zmenila v inom okne alebo sa zmenila nominácia. Tvoje neuložené úpravy zostali na obrazovke. Pred ďalším ukladaním použi „Vrátiť neuložené zmeny“ a načítaj aktuálny plán.</div>}
    <fieldset disabled={pending} className="mt-7 min-w-0 space-y-6">
      <legend className="sr-only">Nastavenia taktiky</legend>
      <section style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel p-5 sm:p-7"><div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-xl font-extrabold text-primary">01 · Základná päťka</h2><button type="button" className="button-secondary" disabled={career.confirmedMatchday.length < 5} onClick={recommend}>ODPORUČIŤ PÄŤKU A MINÚTY</button></div><LineupCourt career={career} plan={plan} energy={energy.players} onAssign={starter} disabled={pending || stale}/><details className="mt-5 border-t border-line pt-4" open><summary className="min-h-11 cursor-pointer text-xs font-bold text-primary">Výber hráčov podľa úloh</summary><div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{POSITIONS.map(role=><label key={role} className="min-w-0 text-xs font-bold text-primary">{role}<select style={{backgroundColor:"#131e2e",color:"#edf2fc",colorScheme:"dark"}} aria-label={`Základná päťka ${role}`} className={control} value={plan.starters[role]} onChange={event=>starter(role,event.target.value)}><option value="">Vyber hráča</option>{career.confirmedMatchday.map(id=><option key={id} value={id}>{name(id)}</option>)}{plan.starters[role]&&!career.confirmedMatchday.includes(plan.starters[role])&&<option value={plan.starters[role]}>{name(plan.starters[role])} · mimo nominácie</option>}</select></label>)}</div></details></section>
      <section style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel p-5 sm:p-7"><h2 className="text-xl font-extrabold text-primary">02 · Zapojenie lavičky</h2><p className="mt-3 text-xs leading-6 text-muted">Vyber, ako často má lavička striedať základnú päťku. Rozdelenie 200 minút aj limity hráčov vypočítame automaticky. Pri piatich hráčoch musí každý odohrať 40 minút; väčšia lavička umožní viac oddychovať. Pri zmene päťky alebo rotácie sa ručné minúty nahradia novým rozdelením.</p><label className="mt-5 block max-w-md text-xs font-bold text-primary">Rotácia<select style={{backgroundColor:"#131e2e",color:"#edf2fc",colorScheme:"dark"}} aria-label="Rotácia" value={preference} className={control} onChange={event => { if (event.target.value !== "saved") distribute(event.target.value as RotationPreference); }}>{preference === "saved" && <option value="saved">Ručné alebo uložené rozdelenie</option>}<option value="balanced">Vyvážená – pravidelne striedať</option><option value="rest">Šetriť energiu – viac zapojiť lavičku</option><option value="strong">Viac hrať so základnou päťkou</option></select></label><div className="mt-5 divide-y divide-line">{rows.map(id => <div key={id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold text-primary">{name(id)}</p><p className="mt-1 text-[11px] text-muted">{POSITIONS.some(role => plan.starters[role] === id) ? "Základná päťka" : "Lavička"} · Energia {energy.players[id] ?? "—"} / 99</p></div><strong className="text-sm text-primary">{result.playerMinutes[id] ?? 0} min</strong></div>)}</div></section>
      <details className="game-panel p-5 sm:p-7"><summary className="min-h-11 cursor-pointer text-sm font-bold text-primary">Podrobné minúty (voliteľné)</summary><section className="mt-4"><h2 className="text-xl font-extrabold text-primary">Ručné nastavenie minút</h2><p className="mt-3 text-xs leading-6 text-muted">Na každom mieste rozdeľ presne 40 minút. Hráč môže pokryť viac miest, spolu najviac 40 minút. Celý tím odohrá 200 hráčskych minút. Hráč lavičky môže mať aj 0 minút.</p><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">{POSITIONS.map(role => <div key={role} className="bg-surface p-3"><p className={`text-xs font-bold ${result.roleMinutes[role] === 40 ? "text-primary" : "text-accent-light"}`}>{role} · {result.roleMinutes[role]} / 40</p><div className="mt-2 h-1 bg-line"><div className="h-full bg-brand" style={{ width: `${Math.min(100, result.roleMinutes[role] / 40 * 100)}%` }} /></div></div>)}</div>
        <div className="mt-5 divide-y divide-line">{rows.map(id => {
          const player = careerRosterCatalog(career).find(player=>player.id===id);
          const nominated = career.confirmedMatchday.includes(id);
          const starterRoles = POSITIONS.filter(role => plan.starters[role] === id);
          return <div key={id} className="py-5" data-rotation-player={id}><div className="flex flex-wrap items-start justify-between gap-3"><div><Link href={`/hra/hraci/${id}`} className="text-sm font-extrabold text-primary hover:underline">{name(id)}</Link><p className="mt-2 text-[11px] text-muted">{player?.positions.length ? `Doložená pozícia: ${player.positions.join(" / ")}` : "Pozícia neoverená"} · {starterRoles.length ? `Základ: ${starterRoles.join(" / ")}` : "Lavička"} · Energia {energy.players[id] ?? "—"} / 99{!nominated && " · Mimo aktuálnej nominácie"}</p></div><strong className={`text-xs ${(result.playerMinutes[id] ?? 0) > 40 ? "text-accent-light" : "text-primary"}`}>Spolu: {result.playerMinutes[id] ?? 0} / 40 min.</strong></div>{nominated ? <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">{POSITIONS.map(role => <label className="min-w-0 text-[11px] font-bold text-muted" key={role}>{role}<input style={{backgroundColor:"#131e2e",color:"#edf2fc",colorScheme:"dark"}} aria-label={`${name(id)} · ${role} minúty`} type="number" inputMode="numeric" min={0} max={40} step={1} className={control} value={plan.rotation.find(row => row.playerId === id)?.minutes[role] ?? 0} onChange={event => minutes(id, role, Number(event.target.value))} /></label>)}</div> : <button type="button" className="button-secondary mt-3" onClick={() => edit({ ...plan, rotation: plan.rotation.filter(row => row.playerId !== id), starters: Object.fromEntries(POSITIONS.map(role => [role, plan.starters[role] === id ? "" : plan.starters[role]])) as Record<Position, string> })}>ODSTRÁNIŤ Z PLÁNU</button>}</div>;
        })}</div>
      </section>
      </details>
      <section style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel p-5 sm:p-7"><h2 className="text-xl font-extrabold text-primary">03 · Herný štýl</h2><div className="mt-5 grid gap-5 sm:grid-cols-2">{(Object.keys(TACTICS_OPTIONS) as (keyof TacticsSettings)[]).map(key => <label className="min-w-0 text-xs font-bold text-primary" key={key}>{settingsCopy[key].label}<select style={{backgroundColor:"#131e2e",color:"#edf2fc",colorScheme:"dark"}} aria-label={settingsCopy[key].label} className={control} value={plan.settings[key]} onChange={event => edit({ ...plan, settings: { ...plan.settings, [key]: event.target.value } as TacticsSettings })}>{TACTICS_OPTIONS[key].map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="mt-2 block text-[11px] font-normal leading-6 text-muted">{settingsCopy[key].description} </span></label>)}</div></section>
    </fieldset>
    <section style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel mt-6 p-5 sm:p-7" aria-label="Kontrola taktiky"><h2 className="text-lg font-extrabold text-primary">Kontrola plánu</h2><div aria-live="polite" className="mt-3 text-xs leading-7">{result.valid ? <p className="font-bold text-primary">Plán je platný. Päťka, nominácia aj všetkých 200 minút sú pripravené.</p> : <ul className="list-inside list-disc text-accent-light">{result.errors.map(message => <li key={message}>{message}</li>)}</ul>}</div><p className="mt-3 text-[11px] leading-6 text-muted">Domáci hráči: {result.slots.domestic}. Legionári: {result.slots.foreign}. Nezaradení: {result.slots.unknown}. Zmena nominácie v súpiske uložený plán nevymaže; bude potrebné znovu overiť jeho platnosť.</p></section>
    {error && <p role="alert" className="mt-5 text-sm text-accent-light">{error}</p>}
    {notice && <p role="status" className="mt-5 border border-primary/20 bg-panel p-4 text-sm text-primary">{notice}</p>}
    <div className="mt-6 flex flex-wrap gap-3"><button type="button" disabled={!result.valid || pending || stale || !dirty} className="button-primary" onClick={save}>{pending ? "UKLADÁM…" : "ULOŽIŤ TAKTIKU"}</button><button type="button" disabled={pending || (!dirty && !stale)} className="button-secondary" onClick={reset}>VRÁTIŤ NEULOŽENÉ ZMENY</button></div>
  </>;
}
export function TacticsEditor() { return <CareerScreen active="tactics">{(career, club) => <Editor key={career.careerId} career={career} clubName={club.name} />}</CareerScreen>; }
