import { html, useState } from '../vendor/preact.js';
import { Force, Progress, Waiting } from '../lib.js';
import { Champion, RoundWinner } from '../fiesta.js';

export const help = [
  "Sale una carta negra con una situación o una frase incompleta.",
  "Cada quien responde con una de sus 7 cartas blancas, o escribiendo en modo libre.",
  "Con juez: una persona elige la mejor sin saber de quién es. El turno de juez rota.",
  "Sin juez: todos votan, menos por la propia. Si hay empate, suman todas.",
  "Gana quien llegue primero a los puntos elegidos.",
  "A veces sale una carta especial (★) que cambia la ronda.",
];

export const options = [
  { key: 'mode', label: 'Modo', value: 'opciones', choices: [['opciones', 'Con opciones (cartas)'], ['libre', 'Completar libre']] },
  { key: 'baraja', label: 'Baraja (contenido para adultos)', value: 'media', choices: [['media', 'Media: picante'], ['hardcore', 'Hardcore: sin censura (18+)'], ['pop', 'Cultura pop y caos'], ['mixto', 'Mixto: todas, incluye laboral (18+)'], ['escalada', 'Escalada: de media a todo (18+)']] },
  { key: 'laboral', label: 'Expansión laboral', value: 'no', choices: [['no', 'No'], ['si', 'Sí']] },
  { key: 'especiales', label: 'Cartas especiales', value: 'si', choices: [['si', 'Sí'], ['no', 'No']] },
  { key: 'decides', label: 'Quién decide', value: 'juez', choices: [['juez', 'Un juez que rota'], ['todos', 'Sin juez: votan todos']] },
  { key: 'goal', label: 'Puntos para ganar', value: '5', choices: [['3', '3'], ['5', '5'], ['7', '7'], ['10', '10']] },
];

export function View({ view, me, isHost, players, send, onHome }) {
  const [text, setText] = useState('');
  const [selected, setSelected] = useState([]);
  const double = view.special?.effect === 'double';
  // Solo cuentan las seleccionadas que siguen en la mano.
  const picked = selected.filter((id) => view.hand.some((c) => c.id === id));
  const play = async (cardIds) => {
    if (await send({ type: 'answer', cardIds })) setSelected([]);
  };
  const tap = (id) => {
    if (!double) return play([id]);
    setSelected(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-2));
  };
  const voting = view.decides === 'todos';
  const judging = view.judge === me;
  const judgeName = players.find((p) => p.id === view.judge)?.name ?? '…';
  const winners = view.table.filter((e) => e.winner).map((e) => e.author).join(' y ');
  const scores = players
    .map((p) => ({ ...p, points: view.scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points);

  const submit = async (event) => {
    event.preventDefault();
    if (await send({ type: 'answer', text })) setText('');
  };

  if (view.phase === 'over') {
    return html`<${Champion} game="Sin Contexto" players=${players} scores=${view.scores}
      answers=${view.table.filter((e) => e.winner).map((e) => e.text)} answersLabel="La respuesta que cerró la partida"
      isHost=${isHost} onHome=${onHome} />`;
  }

  return html`
    <p class="muted round">Ronda ${view.round} · ${voting ? 'Votan todos' : judging ? 'Tú juzgas' : `Juzga ${judgeName}`} · a ${view.goal} puntos</p>
    ${view.special && html`
      <div class="panel special"><strong>★ ${view.special.name}</strong><p>${view.special.text}</p></div>`}
    <div class="black">${view.prompt}<${Progress} scores=${view.scores} goal=${view.goal} /></div>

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
          <button key=${card.id} class=${picked.includes(card.id) ? 'white winner' : 'white'} onClick=${() => tap(card.id)}>${card.text}</button>`)}
        ${!judging && !view.myAnswer && double && html`
          <button disabled=${!picked.length} onClick=${() => play(picked)}>Jugar ${picked.length === 2 ? 'las dos' : 'la elegida'}</button>`}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Seguir sin esperar" />
      </div>`}

    ${view.phase === 'judge' && voting && html`
      <div class="stack">
        <p>${view.myVote ? 'Voto enviado ✔' : 'Vota por la mejor:'}</p>
        ${view.table.map((e) => e.mine || view.myVote
          ? html`<div key=${e.id} class=${view.myVote === e.id ? 'white winner' : 'white'}>${e.text}${e.mine && html`<div class="muted" style="color:#444">La tuya</div>`}</div>`
          : html`<button key=${e.id} class="white" onClick=${() => send({ type: 'vote', entryId: e.id })}>${e.text}</button>`)}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Cerrar votación" />
      </div>`}

    ${view.phase === 'judge' && !voting && html`
      <div class="stack">
        <p>${judging ? 'Elige la mejor:' : `${judgeName} está eligiendo…`}</p>
        ${view.table.map((e) => judging
          ? html`<button key=${e.id} class="white" onClick=${() => send({ type: 'choose', entryId: e.id })}>${e.text}</button>`
          : html`<div key=${e.id} class="white">${e.text}</div>`)}
        <${Force} isHost=${isHost} send=${send} label="Saltar ronda" />
      </div>`}

    ${view.phase === 'result' && html`
      <div class="stack">
        ${winners && html`<${RoundWinner} key=${view.round} names=${winners} />`}
        ${view.table.map((e) => html`
          <div key=${e.id} class=${e.winner ? 'white winner' : 'white'}>${e.text}<div class="muted" style="color:#444">${e.author}${e.votes !== null ? ` · ${e.votes} 🗳` : ''}</div></div>`)}
        ${(isHost || judging) && html`<button onClick=${() => send({ type: 'next' })}>Siguiente ronda</button>`}
      </div>`}

    <div class="panel scores">
      <h2>Puntos</h2>
      ${scores.map((p) => html`<div class="row" key=${p.id}><span>${p.name}</span><strong>${p.points}</strong></div>`)}
    </div>`;
}
