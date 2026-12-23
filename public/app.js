import { html, render, useEffect, useRef, useState } from './vendor/preact.js';
import * as cartas from './pantallas/cartas.js';
import * as preguntas from './pantallas/preguntas.js';
import * as probable from './pantallas/probable.js';
import * as sinsalida from './pantallas/sinsalida.js';
import { Help } from './lib.js';
import { guest, host, savedRoom } from './red.js';

const screens = { cartas, preguntas, probable, sinsalida };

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

const params = () => new URLSearchParams(location.search);
const codeFromUrl = () => params().get('sala')?.toUpperCase() ?? '';
const setUrl = (code) => {
  const next = params();
  if (code) next.set('sala', code);
  else next.delete('sala');
  history.replaceState(null, '', next.size ? `?${next}` : location.pathname);
};

function Home({ enter, busy }) {
  const [name, setName] = useState(store.name);
  const [code, setCode] = useState(codeFromUrl());

  return html`
    <h1>Partyed</h1>
    <p class="muted">Juegos de fiesta, cada quien desde su celular.</p>
    <div class="panel stack">
      <input placeholder="Tu nombre" maxlength="20" value=${name} onInput=${(e) => setName(e.target.value)} />
      <form class="stack" onSubmit=${(e) => { e.preventDefault(); enter(name.trim(), code); }}>
        <input placeholder="Código de sala" maxlength="4" autocapitalize="characters" value=${code}
          onInput=${(e) => setCode(e.target.value.toUpperCase())} />
        <button disabled=${busy || !name.trim() || code.length !== 4}>${busy ? 'Conectando…' : 'Entrar'}</button>
      </form>
      <button class="secondary" disabled=${busy || !name.trim()} onClick=${() => enter(name.trim(), null)}>Crear una sala nueva</button>
      <p class="muted">Quien crea la sala debe dejar la página abierta: su celular mueve la partida.</p>
    </div>`;
}

function GameCard({ game, count, run }) {
  const fields = screens[game.id].options;
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, f.value])));
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });

  return html`
    <div class="panel stack">
      <div class="row top">
        <div><h2>${game.name}</h2><p class="muted">${game.description}</p></div>
        <${Help} name=${game.name} steps=${screens[game.id].help} />
      </div>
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

function Room({ room, run, leave }) {
  const isHost = room.you === room.hostId;
  const [copied, setCopied] = useState(false);
  const hostName = room.players.find((p) => p.id === room.hostId)?.name;

  const share = async () => {
    const url = location.href;
    if (navigator.share) return navigator.share({ title: 'Partyed', url }).catch(() => {});
    await navigator.clipboard?.writeText(url);
    setCopied(true);
  };

  const send = async (message) => (await run('action', message)).ok;
  const screen = room.game && screens[room.game.id];

  return html`
    <div class="row">
      <div><div class="muted">Sala</div><div class="code">${room.code}</div></div>
      <div class="row">
        <button class="secondary small" onClick=${share}>${copied ? 'Copiado ✔' : 'Invitar'}</button>
        <button class="secondary small" onClick=${leave}>${isHost ? 'Cerrar sala' : 'Salir'}</button>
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
            <div class="row">
              ${isHost && html`<button class="secondary small" onClick=${() => run('endGame', {})}>Cambiar juego</button>`}
              <${Help} key=${room.game.id} name=${room.game.name} steps=${screen.help} />
            </div>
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
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const session = useRef(null);

  const run = async (event, payload) => {
    const reply = await session.current.request(event, payload);
    setError(reply.ok ? '' : reply.error);
    return reply;
  };

  // code null = crear sala nueva.
  const enter = async (name, code) => {
    setBusy(true);
    setError('');
    store.name = name;
    const common = { token: store.token, name, onState: setRoom };
    const saved = code && savedRoom(code);
    try {
      session.current = !code || saved
        ? await host({ ...common, saved })
        : await guest({
            ...common,
            code,
            onStatus: setStatus,
            onClosed: () => {
              setRoom(null);
              setStatus('');
              setUrl('');
              setError('La sala se cerró.');
            },
          });
      setUrl(session.current.code);
    } catch (e) {
      setError(e.type ? 'No pude conectar. Revisa tu internet e intenta de nuevo.' : e.message);
    }
    setBusy(false);
  };

  const leave = async () => {
    if (session.current.isHost && !confirm('Se cerrará la sala para todo el grupo. ¿Seguro?')) return;
    await session.current.close();
    setUrl('');
    location.reload();
  };

  // Al recargar con ?sala= en la dirección se vuelve a la misma sala.
  useEffect(() => {
    if (codeFromUrl() && store.name) enter(store.name, codeFromUrl());
  }, []);

  // El anfitrión no debe apagar la pantalla: la partida corre en su celular.
  useEffect(() => {
    if (!room || !session.current?.isHost) return;
    let lock;
    const keepAwake = async () => {
      if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen').catch(() => null);
    };
    keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    return () => {
      document.removeEventListener('visibilitychange', keepAwake);
      lock?.release();
    };
  }, [!!room]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(''), 5000);
    return () => clearTimeout(timer);
  }, [error]);

  return html`
    ${status && html`<p class="muted" role="status">${status}</p>`}
    ${room ? html`<${Room} room=${room} run=${run} leave=${leave} />` : html`<${Home} enter=${enter} busy=${busy} />`}
    ${error && html`<div class="error" role="alert">${error}</div>`}`;
}

render(html`<${App} />`, document.getElementById('app'));
