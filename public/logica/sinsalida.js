import { levels } from '../data/sinsalida.js';
import { twists } from '../data/especiales.js';
import { clampInt, cleanText, draw, fail, pick, randomId, shuffle } from './util.js';

const problemsOf = (ids) => levels.filter((l) => ids.includes(l.id)).flatMap((l) => l.problems);

// En "escalada" sube un nivel cada tres rondas.
function levelsFor(state) {
  if (state.level === 'escalada') return [Math.min(4, 1 + Math.floor((state.round - 1) / 3))];
  if (state.level === 'mezcla') return [0, 1, 2, 3, 4];
  return [Number(state.level)];
}

function nextRound(ctx, state) {
  ctx.clearTimer();
  const active = ctx.active();
  const order = ctx.players();
  const from = order.indexOf(state.reader);
  state.reader =
    [...order.slice(from + 1), ...order.slice(0, from + 1)].find((id) => active.includes(id)) ?? order[0];
  state.round += 1;
  const ids = levelsFor(state);
  if (String(ids) !== state.pileLevels) {
    state.pile = [];
    state.pileLevels = String(ids);
  }
  state.problem = draw(state, 'pile', problemsOf(ids));
  state.answers = {};
  state.patches = {};
  state.table = [];
  state.votes = {};
  state.winners = [];
  state.queue = [];
  state.note = null;
  state.complication = null;
  state.twist = state.useTwists && Math.random() < 0.35 ? pick(twists) : null;
  if (state.twist?.effect === 'note') {
    state.phase = 'note';
    state.deadline = null;
  } else if (state.twist?.effect === 'together') {
    state.phase = 'together';
    state.deadline = null;
  } else {
    propose(ctx, state);
  }
}

function startClock(ctx, state, seconds) {
  ctx.clearTimer();
  state.deadline = seconds ? Date.now() + seconds * 1000 : null;
  if (seconds) ctx.setTimer(seconds * 1000, () => timeUp(ctx, state));
}

const answerSeconds = (state) => (state.twist?.effect === 'fast' ? 30 : state.seconds);
const solvers = (ctx, state) => ctx.active().filter((id) => id !== state.reader);

function propose(ctx, state) {
  if (state.how === 'voz') {
    state.queue = solvers(ctx, state);
    state.phase = 'speak';
  } else {
    state.phase = 'answer';
  }
  startClock(ctx, state, answerSeconds(state));
}

function timeUp(ctx, state) {
  if (state.phase === 'answer') closeAnswers(ctx, state);
  else if (state.phase === 'speak') nextSpeaker(ctx, state);
  else if (state.phase === 'patch') openVote(ctx, state);
}

function nextSpeaker(ctx, state) {
  const speaker = state.queue.shift();
  if (speaker) state.answers[speaker] = '';
  const active = ctx.active();
  while (state.queue.length && !active.includes(state.queue[0])) state.queue.shift();
  if (state.queue.length) startClock(ctx, state, answerSeconds(state));
  else closeAnswers(ctx, state);
}

function closeAnswers(ctx, state) {
  ctx.clearTimer();
  state.deadline = null;
  if (!Object.keys(state.answers).length) return nextRound(ctx, state);
  state.table = shuffle(Object.keys(state.answers)).map((player) => ({ id: randomId(), player }));
  if (state.twist?.effect === 'late') state.phase = 'complicate';
  else openVote(ctx, state);
}

function openVote(ctx, state) {
  ctx.clearTimer();
  state.deadline = null;
  state.phase = 'vote';
}

// Con menos de 4 personas quien lee también vota; si no, siempre habría empate.
const readerVotes = (ctx, state) => state.readerVotes || ctx.active().length < 4;
const voters = (ctx, state) =>
  ctx.active().filter(
    (id) => (id !== state.reader || readerVotes(ctx, state)) && state.table.some((e) => e.player !== id),
  );
const pendingVotes = (ctx, state) => voters(ctx, state).filter((id) => !state.votes[id]);
const votesFor = (state, entry) => Object.values(state.votes).filter((id) => id === entry.id).length;

function countVotes(state) {
  const max = Math.max(...state.table.map((e) => votesFor(state, e)));
  const winners = state.table.filter((e) => votesFor(state, e) === max);
  state.winners = winners.map((e) => e.id);
  for (const { player } of winners) state.scores[player] = (state.scores[player] ?? 0) + 1;
  state.phase = winners.some((e) => state.scores[e.player] >= state.goal) ? 'over' : 'result';
}

const pendingAnswers = (ctx, state) => solvers(ctx, state).filter((id) => !(id in state.answers));
const pendingPatches = (ctx, state) =>
  state.table.map((e) => e.player).filter((id) => ctx.active().includes(id) && !(id in state.patches));

function advanceIfReady(ctx, state) {
  if (state.phase === 'answer' && !pendingAnswers(ctx, state).length && Object.keys(state.answers).length) {
    closeAnswers(ctx, state);
  } else if (state.phase === 'patch' && !pendingPatches(ctx, state).length) {
    openVote(ctx, state);
  } else if (state.phase === 'vote' && !pendingVotes(ctx, state).length && Object.keys(state.votes).length) {
    countVotes(state);
  }
}

