export class GameError extends Error {}

export function fail(message) {
  throw new GameError(message);
}

export function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function cleanText(value, max = 200) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

export function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// Mazo que se rebaraja solo cuando se acaba.
export function deck(cards) {
  let pile = [];
  return () => {
    if (!pile.length) pile = shuffle(cards);
    return pile.pop();
  };
}
