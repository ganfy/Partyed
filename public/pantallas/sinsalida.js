import { html, useState } from '../vendor/preact.js';
import { Countdown, Force, Progress, Waiting } from '../lib.js';
import { Champion, RoundWinner } from '../fiesta.js';

export const help = [
  'Quien lee saca un problema y lo lee en voz alta.',
  'Los demás proponen una solución antes de que se acabe el tiempo, por escrito o explicándola en voz alta.',
  'Se vota la mejor. No tiene que ser la más lógica: vale la más ingeniosa, convincente o absurda.',
  'Nadie vota por la suya. Quien lee no vota (salvo que sean menos de 4).',
  'La más votada gana un punto; si hay empate, suman todas las empatadas.',
  'A veces sale una carta de giro que cambia las reglas de la ronda.',
];

export const options = [
  { key: 'level', label: 'Dificultad', value: 'escalada', choices: [['escalada', 'Escalada: sube cada 3 rondas'], ['mezcla', 'Mezcla de todo'], ['1', '1 · Cotidianos'], ['2', '2 · Complicados'], ['3', '3 · Extremos'], ['4', '4 · Absurdo y funable'], ['0', 'Variados']] },
  { key: 'how', label: 'Cómo se responde', value: 'escrito', choices: [['escrito', 'Escribiendo (anónimo)'], ['voz', 'En voz alta, por turnos']] },
  { key: 'seconds', label: 'Tiempo por solución', value: '60', choices: [['30', '30 s'], ['45', '45 s'], ['60', '60 s'], ['90', '90 s'], ['0', 'Sin límite']] },
  { key: 'goal', label: 'Puntos para ganar', value: '5', choices: [['3', '3'], ['5', '5'], ['7', '7']] },
  { key: 'readerVotes', label: '¿Quien lee vota?', value: 'no', choices: [['no', 'No'], ['si', 'Sí']] },
  { key: 'twists', label: 'Cartas de giro', value: 'si', choices: [['si', 'Sí'], ['no', 'No']] },
];

export function View({ view, me, isHost, players, send, onHome }) {
  const [draft, setDraft] = useState({ key: '', text: '' });
  const key = `${view.round}:${view.phase}`;
  const text = draft.key === key ? draft.text : '';
  const reading = view.reader === me;
  const readerName = players.find((p) => p.id === view.reader)?.name ?? '…';
  const winners = view.table.filter((e) => e.winner).map((e) => e.author).join(' y ');
  const scores = players
    .map((p) => ({ ...p, points: view.scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points);

  const submit = async (event) => {
    event?.preventDefault();
    if (text.trim()) await send({ type: event?.noteType ?? 'answer', text });
  };
  const submitNote = async (event) => {
    event.preventDefault();
    await send({ type: 'note', text });
  };
  const writing = (placeholder, onSubmit, max) => html`
    <form class="stack" onSubmit=${onSubmit}>
      <textarea maxlength=${max} placeholder=${placeholder} value=${text} onInput=${(e) => setDraft({ key, text: e.target.value })} />
      <button disabled=${!text.trim()}>Enviar</button>
    </form>`;
  // Al acabarse el tiempo se envía lo que ya estaba escrito.
  const clock = (onEnd) => view.secondsLeft !== null && html`
    <${Countdown} key=${`${key}:${view.speaker?.id}`} seconds=${view.secondsLeft} onEnd=${onEnd} />`;

  if (view.phase === 'over') {
    // En voz alta la "solución" es solo el nombre de quien habló.
    const solutions = view.how === 'voz' ? [] : view.table.filter((e) => e.winner).map((e) => e.text);
    return html`<${Champion} game="Sin Salida" players=${players} scores=${view.scores}
      answers=${solutions} answersLabel="La solución que cerró la partida" isHost=${isHost} onHome=${onHome} />`;
  }

  return html`
    <p class="muted round">Ronda ${view.round} · ${view.level.join(', ')} · ${reading ? 'Tú lees' : `Lee ${readerName}`} · a ${view.goal} puntos</p>
    ${view.twist && html`<div class="panel special"><strong>★ ${view.twist.name}</strong><p>${view.twist.text}</p></div>`}
    <div class="black">${view.problem}
      ${view.note && html`<p class="twist">+ ${view.note}</p>`}
      ${view.complication && html`<p class="twist">¡Ojo! ${view.complication}</p>`}
      <${Progress} scores=${view.scores} goal=${view.goal} />
    </div>

    ${(view.phase === 'note' || view.phase === 'complicate') && html`
      <div class="stack">
        ${reading || isHost
          ? writing(view.phase === 'note' ? view.twist.ask : 'La complicación…', submitNote, 160)
          : html`<p>Esperando a ${readerName}…</p>`}
        <${Force} isHost=${isHost} send=${send} label="Saltar" />
      </div>`}

    ${(view.phase === 'answer' || view.phase === 'patch') && html`
      <div class="stack">
        ${clock(!reading && !view.sent ? () => submit() : null)}
        ${reading && html`<p>Lee el problema en voz alta y espera las soluciones.</p>`}
        ${!reading && view.sent && html`<p>Enviado ✔</p>`}
        ${!reading && !view.sent && view.phase === 'answer' && writing('Tu solución…', submit, 280)}
        ${!reading && !view.sent && view.phase === 'patch' && view.myAnswer !== null && html`
          <p class="muted">Tu plan: ${view.myAnswer}</p>
          ${writing('¿Cómo lo arreglas?', submit, 280)}`}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Seguir sin esperar" />
      </div>`}

    ${view.phase === 'speak' && html`
      <div class="stack">
        <h2>Habla ${view.speaker.name}</h2>
        ${clock(null)}
        ${(view.speaker.id === me || isHost) && html`<button onClick=${() => send({ type: 'spoken' })}>Terminé</button>`}
      </div>`}

    ${view.phase === 'together' && html`
      <div class="stack">
        <p>Conversen y armen un solo plan.</p>
        ${(reading || isHost) && html`<button onClick=${() => send({ type: 'next' })}>Listo, siguiente</button>`}
      </div>`}

    ${view.phase === 'vote' && html`
      <div class="stack">
        <p>${view.myVote ? 'Voto enviado ✔' : view.canVote ? 'Vota por la mejor:' : 'Los demás están votando…'}</p>
        ${view.table.map((e) => {
          const body = html`${e.text}${e.patch && html`<div>↳ ${e.patch}</div>`}${e.mine && html`<div class="muted dark">La tuya</div>`}`;
          return view.canVote && !view.myVote && !e.mine
            ? html`<button key=${e.id} class="white" onClick=${() => send({ type: 'vote', entryId: e.id })}>${body}</button>`
            : html`<div key=${e.id} class=${view.myVote === e.id ? 'white winner' : 'white'}>${body}</div>`;
        })}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Cerrar votación" />
      </div>`}

    ${view.phase === 'result' && html`
      <div class="stack">
        <${RoundWinner} key=${view.round} names=${winners} />
        ${view.table.map((e) => html`
          <div key=${e.id} class=${e.winner ? 'white winner' : 'white'}>${e.text}${e.patch && html`<div>↳ ${e.patch}</div>`}
            <div class="muted dark">${view.how === 'voz' ? '' : `${e.author} · `}${e.votes} 🗳</div></div>`)}
        ${(reading || isHost) && html`<button onClick=${() => send({ type: 'next' })}>Siguiente problema</button>`}
      </div>`}

    <div class="panel scores">
      <h2>Puntos</h2>
      ${scores.map((p) => html`<div class="row" key=${p.id}><span>${p.name}</span><strong>${p.points}</strong></div>`)}
    </div>`;
}
