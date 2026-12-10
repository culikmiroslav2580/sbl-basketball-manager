import { stableHash } from "../players/ratings";

export function seededRandom(seed: string) {
  // Avalanche related string seeds before xorshift, so adjacent possessions have independent-looking draws.
  let state = stableHash(seed);
  state = Math.imul(state ^ (state >>> 16), 0x7feb352d);
  state = Math.imul(state ^ (state >>> 15), 0x846ca68b);
  state = (state ^ (state >>> 16)) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
