import { replayAnalysis, teamBoxScore } from "../lib/simulation/replay-analysis";
import type { MatchEvent, MatchResult } from "../lib/simulation/types";

export function ReplayInsights({events,cursor,ownName,opponentName}:{events:readonly MatchEvent[];cursor:number;ownName:string;opponentName:string}) {
  const analysis=replayAnalysis(events,cursor);
  const max=Math.max(1,analysis.largestOwn,analysis.largestOpponent);
  return <section className="replay-insights p-4 sm:p-6" aria-labelledby="score-flow-heading">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="score-flow-heading" className="text-xl font-extrabold text-white">Vývoj skóre</h3>
      <span className="text-xs text-muted">{analysis.difference===0?"Nerozhodne":`${analysis.difference>0?ownName:opponentName} +${Math.abs(analysis.difference)}`}</span>
    </div>
    <div className="replay-flow mt-4" role="img" aria-label={`Priebeh od začiatku po aktuálnu udalosť. Najväčšie vedenie ${ownName} ${analysis.largestOwn}, ${opponentName} ${analysis.largestOpponent}.`}>
      {analysis.samples.map((difference,index)=><span key={index} className="replay-flow-column">
        <i data-side={difference>0?"own":difference<0?"opponent":"tie"} style={{height:`${Math.max(3,Math.abs(difference)/max*100)}%`}} />
      </span>)}
      {!analysis.samples.length&&<p>Prvý hod ešte len príde.</p>}
    </div>
    <div className="replay-flow-legend mt-2"><span><i data-side="own"/>{ownName}</span><span><i data-side="opponent"/>{opponentName}</span></div>
    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div><dt className="text-xs text-muted">Tvoje max. vedenie</dt><dd className="score-number text-2xl text-success">+{analysis.largestOwn}</dd></div>
      <div><dt className="text-xs text-muted">Max. vedenie súpera</dt><dd className="score-number text-2xl text-accent-light">+{analysis.largestOpponent}</dd></div>
      <div><dt className="text-xs text-muted">Zmeny vedenia</dt><dd className="score-number text-2xl">{analysis.leadChanges}</dd></div>
      <div><dt className="text-xs text-muted">Vyrovnania</dt><dd className="score-number text-2xl">{analysis.ties}</dd></div>
    </dl>
    {analysis.runPoints>0&&<p className="mt-3 text-xs text-muted">Posledná bodová šnúra: <strong className={analysis.runSide==="own"?"text-success":"text-accent-light"}>{analysis.runSide==="own"?ownName:opponentName} {analysis.runPoints}:0</strong></p>}
  </section>;
}

export function MatchBoxComparison({result,ownName,opponentName}:{result:MatchResult;ownName:string;opponentName:string}) {
  if(!result.opponentPlayers?.length||!result.players.length)return null;
  const own=teamBoxScore(result.players),opponent=teamBoxScore(result.opponentPlayers);
  const rows=[
    ["Doskoky",own.rebounds,opponent.rebounds],["Asistencie",own.assists,opponent.assists],
    ["Zisky",own.steals,opponent.steals],["Bloky",own.blocks,opponent.blocks],["Straty",own.turnovers,opponent.turnovers],
    ["Streľba z hry",own.fieldPercent,opponent.fieldPercent],["Trojky",own.threePercent,opponent.threePercent],["Trestné hody",own.freePercent,opponent.freePercent],
  ] as const;
  const label=(value:number|null,percentage:boolean)=>value===null?"—":percentage?`${value.toFixed(1)} %`:String(value);
  return <section className="border-t border-line p-4 sm:p-6" aria-labelledby="comparison-heading">
    <h3 id="comparison-heading" className="text-xl font-extrabold text-white">Tímové štatistiky</h3>
    <div className="replay-comparison-heading mt-4"><span>{ownName}</span><span>{opponentName}</span></div>
    <div className="mt-3 space-y-3">
      {rows.map(([name,a,b],index)=>{
        const percent=index>=5;
        const span=percent?100:Math.max(a??0,b??0,1);
        return <div key={name}>
          <div className="replay-comparison-label"><strong>{label(a,percent)}</strong><span>{name}</span><strong>{label(b,percent)}</strong></div>
          <div className="replay-comparison-bars" aria-hidden="true"><div><i data-side="own" style={{width:`${(a??0)/span*100}%`}}/></div><div><i data-side="opponent" style={{width:`${(b??0)/span*100}%`}}/></div></div>
        </div>;
      })}
    </div>
    <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
      {[own.top,opponent.top].map((top,index)=><div key={index}><p className="text-xs text-muted">Najlepší strelec</p><p className="mt-1 break-words font-bold text-white">{top?.name??"—"}</p><p className="score-number text-2xl text-primary">{top?.points??"—"} b.</p></div>)}
    </div>
  </section>;
}
