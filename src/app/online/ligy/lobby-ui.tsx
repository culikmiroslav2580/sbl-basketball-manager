import Link from "next/link";
import type { ReactNode } from "react";
import { AccountPanel } from "../account-ui";

export const roles = {commissioner:"Komisár",manager:"Manažér",viewer:"Pozorovateľ"};
export const inviteStatus = {active:"Aktívna",used:"Použitá",expired:"Vypršaná",revoked:"Odvolaná"};
export const dateUTC = (value: Date) => new Intl.DateTimeFormat("sk",{
  dateStyle:"medium",timeStyle:"short",timeZone:"UTC",
}).format(value)+" UTC";
export const inputStyle = "min-h-11 w-full min-w-0 border border-line bg-surface px-3 py-2 text-sm text-primary";

export const messages: Record<string,string> = {
  ok:"Zmena bola uložená.",
  forbidden:"Na túto operáciu nemáš oprávnenie.",
  invalid:"Skontroluj údaje a voľbu klubu.",
  expired:"Pozvánka už nie je platná.",
  occupied:"Klub už má manažéra. Vyber iný voľný klub.",
  assigned:"Manažér už má klubový mandát v tejto lige.",
  started:"Kalendár ligy už bol spustený.",
  limit:"Limit pozvánok alebo pokusov bol dosiahnutý. Skús to neskôr.",
  conflict:"Táto žiadosť sa už použila s inými údajmi.",
  unavailable:"Ligové lobby sa teraz nedá načítať. Skús to o chvíľu.",
};

export function LobbyNotice({code}:{code?:string|string[]}) {
  const message = typeof code==="string" && Object.hasOwn(messages,code) ? messages[code] : null;
  if (!message) return null;
  return <p role={code==="ok" ? "status" : "alert"} className={`border px-4 py-3 text-sm ${code==="ok" ? "border-success/30 text-success" : "border-accent/50 text-accent-light"}`}>{message}</p>;
}

export function LobbyAccess({unavailable=false}:{unavailable?:boolean}) {
  return <AccountPanel title="Ligové lobby">
    {unavailable ? <LobbyNotice code="unavailable" /> : <p className="text-sm text-muted">Toto lobby je dostupné členom súkromnej ligy.</p>}
    <Link href="/online/prihlasenie" prefetch={false} className="button-secondary">Prihlásiť sa</Link>
  </AccountPanel>;
}

export function LobbyForm({operation,label,league,primary,children}:{
  operation:string;label:string;league?:string;primary?:boolean;children?:ReactNode;
}) {
  return <form action="/online/ligy/formular" method="post" className="grid gap-3">
    <input type="hidden" name="operacia" value={operation} />
    {league && <input type="hidden" name="liga" value={league} />}
    {children}
    <button className={primary ? "button-primary" : "button-secondary"} type="submit">{label}</button>
  </form>;
}
