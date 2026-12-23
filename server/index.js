import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './rooms.js';
import { GameError } from './util.js';

const root = fileURLToPath(new URL('..', import.meta.url));

export function createApp(options = {}) {
  const app = express();
  const http = createServer(app);
  const io = new Server(http, { maxHttpBufferSize: 16_000 });
  const manager = new RoomManager({
    ...options,
    send: (socketId, state) => io.to(socketId).emit('state', state),
  });

  app.use(express.static(`${root}public`));
  app.get('/vendor/preact.js', (req, res) => {
    res.sendFile(`${root}node_modules/htm/preact/standalone.module.js`);
  });

  io.on('connection', (socket) => {
    let session = null; // { token, room }

    const on = (event, handler) => {
      socket.on(event, (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          reply({ ok: true, ...handler(payload ?? {}) });
        } catch (error) {
          if (!(error instanceof GameError)) console.error(error);
          reply({ ok: false, error: error instanceof GameError ? error.message : 'Algo falló.' });
        }
      });
    };

    const checkToken = (token) => {
      if (typeof token !== 'string' || token.length < 16 || token.length > 64) {
        throw new GameError('Sesión inválida, recarga la página.');
      }
      return token;
    };

    const current = () => {
      if (!session || !manager.rooms.has(session.room.code)) throw new GameError('No estás en una sala.');
      return session;
    };

    const drop = () => {
      if (session && manager.rooms.has(session.room.code)) session.room.disconnect(session.token, socket.id);
    };

    on('create', ({ token, name }) => {
      checkToken(token);
      drop();
      const room = manager.create(token, name, socket.id);
      session = { token, room };
      return { code: room.code };
    });

    on('join', ({ token, name, code }) => {
      checkToken(token);
      const room = manager.get(code);
      if (session && session.room !== room) drop();
      room.join(token, name, socket.id);
      session = { token, room };
      return { code: room.code };
    });

    on('leave', () => {
      const { room, token } = current();
      session = null;
      room.leave(token);
    });

    on('startGame', ({ gameId, options }) => {
      const { room, token } = current();
      room.startGame(token, gameId, options);
    });

    on('endGame', () => {
      const { room, token } = current();
      room.endGame(token);
    });

    on('action', (message) => {
      const { room, token } = current();
      room.action(token, message);
    });

    socket.on('disconnect', drop);
  });

  const close = () => {
    for (const room of [...manager.rooms.values()]) manager.delete(room);
    io.close();
  };

  return { http, io, manager, close };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 3000;
  createApp().http.listen(port, () => console.log(`Partyed en http://localhost:${port}`));
}
