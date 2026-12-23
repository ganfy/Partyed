import { html, render, useEffect, useRef, useState } from './vendor/preact.js';
import * as cartas from './pantallas/cartas.js';
import * as preguntas from './pantallas/preguntas.js';
import * as probable from './pantallas/probable.js';
import * as sinsalida from './pantallas/sinsalida.js';
import { Help } from './lib.js';
import { HomeGlyph, Icon, Logo, Mascot, NextGlyph } from './arte.js';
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
    <div class="home">
    <${Logo} />
    <p class="muted center">Juegos de fiesta, cada quien desde su celular.</p>
    <div class="panel stack">
      <input placeholder="Tu nombre" maxlength="20" value=${name} onInput=${(e) => setName(e.target.value)} />
      <form class="stack" onSubmit=${(e) => { e.preventDefault(); enter(name.trim(), code); }}>
        <input placeholder="Código de sala" maxlength="4" autocapitalize="characters" value=${code}
          onInput=${(e) => setCode(e.target.value.toUpperCase())} />
        <button disabled=${busy || !name.trim() || code.length !== 4}>${busy ? 'Conectando…' : 'Entrar'}</button>
      </form>
      <button class="secondary" disabled=${busy || !name.trim()} onClick=${() => enter(name.trim(), null)}>Crear una sala nueva</button>
      <p class="muted">Quien crea la sala debe dejar la página abierta: su celular mueve la partida.</p>
    </div>
    </div>`;
}

const tiles = {
  cartas: { color: '#ffcc3d', tagline: 'Completa la frase sin pistas.' },
  probable: { color: '#ff7aa8', tagline: '¿Quién es más probable?' },
  preguntas: { color: '#4ddcc4', tagline: 'Preguntas anónimas.' },
  sinsalida: { color: '#a995ff', tagline: 'Tu problema, tu solución.' },
};
// Posición en la cuadrícula.
const ORDER = ['cartas', 'probable', 'preguntas', 'sinsalida'];

function Settings({ game, count, run, close }) {
  const { options: fields } = screens[game.id];
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, f.value])));
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });

  return html`
    <div class="overlay" style=${{ '--accent': tiles[game.id].color }} onClick=${close}>
      <div class="panel stack" role="dialog" aria-label=${game.name} onClick=${(e) => e.stopPropagation()}>
        <button class="close" aria-label="Cerrar" onClick=${close}>✕</button>
        <div class="settings-head">
          <${Icon} id=${game.id} />
          <div><h2>${game.name}</h2><p class="muted">${game.description}</p></div>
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
        <div class="actions">
        <button disabled=${count < game.minPlayers} onClick=${() => run('startGame', { gameId: game.id, options: values })}>
          ${count < game.minPlayers ? `Faltan jugadores (mínimo ${game.minPlayers})` : 'Jugar'}
        </button>
        <button class="secondary" onClick=${close}>Volver</button>
        </div>
      </div>
    </div>`;
}

function Lobby({ games, count, isHost, hostName, myName, run }) {
  const [chosen, setChosen] = useState(null);
  const sorted = [...games].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const game = games.find((g) => g.id === chosen);

  return html`
    <div class="welcome">
      <h1>¡Hola, ${myName}!</h1>
      <p>${isHost ? '¿Qué juego quieres jugar hoy?' : `Esperando a que ${hostName} elija un juego…`}</p>
    </div>
    <div class="grid">
      ${sorted.map((g) => html`
        <div key=${g.id} class="tile" style=${{ '--accent': tiles[g.id].color }}>
          <button class="pick" disabled=${!isHost} onClick=${() => setChosen(g.id)}>
            <${Icon} id=${g.id} />
            <span class="info">
              <span class="name">${g.name}</span>
              <span class="tagline">${tiles[g.id].tagline}</span>
              <span class="people">${g.minPlayers}+ personas</span>
            </span>
            ${isHost && html`<span class="go" aria-hidden="true"><${NextGlyph} /></span>`}
          </button>
          <${Help} name=${g.name} steps=${screens[g.id].help} />
        </div>`)}
    </div>
    ${isHost && game && html`<${Settings} key=${game.id} game=${game} count=${count} run=${run} close=${() => setChosen(null)} />`}`;
}

function Room({ room, run, leave }) {
  const isHost = room.you === room.hostId;
  const [copied, setCopied] = useState(false);
  const hostName = room.players.find((p) => p.id === room.hostId)?.name;
  const myName = room.players.find((p) => p.id === room.you)?.name;

  const share = async () => {
    const url = location.href;
    if (navigator.share) return navigator.share({ title: 'Partyed', url }).catch(() => {});
    await navigator.clipboard?.writeText(url);
    setCopied(true);
  };

  const send = async (message) => (await run('action', message)).ok;
  const home = () => run('endGame', {});
  const screen = room.game && screens[room.game.id];

  const access = html`
    <div class="row">
      <div class="room-code"><span class="muted">Sala</span> <span class="code">${room.code}</span></div>
      <div class="row">
        <button class="secondary small" onClick=${share}>${copied ? 'Copiado ✔' : 'Invitar'}</button>
        <button class="secondary small" onClick=${leave}>${isHost ? 'Cerrar sala' : 'Salir'}</button>
      </div>
    </div>
    <div class="chips">
      ${room.players.map((p) => html`
        <span key=${p.id} class=${p.online ? 'chip' : 'chip offline'}>${p.id === room.hostId ? '👑 ' : ''}${p.name}</span>`)}
    </div>`;

  if (!screen) {
    return html`
      <div class="shell">
        <aside>
          <${Logo} />
          <div class="nav-item"><${HomeGlyph} /> Inicio</div>
          <${Mascot} />
        </aside>
        <div>
          <div class="mobile-logo"><${Logo} /></div>
          ${access}
          <${Lobby} games=${room.games} count=${room.players.filter((p) => p.online).length}
            isHost=${isHost} hostName=${hostName} myName=${myName} run=${run} />
        </div>
      </div>`;
  }

  return html`
    <header class="topbar" style=${{ '--accent': tiles[room.game.id].color }}>
      <${Logo} />
      <h2>${room.game.name}</h2>
      <div class="row">
        ${isHost && html`<button class="secondary small" onClick=${home}>Cambiar juego ⇄</button>`}
        <${Help} key=${room.game.id} name=${room.game.name} steps=${screen.help} />
      </div>
    </header>
    ${access}
    <div class="stage" style=${{ '--accent': tiles[room.game.id].color }}>
      <${screen.View} key=${room.game.id} view=${room.game.view} me=${room.you} isHost=${isHost}
        players=${room.players} send=${send} onHome=${home} />
    </div>`;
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
        ? await host({ ...common, saved, onStatus: setStatus })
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
    const timer = setTimeout(() => setError(''), 12_000);
    return () => clearTimeout(timer);
  }, [error]);

  return html`
    ${status && html`<p class="muted" role="status">${status}</p>`}
    ${room ? html`<${Room} room=${room} run=${run} leave=${leave} />` : html`<${Home} enter=${enter} busy=${busy} />`}
    ${error && html`<div class="error" role="alert">${error}</div>`}`;
}

render(html`<${App} />`, document.getElementById('app'));
