import { likelyPrompts } from '../data/probable.js';
import { draw, fail } from './util.js';

function nextRound(state) {
  state.round += 1;
  state.prompt = draw(state, 'pile', likelyPrompts);
  state.votes = {};
  state.phase = 'vote';
}

const pending = (ctx, state) => ctx.active().filter((id) => !state.votes[id]);

function advanceIfReady(ctx, state) {
  if (state.phase === 'vote' && !pending(ctx, state).length && Object.keys(state.votes).length) {
    state.phase = 'result';
  }
}

export default {
  id: 'probable',
  name: '¿Quién es más probable?',
  description: 'Voten en secreto quién del grupo encaja mejor.',
  minPlayers: 3,

  create() {
    const state = { pile: [], round: 0 };
    nextRound(state);
    return state;
  },

  action(ctx, state, playerId, msg, isHost) {
    if (msg.type === 'vote') {
      if (state.phase !== 'vote') fail('La votación ya cerró.');
      if (state.votes[playerId]) fail('Ya votaste.');
      if (!ctx.players().includes(msg.target)) fail('Esa persona no está.');
      state.votes[playerId] = msg.target;
      advanceIfReady(ctx, state);
    } else if (msg.type === 'next') {
      if (state.phase !== 'result') fail('Todavía están votando.');
      if (!isHost) fail('Solo quien creó la sala pasa de ronda.');
      nextRound(state);
    } else if (msg.type === 'skip') {
      if (!isHost) fail('Solo quien creó la sala puede forzar.');
      if (state.phase === 'vote') state.phase = 'result';
    } else {
      fail('Acción desconocida.');
    }
  },

  playersChanged(ctx, state) {
    advanceIfReady(ctx, state);
  },

  view(ctx, state, me) {
    let results = null;
    if (state.phase === 'result') {
      const tally = {};
      for (const target of Object.values(state.votes)) tally[target] = (tally[target] ?? 0) + 1;
      results = Object.entries(tally)
        .map(([id, votes]) => ({ name: ctx.name(id), votes }))
        .sort((a, b) => b.votes - a.votes);
    }
    return {
      phase: state.phase,
      round: state.round,
      prompt: state.prompt,
      voted: !!state.votes[me],
      waiting: state.phase === 'vote' ? pending(ctx, state).map(ctx.name) : [],
      results,
    };
  },
};
