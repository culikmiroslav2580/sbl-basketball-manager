import { Suspense } from "react";
import { authConfig } from "../../../server/auth/config";
import { AccountForm, AccountLink, AccountPanel, EmailField, Field, Notice, type Query } from "../account-ui";

async function Login({searchParams}: {searchParams:Query}) {
  const {stav} = await searchParams;
  const config = authConfig();
  return <AccountPanel title="Prihlásenie">
    {!config ? <Notice status="unavailable" /> : <>
      <Notice status={stav} />
      <AccountForm operation="login" submit="Prihlásiť sa">
        <EmailField />
        <Field label="Heslo" type="password" name="heslo" autoComplete="current-password" maxLength={72} />
      </AccountForm>
      <div className="flex flex-wrap gap-x-6">
        <AccountLink href="/online/obnova-hesla">Zabudnuté heslo</AccountLink>
        {config.registration && <AccountLink href="/online/registracia">Vytvoriť účet</AccountLink>}
      </div>
    </>}
  </AccountPanel>;
}
export default function Page({searchParams}: {searchParams:Query}) {
  return <Suspense fallback={<AccountPanel title="Prihlásenie"><p role="status">Načítavam formulár…</p></AccountPanel>}>
    <Login searchParams={searchParams} />
  </Suspense>;
}
