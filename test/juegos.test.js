import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../public/sala.js';
import { assign } from '../public/logica/preguntas.js';
import { decksFor } from '../public/logica/cartas.js';
import { decks } from '../public/data/cartas.js';
import { levels } from '../public/data/probable.js';

const until = async (check) => {
  for (let i = 0; i < 300; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('tiempo agotado');
};

function setup(t, names, options = {}) {
  const send = (client, state) => (client.state = structuredClone(state));
  const room = new Room({ code: 'ABCD', send, ...options });
  const clients = names.map((name) => {
    const client = { name, token: `token-de-prueba-${name}`, state: null };
    client.send = (event, payload) => {
      try {
        room.handle(client, client.token, event, payload);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error.message };
      }
    };
    client.act = (message) => assert.equal(client.send('action', message).error, undefined);
    assert.equal(client.send('join', { token: client.token, name }).error, undefined);
    return client;
  });
  t.after(() => room.dispose());
  return { room, clients };
}

const view = (c) => c.state.game.view;
const phase = (clients, name) => until(() => clients.every((c) => c.state.game?.view.phase === name));

test('salas: nombre repetido y permisos', (t) => {
  const { clients } = setup(t, ['Ana', 'Beto']);
  const [ana, beto] = clients;
  assert.match(beto.send('join', { token: 'otro-token-distinto-1', name: 'ana' }).error, /nombre/);
  assert.match(beto.send('startGame', { gameId: 'preguntas' }).error, /creó la sala/);
  assert.match(ana.send('startGame', { gameId: 'cartas' }).error, /al menos 3/);
});

test('cartas con opciones: responder, juzgar y ganar', async (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  clients[0].send('startGame', { gameId: 'cartas', options: { mode: 'opciones', goal: 1, especiales: 'no' } });
  await phase(clients, 'answer');
  const judge = clients.find((c) => c.state.you === view(c).judge);
  for (const c of clients.filter((c) => c !== judge)) {
    assert.equal(view(c).hand.length, 7);
    await c.act({ type: 'answer', cardId: view(c).hand[0].id });
  }
  await phase(clients, 'judge');
  assert.ok(view(judge).table.every((e) => e.author === null), 'las respuestas son anónimas');
  await judge.act({ type: 'choose', entryId: view(judge).table[0].id });
  await phase(clients, 'over');
  assert.ok(view(judge).table.find((e) => e.winner).author);
});

test('cartas en modo libre: pasa de ronda y rota el juez', async (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  clients[0].send('startGame', { gameId: 'cartas', options: { mode: 'libre', especiales: 'no' } });
  await phase(clients, 'answer');
  const first = view(clients[0]).judge;
  const judge = clients.find((c) => c.state.you === first);
  for (const c of clients.filter((c) => c !== judge)) await c.act({ type: 'answer', text: 'algo' });
  await phase(clients, 'judge');
  await judge.act({ type: 'choose', entryId: view(judge).table[0].id });
  await phase(clients, 'result');
  await judge.act({ type: 'next' });
  await phase(clients, 'answer');
  assert.notEqual(view(clients[0]).judge, first);
});

test('preguntas: nadie recibe la suya, hay castigo y otra ronda', async (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  clients[0].send('startGame', { gameId: 'preguntas', options: { seconds: 0, punishments: 'Salta' } });
  await phase(clients, 'collect');
  for (const [i, c] of clients.entries()) await c.act({ type: 'submit', questions: [`pregunta ${i}`] });

  const answered = [];
  for (let turn = 0; turn < 3; turn++) {
    await until(() => clients.every((c) => view(c).phase === 'turn' && view(c).number === turn + 1));
    const { target, text } = view(clients[0]).current;
    const index = clients.findIndex((c) => c.state.you === target);
    assert.notEqual(text, `pregunta ${index}`);
    assert.equal(view(clients[0]).current.author, undefined);
    answered.push(target);
    await clients[index].act(turn === 0 ? { type: 'pass' } : { type: 'answer', text: 'sí' });
    await phase(clients, 'reveal');
    if (turn === 0) assert.equal(view(clients[0]).current.punishment, 'Salta');
    // Un castigo no lo puede cambiar ni dar por cumplido quien lo recibe.
    if (turn === 0) {
      const punished = clients[index];
      const other = clients[(index + 1) % 3];
      assert.ok(punished.send('action', { type: 'punishment', text: 'nada' }).error);
      other.act({ type: 'punishment', text: 'Canta' });
      assert.equal(view(punished).current.punishment, 'Canta');
      assert.equal(view(punished).current.custom, true);
      if (punished !== clients[0]) assert.ok(punished.send('action', { type: 'next' }).error);
      other.act({ type: 'next' });
    } else {
      clients[index].act({ type: 'next' });
    }
  }
  assert.equal(new Set(answered).size, 3);
  await phase(clients, 'done');
  await clients[0].act({ type: 'next' });
  await phase(clients, 'collect');
  assert.equal(view(clients[0]).round, 2);
});

