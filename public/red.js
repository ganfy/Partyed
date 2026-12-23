// Conexión directa entre celulares (WebRTC). PeerJS solo presenta a los dispositivos entre sí.
import { Room } from './sala.js';
import { GameError } from './logica/util.js';

const PREFIX = 'partyed-sala-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PING_MS = 4000;
const DEAD_MS = 13_000;
const SAVE_KEY = 'partyed:sala';
const NOT_FOUND = 'No encuentro esa sala. Revisa el código y que quien la creó tenga Partyed abierto en pantalla.';
const BLOCKED =
  'La sala no respondió por conexión directa: alguna de las dos redes la bloquea. Prueben en la misma wifi o con los datos del celular.';

// Solo en desarrollo local se puede apuntar a otro intermediario: ?broker=9000
function peerOptions() {
  const port = Number(new URLSearchParams(location.search).get('broker'));
  return port && ['localhost', '127.0.0.1'].includes(location.hostname)
    ? { host: location.hostname, port, path: '/', secure: false }
    : {};
}

function revive(peer) {
  if (!peer.destroyed && peer.disconnected) peer.reconnect();
}

function openPeer(id) {
  return new Promise((resolve, reject) => {
    const peer = id ? new window.Peer(id, peerOptions()) : new window.Peer(peerOptions());
    const timer = setTimeout(() => fail({ type: 'timeout' }), 10_000);
    const fail = (error) => {
      clearTimeout(timer);
      peer.destroy();
      reject(error);
    };
    peer.once('error', fail);
    peer.once('open', () => {
      clearTimeout(timer);
      peer.off('error', fail);
      // Si se cae la conexión con el intermediario, se recupera sola.
      peer.on('disconnected', () => setTimeout(() => revive(peer), 2000));
      peer.on('error', (error) => console.warn('PeerJS', error.type));
      resolve(peer);
    });
  });
}

const failure = (error) => ({
  ok: false,
  error: error instanceof GameError ? error.message : 'Algo falló.',
});

export function savedRoom(code) {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    return saved && saved.code === code ? saved : null;
  } catch {
    return null;
  }
}

