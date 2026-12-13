/** Deterministic PRNG shared by browser preview and offline render workers. */
export function hashSeed(seed: string | number): number {
  const input = String(seed)
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0 || 0x6d2b79f5
}

export function createSeededRandom(seed: string | number): () => number {
  let state = hashSeed(seed)
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 0x100000000
  }
}