test('preguntas: si se acaba el tiempo hay castigo', async (t) => {
  const { clients } = setup(t, ['Ana', 'Beto']);
  clients[0].send('startGame', { gameId: 'preguntas', options: { seconds: 1 } });
  await phase(clients, 'collect');
  for (const c of clients) await c.act({ type: 'submit', questions: ['¿?'] });
  await phase(clients, 'reveal');
  assert.ok(view(clients[0]).current.punishment);
});

test('quién es más probable: cuenta los votos y nadie se señala solo', (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  const [ana, beto, caro] = clients;
  ana.send('startGame', { gameId: 'probable', options: { especiales: 'no' } });
  assert.match(beto.send('action', { type: 'vote', targets: [beto.state.you] }).error, /señalarte/);
  for (const c of [ana, caro]) c.act({ type: 'vote', targets: [beto.state.you] });
  beto.act({ type: 'vote', targets: [ana.state.you] });
  assert.deepEqual(view(ana).results.map((r) => [r.name, r.votes]), [['Beto', 2], ['Ana', 1]]);
});

test('quién es más probable: desbloquea un nivel por mayoría', (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  const [ana, beto, caro] = clients;
  ana.send('startGame', { gameId: 'probable', options: { nivel: 'desbloqueo', especiales: 'no' } });
  assert.deepEqual(view(ana).levelNames, ['Suave', 'Picante']);
  ana.act({ type: 'skip' });
  ana.act({ type: 'proposeUnlock' });
  ana.act({ type: 'unlock', yes: true });
  beto.act({ type: 'unlock', yes: true });
  caro.act({ type: 'unlock', yes: false });
  assert.deepEqual(view(ana).levelNames, ['Suave', 'Picante', 'Hardcore']);
  assert.equal(view(ana).phase, 'vote');
  assert.ok(levels[2].prompts.includes(view(ana).prompt), 'arranca con el nivel nuevo');
});

test('quién es más probable: las 8 especiales se pueden jugar', (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  const [ana] = clients;
  ana.send('startGame', { gameId: 'probable', options: { nivel: 'todos' } });
  const seen = new Set();
  for (let round = 0; round < 300; round++) {
    const { special, avenger, picks } = view(ana);
    seen.add(avenger ? 'vengando' : special?.id);
    for (const c of clients) {
      if (avenger && c.state.you !== avenger.id) continue;
      const others = clients.map((x) => x.state.you).filter((id) => id !== c.state.you);
      c.act({ type: 'vote', targets: others.slice(0, picks) });
    }
    assert.equal(view(ana).phase, 'result');
    assert.equal(!!view(ana).results[0].by, special?.id === 'tribunal');
    ana.act({ type: 'next' });
  }
  for (const id of ['unanime', 'auto', 'defiendete', 'venganza', 'vengando', 'tribunal', 'confesion', 'roles', 'doble']) {
    assert.ok(seen.has(id), id);
  }
});

test('las preguntas salen completas del documento', () => {
  assert.deepEqual(levels.map((l) => l.prompts.length), [25, 25, 25, 25, 25, 25]);
  assert.equal(levels[0].prompts[0], '¿Quién es más probable que llegue tarde incluso a su propia boda?');
  assert.equal(levels[4].prompts[0], '¿Quién es la persona menos confiable de este grupo?');
});

