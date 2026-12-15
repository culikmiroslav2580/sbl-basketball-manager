import { NextResponse, type NextRequest } from "next/server";
import { onlineAccounts, type Purpose } from "../../../server/auth/accounts";

const destinations = {
  login:"/online/prihlasenie", signup:"/online/registracia", confirm:"/online/registracia",
  recover:"/online/obnova-hesla", verifyRecovery:"/online/obnova-hesla",
  password:"/online/obnova-hesla", logout:"/online/profil",
} as const;

async function readForm(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded" || !request.body)
    return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0, text = "";
  while (true) {
    const {value,done} = await reader.read();
    if (done) return new URLSearchParams(text+decoder.decode());
    length += value.byteLength;
    if (length>8192) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value,{stream:true});
  }
}

export async function POST(request: NextRequest) {
  const accounts = onlineAccounts();
  if (!accounts) return new Response(null,{status:503});
  if (request.headers.get("origin") !== accounts.config.origin) return new Response(null,{status:403});

  const form = await readForm(request).catch(()=>null);
  const action = form?.get("operacia");
  if (!form || !action || !Object.hasOwn(destinations,action)) return new Response(null,{status:400});
  const operation = action as keyof typeof destinations;
  const respond = (status: string, page: string = destinations[operation]) =>
    NextResponse.redirect(new URL(`${page}?stav=${status}`,accounts.config.origin),303);
  if ((operation==="signup" || operation==="confirm") && !accounts.config.registration) return respond("closed");

  const email = form.get("email")?.trim().toLowerCase() ?? "";
  const password = form.get("heslo") ?? "";
  const code = form.get("kod") ?? "";
  const nickname = form.get("prezyvka")?.trim() ?? "";
  const current = request.cookies.get(accounts.cookie().name)?.value;
  const emailOperation = ["login","signup","recover"].includes(operation);
  const verifyOperation = operation==="confirm" || operation==="verifyRecovery";
  if (emailOperation && (email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return respond("invalid");
  const passwordLength = Buffer.byteLength(password);
  if ((operation==="signup" || operation==="password") && (password.length<12 || passwordLength>72) ||
    operation==="login" && (!passwordLength || passwordLength>72)) return respond("invalid");
  if (operation==="signup" && (nickname.length<2 || nickname.length>40 || /[\u0000-\u001f\u007f]/.test(nickname)))
    return respond("invalid");
  if (verifyOperation && !/^[a-zA-Z0-9_-]{20,128}$/.test(code)) return respond("expired");

  const setCookie = (response: NextResponse,value: string,purpose?: Purpose) => {
    const cookie = accounts.cookie(purpose);
    response.cookies.set(cookie.name,value,{...cookie.options,...(!value && {maxAge:0})});
    return response;
  };
  try {
    if (operation!=="logout" && !await accounts.rateLimit(operation,emailOperation ? email : verifyOperation ? code : current))
      return respond("limited");
    if (operation==="signup") {
      await accounts.provider.request("/signup","POST",{email,password,data:{nickname}});
      return respond("signupSent");
    }
    if (operation==="recover") {
      await accounts.provider.request("/recover","POST",{email});
      return respond("recoverySent");
    }
    if (operation==="confirm") {
      const tokens = await accounts.provider.exchange("/verify",{token_hash:code,type:"signup"});
      if (!tokens) return respond("expired");
      await accounts.provider.request("/logout?scope=local","POST",undefined,tokens.access_token).catch(()=>{});
      return respond("confirmed","/online/prihlasenie");
    }
    if (operation==="logout") {
      await accounts.close(current);
      return setCookie(respond("loggedOut","/online/prihlasenie"),"");
    }
    if (operation==="password") {
      if (form.get("potvrdenie")!==password) return respond("mismatch");
      return await accounts.reset(current,password)
        ? setCookie(respond("passwordChanged","/online/prihlasenie"),"") : respond("expired");
    }
    const purpose = operation==="login" ? "account" : "recovery";
    const tokens = operation==="login"
      ? await accounts.provider.exchange("/token?grant_type=password",{email,password})
      : await accounts.provider.exchange("/verify",{token_hash:code,type:"recovery"});
    if (!tokens) return respond(operation==="login" ? "denied" : "expired");
    const id = await accounts.create(tokens,purpose);
    if (!id) return respond("denied");
    if (current) await accounts.close(current);
    return setCookie(respond(purpose==="account" ? "signedIn" : "choosePassword",
      purpose==="account" ? "/online/profil" : "/online/obnova-hesla"),id,purpose);
  } catch {
    return respond("unavailable");
  }
}
