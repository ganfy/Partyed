import { html, useState } from '/vendor/preact.js';
import { Force, Waiting } from '/lib.js';

export const options = [
  { key: 'mode', label: 'Modo', value: 'opciones', choices: [['opciones', 'Con opciones (cartas)'], ['libre', 'Completar libre']] },
  { key: 'goal', label: 'Puntos para ganar', value: '5', choices: [['3', '3'], ['5', '5'], ['7', '7'], ['10', '10']] },
];

export function View({ view, me, isHost, players, send }) {
  const [text, setText] = useState('');
  const judging = view.judge === me;
  const judgeName = players.find((p) => p.id === view.judge)?.name ?? '…';
  const winner = view.table.find((e) => e.winner);
  const scores = players
    .map((p) => ({ ...p, points: view.scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points);

  const submit = async (event) => {
    event.preventDefault();
    if (await send({ type: 'answer', text })) setText('');
  };

  return html`
    <p class="muted">Ronda ${view.round} · ${judging ? 'Tú juzgas' : `Juzga ${judgeName}`} · a ${view.goal} puntos</p>
    <div class="black">${view.prompt}</div>

    ${view.phase === 'answer' && html`
      <div class="stack">
        ${judging && html`<p>Espera las respuestas y prepárate para juzgar.</p>`}
        ${!judging && view.myAnswer && html`<div class="white">${view.myAnswer}</div><p class="muted">Enviada ✔</p>`}
        ${!judging && !view.myAnswer && view.mode === 'libre' && html`
          <form class="stack" onSubmit=${submit}>
            <textarea maxlength="120" placeholder="Completa la frase…" value=${text} onInput=${(e) => setText(e.target.value)} />
            <button disabled=${!text.trim()}>Enviar</button>
          </form>`}
        ${!judging && !view.myAnswer && view.mode === 'opciones' && view.hand.map((card) => html`
          <button key=${card.id} class="white" onClick=${() => send({ type: 'answer', cardId: card.id })}>${card.text}</button>`)}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Seguir sin esperar" />
      </div>`}

    ${view.phase === 'judge' && html`
      <div class="stack">
        <p>${judging ? 'Elige la mejor:' : `${judgeName} está eligiendo…`}</p>
        ${view.table.map((e) => judging
          ? html`<button key=${e.id} class="white" onClick=${() => send({ type: 'choose', entryId: e.id })}>${e.text}</button>`
          : html`<div key=${e.id} class="white">${e.text}</div>`)}
        <${Force} isHost=${isHost} send=${send} label="Saltar ronda" />
      </div>`}

    ${(view.phase === 'result' || view.phase === 'over') && html`
      <div class="stack">
        ${winner && html`<h2>${view.phase === 'over' ? `🏆 ¡${winner.author} gana la partida!` : `Punto para ${winner.author}`}</h2>`}
        ${view.table.map((e) => html`
          <div key=${e.id} class=${e.winner ? 'white winner' : 'white'}>${e.text}<div class="muted" style="color:#444">${e.author}</div></div>`)}
        ${view.phase === 'result' && (isHost || judging) && html`<button onClick=${() => send({ type: 'next' })}>Siguiente ronda</button>`}
      </div>`}

    <div class="panel">
      <h2>Puntos</h2>
      ${scores.map((p) => html`<div class="row" key=${p.id}><span>${p.name}</span><strong>${p.points}</strong></div>`)}
    </div>`;
}
