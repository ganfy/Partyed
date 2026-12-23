import { levels } from '../data/probable.js';
import { probableSpecials } from '../data/especiales.js';
import { draw, fail, pick, shuffle } from './util.js';

const PRESETS = { suave: [1, 2], todos: [1, 2, 3, 4, 5, 6], desbloqueo: [1, 2] };
// Orden en que se desbloquean.
const LOCKED = [3, 4, 5];

const promptsOf = (ids) => levels.filter((l) => ids.includes(l.id)).flatMap((l) => l.prompts);
const levelName = (id) => levels.find((l) => l.id === id).name;
const nextLocked = (state) => (state.unlockable ? LOCKED.find((id) => !state.levels.includes(id)) : undefined);

function nextRound(ctx, state) {
  state.round += 1;
  state.prompt = draw(state, 'pile', promptsOf(state.levels));
  state.votes = {};
  state.unlockVotes = {};
  state.phase = 'vote';
  state.special = null;
  state.avenger = null;
  if (state.revenge && ctx.active().includes(state.revenge)) {
    // La venganza ocupa la ronda: señala una sola persona.
    state.avenger = state.revenge;
  } else if (state.useSpecials && Math.random() < 0.25) {
    state.special = pick(probableSpecials);
  }
  state.revenge = null;
}

const voters = (ctx, state) => (state.avenger ? [state.avenger] : ctx.active());
const pending = (ctx, state) => voters(ctx, state).filter((id) => !state.votes[id]);
const picksNeeded = (ctx, state) =>
  state.special?.id === 'doble' ? Math.min(2, ctx.players().length - 1) : 1;

function tally(state) {
  const count = {};
  for (const target of Object.values(state.votes).flat()) count[target] = (count[target] ?? 0) + 1;
  return count;
}

function topOf(count) {
  const max = Math.max(0, ...Object.values(count));
  return Object.keys(count).filter((id) => count[id] === max);
}

function showResult(state) {
  state.phase = 'result';
  const top = topOf(tally(state));
  if (state.special?.id === 'venganza' && top.length) state.revenge = shuffle(top)[0];
}

function closeUnlock(ctx, state) {
  const answers = Object.values(state.unlockVotes);
  const id = nextLocked(state);
  if (answers.filter(Boolean).length > answers.length / 2) {
    state.levels.push(id);
    // Mazo nuevo, con el nivel recién abierto por delante para que se note.
    state.pile = [...shuffle(promptsOf(state.levels)), ...shuffle(promptsOf([id])).slice(0, 2)];
  }
  nextRound(ctx, state);
}

const pendingUnlock = (ctx, state) => ctx.active().filter((id) => !(id in state.unlockVotes));

function advanceIfReady(ctx, state) {
  if (state.phase === 'vote') {
    // Si quien se venga se fue, la ronda pasa a ser normal.
    if (state.avenger && !ctx.active().includes(state.avenger)) state.avenger = null;
    if (!pending(ctx, state).length && Object.keys(state.votes).length) showResult(state);
  } else if (state.phase === 'unlock' && !pendingUnlock(ctx, state).length) {
    closeUnlock(ctx, state);
  }
}

export default {
  id: 'probable',
  name: 'Dedocracia',
  description: '¿Quién es más probable? Todos señalan a la vez. No hay respuestas correctas: gana el caos.',
  minPlayers: 3,

  create(ctx, options) {
    const single = levels.find((l) => String(l.id) === options.nivel);
    const preset = PRESETS[options.nivel] ? options.nivel : 'suave';
    const state = {
      levels: single ? [single.id] : [...PRESETS[preset]],
      unlockable: !single && preset === 'desbloqueo',
      useSpecials: options.especiales !== 'no',
      pile: [],
      round: 0,
      revenge: null,
    };
    nextRound(ctx, state);
    return state;
  },

  action(ctx, state, playerId, msg, isHost) {
    if (msg.type === 'vote') {
      if (state.phase !== 'vote') fail('La votación ya cerró.');
      if (!voters(ctx, state).includes(playerId)) fail('Esta ronda no te toca señalar.');
      if (state.votes[playerId]) fail('Ya votaste.');
      const targets = [...new Set(Array.isArray(msg.targets) ? msg.targets : [])];
      const needed = picksNeeded(ctx, state);
      if (targets.length !== needed) fail(needed === 1 ? 'Señala a una persona.' : 'Señala a dos personas.');
      if (targets.some((id) => !ctx.players().includes(id))) fail('Esa persona no está.');
      if (targets.includes(playerId) && state.special?.id !== 'auto') fail('Esta vez no puedes señalarte.');
      state.votes[playerId] = targets;
      advanceIfReady(ctx, state);
    } else if (msg.type === 'next') {
      if (state.phase !== 'result') fail('Todavía están votando.');
      if (!isHost) fail('Solo quien creó la sala pasa de ronda.');
      nextRound(ctx, state);
    } else if (msg.type === 'proposeUnlock') {
      if (state.phase !== 'result' || !nextLocked(state)) fail('No hay un nivel por desbloquear.');
      if (!isHost) fail('Solo quien creó la sala puede proponerlo.');
      state.phase = 'unlock';
      state.unlockVotes = {};
    } else if (msg.type === 'unlock') {
      if (state.phase !== 'unlock') fail('No hay una votación abierta.');
      if (playerId in state.unlockVotes) fail('Ya votaste.');
      state.unlockVotes[playerId] = msg.yes === true;
      advanceIfReady(ctx, state);
    } else if (msg.type === 'skip') {
      if (!isHost) fail('Solo quien creó la sala puede forzar.');
      if (state.phase === 'vote') showResult(state);
      else if (state.phase === 'unlock') closeUnlock(ctx, state);
    } else {
      fail('Acción desconocida.');
    }
  },

  playersChanged(ctx, state) {
    advanceIfReady(ctx, state);
  },

  view(ctx, state, me) {
    let results = null;
    let top = [];
    let unanimous = false;
    if (state.phase === 'result') {
      const count = tally(state);
      top = topOf(count);
      unanimous = Object.keys(count).length === 1;
      results = Object.entries(count)
        .map(([id, votes]) => ({
          id,
          name: ctx.name(id),
          votes,
          // Solo "El tribunal" revela quién señaló.
          by:
            state.special?.id === 'tribunal'
              ? Object.keys(state.votes).filter((v) => state.votes[v].includes(id)).map(ctx.name)
              : null,
        }))
        .sort((a, b) => b.votes - a.votes);
    }
    const locked = nextLocked(state);
    return {
      phase: state.phase,
      round: state.round,
      prompt: state.prompt,
      special: state.special,
      avenger: state.avenger && { id: state.avenger, name: ctx.name(state.avenger) },
      picks: picksNeeded(ctx, state),
      levelNames: state.levels.map(levelName),
      nextLevel: locked ? levelName(locked) : null,
      voted: !!state.votes[me],
      unlockVoted: me in state.unlockVotes,
      waiting:
        state.phase === 'vote'
          ? pending(ctx, state).map(ctx.name)
          : state.phase === 'unlock'
            ? pendingUnlock(ctx, state).map(ctx.name)
            : [],
      results,
      top: top.map(ctx.name),
      unanimous,
    };
  },
};
