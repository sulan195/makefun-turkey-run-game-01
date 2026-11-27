// Gobble Dash — deterministic randomness (mulberry32) plus small numeric
// helpers. Every run that matters (screenshots, tests) is seeded, so the
// same seed always deals the same farmyard.
export function mulberry32(seed) {
  let state = (seed >>> 0) || 0x6d2b79f5;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Accept a number, a numeric string, or any text (FNV-1a hashed); anything
// unusable falls back to the default seed instead of breaking the run.
export function parseSeed(rawValue, fallback = 20261126) {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return fallback >>> 0;
  }
  const numeric = Number(rawValue);
  if (Number.isFinite(numeric)) {
    return (Math.floor(numeric) >>> 0) || (fallback >>> 0);
  }
  let hash = 2166136261 >>> 0;
  const text = String(rawValue);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash || (fallback >>> 0);
}

export function randRange(rng, min, max) {
  return min + (max - min) * rng();
}

export function randInt(rng, min, max) {
  return Math.floor(randRange(rng, min, max + 1));
}

export function randChoice(rng, list) {
  if (!list || list.length === 0) return undefined;
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

export function randChance(rng, probability) {
  return rng() < probability;
}

export function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}
