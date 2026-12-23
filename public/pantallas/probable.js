import { html, useState } from '../vendor/preact.js';
import { Countdown, Force, Waiting } from '../lib.js';
import { Crown } from '../arte.js';

export const help = [
  "Sale una pregunta y todos señalan a la vez a quien mejor encaje.",
  "No puedes señalarte, salvo que una carta lo permita.",
  "No hay respuestas correctas ni puntos: se ve quién recibió más votos.",
  "Las cartas especiales (★) cambian la ronda.",
  "En modo desbloqueo, el grupo vota si sube de nivel.",
];

export const options = [
  { key: 'nivel', label: 'Nivel', value: 'suave', choices: [
    ['suave', 'Suave + Picante'],
    ['desbloqueo', 'Ir desbloqueando por votación (18+)'],
    ['todos', 'Los 6 mezclados (18+)'],
    ['1', '1 · Suave'],
    ['2', '2 · Picante'],
    ['3', '3 · Hardcore (18+)'],
    ['4', '4 · Funable (18+)'],
    ['5', '5 · Destrucción de amistades (18+)'],
    ['6', '6 · Perú, política y cultura pop'],
  ] },
  { key: 'especiales', label: 'Cartas especiales', value: 'si', choices: [['si', 'Sí'], ['no', 'No']] },
];

export function View({ view, me, isHost, players, send }) {
  const [selection, setSelection] = useState({ round: 0, ids: [] });
  const picked = selection.round === view.round ? selection.ids : [];
  const special = view.special;
  const myTurn = !view.avenger || view.avenger.id === me;
  const candidates = players.filter((p) => p.id !== me || special?.id === 'auto');

  const tap = (id) => {
    if (view.picks === 1) return send({ type: 'vote', targets: [id] });
    const ids = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-view.picks);
    setSelection({ round: view.round, ids });
  };

  return html`
    <p class="muted round">Ronda ${view.round} · ${view.levelNames.join(', ')}</p>
    ${special && html`<div class="panel special"><strong>★ ${special.name}</strong><p>${special.text}</p></div>`}
    ${view.avenger && html`
      <div class="panel special"><strong>★ Venganza de ${view.avenger.name}</strong><p>Esta ronda solo señala ${view.avenger.name}.</p></div>`}
    <div class="black">${view.prompt}</div>

    ${view.phase === 'vote' && html`
      <div class="stack">
        ${view.voted && html`<p>Voto enviado ✔</p>`}
        ${!view.voted && myTurn && candidates.map((p) => html`
          <button key=${p.id} class=${picked.includes(p.id) ? '' : 'secondary'} onClick=${() => tap(p.id)}>${p.name}</button>`)}
        ${!view.voted && myTurn && view.picks > 1 && html`
          <button disabled=${picked.length !== view.picks} onClick=${() => send({ type: 'vote', targets: picked })}>Señalar a las dos</button>`}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Ver resultados ya" />
      </div>`}

    ${view.phase === 'result' && html`
      <div class="panel stack">
        ${view.results.length
          ? view.results.map((r) => html`
              <div key=${r.id} class=${r.votes === view.results[0].votes ? 'leader' : ''}>
                <div class="row"><span>${r.votes === view.results[0].votes && html`<${Crown} />`} ${r.name}</span><strong>${r.votes} 🗳</strong></div>
                ${r.by && html`<div class="muted">Señalado por: ${r.by.join(', ')}</div>`}
              </div>`)
          : html`<p>Nadie votó.</p>`}
        ${special?.id === 'unanime' && html`<p><strong>${view.unanimous ? '¡Unánime!' : 'No hubo unanimidad: expliquen sus diferencias.'}</strong></p>`}
        ${special?.id === 'defiendete' && view.top.length > 0 && html`
          <p><strong>${view.top.join(' y ')}: ¡defiéndete!</strong></p>
          <${Countdown} key=${view.round} seconds=${30} />`}
        ${special?.id === 'confesion' && view.top.length > 0 && html`<p><strong>${view.top.join(' y ')}: ¿hay algo de verdad?</strong></p>`}
        ${isHost && html`<button onClick=${() => send({ type: 'next' })}>Siguiente</button>`}
        ${isHost && view.nextLevel && html`
          <button class="secondary" onClick=${() => send({ type: 'proposeUnlock' })}>¿Desbloqueamos ${view.nextLevel}?</button>`}
      </div>`}

    ${view.phase === 'unlock' && html`
      <div class="panel stack special">
        <h2>¿Se atreven con ${view.nextLevel}?</h2>
        ${view.unlockVoted
          ? html`<p>Voto enviado ✔</p>`
          : html`<button onClick=${() => send({ type: 'unlock', yes: true })}>Sí, desbloquear</button>
              <button class="secondary" onClick=${() => send({ type: 'unlock', yes: false })}>Todavía no</button>`}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Cerrar votación" />
      </div>`}`;
}
