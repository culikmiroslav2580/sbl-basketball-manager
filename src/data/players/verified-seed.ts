import seed from "./seed.json";
import { validatePlayerCatalog } from "../../lib/players/import";
export const verifiedSeed = validatePlayerCatalog(seed);
