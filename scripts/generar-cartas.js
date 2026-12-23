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

export function parseProbable(markdown) {
  const levels = [];
  let level = null;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) {
      const title = line.match(/Nivel (\d+) — ([^:*]+)/);
      level = title ? { id: Number(title[1]), name: title[2].trim(), prompts: [] } : null;
      if (level) levels.push(level);
    } else if (level) {
      const card = line.match(/^\d+\.\s+(.+?)\.?\s*$/);
      // Los niveles 1 a 3 completan "es más probable que…"; el resto ya son frases enteras.
      if (card) {
        const text = card[1][0].toLowerCase() + card[1].slice(1);
        level.prompts.push(level.id <= 3 ? `¿Quién es más probable que ${text}?` : `¿Quién ${text}?`);
      }
    }
  }
  return levels;
}

const levels = parseProbable(readFileSync(new URL('docs/probable.md', root), 'utf8'));
writeFileSync(
  new URL('public/data/probable.js', root),
  `// Generado desde docs/probable.md con "npm run cartas". No editar a mano.\nexport const levels = ${JSON.stringify(levels, null, 2)};\n`,
);
console.log(levels.map((l) => `nivel ${l.id} ${l.name}: ${l.prompts.length}`).join('\n'));

export function parseProblems(markdown) {
  const levels = [];
  let level = null;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) {
      const title = line.match(/Nivel (\d+) — (.+?)\s*$/);
      level = title ? { id: Number(title[1]), name: title[2], problems: [] } : null;
      if (level) levels.push(level);
    } else if (level) {
      const card = line.match(/^\d+\.\s+(.+?)\s*$/);
      if (card) level.problems.push(card[1]);
    }
  }
  return levels;
}

const problems = parseProblems(readFileSync(new URL('docs/sin-salida.md', root), 'utf8'));
writeFileSync(
  new URL('public/data/sinsalida.js', root),
  `// Generado desde docs/sin-salida.md con "npm run cartas". No editar a mano.\nexport const levels = ${JSON.stringify(problems, null, 2)};\n`,
);
