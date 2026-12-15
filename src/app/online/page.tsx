import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { authConfig } from "../../server/auth/config";
import { onlineProfile } from "../../server/auth/resolver";
import { Notice } from "./account-ui";

async function OnlineEntry() {
  await connection();
  const config = authConfig();
  const profile = config && await onlineProfile().catch(()=>null);
  return config ? (
    <div className="flex flex-wrap gap-3">
      <Link href={profile ? "/online/profil" : "/online/prihlasenie"} prefetch={false} className="button-primary">
        {profile ? "Môj profil" : "Prihlásiť sa"}
      </Link>
      {config.registration && !profile && <Link href="/online/registracia" prefetch={false} className="button-secondary">Vytvoriť účet</Link>}
    </div>
  ) : <Notice status="unavailable" />;
}

export default function OnlinePage() {
  return (
    <section className="arena-hero arena-backdrop mx-auto max-w-5xl px-5 py-14 sm:px-12 sm:py-24">
      <h1 className="display-font text-5xl leading-none font-extrabold uppercase sm:text-7xl">Online účet</h1>
      <p className="mt-5 max-w-md text-sm leading-7 text-subtle sm:text-base">Prihlás sa a otvor svoj manažérsky profil. Lokálnu kariéru môžeš hrať bez účtu.</p>
      <div className="mt-8"><Suspense fallback={<p className="text-muted">Načítavam online účet…</p>}><OnlineEntry /></Suspense></div>
    </section>
  );
}
