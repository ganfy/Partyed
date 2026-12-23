import { html, useState } from '../vendor/preact.js';
import { Countdown, Force, Waiting } from '../lib.js';

export const help = [
  "Cada quien deja preguntas sin firma.",
  "Se reparten al azar: a nadie le toca la suya.",
  "En tu turno, responde por escrito o en voz alta.",
  "Si pasas o se acaba el tiempo, hay castigo. El grupo puede cambiarlo por otro.",
  "Cuando se acaban las preguntas, empieza otra ronda con preguntas nuevas.",
];

export const options = [
  { key: 'perPlayer', label: 'Preguntas por persona', value: '1', choices: [['1', '1'], ['2', '2'], ['3', '3']] },
  { key: 'seconds', label: 'Tiempo para responder', value: '60', choices: [['30', '30 s'], ['60', '60 s'], ['120', '2 min'], ['0', 'Sin límite']] },
  { key: 'punishments', label: 'Castigos propios (uno por línea, opcional)', value: '', type: 'text' },
];

export function View({ view, me, isHost, send }) {
  const [drafts, setDrafts] = useState([]);
  const [answer, setAnswer] = useState('');
  const [punishment, setPunishment] = useState('');
  const current = view.current;
  const mine = current?.target === me;
  const slots = Array.from({ length: view.perPlayer }, (_, i) => i);

  const submitQuestions = async (event) => {
    event.preventDefault();
    if (await send({ type: 'submit', questions: slots.map((i) => drafts[i] ?? '') })) setDrafts([]);
  };

  const submitAnswer = async (event) => {
    event.preventDefault();
    if (await send({ type: 'answer', text: answer })) setAnswer('');
  };

  const submitPunishment = async (event) => {
    event.preventDefault();
    if (await send({ type: 'punishment', text: punishment })) setPunishment('');
  };

  if (view.phase === 'collect') {
    return html`
      <div class="panel stack">
        <h2>Ronda ${view.round}: dejen sus preguntas</h2>
        ${view.sent
          ? html`<p>Enviado ✔ Nadie sabrá que fuiste tú.</p>`
          : html`<form class="stack" onSubmit=${submitQuestions}>
              ${slots.map((i) => html`
                <textarea key=${i} maxlength="200" placeholder="Tu pregunta anónima…" value=${drafts[i] ?? ''}
                  onInput=${(e) => { const next = [...drafts]; next[i] = e.target.value; setDrafts(next); }} />`)}
              <button disabled=${slots.some((i) => !drafts[i]?.trim())}>Enviar</button>
            </form>`}
        <${Waiting} names=${view.waiting} />
        <${Force} isHost=${isHost} send=${send} label="Empezar con las que hay" />
      </div>`;
  }

  if (view.phase === 'done') {
    return html`
      <div class="panel stack">
        <h2>Se acabaron las preguntas 🎉</h2>
        ${isHost
          ? html`<button onClick=${() => send({ type: 'next' })}>Otra ronda</button>`
          : html`<p class="muted">Esperando otra ronda…</p>`}
      </div>`;
  }

  return html`
    <p class="muted round">Pregunta ${view.number} de ${view.total} · ${mine ? 'te toca' : `responde ${current.targetName}`}</p>
    <div class="black">${current.text}</div>

    ${view.phase === 'turn' && html`
      <div class="stack">
        ${view.secondsLeft !== null && html`<${Countdown} key=${view.number} seconds=${view.secondsLeft} />`}
        ${mine
          ? html`<form class="stack" onSubmit=${submitAnswer}>
              <textarea maxlength="300" placeholder="Tu respuesta…" value=${answer} onInput=${(e) => setAnswer(e.target.value)} />
              <button disabled=${!answer.trim()}>Responder</button>
              <button type="button" class="secondary" onClick=${() => send({ type: 'spoken' })}>Ya respondí en voz alta</button>
              <button type="button" class="secondary" onClick=${() => send({ type: 'pass' })}>Paso (castigo)</button>
            </form>`
          : html`<p>Esperando la respuesta…</p>`}
        <${Force} isHost=${isHost} send=${send} label="Saltar turno" />
      </div>`}

    ${view.phase === 'reveal' && html`
      <div class="stack">
        ${current.punishment
          ? html`<div class="panel punish"><strong>Castigo para ${current.targetName}${current.custom ? ' (puesto por el grupo)' : ''}</strong><p>${current.punishment}</p></div>`
          : html`<div class="white">${current.spoken ? `${current.targetName} respondió en voz alta.` : current.answer}</div>`}
        ${current.punishment && !mine && html`
          <form class="stack" onSubmit=${submitPunishment}>
            <input maxlength="160" placeholder="O escriban otro castigo…" value=${punishment} onInput=${(e) => setPunishment(e.target.value)} />
            <button class="secondary" disabled=${!punishment.trim()}>Poner este castigo</button>
            <button type="button" class="secondary" onClick=${() => send({ type: 'reroll' })}>Otro al azar</button>
          </form>`}
        ${(isHost || (current.punishment ? !mine : mine)) && html`<button onClick=${() => send({ type: 'next' })}>${current.punishment ? 'Castigo cumplido' : 'Siguiente'}</button>`}
      </div>`}`;
}
