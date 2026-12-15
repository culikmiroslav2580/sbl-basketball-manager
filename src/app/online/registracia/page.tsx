import { Suspense } from "react";
import { authConfig } from "../../../server/auth/config";
import { AccountForm, AccountLink, AccountPanel, EmailField, Field, Notice, verificationCode, type Query } from "../account-ui";

async function Registration({searchParams}: {searchParams:Query}) {
  const {stav,kod} = await searchParams;
  const config = authConfig();
  const code = verificationCode(kod);
  return <AccountPanel title={code ? "Overenie e-mailu" : "Vytvorenie účtu"}>
    {!config?.registration ? <Notice status={config ? "closed" : "unavailable"} /> : <>
      <Notice status={stav} />
      {code ? <AccountForm operation="confirm" submit="Overiť e-mail">
        <input type="hidden" name="kod" value={code} />
      </AccountForm> : <AccountForm operation="signup" submit="Vytvoriť účet">
        <Field label="Prezývka" name="prezyvka" autoComplete="nickname" minLength={2} maxLength={40} />
        <EmailField />
        <Field label="Heslo (aspoň 12 znakov)" type="password" name="heslo" autoComplete="new-password" minLength={12} maxLength={72} />
      </AccountForm>}
    </>}
    <AccountLink href="/online/prihlasenie">Prihlásenie</AccountLink>
  </AccountPanel>;
}
export default function Page({searchParams}: {searchParams:Query}) {
  return <Suspense fallback={<AccountPanel title="Vytvorenie účtu"><p role="status">Načítavam formulár…</p></AccountPanel>}>
    <Registration searchParams={searchParams} />
  </Suspense>;
}
