import { Suspense } from "react";
import { cookies } from "next/headers";
import { onlineAccounts } from "../../../server/auth/accounts";
import { AccountForm, AccountLink, AccountPanel, EmailField, Field, Notice, verificationCode, type Query } from "../account-ui";

async function Recovery({searchParams}: {searchParams:Query}) {
  const {stav,kod} = await searchParams;
  const accounts = onlineAccounts();
  const code = verificationCode(kod);
  const recovery = accounts && !code
    ? await accounts.authenticated((await cookies()).get(accounts.cookie().name)?.value,"recovery").catch(()=>null) : null;
  return <AccountPanel title="Obnova hesla">
    {!accounts ? <Notice status="unavailable" /> : <>
      <Notice status={stav} />
      {code ? <AccountForm operation="verifyRecovery" submit="Pokračovať v obnove">
        <input type="hidden" name="kod" value={code} />
      </AccountForm> : recovery ? <AccountForm operation="password" submit="Zmeniť heslo">
        <Field label="Nové heslo (aspoň 12 znakov)" type="password" name="heslo" autoComplete="new-password" minLength={12} maxLength={72} />
        <Field label="Potvrdenie hesla" type="password" name="potvrdenie" autoComplete="new-password" minLength={12} maxLength={72} />
      </AccountForm> : <AccountForm operation="recover" submit="Poslať odkaz">
        <EmailField />
      </AccountForm>}
    </>}
    <AccountLink href="/online/prihlasenie">Prihlásenie</AccountLink>
  </AccountPanel>;
}
export default function Page({searchParams}: {searchParams:Query}) {
  return <Suspense fallback={<AccountPanel title="Obnova hesla"><p role="status">Načítavam formulár…</p></AccountPanel>}>
    <Recovery searchParams={searchParams} />
  </Suspense>;
}
