import cartas from './cartas.js';
import preguntas from './preguntas.js';
import probable from './probable.js';
import sinsalida from './sinsalida.js';

// Para agregar un juego: crea su módulo aquí y su pantalla en public/games/.
const all = [cartas, preguntas, probable, sinsalida];

export const games = new Map(all.map((g) => [g.id, g]));
export const gameList = all.map(({ id, name, description, minPlayers }) => ({
  id,
  name,
  description,
  minPlayers,
}));
