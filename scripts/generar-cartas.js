// Convierte docs/barajas.md en public/data/cartas.js. Uso: npm run cartas
import { readFileSync, writeFileSync } from 'node:fs';

const sections = {
  'VERSIÓN MEDIA': 'media',
  'VERSIÓN HARDCORE': 'hardcore',
  'VERSIÓN CULTURA POP': 'pop',
  'EXPANSIÓN LABORAL': 'laboral',
};

export function parse(markdown) {
  const decks = {};
  let deck = null;
  let color = null;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('# ')) {
      const key = Object.keys(sections).find((title) => line.includes(title));
      deck = key ? (decks[sections[key]] = { black: [], white: [] }) : null;
      color = null;
    } else if (line.startsWith('## ')) {
      color = line.includes('NEGRAS') ? 'black' : line.includes('BLANCAS') ? 'white' : null;
    } else if (deck && color) {
      const card = line.match(/^\d+\.\s+(.+?)\s*$/);
      if (card) deck[color].push(card[1]);
    }
  }
  return decks;
}

const root = new URL('..', import.meta.url);
const decks = parse(readFileSync(new URL('docs/barajas.md', root), 'utf8'));
writeFileSync(
  new URL('public/data/cartas.js', root),
  `// Generado desde docs/barajas.md con "npm run cartas". No editar a mano.\nexport const decks = ${JSON.stringify(decks, null, 2)};\n`,
);
console.log(Object.entries(decks).map(([n, d]) => `${n}: ${d.black.length} negras, ${d.white.length} blancas`).join('\n'));
