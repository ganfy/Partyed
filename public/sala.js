import { games, gameList } from './logica/index.js';
import { cleanText, fail, randomId } from './logica/util.js';

const MAX_PLAYERS = 30;

// La sala vive en el dispositivo de quien la crea. No depende del navegador ni de la red.
export class Room {
  // graceMs: cuánto se espera a un desconectado (pantalla bloqueada) antes de seguir sin esa persona.
  constructor({ code, send, graceMs = 20_000, onChange = () => {} }) {
    this.code = code;
    this.send = send;
    this.graceMs = graceMs;
    this.onChange = onChange;
    this.players = new Map(); // token -> player
    this.hostId = null;
    this.game = null; // { module, state }
    this.gameTimer = null;
  }

  // Recupera la sala guardada si el anfitrión recarga la página.
  static restore(saved, options) {
    const room = new Room({ ...options, code: saved.code });
    room.hostId = saved.hostId;
    for (const p of saved.players) {
      room.players.set(p.token, { ...p, connection: null, active: true });
    }
    const module = games.get(saved.gameId);
    if (module) {
      room.game = { module, state: saved.state };
      module.resume?.(room.context(), saved.state);
    }
    for (const p of room.players.values()) room.expire(p);
    return room;
  }

  snapshot() {
    return {
      code: this.code,
      hostId: this.hostId,
      players: this.list().map(({ id, name, token }) => ({ id, name, token })),
      gameId: this.game?.module.id ?? null,
      state: this.game?.state ?? null,
    };
  }

  list() {
    return [...this.players.values()];
  }

  byId(id) {
    return this.list().find((p) => p.id === id);
  }

  join(token, rawName, connection) {
    if (typeof token !== 'string' || token.length < 16 || token.length > 64) {
      fail('Sesión inválida, recarga la página.');
    }
    let player = this.players.get(token);
    const name = cleanText(rawName, 20);
    if (!player) {
      if (!name) fail('Ponte un nombre.');
      if (this.players.size >= MAX_PLAYERS) fail('La sala está llena.');
      if (this.list().some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        fail('Ya hay alguien con ese nombre en la sala.');
      }
      player = { id: randomId(), name, token, connection: null, active: true };
      this.players.set(token, player);
      this.hostId ??= player.id;
    }
    clearTimeout(player.dropTimer);
    player.connection = connection;
    player.active = true;
    this.playersChanged();
    return player;
  }

  leave(token) {
    const player = this.players.get(token);
    if (!player) return;
    clearTimeout(player.dropTimer);
    this.players.delete(token);
    this.playersChanged();
  }

  disconnect(token, connection) {
    const player = this.players.get(token);
    // Si ya se reconectó por otra conexión, ignoramos el cierre de la vieja.
    if (!player || player.connection !== connection) return;
    player.connection = null;
    this.expire(player);
    this.broadcast();
  }

  expire(player) {
    player.dropTimer = setTimeout(() => {
      player.active = false;
      this.playersChanged();
    }, this.graceMs);
  }

  startGame(token, gameId, options) {
    this.requireHost(token);
    const module = games.get(gameId);
    if (!module) fail('Ese juego no existe.');
    const count = this.list().filter((p) => p.active).length;
    if (count < module.minPlayers) {
      fail(`${module.name} necesita al menos ${module.minPlayers} personas.`);
    }
    this.clearTimer();
    this.game = { module, state: module.create(this.context(), options ?? {}) };
    this.broadcast();
  }

  endGame(token) {
    this.requireHost(token);
    this.clearTimer();
    this.game = null;
    this.broadcast();
  }

  action(token, message) {
    const player = this.players.get(token);
    if (!player) fail('No estás en la sala.');
    if (!this.game) fail('No hay un juego en curso.');
    const { module, state } = this.game;
    module.action(this.context(), state, player.id, message ?? {}, player.id === this.hostId);
    this.broadcast();
  }

  requireHost(token) {
    if (this.players.get(token)?.id !== this.hostId) fail('Solo quien creó la sala puede hacer eso.');
  }

  // Lo único que los juegos ven de la sala.
  context() {
    return {
      players: () => this.list().map((p) => p.id),
      active: () => this.list().filter((p) => p.active).map((p) => p.id),
      name: (id) => this.byId(id)?.name ?? 'Alguien que se fue',
      setTimer: (ms, fn) => {
        this.clearTimer();
        this.gameTimer = setTimeout(() => {
          fn();
          this.broadcast();
        }, ms);
      },
      clearTimer: () => this.clearTimer(),
    };
  }

  clearTimer() {
    clearTimeout(this.gameTimer);
    this.gameTimer = null;
  }

  playersChanged() {
    if (this.game) this.game.module.playersChanged?.(this.context(), this.game.state);
    this.broadcast();
  }

  broadcast() {
    const players = this.list().map((p) => ({ id: p.id, name: p.name, online: !!p.connection }));
    const ctx = this.context();
    for (const player of this.list()) {
      if (!player.connection) continue;
      this.send(player.connection, {
        code: this.code,
        you: player.id,
        hostId: this.hostId,
        players,
        games: gameList,
        game: this.game && {
          id: this.game.module.id,
          name: this.game.module.name,
          view: this.game.module.view(ctx, this.game.state, player.id),
        },
      });
    }
    this.onChange(this);
  }

  // Para atender pedidos que llegan de otros dispositivos.
  handle(connection, token, event, payload = {}) {
    if (event === 'join') {
      this.join(payload.token, payload.name, connection);
      return { token: payload.token };
    }
    if (!this.players.has(token)) fail('No estás en la sala.');
    if (event === 'leave') this.leave(token);
    else if (event === 'startGame') this.startGame(token, payload.gameId, payload.options);
    else if (event === 'endGame') this.endGame(token);
    else if (event === 'action') this.action(token, payload);
    else fail('Acción desconocida.');
    return {};
  }

  dispose() {
    this.clearTimer();
    for (const p of this.players.values()) clearTimeout(p.dropTimer);
  }
}
