import Link from "next/link";
import type { ReactNode } from "react";

type StatusMap = Record<string,{text:string; error?:true}>;
const statuses: StatusMap = {
  closed:{text:"Registrácia je dostupná iba v schválenom testovacom prostredí.",error:true},
  unavailable:{text:"Online účet sa teraz nedá overiť. Skús to o chvíľu.",error:true},
  limited:{text:"Priveľa pokusov. Počkaj niekoľko minút a skús to znova.",error:true},
  invalid:{text:"Skontroluj údaje vo formulári.",error:true},
  denied:{text:"Prihlásenie sa nepodarilo. Skontroluj e-mail, heslo a overenie adresy.",error:true},
  expired:{text:"Odkaz alebo relácia vypršali. Vyžiadaj si nový odkaz.",error:true},
  mismatch:{text:"Nové heslá sa nezhodujú.",error:true},
  signupSent:{text:"Ak sa účet dá vytvoriť, príde ti e-mail s odkazom na overenie."},
  recoverySent:{text:"Ak je k e-mailu priradený účet, dostaneš odkaz na obnovu hesla."},
  confirmed:{text:"E-mail bol overený. Teraz sa môžeš prihlásiť."},
  loggedOut:{text:"Odhlásenie prebehlo úspešne."},
  passwordChanged:{text:"Heslo bolo zmenené. Prihlás sa novým heslom."},
};

export type Query = Promise<{stav?:string|string[];kod?:string|string[]}>;
export const verificationCode = (value: string|string[]|undefined) =>
  typeof value==="string" && /^[a-zA-Z0-9_-]{20,128}$/.test(value) ? value : null;

export function Notice({status}: {status?:string|string[]}) {
  const item = typeof status==="string" && Object.hasOwn(statuses,status) ? statuses[status] : null;
  return item ? <p role={item.error ? "alert" : "status"} className={`border px-4 py-3 text-sm leading-6 ${item.error ? "border-accent/50 text-accent-light" : "border-success/30 text-success"}`}>{item.text}</p> : null;
}

export function AccountPanel({title,description,children}: {title:string;description?:string;children:ReactNode}) {
  return (
    <section className="mx-auto max-w-lg border border-line border-t-2 border-t-accent bg-panel p-5 sm:p-8">
      <h1 className="section-title">{title}</h1>
      {description && <p className="mt-4 text-sm leading-7 text-muted">{description}</p>}
      <div className="mt-6 grid gap-5">{children}</div>
    </section>
  );
}

export function AccountForm({operation,submit,children}: {operation:string;submit:string;children?:ReactNode}) {
  return <form action="/online/formular" method="post" className="grid gap-4">
    <input type="hidden" name="operacia" value={operation} />
    {children}
    <button className="button-primary" type="submit">{submit}</button>
  </form>;
}

export function EmailField() {
  return <Field label="E-mail" name="email" type="email" autoComplete="email" maxLength={254} />;
}

export function Field({label,...input}: {label:string} & Pick<React.ComponentProps<"input">,
  "name"|"type"|"autoComplete"|"minLength"|"maxLength">) {
  return <label className="grid gap-2 text-sm font-bold text-subtle">
    {label}
    <input {...input} required className="min-h-12 w-full min-w-0 border border-line bg-surface px-3 py-2 text-base font-normal text-primary" />
  </label>;
}

export function AccountLink({href,children}: {href:string;children:ReactNode}) {
  return <Link href={href} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-bold text-primary-light underline decoration-line underline-offset-4 hover:text-primary">{children}</Link>;
}
