import { Suspense } from "react";
import { connection } from "next/server";
import { authConfig } from "../../../server/auth/config";
import { onlineProfile } from "../../../server/auth/resolver";
import { AccountForm, AccountLink, AccountPanel, Notice } from "../account-ui";

async function Profile() {
  await connection();
  if (!authConfig()) return <AccountPanel title="Manažérsky profil"><Notice status="unavailable" /></AccountPanel>;
  const profile = await onlineProfile().catch(() => undefined);
  if (profile === undefined) return <AccountPanel title="Manažérsky profil"><Notice status="unavailable" /></AccountPanel>;
  if (!profile) return <AccountPanel title="Manažérsky profil" description="Na otvorenie profilu sa prihlás.">
    <AccountLink href="/online/prihlasenie">Prejsť na prihlásenie</AccountLink>
  </AccountPanel>;
  const initials = Array.from(profile.nickname).slice(0,2).join("").toLocaleUpperCase("sk");
  return <AccountPanel title="Manažérsky profil">
    <div className="flex items-center gap-4">
      <span aria-hidden="true" className="rating-badge text-2xl font-extrabold"><span>{initials}</span></span>
      <dl className="min-w-0 space-y-3">
        <div><dt className="text-xs text-muted">Prezývka</dt><dd className="break-all font-bold">{profile.nickname}</dd></div>
        <div><dt className="text-xs text-muted">Účet vytvorený</dt><dd><time dateTime={profile.created_at.toISOString()}>{new Intl.DateTimeFormat("sk",{dateStyle:"long",timeZone:"UTC"}).format(profile.created_at)}</time></dd></div>
      </dl>
    </div>
    <AccountForm operation="logout" submit="Odhlásiť sa" />
  </AccountPanel>;
}
export default function Page() {
  return <Suspense fallback={<AccountPanel title="Manažérsky profil"><p role="status">Overujem reláciu…</p></AccountPanel>}><Profile /></Suspense>;
}
