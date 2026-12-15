"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { inviteHours } from "../../../server/lobby/identifiers";
import { inputStyle, LobbyNotice } from "./lobby-ui";

export function InviteForm({league,clubs}:{league:string;clubs:{ref:string;name:string}[]}) {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [url,setUrl] = useState("");
  const [copied,setCopied] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new URLSearchParams();
    for (const [key,value] of new FormData(event.currentTarget)) {
      if (typeof value==="string") body.append(key,value);
    }
    setBusy(true);
    setUrl("");
    setCopied(false);
    setMessage("");
    try {
      const response = await fetch("/online/ligy/formular", {method:"POST",body,cache:"no-store"});
      const result = await response.json();
      if (result.code==="ok" && typeof result.path==="string" && /^\/online\/pozvanka\/[\w-]{43}$/.test(result.path)) {
        setUrl(new URL(result.path,window.location.origin).href);
        router.refresh();
      } else setMessage(result.code==="ok" ? "unavailable" : result.code);
    } catch {
      setMessage("unavailable");
    } finally {
      setBusy(false);
    }
  }

  return <div className="grid gap-4">
    <form onSubmit={submit} className="grid gap-3">
      <input type="hidden" name="operacia" value="invite" />
      <input type="hidden" name="liga" value={league} />
      <label className="grid gap-1 text-sm font-bold text-subtle">Klub pre pozvánku
        <select name="klub" className={inputStyle}>
          <option value="">Ľubovoľný voľný klub</option>
          {clubs.map(c=><option key={c.ref} value={c.ref}>{c.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-bold text-subtle">Platnosť pozvánky
        <select name="hodiny" defaultValue="24" className={inputStyle}>
          {inviteHours.map(hours=><option key={hours} value={hours}>{hours} h</option>)}
        </select>
      </label>
      <button className="button-primary" disabled={busy || !clubs.length} type="submit">Vytvoriť pozvánku</button>
    </form>
    <LobbyNotice code={message} />
    {url && <div className="grid gap-2">
      <p role="status" className="text-sm text-success">Pozvánka je pripravená. Skopíruj si odkaz, zobrazuje sa len pri vytvorení.</p>
      <input aria-label="Pozývací odkaz" readOnly value={url} onFocus={event=>event.target.select()} className={inputStyle} />
      <button type="button" className="button-secondary" onClick={async ()=>{
        try { await navigator.clipboard.writeText(url); setCopied(true); }
        catch { setCopied(false); }
      }}>{copied ? "Odkaz skopírovaný" : "Skopírovať odkaz"}</button>
    </div>}
  </div>;
}
