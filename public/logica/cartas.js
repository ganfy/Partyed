import { decks } from '../data/cartas.js';
import { specials } from '../data/especiales.js';
import { clampInt, cleanText, draw, fail, pick, randomId, shuffle } from './util.js';

const HAND_SIZE = 7;

export const BARAJAS = ['media', 'hardcore', 'pop', 'mixto', 'escalada'];

// Qué barajas participan en una ronda. En "escalada" se suman de a pocos.
export function decksFor(baraja, laboral, round) {
  let names;
  if (baraja === 'mixto') return ['media', 'hardcore', 'pop', 'laboral'];
  if (baraja === 'escalada') names = ['media', 'hardcore', 'pop'].slice(0, 1 + Math.floor((round - 1) / 3));
  else names = [baraja];
  return laboral ? [...names, 'laboral'] : names;
}

const cardsOf = (names, color) => names.flatMap((name) => decks[name][color]);

// Al sumarse barajas nuevas, sus cartas se mezclan con lo que queda del mazo.
function addDecks(state) {
  const names = decksFor(state.baraja, state.laboral, state.round);
  const added = names.filter((name) => !state.decks.includes(name));
  if (!added.length) return;
  if (state.decks.length) {
    state.black = shuffle([...state.black, ...cardsOf(added, 'black')]);
    state.white = shuffle([...state.white, ...cardsOf(added, 'white')]);
  }
  state.decks = names;
}

function dealHand(state, id) {
  const hand = (state.hands[id] ??= []);
  const cards = cardsOf(state.decks, 'white');
  const held = new Set(Object.values(state.hands).flat().map((c) => c.text));
  // Si hay más cartas en mano que en el mazo, se permiten repetidas.
  let tries = cards.length;
  while (hand.length < HAND_SIZE) {
    const text = draw(state, 'white', cards);
    if (held.has(text) && tries-- > 0) continue;
    held.add(text);
    hand.push({ id: randomId(), text });
  }
}

function playSpecial(ctx, state) {
  state.special = null;
  if (!state.useSpecials || Math.random() >= 0.25) return;
  // Los efectos sobre la mano no tienen sentido escribiendo libre.
  const pool = specials.filter((s) => state.mode === 'opciones' || !s.effect);
  state.special = pick(pool);
  if (state.special.effect === 'rotate') {
    const active = ctx.active();
    const hands = active.map((id) => state.hands[id]);
    // "A la derecha": cada quien recibe la mano de la persona anterior.
    active.forEach((id, i) => (state.hands[id] = hands[(i - 1 + hands.length) % hands.length]));
  }
}

function nextRound(ctx, state) {
  const active = ctx.active();
  // El juez rota según el orden de llegada a la sala.
  const order = ctx.players();
  if (state.decides === 'juez') {
    const from = order.indexOf(state.judge);
    state.judge =
      [...order.slice(from + 1), ...order.slice(0, from + 1)].find((id) => active.includes(id)) ?? order[0];
  }
  state.round += 1;
  addDecks(state);
  state.prompt = draw(state, 'black', cardsOf(state.decks, 'black'));
  state.answers = {};
  state.table = [];
  state.votes = {};
  state.winners = [];
  state.phase = 'answer';
  if (state.mode === 'opciones') active.forEach((id) => dealHand(state, id));
  playSpecial(ctx, state);
}

const pending = (ctx, state) => ctx.active().filter((id) => id !== state.judge && !state.answers[id]);

function reveal(state) {
  state.table = shuffle(Object.entries(state.answers)).map(([player, text]) => ({
    id: randomId(),
    player,
    text,
  }));
  state.phase = 'judge';
}

// Sin juez: votan quienes tengan al menos una respuesta ajena que elegir.
const pendingVotes = (ctx, state) =>
  ctx.active().filter((id) => !state.votes[id] && state.table.some((e) => e.player !== id));

function award(state, entries) {
  state.winners = entries.map((e) => e.id);
  for (const { player } of entries) state.scores[player] = (state.scores[player] ?? 0) + 1;
  state.phase = entries.some((e) => state.scores[e.player] >= state.goal) ? 'over' : 'result';
}

const votesFor = (state, entry) => Object.values(state.votes).filter((id) => id === entry.id).length;

// En empate, cada respuesta más votada suma un punto.
function countVotes(state) {
  const max = Math.max(...state.table.map((e) => votesFor(state, e)));
  award(state, state.table.filter((e) => votesFor(state, e) === max));
}

function advanceIfReady(ctx, state) {
  if (state.phase === 'answer' && !pending(ctx, state).length && Object.keys(state.answers).length) {
    reveal(state);
  }
  if (
    state.decides === 'todos' &&
    state.phase === 'judge' &&
    !pendingVotes(ctx, state).length &&
    Object.keys(state.votes).length
  ) {
    countVotes(state);
  }
}

