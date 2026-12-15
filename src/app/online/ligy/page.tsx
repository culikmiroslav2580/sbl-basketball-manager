import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { resolveOnlineActor } from "../../../server/auth/resolver";
import { onlineLobby } from "../../../server/lobby/service";
import { LobbyAccess, roles } from "./lobby-ui";

async function Leagues() {
  await connection();
  const lobby = onlineLobby();
  if (!lobby) return <LobbyAccess unavailable />;
  const actor = await resolveOnlineActor(null).catch(()=>null);
  if (!actor) return <LobbyAccess />;
  const leagues = await lobby.list(actor).catch(()=>null);
  if (!leagues) return <LobbyAccess unavailable />;
  return <section className="mx-auto max-w-5xl">
    <div className="flex flex-wrap items-end justify-between gap-5">
      <h1 className="section-title">Moje ligy</h1>
      <Link href="/online/ligy/nova" className="button-primary" prefetch={false}>Vytvoriť súkromnú ligu</Link>
    </div>
    <div className="mt-8 grid gap-3 sm:grid-cols-2">
      {leagues.map(league=><Link className="game-panel grid gap-2 p-5 hover:border-primary-light" key={league.ref} href={`/online/ligy/${league.ref}`} prefetch={false}>
        <strong className="break-words text-lg">{league.name}</strong>
        <span className="text-sm text-muted">{roles[league.role]} · {league.club ?? "Bez klubového mandátu"}</span>
      </Link>)}
    </div>
    {!leagues.length && <p className="mt-5 text-sm text-muted">Súkromnú ligu môžeš vytvoriť alebo sa pridať cez pozývací odkaz.</p>}
  </section>;
}
export default function Page() {
  return <Suspense fallback={<p role="status">Načítavam ligy…</p>}><Leagues /></Suspense>;
}
