import { html, render, useEffect, useState } from '/vendor/preact.js';
import * as cartas from '/games/cartas.js';
import * as preguntas from '/games/preguntas.js';
import * as probable from '/games/probable.js';

const screens = { cartas, preguntas, probable };

// crypto.randomUUID no existe en http:// por IP local; getRandomValues sí.
const newToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

const store = {
  get token() {
    let token = localStorage.getItem('partyed:token');
    if (!token) localStorage.setItem('partyed:token', (token = newToken()));
    return token;
  },
  get name() { return localStorage.getItem('partyed:name') ?? ''; },
  set name(value) { localStorage.setItem('partyed:name', value); },
};

const socket = window.io();
const request = (event, payload) =>
  new Promise((resolve) => {
    socket.timeout(5000).emit(event, payload, (error, reply) => {
      resolve(error ? { ok: false, error: 'Sin conexión con el servidor.' } : reply);
    });
  });

const codeFromUrl = () => new URLSearchParams(location.search).get('sala')?.toUpperCase() ?? '';
const setUrl = (code) => history.replaceState(null, '', code ? `?sala=${code}` : location.pathname);

function Home({ run }) {
  const [name, setName] = useState(store.name);
  const [code, setCode] = useState(codeFromUrl());

  const enter = async (event, payload) => {
    store.name = name.trim();
    const reply = await run(event, { token: store.token, name, ...payload });
    if (reply.ok) setUrl(reply.code);
  };

  return html`
    <h1>Partyed</h1>
    <p class="muted">Juegos de fiesta, cada quien desde su celular.</p>
    <div class="panel stack">
      <input placeholder="Tu nombre" maxlength="20" value=${name} onInput=${(e) => setName(e.target.value)} />
      <form class="stack" onSubmit=${(e) => { e.preventDefault(); enter('join', { code }); }}>
        <input placeholder="Código de sala" maxlength="4" autocapitalize="characters" value=${code}
          onInput=${(e) => setCode(e.target.value.toUpperCase())} />
        <button disabled=${!name.trim() || code.length !== 4}>Entrar</button>
      </form>
      <button class="secondary" disabled=${!name.trim()} onClick=${(e) => enter('create', {})}>Crear una sala nueva</button>
    </div>`;
}

function GameCard({ game, count, run }) {
  const fields = screens[game.id].options;
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, f.value])));
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });

  return html`
    <div class="panel stack">
      <div><h2>${game.name}</h2><p class="muted">${game.description}</p></div>
      ${fields.map((f) => html`
        <label key=${f.key}>
          <span class="muted">${f.label}</span>
          ${f.type === 'text'
            ? html`<textarea value=${values[f.key]} onInput=${set(f.key)} />`
            : html`<select value=${values[f.key]} onChange=${set(f.key)}>
                ${f.choices.map(([value, label]) => html`<option value=${value}>${label}</option>`)}
              </select>`}
        </label>`)}
      <button disabled=${count < game.minPlayers} onClick=${() => run('startGame', { gameId: game.id, options: values })}>
        ${count < game.minPlayers ? `Faltan jugadores (mínimo ${game.minPlayers})` : 'Jugar'}
      </button>
    </div>`;
}

function Room({ room, run }) {
  const isHost = room.you === room.hostId;
  const [copied, setCopied] = useState(false);
  const hostName = room.players.find((p) => p.id === room.hostId)?.name;

  const share = async () => {
    const url = location.href;
    if (navigator.share) return navigator.share({ title: 'Partyed', url }).catch(() => {});
    await navigator.clipboard?.writeText(url);
    setCopied(true);
  };

  const leave = async () => {
    await run('leave', {});
    setUrl('');
    location.reload();
  };

  const send = async (message) => (await run('action', message)).ok;
  const screen = room.game && screens[room.game.id];

  return html`
    <div class="row">
      <div><div class="muted">Sala</div><div class="code">${room.code}</div></div>
      <div class="row">
        <button class="secondary small" onClick=${share}>${copied ? 'Copiado ✔' : 'Invitar'}</button>
        <button class="secondary small" onClick=${leave}>Salir</button>
      </div>
    </div>
    <div class="chips">
      ${room.players.map((p) => html`
        <span key=${p.id} class=${p.online ? 'chip' : 'chip offline'}>${p.id === room.hostId ? '👑 ' : ''}${p.name}</span>`)}
    </div>

    ${screen
      ? html`
          <div class="row" style="margin-top:16px">
            <h2>${room.game.name}</h2>
            ${isHost && html`<button class="secondary small" onClick=${() => run('endGame', {})}>Cambiar juego</button>`}
          </div>
          <${screen.View} key=${room.game.id} view=${room.game.view} me=${room.you} isHost=${isHost} players=${room.players} send=${send} />`
      : isHost
        ? room.games.map((game) => html`
            <${GameCard} key=${game.id} game=${game} count=${room.players.filter((p) => p.online).length} run=${run} />`)
        : html`<div class="panel"><p>Esperando a que ${hostName} elija un juego…</p></div>`}`;
}

function App() {
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');

  const run = async (event, payload) => {
    const reply = await request(event, payload);
    setError(reply.ok ? '' : reply.error);
    return reply;
  };

  useEffect(() => {
    socket.on('state', setRoom);
    // Al reconectar (pantalla bloqueada, recarga) se vuelve a la misma sala.
    const rejoin = async () => {
      const code = codeFromUrl();
      if (!code || !store.name) return;
      const reply = await request('join', { token: store.token, name: store.name, code });
      if (!reply.ok) {
        setRoom(null);
        setError(reply.error);
      }
    };
    socket.on('connect', rejoin);
    if (socket.connected) rejoin();
    return () => socket.off();
  }, []);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(''), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  return html`
    ${room ? html`<${Room} room=${room} run=${run} />` : html`<${Home} run=${run} />`}
    ${error && html`<div class="error" role="alert">${error}</div>`}`;
}

render(html`<${App} />`, document.getElementById('app'));