export default {
  id: 'cartas',
  name: 'Cartas incómodas',
  description: 'Completa la frase. Gana la mejor respuesta anónima, con juez o por votación.',
  minPlayers: 3,

  create(ctx, options) {
    const state = {
      mode: options.mode === 'libre' ? 'libre' : 'opciones',
      decides: options.decides === 'todos' ? 'todos' : 'juez',
      goal: clampInt(options.goal, 1, 20, 5),
      baraja: BARAJAS.includes(options.baraja) ? options.baraja : 'media',
      laboral: options.laboral === 'si',
      useSpecials: options.especiales !== 'no',
      decks: [],
      black: [],
      white: [],
      hands: {},
      scores: {},
      judge: null,
      round: 0,
    };
    nextRound(ctx, state);
    return state;
  },

  action(ctx, state, playerId, msg, isHost) {
    const isJudge = playerId === state.judge;
    if (msg.type === 'answer') {
      if (state.phase !== 'answer') fail('Ya no se reciben respuestas.');
      if (isJudge) fail('Esta ronda te toca juzgar.');
      if (state.answers[playerId]) fail('Ya enviaste tu respuesta.');
      if (state.mode === 'libre') {
        const text = cleanText(msg.text, 120);
        if (!text) fail('Escribe algo.');
        state.answers[playerId] = text;
      } else {
        dealHand(state, playerId);
        const ids = [...new Set(Array.isArray(msg.cardIds) ? msg.cardIds : [msg.cardId])];
        const max = state.special?.effect === 'double' ? 2 : 1;
        const chosen = ids.map((id) => state.hands[playerId].find((c) => c.id === id));
        if (!ids.length || ids.length > max || chosen.includes(undefined)) fail('No tienes esa carta.');
        state.hands[playerId] = state.hands[playerId].filter((c) => !ids.includes(c.id));
        state.answers[playerId] = chosen.map((c) => c.text).join(' + ');
      }
      advanceIfReady(ctx, state);
    } else if (msg.type === 'vote') {
      if (state.decides !== 'todos' || state.phase !== 'judge') fail('No es momento de votar.');
      if (state.votes[playerId]) fail('Ya votaste.');
      const entry = state.table.find((e) => e.id === msg.entryId);
      if (!entry) fail('Esa respuesta no existe.');
      if (entry.player === playerId) fail('No puedes votar por la tuya.');
      state.votes[playerId] = entry.id;
      advanceIfReady(ctx, state);
    } else if (msg.type === 'choose') {
      if (state.phase !== 'judge') fail('Todavía no toca elegir.');
      if (!isJudge) fail('Solo elige quien juzga.');
      const entry = state.table.find((e) => e.id === msg.entryId);
      if (!entry) fail('Esa respuesta no existe.');
      award(state, [entry]);
    } else if (msg.type === 'next') {
      if (state.phase !== 'result') fail('La ronda no ha terminado.');
      if (!isHost && !isJudge) fail(state.judge ? 'Espera a quien juzga.' : 'Solo quien creó la sala pasa de ronda.');
      nextRound(ctx, state);
    } else if (msg.type === 'skip') {
      if (!isHost) fail('Solo quien creó la sala puede forzar.');
      if (state.phase === 'answer' && Object.keys(state.answers).length) reveal(state);
      else if (state.phase === 'judge' && Object.keys(state.votes).length) countVotes(state);
      else if (state.phase === 'answer' || state.phase === 'judge') nextRound(ctx, state);
    } else {
      fail('Acción desconocida.');
    }
  },

  playersChanged(ctx, state) {
    const active = ctx.active();
    if (state.mode === 'opciones') active.forEach((id) => dealHand(state, id));
    const playing = state.phase === 'answer' || state.phase === 'judge';
    if (state.decides === 'juez' && playing && !active.includes(state.judge)) {
      // Sin juez no hay ronda: pasa a la siguiente persona.
      if (active.length) nextRound(ctx, state);
      return;
    }
    advanceIfReady(ctx, state);
  },

  view(ctx, state, me) {
    const done = state.phase === 'result' || state.phase === 'over';
    return {
      mode: state.mode,
      phase: state.phase,
      round: state.round,
      goal: state.goal,
      prompt: state.prompt,
      special: state.special,
      decks: state.decks,
      decides: state.decides,
      judge: state.judge,
      myVote: state.votes[me] ?? null,
      scores: state.scores,
      hand: state.mode === 'opciones' ? (state.hands[me] ?? []) : [],
      myAnswer: state.answers[me] ?? null,
      waiting:
        state.phase === 'answer'
          ? pending(ctx, state).map(ctx.name)
          : state.phase === 'judge' && state.decides === 'todos'
            ? pendingVotes(ctx, state).map(ctx.name)
            : [],
      table:
        state.phase === 'answer'
          ? []
          : state.table.map((e) => ({
              id: e.id,
              text: e.text,
              author: done ? ctx.name(e.player) : null,
              winner: state.winners.includes(e.id),
              mine: e.player === me,
              votes: done && state.decides === 'todos' ? votesFor(state, e) : null,
            })),
    };
  },
};
