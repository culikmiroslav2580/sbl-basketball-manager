import { NextResponse, type NextRequest } from "next/server";
import { onlineAccounts } from "../../../../server/auth/accounts";
import { readForm } from "../../../../server/auth/form";
import { resolveOnlineActor } from "../../../../server/auth/resolver";
import { invitationToken, publicId } from "../../../../server/lobby/identifiers";
import { onlineLobby } from "../../../../server/lobby/service";
import type { LobbyAction } from "../../../../server/lobby/store";

function parse(form: URLSearchParams): LobbyAction | null {
  const type = form.get("operacia");
  const club = publicId(form.get("klub"));
  if (form.get("klub") && !club) return null;
  if (type==="accept") {
    const token = invitationToken(form.get("token"));
    return token && club ? {type,token,club} : null;
  }
  const league = publicId(form.get("liga"));
  if (!league) return null;
  switch (type) {
    case "invite": return {type,league,club,hours:Number(form.get("hodiny"))};
    case "revokeInvite": {
      const invite = publicId(form.get("pozvanka"));
      return invite ? {type,league,invite} : null;
    }
    case "assign": {
      const member = publicId(form.get("clen"));
      return club && member ? {type,league,club,member} : null;
    }
    case "revokeMandate": return club ? {type,league,club} : null;
    case "leave": return {type,league};
    case "ready": {
      const value = form.get("pripraveny");
      return value==="yes" || value==="no" ? {type,league,ready:value==="yes"} : null;
    }
    case "schedule": {
      const utc = form.get("termin") ?? "";
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(utc)) return null;
      const start = new Date(`${utc}:00Z`);
      return Number.isFinite(start.getTime()) && start.toISOString().slice(0,16)===utc
        ? {type,league,start,hours:Number(form.get("hodiny"))} : null;
    }
    default: return null;
  }
}

export async function POST(request: NextRequest) {
  const accounts = onlineAccounts();
  const lobby = onlineLobby();
  if (!accounts || !lobby) return new Response(null,{status:503});
  if (request.headers.get("origin")!==accounts.config.origin) return new Response(null,{status:403});
  const form = await readForm(request).catch(()=>null);
  if (!form) return new Response(null,{status:400});

  const operation = form.get("operacia");
  const league = publicId(form.get("liga"));
  const token = invitationToken(form.get("token"));
  const landing = operation==="create" ? "/online/ligy/nova"
    : operation==="accept" && token ? `/online/pozvanka/${token}`
    : league ? `/online/ligy/${league}` : "/online/ligy";
  const respond = (code: string, path = landing, invitation?: string) =>
    operation==="invite"
      ? NextResponse.json({code,...(invitation && {path:`/online/pozvanka/${invitation}`})},{
          headers:{"Cache-Control":"private, no-store"},
        })
      : NextResponse.redirect(new URL(`${path}?stav=${code}`,accounts.config.origin),303);

  try {
    const actor = await resolveOnlineActor(null);
    if (!actor) return respond("forbidden");
    const action = parse(form);
    const requestId = publicId(form.get("ziadost"));
    if ((!action && operation!=="create") || (operation==="create" && !requestId)) return respond("invalid");
    if (!await accounts.rateLimit(`lobby:${operation}`,actor)) return respond("limit");
    const result = action ? await lobby.perform(actor,action) : await lobby.create(actor,form.get("nazov") ?? "",requestId!);
    return result.code==="ok" ? respond("ok",`/online/ligy/${result.league}`,result.token) : respond(result.code);
  } catch {
    return respond("unavailable");
  }
}
