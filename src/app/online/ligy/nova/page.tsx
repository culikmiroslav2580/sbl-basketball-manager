import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { resolveOnlineActor } from "../../../../server/auth/resolver";
import { onlineLobby } from "../../../../server/lobby/service";
import { AccountLink, AccountPanel, Field } from "../../account-ui";
import { LobbyAccess, LobbyForm, LobbyNotice } from "../lobby-ui";

async function NewLeague({searchParams}:{searchParams:Promise<{stav?:string|string[]}>}) {
  await connection();
  if (!onlineLobby()) return <LobbyAccess unavailable />;
  if (!await resolveOnlineActor(null).catch(()=>null)) return <LobbyAccess />;
  const {stav} = await searchParams;
  return <AccountPanel title="Nová súkromná liga" description="Ako komisár budeš spravovať pozvánky, klubové mandáty a plánovaný harmonogram.">
    <LobbyNotice code={stav} />
    <LobbyForm operation="create" label="Vytvoriť ligu" primary>
      <input type="hidden" name="ziadost" value={randomUUID()} />
      <Field label="Názov ligy" name="nazov" maxLength={120} />
    </LobbyForm>
    <AccountLink href="/online/ligy">Moje ligy</AccountLink>
  </AccountPanel>;
}
export default function Page(props:{searchParams:Promise<{stav?:string|string[]}>}) {
  return <Suspense fallback={<p role="status">Načítavam formulár…</p>}><NewLeague {...props} /></Suspense>;
}
