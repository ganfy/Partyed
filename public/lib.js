import { html, useEffect, useRef, useState } from './vendor/preact.js';

export function Waiting({ names, text = 'Esperando a' }) {
  if (!names.length) return null;
  return html`<p class="muted">${text}: ${names.join(', ')}</p>`;
}

export function Force({ isHost, send, label }) {
  if (!isHost) return null;
  return html`<button class="secondary" onClick=${() => send({ type: 'skip' })}>${label}</button>`;
}

export function Countdown({ seconds, onEnd }) {
  const [left, setLeft] = useState(seconds);
  // onEnd se guarda aparte para llamar siempre a la versión con lo último escrito.
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const limit = Date.now() + seconds * 1000;
    let ended = false;
    setLeft(seconds);
    const timer = setInterval(() => {
      const ms = limit - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      // Un segundo antes, para que alcance a llegar al anfitrión.
      if (ms <= 1000 && !ended) {
        ended = true;
        end.current?.();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [seconds]);
  return html`<p class="muted">⏱ ${left} s</p>`;
}

export function Help({ name, steps }) {
  const [open, setOpen] = useState(false);
  return html`
    <button type="button" class="help" aria-label=${`Cómo jugar ${name}`} onClick=${() => setOpen(true)}>?</button>
    ${open && html`
      <div class="overlay" onClick=${() => setOpen(false)}>
        <div class="panel stack" role="dialog" aria-label=${`Cómo jugar ${name}`} onClick=${(e) => e.stopPropagation()}>
          <h2>Cómo jugar ${name}</h2>
          <ol>${steps.map((step) => html`<li>${step}</li>`)}</ol>
          <button onClick=${() => setOpen(false)}>Entendido</button>
        </div>
      </div>`}`;
}
