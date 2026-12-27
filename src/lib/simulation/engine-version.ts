import type { GenerationContext } from "../players/generation";

/** Keep version metadata dependency-free for persistence and competition validation. */
export const MATCH_ENGINE_VERSION = "sbl-match-0.3";
export const POSITION_ENGINE_VERSION = "sbl-match-0.4-position";
export const engineVersionFor = (context: GenerationContext) =>
  context.generation?.version === 2 ? POSITION_ENGINE_VERSION : MATCH_ENGINE_VERSION;
