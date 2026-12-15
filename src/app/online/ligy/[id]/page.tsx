import { Suspense } from "react";
import { ClubLogo } from "../../../../components/club-logo";
import { clubs } from "../../../../data/clubs";
import { resolveOnlineActor } from "../../../../server/auth/resolver";
import { scheduleHours } from "../../../../server/lobby/identifiers";
import { onlineLobby } from "../../../../server/lobby/service";
import { AccountLink } from "../../account-ui";
import { InviteForm } from "../invite-form";
import { dateUTC, inputStyle, inviteStatus, LobbyAccess, LobbyForm, LobbyNotice, roles } from "../lobby-ui";

type Props = {params:Promise<{id:string}>;searchParams:Promise<{stav?:string|string[]}>};
async function League({params,searchParams}:Props) {
  const [{id},{stav}] = await Promise.all([params,searchParams]);
  const lobby = onlineLobby();
  if (!lobby) return <LobbyAccess unavailable />;
  const actor = await resolveOnlineActor(null).catch(()=>null);
  if (!actor) return <LobbyAccess />;
  const league = await lobby.detail(actor,id).catch(()=>undefined);
  if (!league) return <LobbyAccess unavailable={league===undefined} />;
  const commissioner = league.role==="commissioner";
  const free = league.clubs.filter(c=>!c.manager);
  const eligible = league.members.filter(m=>!m.assigned && m.role!=="viewer");
  const owned = league.clubs.find(c=>c.own);
  const ready = league.clubs.filter(c=>c.manager && c.ready).length;

  return <section className="mx-auto max-w-6xl">
    <AccountLink href="/online/ligy">Moje ligy</AccountLink>
    <h1 className="section-title mt-3 break-words">{league.name}</h1>
    <p className="mt-3 text-sm text-muted">{roles[league.role]} · {league.started ? "Kalendár je spustený" : "Príprava ligy"}</p>
    <div className="mt-5"><LobbyNotice code={stav} /></div>

    <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <section className="game-panel p-4 sm:p-6">
          <h2 className="text-2xl font-bold">Kluby</h2>
          <p className="mt-2 text-sm text-muted">{league.clubs.length-free.length}/{league.clubs.length} obsadených · {ready} pripravených</p>
          <ul className="mt-4 divide-y divide-line">
            {league.clubs.map(team=>{
              const logo = clubs.find(c=>c.id===team.template);
              return <li key={team.ref} data-lobby-club={team.ref} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  {logo && <ClubLogo club={logo} variant="list" decorative />}
                  <div className="min-w-0"><strong className="block break-words text-sm">{team.name}</strong>
                    <span className="break-words text-xs text-muted">{team.manager
                      ? `${team.manager} · ${team.ready ? "Pripravený" : "Čaká na potvrdenie"}` : "Voľný klub"}</span>
                  </div>
                </div>
                {commissioner && team.manager && <LobbyForm league={id} operation="revokeMandate" label="Odobrať mandát">
                  <input type="hidden" name="klub" value={team.ref} />
                </LobbyForm>}
              </li>;
            })}
          </ul>
        </section>
        <section className="game-panel p-4 sm:p-6">
          <h2 className="text-2xl font-bold">Členovia</h2>
          <ul className="mt-3 grid gap-2">
            {league.members.map(m=><li key={m.ref} className="flex flex-wrap justify-between gap-2 border-b border-line py-2 text-sm">
              <strong className="break-all">{m.name}</strong><span className="text-muted">{roles[m.role]}{!m.assigned && " · bez klubu"}</span>
            </li>)}
          </ul>
        </section>
      </div>
      <div className="space-y-5">
        {owned && <section className="game-panel space-y-4 p-4 sm:p-6">
          <h2 className="text-2xl font-bold">Môj klub</h2>
          <p className="text-sm text-muted">{owned.name}</p>
          {!league.started && <LobbyForm league={id} operation="ready" label={owned.ready ? "Zrušiť pripravenosť" : "Som pripravený"} primary>
            <input type="hidden" name="pripraveny" value={owned.ready ? "no" : "yes"} />
          </LobbyForm>}
          <LobbyForm league={id} operation="leave" label="Opustiť klub" />
        </section>}
        <section className="game-panel space-y-4 p-4 sm:p-6">
          <h2 className="text-2xl font-bold">Harmonogram</h2>
          <p className="text-sm text-muted">{league.start ? dateUTC(league.start) : "Termín otvorenia zatiaľ neurčený"} · {league.hours} h na herný deň</p>
          {commissioner && !league.started && <LobbyForm league={id} operation="schedule" label="Uložiť harmonogram">
            <label className="grid gap-1 text-sm font-bold text-subtle">Plánovaný začiatok (UTC)
              <input type="datetime-local" name="termin" required defaultValue={league.start?.toISOString().slice(0,16)} className={inputStyle} />
            </label>
            <label className="grid gap-1 text-sm font-bold text-subtle">Dĺžka herného dňa
              <select name="hodiny" defaultValue={league.hours} className={inputStyle}>{scheduleHours.map(hours=><option key={hours} value={hours}>{hours} h</option>)}</select>
            </label>
          </LobbyForm>}
          {!league.started && <p className="text-sm text-muted">Termín slúži na prípravu. Spustenie ligy sa riadi samostatne.</p>}
        </section>
        {commissioner && <>
          {free.length>0 && eligible.length>0 && <section className="game-panel space-y-4 p-4 sm:p-6">
            <h2 className="text-2xl font-bold">Prideliť voľný klub</h2>
            <LobbyForm league={id} operation="assign" label="Prideliť klub">
              <label className="grid gap-1 text-sm font-bold text-subtle">Člen ligy
                <select name="clen" className={inputStyle}>{eligible.map(m=><option key={m.ref} value={m.ref}>{m.name}</option>)}</select>
              </label>
              <label className="grid gap-1 text-sm font-bold text-subtle">Voľný klub
                <select name="klub" className={inputStyle}>{free.map(c=><option key={c.ref} value={c.ref}>{c.name}</option>)}</select>
              </label>
            </LobbyForm>
          </section>}
          <section className="game-panel space-y-4 p-4 sm:p-6">
            <h2 className="text-2xl font-bold">Pozvánky</h2>
            <InviteForm league={id} clubs={free} />
            {league.invites.length>0 && <ul className="space-y-3">
              {league.invites.map(invite=><li key={invite.ref} data-invitation={invite.ref} className="space-y-2 border-t border-line pt-3 text-sm">
                <p>{invite.club ?? "Voľný klub"} · {inviteStatus[invite.status]}</p>
                <p className="text-muted">{dateUTC(invite.expires)}</p>
                {invite.status==="active" && <LobbyForm league={id} operation="revokeInvite" label="Odvolať pozvánku">
                  <input type="hidden" name="pozvanka" value={invite.ref} />
                </LobbyForm>}
              </li>)}
            </ul>}
          </section>
        </>}
      </div>
    </div>
  </section>;
}
export default function Page(props:Props) {
  return <Suspense fallback={<p role="status">Načítavam ligu…</p>}><League {...props} /></Suspense>;
}
