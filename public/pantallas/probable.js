import { html } from '../vendor/preact.js';
import { Force, Waiting } from '../lib.js';

export const options = [];

export function View({ view, isHost, players, send }) {
  return html`
    <p class="muted">Ronda ${view.round}</p>
    <div class="black">${view.prompt}</div>

    ${view.phase === 'vote' && html`
      <div class="stack">
        ${view.voted
          ? html`<p>Voto enviado ✔</p>`
          : players.map((p) => html`
              <button key=${p.id} class="secondary" onClick=${() => send({ type: 'vote', target: p.id })}>${p.name}</button>`)}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Ver resultados ya" />
      </div>`}

    ${view.phase === 'result' && html`
      <div class="panel stack">
        ${view.results.length
          ? view.results.map((r) => html`<div class="row" key=${r.name}><span>${r.name}</span><strong>${r.votes} 🗳</strong></div>`)
          : html`<p>Nadie votó.</p>`}
        ${isHost && html`<button onClick=${() => send({ type: 'next' })}>Siguiente</button>`}
      </div>`}`;
}