export default {
  id: 'sinsalida',
  name: 'Sin Salida',
  description: 'El problema es tuyo. La solución también.',
  minPlayers: 3,

  create(ctx, options) {
    const state = {
      level: ['0', '1', '2', '3', '4', 'escalada', 'mezcla'].includes(options.level) ? options.level : 'escalada',
      how: options.how === 'voz' ? 'voz' : 'escrito',
      seconds: clampInt(options.seconds, 0, 180, 60),
      goal: clampInt(options.goal, 1, 20, 5),
      readerVotes: options.readerVotes === 'si',
      useTwists: options.twists !== 'no',
      scores: {},
      reader: null,
      round: 0,
      pile: [],
    };
    nextRound(ctx, state);
    return state;
  },

  action(ctx, state, playerId, msg, isHost) {
    const isReader = playerId === state.reader;
    const readerOrHost = () => {
      if (!isReader && !isHost) fail('Eso lo hace quien lee.');
    };
    if (msg.type === 'note') {
      if (state.phase !== 'note' && state.phase !== 'complicate') fail('No es momento.');
      readerOrHost();
      const text = cleanText(msg.text, 160);
      if (!text) fail('Escríbelo primero.');
      if (state.phase === 'note') {
        state.note = text;
        propose(ctx, state);
      } else {
        state.complication = text;
        // En voz alta se comenta hablando; escrito, cada quien ajusta su plan.
        if (state.how === 'voz') openVote(ctx, state);
        else {
          state.phase = 'patch';
          startClock(ctx, state, state.seconds);
        }
      }
    } else if (msg.type === 'answer') {
      if (state.phase !== 'answer' && state.phase !== 'patch') fail('Ya no se reciben soluciones.');
      if (isReader) fail('Esta ronda te toca leer.');
      const target = state.phase === 'answer' ? state.answers : state.patches;
      if (playerId in target) fail('Ya enviaste, no hay segundas oportunidades.');
      if (state.phase === 'patch' && !(playerId in state.answers)) fail('No presentaste solución.');
      const text = cleanText(msg.text, 280);
      if (!text) fail('Escribe algo.');
      target[playerId] = text;
      advanceIfReady(ctx, state);
    } else if (msg.type === 'spoken') {
      if (state.phase !== 'speak') fail('No es momento.');
      if (playerId !== state.queue[0] && !isHost) fail('No es tu turno.');
      nextSpeaker(ctx, state);
    } else if (msg.type === 'vote') {
      if (state.phase !== 'vote') fail('No es momento de votar.');
      if (!voters(ctx, state).includes(playerId)) fail('Quien lee no vota.');
      if (state.votes[playerId]) fail('Ya votaste.');
      const entry = state.table.find((e) => e.id === msg.entryId);
      if (!entry) fail('Esa solución no existe.');
      if (entry.player === playerId) fail('No puedes votar por la tuya.');
      state.votes[playerId] = entry.id;
      advanceIfReady(ctx, state);
    } else if (msg.type === 'next') {
      if (state.phase !== 'result' && state.phase !== 'together') fail('La ronda no ha terminado.');
      readerOrHost();
      nextRound(ctx, state);
    } else if (msg.type === 'skip') {
      if (!isHost) fail('Solo quien creó la sala puede forzar.');
      if (state.phase === 'answer') closeAnswers(ctx, state);
      else if (state.phase === 'speak') nextSpeaker(ctx, state);
      else if (state.phase === 'patch' || state.phase === 'complicate') openVote(ctx, state);
      else if (state.phase === 'vote' && Object.keys(state.votes).length) countVotes(state);
      else nextRound(ctx, state);
    } else {
      fail('Acción desconocida.');
    }
  },

  resume(ctx, state) {
    if (state.deadline) ctx.setTimer(Math.max(0, state.deadline - Date.now()), () => timeUp(ctx, state));
  },

  playersChanged(ctx, state) {
    const waitingReader = state.phase === 'note' || state.phase === 'complicate';
    if (waitingReader && !ctx.active().includes(state.reader)) {
      if (ctx.active().length) nextRound(ctx, state);
      return;
    }
    advanceIfReady(ctx, state);
  },

  view(ctx, state, me) {
    const done = state.phase === 'result' || state.phase === 'over';
    const voting = state.phase === 'vote';
    const waiting = {
      answer: () => pendingAnswers(ctx, state),
      patch: () => pendingPatches(ctx, state),
      vote: () => pendingVotes(ctx, state),
    }[state.phase];
    return {
      phase: state.phase,
      how: state.how,
      round: state.round,
      goal: state.goal,
      level: levels.filter((l) => levelsFor(state).includes(l.id)).map((l) => l.name),
      problem: state.problem,
      reader: state.reader,
      twist: state.twist,
      note: state.note,
      complication: state.complication,
      scores: state.scores,
      speaker: state.phase === 'speak' ? { id: state.queue[0], name: ctx.name(state.queue[0]) } : null,
      secondsLeft: state.deadline ? Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000)) : null,
      myAnswer: state.answers[me] ?? null,
      sent: state.phase === 'patch' ? me in state.patches : me in state.answers,
      canVote: voting && voters(ctx, state).includes(me),
      myVote: state.votes[me] ?? null,
      waiting: waiting ? waiting().map(ctx.name) : [],
      table:
        voting || done
          ? state.table.map((e) => ({
              id: e.id,
              // En voz alta se vota a la persona; escrito, el texto sin firma.
              text: state.how === 'voz' ? ctx.name(e.player) : state.answers[e.player],
              patch: state.patches[e.player] ?? null,
              mine: e.player === me,
              author: done ? ctx.name(e.player) : null,
              winner: state.winners.includes(e.id),
              votes: done ? votesFor(state, e) : null,
            }))
          : [],
    };
  },
};
