import { Pool } from "pg";
import { authConfig } from "../auth/config";
import { LobbyStore } from "./store";

let store: LobbyStore | undefined;

export function onlineLobby() {
  const lobby = process.env.SBL_LOBBY_DATABASE_URL;
  const provision = process.env.SBL_PROVISION_DATABASE_URL;
  if (!authConfig() || !lobby || !provision) return null;
  if (store) return store;

  const pool = (connectionString: string) => {
    const client = new Pool({connectionString,max:6,connectionTimeoutMillis:3000,statement_timeout:8000});
    client.on("error", () => { /* pg discards a disconnected idle connection. */ });
    return client;
  };
  return store = new LobbyStore(pool(lobby),pool(provision));
}
