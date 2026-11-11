import artifact from "./imports/working-roster.json";
import { verifiedSeed } from "./verified-seed";
import { reviewWorkingRows } from "../../lib/players/working-import";

// A read-only review dataset. Never merged into signable playerCatalog.
export const workingRoster = reviewWorkingRows(artifact.rows, verifiedSeed.players, artifact.sourceFile);
