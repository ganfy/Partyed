import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createApp } from '../server/index.js';
import { assign } from '../server/games/preguntas.js';

const until = async (check) => {
  for (let i = 0; i < 300; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('tiempo agotado');
};

async function setup(t, names, options = {}) {
  const app = createApp(options);
  await new Promise((r) => app.http.listen(0, r));
  const url = `http://localhost:${app.http.address().port}`;
  const clients = [];
  t.after(() => {
    clients.forEach((c) => c.socket.close());
    app.close();
  });

  let code;
  for (const name of names) {
    const socket = connect(url, { transports: ['websocket'] });
    const client = { socket, token: `token-de-prueba-${name}`, state: null };
    client.send = (event, payload) => new Promise((r) => socket.emit(event, payload, r));
    client.act = async (message) => {
      const reply = await client.send('action', message);
      assert.equal(reply.error, undefined);
    };
    socket.on('state', (s) => (client.state = s));
    clients.push(client);
    const reply = await client.send(code ? 'join' : 'create', { token: client.token, name, code });
    assert.equal(reply.ok, true);
    code ??= reply.code;
  }
  await until(() => clients.every((c) => c.state?.players.length === names.length));
  return { app, url, code, clients };
}

const view = (c) => c.state.game.view;
const phase = (clients, name) => until(() => clients.every((c) => c.state.game?.view.phase === name));

test('salas: código inválido, nombre repetido y permisos', async (t) => {
  const { code, clients } = await setup(t, ['Ana', 'Beto']);
  const [ana, beto] = clients;
  assert.equal((await beto.send('join', { token: beto.token, name: 'x', code: 'ZZZZZ' })).ok, false);
  const repeated = await beto.send('join', { token: 'otro-token-distinto-1', name: 'ana', code });
  assert.match(repeated.error, /nombre/);
  assert.match((await beto.send('startGame', { gameId: 'preguntas' })).error, /creó la sala/);
  assert.match((await ana.send('startGame', { gameId: 'cartas' })).error, /al menos 3/);
});

test('cartas con opciones: responder, juzgar y ganar', async (t) => {
  const { clients } = await setup(t, ['Ana', 'Beto', 'Caro']);
  await clients[0].send('startGame', { gameId: 'cartas', options: { mode: 'opciones', goal: 1 } });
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
  const { clients } = await setup(t, ['Ana', 'Beto', 'Caro']);
  await clients[0].send('startGame', { gameId: 'cartas', options: { mode: 'libre' } });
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
  const { clients } = await setup(t, ['Ana', 'Beto', 'Caro']);
  await clients[0].send('startGame', { gameId: 'preguntas', options: { seconds: 0, punishments: 'Salta' } });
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
    await clients[index].act({ type: 'next' });
  }
  assert.equal(new Set(answered).size, 3);
  await phase(clients, 'done');
  await clients[0].act({ type: 'next' });
  await phase(clients, 'collect');
  assert.equal(view(clients[0]).round, 2);
});

test('preguntas: si se acaba el tiempo hay castigo', async (t) => {
  const { clients } = await setup(t, ['Ana', 'Beto']);
  await clients[0].send('startGame', { gameId: 'preguntas', options: { seconds: 1 } });
  await phase(clients, 'collect');
  for (const c of clients) await c.act({ type: 'submit', questions: ['¿?'] });
  await phase(clients, 'reveal');
  assert.ok(view(clients[0]).current.punishment);
});

test('quién es más probable: cuenta los votos', async (t) => {
  const { clients } = await setup(t, ['Ana', 'Beto', 'Caro']);
  await clients[0].send('startGame', { gameId: 'probable' });
  await phase(clients, 'vote');
  for (const c of clients) await c.act({ type: 'vote', target: clients[1].state.you });
  await phase(clients, 'result');
  assert.deepEqual(view(clients[0]).results, [{ name: 'Beto', votes: 3 }]);
});

test('quien se desconecta no traba la ronda y puede volver', async (t) => {
  const { url, code, clients } = await setup(t, ['Ana', 'Beto', 'Caro'], { graceMs: 30 });
  const [ana, beto, caro] = clients;
  await ana.send('startGame', { gameId: 'probable' });
  await phase(clients, 'vote');
  for (const c of [ana, beto]) await c.act({ type: 'vote', target: ana.state.you });
  caro.socket.close();
  await phase([ana, beto], 'result');

  const back = connect(url, { transports: ['websocket'] });
  t.after(() => back.close());
  let state;
  back.on('state', (s) => (state = s));
  await new Promise((r) => back.emit('join', { token: caro.token, name: 'Caro', code }, r));
  await until(() => state);
  assert.equal(state.you, caro.state.you);
  assert.equal(state.players.length, 3);
});

test('reparto de preguntas: equilibrado y sin autopreguntas', () => {
  const people = ['a', 'b', 'c', 'd'];
  for (let run = 0; run < 200; run++) {
    const queue = assign(people.flatMap((p) => [1, 2].map((n) => ({ author: p, text: p + n }))), people);
    assert.equal(queue.length, 8);
    assert.ok(queue.every((q) => q.author !== q.target));
    const loads = people.map((p) => queue.filter((q) => q.target === p).length);
    assert.ok(Math.max(...loads) - Math.min(...loads) <= 2, `${loads}`);
  }
});
