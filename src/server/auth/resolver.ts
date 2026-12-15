import { cookies } from "next/headers";
import type { ActorResolver } from "../commands/command-service";
import { onlineAccounts } from "./accounts";

export async function onlineProfile() {
  const accounts = onlineAccounts();
  if (!accounts) return null;
  const cookie = (await cookies()).get(accounts.cookie().name)?.value;
  return accounts.authenticated(cookie,"account");
}

/** Supply to command and read services in a server request. Caller payload is unused. */
export const resolveOnlineActor: ActorResolver<unknown> = async () => (await onlineProfile())?.id ?? null;
