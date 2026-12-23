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

// Saca una carta de state[key] y lo rebaraja cuando se acaba. Todo es JSON, así la partida se puede guardar.
export function draw(state, key, cards) {
  if (!state[key]?.length) state[key] = shuffle(cards);
  return state[key].pop();
}

export function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('');
}
