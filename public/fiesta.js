// Celebraciones: una discreta por ronda y otra a lo grande para quien gana la partida.
import { html, useState } from './vendor/preact.js';
import { Crown, Trophy } from './arte.js';

const COLORS = ['#ffcc3d', '#ff7aa8', '#4ddcc4', '#a995ff'];

export function Confetti({ pieces }) {
  return html`
    <div class="confetti" aria-hidden="true">
      ${Array.from({ length: pieces }, (_, i) => html`
        <i key=${i} style=${{
          left: `${(i * 37) % 100}%`,
          background: COLORS[i % COLORS.length],
          animationDelay: `${(i % 13) * 0.18}s`,
          animationDuration: `${2.4 + (i % 5) * 0.4}s`,
        }} />`)}
    </div>`;
}

export function RoundWinner({ names }) {
  return html`
    <div class="round-winner">
      <${Confetti} pieces=${14} />
      <${Crown} />
      <h2>Punto para ${names}</h2>
    </div>`;
}

export function Champion({ game, players, scores, answers, answersLabel, isHost, onHome }) {
  const [shared, setShared] = useState(false);
  const ranked = players
    .map((p) => ({ ...p, points: scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points);
  const best = ranked[0].points;
  const champions = ranked.filter((p) => p.points === best);
  const names = champions.map((p) => p.name).join(' y ');

  const share = async () => {
    const text = `${names} ganó ${game} en Partyed con ${best} puntos 🏆`;
    if (navigator.share) return navigator.share({ text }).catch(() => {});
    await navigator.clipboard?.writeText(text);
    setShared(true);
  };

  return html`
    <div class="champion">
      <${Confetti} pieces=${60} />
      <${Trophy} />
      <h2>¡${game} completado!</h2>
      <p class="muted">${champions.length > 1 ? 'Ganaron' : 'Ganó'}</p>
      <div class="champion-name"><${Crown} /> ${names}</div>
      <p class="champion-points">${best} puntos</p>
      ${answers.length > 0 && html`
        <p class="muted">${answersLabel}</p>
        ${answers.map((text) => html`<blockquote key=${text}>“${text}”</blockquote>`)}`}
      <ol class="ranking">
        ${ranked.map((p) => html`<li class="row" key=${p.id}><span>${p.name}</span><strong>${p.points}</strong></li>`)}
      </ol>
      <div class="actions">
        ${isHost
          ? html`<button onClick=${onHome}>Volver al inicio</button>`
          : html`<p class="muted">Quien creó la sala elige el siguiente juego.</p>`}
        <button class="secondary" onClick=${share}>${shared ? 'Copiado ✔' : 'Compartir resultado'}</button>
      </div>
    </div>`;
}
