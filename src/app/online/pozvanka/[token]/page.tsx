import { Suspense } from "react";
import { resolveOnlineActor } from "../../../../server/auth/resolver";
import { invitationToken } from "../../../../server/lobby/identifiers";
import { onlineLobby } from "../../../../server/lobby/service";
import { AccountForm, AccountLink, AccountPanel, EmailField, Field, Notice } from "../../account-ui";
import { dateUTC, LobbyForm, LobbyNotice } from "../../ligy/lobby-ui";

type Props = {params:Promise<{token:string}>;searchParams:Promise<{stav?:string|string[]}>};
async function Invitation({params,searchParams}:Props) {
  const [{token},{stav}] = await Promise.all([params,searchParams]);
  const lobby = onlineLobby();
  if (!lobby || !invitationToken(token)) return <AccountPanel title="Pozvánka do ligy"><LobbyNotice code={lobby ? "expired" : "unavailable"} /></AccountPanel>;
  const actor = await resolveOnlineActor(null).catch(()=>null);
  if (!actor) return <AccountPanel title="Pozvánka do ligy" description="Prihlás sa a pokračuj s pozvánkou.">
    <Notice status={stav} />
    <AccountForm operation="login" submit="Prihlásiť sa k pozvánke">
      <input type="hidden" name="pozvanka" value={token} />
      <EmailField />
      <Field label="Heslo" type="password" name="heslo" autoComplete="current-password" maxLength={72} />
    </AccountForm>
    <AccountLink href="/online">Online účet</AccountLink>
  </AccountPanel>;
  const invite = await lobby.preview(token).catch(()=>undefined);
  if (!invite) return <AccountPanel title="Pozvánka do ligy">
    <LobbyNotice code={invite===undefined ? "unavailable" : "expired"} /><AccountLink href="/online/ligy">Moje ligy</AccountLink>
  </AccountPanel>;
  return <AccountPanel title={invite.name} description={`Platnosť pozvánky končí ${dateUTC(invite.expires)}. Klub si môžeš vybrať po vstupe do ligy.`}>
    <LobbyNotice code={stav} />
    <LobbyForm operation="accept" label="Prijať pozvánku" primary>
      <input type="hidden" name="token" value={token} />
    </LobbyForm>
    <AccountLink href="/online/ligy">Moje ligy</AccountLink>
  </AccountPanel>;
}
export default function Page(props:Props) {
  return <Suspense fallback={<p role="status">Načítavam pozvánku…</p>}><Invitation {...props} /></Suspense>;
}
