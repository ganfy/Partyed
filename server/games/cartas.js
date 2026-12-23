import { randomUUID } from 'node:crypto';
import { blackCards, whiteCards } from '../data/cartas.js';
import { clampInt, cleanText, deck, fail, shuffle } from '../util.js';

const HAND_SIZE = 7;

function dealHand(state, id) {
  const hand = (state.hands[id] ??= []);
  while (hand.length < HAND_SIZE) hand.push({ id: randomUUID().slice(0, 8), text: state.drawWhite() });
}

function nextRound(ctx, state) {
  const active = ctx.active();
  // El juez rota según el orden de llegada a la sala.
  const order = ctx.players();
  const from = order.indexOf(state.judge);
  state.judge =
    [...order.slice(from + 1), ...order.slice(0, from + 1)].find((id) => active.includes(id)) ?? order[0];
  state.round += 1;
  state.prompt = state.drawBlack();
  state.answers = {};
  state.table = [];
  state.winner = null;
  state.phase = 'answer';
  if (state.mode === 'opciones') active.forEach((id) => dealHand(state, id));
}

const pending = (ctx, state) => ctx.active().filter((id) => id !== state.judge && !state.answers[id]);

function reveal(state) {
  state.table = shuffle(Object.entries(state.answers)).map(([player, text]) => ({
    id: randomUUID().slice(0, 8),
    player,
    text,
  }));
  state.phase = 'judge';
}

function advanceIfReady(ctx, state) {
  if (state.phase === 'answer' && !pending(ctx, state).length && Object.keys(state.answers).length) {
    reveal(state);
  }
}

export default {
  id: 'cartas',
  name: 'Cartas incómodas',
  description: 'Completa la frase. Quien juzga elige la mejor respuesta anónima.',
  minPlayers: 3,

  create(ctx, options) {
    const state = {
      mode: options.mode === 'libre' ? 'libre' : 'opciones',
      goal: clampInt(options.goal, 1, 20, 5),
      drawBlack: deck(blackCards),
      drawWhite: deck(whiteCards),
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
        const index = state.hands[playerId].findIndex((c) => c.id === msg.cardId);
        if (index < 0) fail('No tienes esa carta.');
        state.answers[playerId] = state.hands[playerId].splice(index, 1)[0].text;
      }
      advanceIfReady(ctx, state);
    } else if (msg.type === 'choose') {
      if (state.phase !== 'judge') fail('Todavía no toca elegir.');
      if (!isJudge) fail('Solo elige quien juzga.');
      const entry = state.table.find((e) => e.id === msg.entryId);
      if (!entry) fail('Esa respuesta no existe.');
      state.winner = entry.id;
      state.scores[entry.player] = (state.scores[entry.player] ?? 0) + 1;
      state.phase = state.scores[entry.player] >= state.goal ? 'over' : 'result';
    } else if (msg.type === 'next') {
      if (state.phase !== 'result') fail('La ronda no ha terminado.');
      if (!isHost && !isJudge) fail('Espera a quien juzga.');
      nextRound(ctx, state);
    } else if (msg.type === 'skip') {
      if (!isHost) fail('Solo quien creó la sala puede forzar.');
      if (state.phase === 'answer' && Object.keys(state.answers).length) reveal(state);
      else if (state.phase === 'answer' || state.phase === 'judge') nextRound(ctx, state);
    } else {
      fail('Acción desconocida.');
    }
  },

  playersChanged(ctx, state) {
    const active = ctx.active();
    if (state.mode === 'opciones') active.forEach((id) => dealHand(state, id));
    if ((state.phase === 'answer' || state.phase === 'judge') && !active.includes(state.judge)) {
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
      judge: state.judge,
      scores: state.scores,
      hand: state.mode === 'opciones' ? (state.hands[me] ?? []) : [],
      myAnswer: state.answers[me] ?? null,
      waiting: state.phase === 'answer' ? pending(ctx, state).map(ctx.name) : [],
      table:
        state.phase === 'answer'
          ? []
          : state.table.map((e) => ({
              id: e.id,
              text: e.text,
              author: done ? ctx.name(e.player) : null,
              winner: e.id === state.winner,
            })),
    };
  },
};