// El dispositivo anfitrión: guarda la sala y atiende a los demás.
export async function host({ token, name, saved, onState, onStatus }) {
  let room;
  let peer;
  const links = new Map(); // conexión -> { token, seen }

  if (saved) {
    // El intermediario tarda unos segundos en soltar el código tras recargar.
    for (let i = 0; !peer; i++) {
      try {
        peer = await openPeer(PREFIX + saved.code);
      } catch (error) {
        if (i >= 10) throw error;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }
  let code = saved?.code;
  for (let i = 0; !peer; i++) {
    code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => CODE_CHARS[n % CODE_CHARS.length]).join('');
    try {
      peer = await openPeer(PREFIX + code);
    } catch (error) {
      if (error.type !== 'unavailable-id' || i >= 5) throw error;
    }
  }

  const options = {
    send: (connection, state) => {
      if (connection === 'local') onState(state);
      else if (connection.open) connection.send({ t: 'state', state });
    },
    onChange: (r) => localStorage.setItem(SAVE_KEY, JSON.stringify(r.snapshot())),
  };
  room = saved ? Room.restore(saved, options) : new Room({ ...options, code });
  room.join(token, name, 'local');

  const serve = (connection) => {
    const link = { token: null, seen: Date.now() };
    links.set(connection, link);
    connection.on('data', (message) => {
      link.seen = Date.now();
      if (message?.t === 'ping') return connection.send({ t: 'pong' });
      if (message?.t !== 'req') return;
      let reply;
      try {
        const result = room.handle(connection, link.token, message.event, message.payload ?? {});
        link.token = result.token ?? link.token;
        reply = { ok: true, code: room.code };
      } catch (error) {
        if (!(error instanceof GameError)) console.error(error);
        reply = failure(error);
      }
      connection.send({ t: 'res', n: message.n, reply });
    });
    connection.on('close', () => drop(connection));
    connection.on('error', () => drop(connection));
  };
  peer.on('connection', serve);

  // Sin el intermediario la partida sigue, pero nadie nuevo puede entrar: hay que volver.
  let opening = false;
  let closed = false;
  async function keepReachable() {
    if (closed) return;
    revive(peer);
    if (peer.destroyed && !opening) {
      opening = true;
      try {
        peer = await openPeer(PREFIX + room.code);
        peer.on('connection', serve);
      } catch (error) {
        console.warn('PeerJS', error.type);
      }
      opening = false;
    }
    const down = peer.destroyed || peer.disconnected;
    onStatus(down ? 'Reconectando… por ahora nadie nuevo puede entrar.' : '');
  }

  // Al volver de otra app (p. ej. de enviar la invitación) la conexión puede haber muerto sin avisar.
  const onVisible = () => {
    if (document.visibilityState === 'visible' && !peer.destroyed && !peer.disconnected) peer.disconnect();
  };
  document.addEventListener('visibilitychange', onVisible);

  function drop(connection) {
    const link = links.get(connection);
    if (!link) return;
    links.delete(connection);
    if (link.token) room.disconnect(link.token, connection);
    connection.close();
  }

  const watchdog = setInterval(() => {
    for (const [connection, link] of links) {
      if (Date.now() - link.seen > DEAD_MS) drop(connection);
    }
    keepReachable();
  }, PING_MS);

  return {
    code: room.code,
    isHost: true,
    async request(event, payload) {
      try {
        room.handle('local', token, event, payload);
        return { ok: true };
      } catch (error) {
        return failure(error);
      }
    },
    close() {
      closed = true;
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(watchdog);
      for (const connection of links.keys()) {
        if (connection.open) connection.send({ t: 'closed' });
      }
      room.dispose();
      localStorage.removeItem(SAVE_KEY);
      // Un momento para que salga el aviso antes de cortar.
      return new Promise((r) => setTimeout(() => { peer.destroy(); r(); }, 300));
    },
  };
}

// Un dispositivo invitado: se conecta al anfitrión y se reconecta solo.
export async function guest({ token, name, code, onState, onStatus, onClosed }) {
  const peer = await openPeer();
  const pending = new Map();
  let connection = null;
  let seen = 0;
  let counter = 0;
  let stopped = false;
  let connecting = false;

  const ask = (event, payload) =>
    new Promise((resolve) => {
      const offline = { ok: false, error: 'Sin conexión con la sala.' };
      if (!connection?.open) return resolve(offline);
      const n = ++counter;
      const timer = setTimeout(() => resolve(offline), 6000);
      pending.set(n, (reply) => {
        clearTimeout(timer);
        resolve(reply);
      });
      connection.send({ t: 'req', n, event, payload });
    });

  const connect = () =>
    new Promise((resolve) => {
      const next = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      const done = (reply) => {
        clearTimeout(timer);
        peer.off('error', onError);
        resolve(reply);
      };
      const onError = (error) =>
        error.type === 'peer-unavailable' && done({ ok: false, missing: true, error: NOT_FOUND });
      // La sala respondió o no, pero el canal directo no llegó a abrirse.
      const timer = setTimeout(() => {
        next.close();
        done({ ok: false, error: BLOCKED });
      }, 15_000);
      peer.on('error', onError);
      next.on('data', (message) => {
        seen = Date.now();
        if (message?.t === 'state') onState(message.state);
        else if (message?.t === 'res') pending.get(message.n)?.(message.reply);
        else if (message?.t === 'closed') {
          stop();
          onClosed();
        }
      });
      next.on('open', async () => {
        connection = next;
        seen = Date.now();
        done(await ask('join', { token, name }));
      });
    });

  const beat = setInterval(async () => {
    if (connection?.open && Date.now() - seen < DEAD_MS) return connection.send({ t: 'ping' });
    if (connecting || stopped) return;
    connecting = true;
    onStatus('Reconectando…');
    connection?.close();
    connection = null;
    const reply = await connect();
    connecting = false;
    if (reply.ok) onStatus('');
  }, PING_MS);

  function stop() {
    stopped = true;
    clearInterval(beat);
    setTimeout(() => peer.destroy(), 300);
  }

  connecting = true;
  let reply = await connect();
  // Quien creó la sala puede estar un momento en otra app: se insiste antes de rendirse.
  for (let i = 0; i < 2 && reply.missing; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    reply = await connect();
  }
  connecting = false;
  if (!reply.ok) {
    stop();
    throw new GameError(reply.error);
  }

  return {
    code,
    isHost: false,
    request: ask,
    async close() {
      await ask('leave', {});
      stop();
    },
  };
}
