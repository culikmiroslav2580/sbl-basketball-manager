import type { GenerationContext } from "../players/generation";

/** Keep version metadata dependency-free for persistence and competition validation. */
export const MATCH_ENGINE_VERSION = "sbl-match-0.3";
export const POSITION_ENGINE_VERSION = "sbl-match-0.4-position";
export const TACTICAL_ENGINE_VERSION = "sbl-match-0.5-tactical";
export type MatchRules = { matchRules?: 2 };
export const tacticalEngine = (context:MatchRules) => context.matchRules===2;
export const engineVersionFor = (context: GenerationContext & MatchRules) =>
  tacticalEngine(context) ? TACTICAL_ENGINE_VERSION : context.generation?.version === 2 ? POSITION_ENGINE_VERSION : MATCH_ENGINE_VERSION;
