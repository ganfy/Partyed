import { defaultPunishments } from '../data/castigos.js';
import { clampInt, cleanText, fail, pick, shuffle } from './util.js';

function startCollect(ctx, state) {
  ctx.clearTimer();
  state.round += 1;
  state.phase = 'collect';
  state.submitted = {};
  state.queue = [];
  state.current = null;
}

function spread(questions, participants) {
  const load = new Map(shuffle(participants).map((id) => [id, []]));
  for (const question of shuffle(questions)) {
    const candidates = [...load.keys()].filter((id) => id !== question.author);
    if (!candidates.length) continue;
    const min = Math.min(...candidates.map((id) => load.get(id).length));
    const target = pick(candidates.filter((id) => load.get(id).length === min));
    load.get(target).push(question);
  }
  return load;
}

const unevenness = (load) => {
  const sizes = [...load.values()].map((list) => list.length);
  return Math.max(...sizes) - Math.min(...sizes);
};

// Reparte cada pregunta a otra persona, lo más parejo posible, y alterna los turnos.
export function assign(questions, participants) {
  let load = spread(questions, participants);
  // Un reparto al azar puede dejar a alguien sin pregunta: se prueba de nuevo.
  for (let i = 0; i < 100 && unevenness(load) > 1; i++) {
    const other = spread(questions, participants);
    if (unevenness(other) < unevenness(load)) load = other;
  }
  const queue = [];
  const rows = shuffle([...load.entries()]);
  for (let i = 0; rows.some(([, list]) => list[i]); i++) {
    for (const [target, list] of rows) {
      if (list[i]) queue.push({ target, author: list[i].author, text: list[i].text });
    }
  }
  return queue;
}

function startTurns(ctx, state) {
  const questions = Object.entries(state.submitted).flatMap(([author, texts]) =>
    texts.map((text) => ({ author, text })),
  );
  state.queue = assign(questions, ctx.active());
  state.total = state.queue.length;
  nextTurn(ctx, state);
}

function nextTurn(ctx, state) {
  ctx.clearTimer();
  const active = ctx.active();
  let turn = state.queue.shift();
  while (turn && !active.includes(turn.target)) turn = state.queue.shift();
  if (!turn) {
    state.phase = 'done';
    state.current = null;
    return;
  }
  state.current = { ...turn, answer: null, punishment: null, spoken: false };
  state.phase = 'turn';
  state.deadline = null;
  if (state.seconds) {
    state.deadline = Date.now() + state.seconds * 1000;
    ctx.setTimer(state.seconds * 1000, () => punish(ctx, state));
  }
}

function punish(ctx, state) {
  ctx.clearTimer();
  state.current.punishment = pick(state.punishments);
  state.current.custom = false;
  state.phase = 'reveal';
}

const pending = (ctx, state) => ctx.active().filter((id) => !state.submitted[id]);

function advanceIfReady(ctx, state) {
  if (state.phase === 'collect' && !pending(ctx, state).length && ctx.active().length >= 2) {
    startTurns(ctx, state);
  }
}

export default {
  id: 'preguntas',
  name: 'Confesionario',
  description: 'Deja preguntas sin firma: caen al azar. Si no respondes, hay castigo.',
  minPlayers: 2,

  create(ctx, options) {
    const custom = String(options.punishments ?? '')
      .split('\n')
      .map((line) => cleanText(line, 120))
      .filter(Boolean)
      .slice(0, 50);
    const state = {
      perPlayer: clampInt(options.perPlayer, 1, 5, 1),
      seconds: clampInt(options.seconds, 0, 300, 60),
      punishments: custom.length ? custom : defaultPunishments,
      round: 0,
      total: 0,
    };
    startCollect(ctx, state);
    return state;
  },

  action(ctx, state, playerId, msg, isHost) {
    const isTarget = playerId === state.current?.target;
    if (msg.type === 'submit') {
      if (state.phase !== 'collect') fail('Ya empezó la ronda.');
      if (state.submitted[playerId]) fail('Ya enviaste tus preguntas.');
      const texts = (Array.isArray(msg.questions) ? msg.questions : [])
        .slice(0, state.perPlayer)
        .map((q) => cleanText(q, 200))
        .filter(Boolean);
      if (texts.length < state.perPlayer) fail('Completa todas las preguntas.');
      state.submitted[playerId] = texts;
      advanceIfReady(ctx, state);
    } else if (msg.type === 'answer' || msg.type === 'spoken' || msg.type === 'pass') {
      if (state.phase !== 'turn') fail('No es momento de responder.');
      if (!isTarget) fail('No es tu turno.');
      if (msg.type === 'pass') return punish(ctx, state);
      if (msg.type === 'answer') {
        const text = cleanText(msg.text, 300);
        if (!text) fail('Escribe tu respuesta.');
        state.current.answer = text;
      } else {
        state.current.spoken = true;
      }
      ctx.clearTimer();
      state.phase = 'reveal';
    } else if (msg.type === 'punishment' || msg.type === 'reroll') {
      if (state.phase !== 'reveal' || !state.current.punishment) fail('No hay un castigo que cambiar.');
      if (isTarget) fail('Tu castigo lo pone el grupo.');
      if (msg.type === 'reroll') {
        const others = state.punishments.filter((x) => x !== state.current.punishment);
        state.current.punishment = pick(others.length ? others : state.punishments);
        state.current.custom = false;
      } else {
        const text = cleanText(msg.text, 160);
        if (!text) fail('Escribe el castigo.');
        state.current.punishment = text;
        state.current.custom = true;
      }
    } else if (msg.type === 'next') {
      if (state.phase === 'reveal') {
        // El castigo lo da por cumplido el grupo; una respuesta, quien respondió.
        const allowed = state.current.punishment ? !isTarget : isTarget;
        if (!isHost && !allowed) fail('Espera a que sigan los demás.');
        nextTurn(ctx, state);
      } else if (state.phase === 'done') {
        if (!isHost) fail('Solo quien creó la sala empieza otra ronda.');
        startCollect(ctx, state);
      } else {
        fail('Todavía no.');
      }
    } else if (msg.type === 'skip') {
      if (!isHost) fail('Solo quien creó la sala puede forzar.');
      if (state.phase === 'collect') {
        if (!Object.keys(state.submitted).length) fail('Aún no hay ninguna pregunta.');
        startTurns(ctx, state);
      } else if (state.phase === 'turn') {
        nextTurn(ctx, state);
      }
    } else {
      fail('Acción desconocida.');
    }
  },

  // Tras recargar la página del anfitrión hay que volver a armar el reloj.
  resume(ctx, state) {
    if (state.phase === 'turn' && state.deadline) {
      ctx.setTimer(Math.max(0, state.deadline - Date.now()), () => punish(ctx, state));
    }
  },

  playersChanged(ctx, state) {
    advanceIfReady(ctx, state);
  },

  view(ctx, state, me) {
    const current = state.current;
    return {
      phase: state.phase,
      round: state.round,
      perPlayer: state.perPlayer,
      sent: !!state.submitted[me],
      waiting: state.phase === 'collect' ? pending(ctx, state).map(ctx.name) : [],
      number: state.total - state.queue.length,
      total: state.total,
      // El autor nunca sale del servidor.
      current: current && {
        target: current.target,
        targetName: ctx.name(current.target),
        text: current.text,
        answer: current.answer,
        spoken: current.spoken,
        punishment: current.punishment,
        custom: !!current.custom,
      },
      secondsLeft:
        state.phase === 'turn' && state.deadline
          ? Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000))
          : null,
    };
  },
};
