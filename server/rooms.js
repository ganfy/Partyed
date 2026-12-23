import { randomUUID, randomInt } from 'node:crypto';
import { games, gameList } from './games/index.js';
import { cleanText, fail } from './util.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_ROOMS = 500;
const MAX_PLAYERS = 30;

export class RoomManager {
  // graceMs: cuánto se espera a un desconectado (pantalla bloqueada) antes de seguir sin esa persona.
  constructor({ send, graceMs = 20_000, emptyRoomMs = 30 * 60_000 }) {
    this.send = send;
    this.graceMs = graceMs;
    this.emptyRoomMs = emptyRoomMs;
    this.rooms = new Map();
  }

  create(token, name, socketId) {
    if (this.rooms.size >= MAX_ROOMS) fail('Hay demasiadas salas abiertas, intenta más tarde.');
    let code;
    do {
      code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(code, this);
    this.rooms.set(code, room);
    room.join(token, name, socketId);
    return room;
  }

  get(code) {
    const room = this.rooms.get(cleanText(code, 8).toUpperCase());
    if (!room) fail('No existe una sala con ese código.');
    return room;
  }

  delete(room) {
    room.dispose();
    this.rooms.delete(room.code);
  }
}

class Room {
  constructor(code, manager) {
    this.code = code;
    this.manager = manager;
    this.players = new Map(); // token -> player
    this.hostId = null;
    this.game = null; // { module, state }
    this.gameTimer = null;
    this.emptyTimer = null;
  }

  list() {
    return [...this.players.values()];
  }

  byId(id) {
    return this.list().find((p) => p.id === id);
  }

  join(token, rawName, socketId) {
    let player = this.players.get(token);
    const name = cleanText(rawName, 20);
    if (!player) {
      if (!name) fail('Ponte un nombre.');
      if (this.players.size >= MAX_PLAYERS) fail('La sala está llena.');
      if (this.list().some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        fail('Ya hay alguien con ese nombre en la sala.');
      }
      player = { id: randomUUID().slice(0, 8), name, token, socketId: null, active: true };
      this.players.set(token, player);
      this.hostId ??= player.id;
    }
    clearTimeout(player.dropTimer);
    clearTimeout(this.emptyTimer);
    player.socketId = socketId;
    player.active = true;
    this.playersChanged();
    return player;
  }

  leave(token) {
    const player = this.players.get(token);
    if (!player) return;
    clearTimeout(player.dropTimer);
    this.players.delete(token);
    if (!this.players.size) return this.manager.delete(this);
    this.fixHost();
    this.playersChanged();
  }

  disconnect(token, socketId) {
    const player = this.players.get(token);
    // Si ya se reconectó con otro socket, ignoramos el cierre del viejo.
    if (!player || player.socketId !== socketId) return;
    player.socketId = null;
    player.dropTimer = setTimeout(() => {
      player.active = false;
      this.fixHost();
      this.playersChanged();
    }, this.manager.graceMs);
    if (this.list().every((p) => !p.socketId)) {
      this.emptyTimer = setTimeout(() => this.manager.delete(this), this.manager.emptyRoomMs);
    }
    this.broadcast();
  }

  fixHost() {
    const host = this.byId(this.hostId);
    if (host?.active) return;
    const next = this.list().find((p) => p.active);
    if (next) this.hostId = next.id;
    else if (!host) this.hostId = this.list()[0]?.id ?? null;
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
    const players = this.list().map((p) => ({ id: p.id, name: p.name, online: !!p.socketId }));
    const ctx = this.context();
    for (const player of this.list()) {
      if (!player.socketId) continue;
      this.manager.send(player.socketId, {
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
  }

  dispose() {
    this.clearTimer();
    clearTimeout(this.emptyTimer);
    for (const p of this.players.values()) clearTimeout(p.dropTimer);
  }
}