test('quien se desconecta no traba la ronda y puede volver', async (t) => {
  const { room, clients } = setup(t, ['Ana', 'Beto', 'Caro'], { graceMs: 30 });
  const [ana, beto, caro] = clients;
  ana.send('startGame', { gameId: 'probable', options: { especiales: 'no' } });
  ana.act({ type: 'vote', targets: [beto.state.you] });
  beto.act({ type: 'vote', targets: [ana.state.you] });
  room.disconnect(caro.token, caro);
  await phase([ana, beto], 'result');

  const id = caro.state.you;
  caro.send('join', { token: caro.token, name: 'Caro' });
  assert.equal(caro.state.you, id);
  assert.equal(caro.state.players.length, 3);
});

test('la sala se puede guardar y recuperar si el anfitrión recarga', (t) => {
  const { room, clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  clients[0].send('startGame', { gameId: 'cartas' });
  const hand = view(clients[1]).hand;
  const saved = JSON.parse(JSON.stringify(room.snapshot()));
  let state;
  const restored = Room.restore(saved, { send: (_, s) => (state = s) });
  t.after(() => restored.dispose());
  restored.join(clients[1].token, 'Beto', 'otra');
  assert.equal(restored.code, 'ABCD');
  assert.deepEqual(state.game.view.hand, hand);
});

test('cartas sin juez: todos responden, votan y el empate suma a ambos', (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro', 'Dani']);
  clients[0].send('startGame', { gameId: 'cartas', options: { decides: 'todos', mode: 'libre', especiales: 'no' } });
  for (const c of clients) c.act({ type: 'answer', text: `de ${c.name}` });
  assert.equal(view(clients[0]).phase, 'judge');
  const entry = (voter, author) => view(voter).table.find((e) => e.text === `de ${author.name}`).id;
  const [ana, beto, caro, dani] = clients;
  assert.match(ana.send('action', { type: 'vote', entryId: entry(ana, ana) }).error, /tuya/);
  ana.act({ type: 'vote', entryId: entry(ana, beto) });
  beto.act({ type: 'vote', entryId: entry(beto, ana) });
  caro.act({ type: 'vote', entryId: entry(caro, ana) });
  dani.act({ type: 'vote', entryId: entry(dani, beto) });
  assert.equal(view(dani).phase, 'result');
  assert.deepEqual(Object.values(view(dani).scores), [1, 1]);
  assert.equal(view(dani).table.filter((e) => e.winner).length, 2);
  clients[0].act({ type: 'next' });
  assert.equal(view(dani).phase, 'answer');
});

const startProblem = (t, names, options) => {
  const { clients } = setup(t, names);
  clients[0].send('startGame', { gameId: 'sinsalida', options: { twists: 'no', seconds: 0, ...options } });
  const reader = clients.find((c) => c.state.you === view(c).reader);
  return { clients, reader, others: clients.filter((c) => c !== reader) };
};

test('sin salida: quien lee no propone ni vota, y el lector rota', (t) => {
  const { clients, reader, others } = startProblem(t, ['Ana', 'Beto', 'Caro', 'Dani'], {});
  assert.match(reader.send('action', { type: 'answer', text: 'x' }).error, /leer/);
  for (const c of others) c.act({ type: 'answer', text: `plan de ${c.name}` });
  assert.equal(view(reader).phase, 'vote');
  assert.equal(view(reader).canVote, false);
  const best = (c) => view(c).table.find((e) => e.text === `plan de ${others[0].name}`).id;
  others[0].act({ type: 'vote', entryId: view(others[0]).table.find((e) => !e.mine).id });
  others[1].act({ type: 'vote', entryId: best(others[1]) });
  others[2].act({ type: 'vote', entryId: best(others[2]) });
  assert.equal(view(reader).phase, 'result');
  assert.equal(view(reader).scores[others[0].state.you], 1);
  reader.act({ type: 'next' });
  assert.notEqual(view(clients[0]).reader, reader.state.you);
});

test('sin salida: con 3 personas quien lee vota, también en voz alta', (t) => {
  const { reader, others } = startProblem(t, ['Ana', 'Beto', 'Caro'], { how: 'voz' });
  for (let i = 0; i < 2; i++) {
    const speaker = others.find((c) => c.state.you === view(c).speaker.id);
    speaker.act({ type: 'spoken' });
  }
  assert.equal(view(reader).phase, 'vote');
  assert.equal(view(reader).canVote, true);
});

test('sin salida: todos los giros se pueden jugar', (t) => {
  const { clients } = startProblem(t, ['Ana', 'Beto', 'Caro', 'Dani'], { twists: 'si', goal: 20, level: 'mezcla' });
  const [host] = clients;
  const seen = new Set();
  for (let step = 0; step < 6000 && seen.size < 11; step++) {
    if (view(host).phase === 'over') host.send('startGame', { gameId: 'sinsalida', options: { seconds: 0, goal: 20, level: 'mezcla' } });
    const { phase, twist, reader } = view(host);
    if (twist) seen.add(twist.name);
    const solvers = clients.filter((c) => c.state.you !== reader);
    if (phase === 'note' || phase === 'complicate') host.act({ type: 'note', text: 'una cabra' });
    else if (phase === 'answer' || phase === 'patch') solvers.forEach((c) => c.act({ type: 'answer', text: 'plan' }));
    else if (phase === 'vote') {
      for (const c of clients) {
        if (view(c).canVote) c.act({ type: 'vote', entryId: view(c).table.find((e) => !e.mine).id });
      }
    } else host.act({ type: 'next' });
  }
  assert.equal(seen.size, 11, [...seen].join());
});

test('sin salida: al acabarse el tiempo se vota lo que llegó', async (t) => {
  const { clients, others } = startProblem(t, ['Ana', 'Beto', 'Caro'], { seconds: 1 });
  others[0].act({ type: 'answer', text: 'correr' });
  await phase(clients, 'vote');
  assert.equal(view(others[1]).table.length, 1);
});

test('las barajas salen completas del documento', () => {
  const sizes = Object.fromEntries(Object.entries(decks).map(([n, d]) => [n, [d.black.length, d.white.length]]));
  assert.deepEqual(sizes, { media: [30, 60], hardcore: [30, 70], pop: [30, 60], laboral: [20, 40] });
});

test('escalada suma barajas cada tres rondas', () => {
  assert.deepEqual(decksFor('escalada', false, 3), ['media']);
  assert.deepEqual(decksFor('escalada', false, 4), ['media', 'hardcore']);
  assert.deepEqual(decksFor('escalada', true, 7), ['media', 'hardcore', 'pop', 'laboral']);
});

test('cartas especiales: se puede jugar toda una partida con ellas', (t) => {
  const { clients } = setup(t, ['Ana', 'Beto', 'Caro']);
  clients[0].send('startGame', { gameId: 'cartas', options: { goal: 20, baraja: 'escalada' } });
  const seen = new Set();
  while (view(clients[0]).phase !== 'over') {
    const judge = clients.find((c) => c.state.you === view(c).judge);
    const special = view(judge).special;
    if (special) seen.add(special.name);
    for (const c of clients.filter((c) => c !== judge)) {
      const count = special?.effect === 'double' ? 2 : 1;
      c.act({ type: 'answer', cardIds: view(c).hand.slice(0, count).map((x) => x.id) });
    }
    judge.act({ type: 'choose', entryId: view(judge).table[0].id });
    if (view(judge).phase === 'result') judge.act({ type: 'next' });
  }
  assert.ok(seen.size > 0);
});

test('reparto de preguntas: equilibrado y sin autopreguntas', () => {
  const people = ['a', 'b', 'c', 'd'];
  for (let run = 0; run < 200; run++) {
    const queue = assign(people.flatMap((p) => [1, 2].map((n) => ({ author: p, text: p + n }))), people);
    assert.equal(queue.length, 8);
    assert.ok(queue.every((q) => q.author !== q.target));
    const loads = people.map((p) => queue.filter((q) => q.target === p).length);
    assert.deepEqual(loads, [2, 2, 2, 2]);
  }
});
