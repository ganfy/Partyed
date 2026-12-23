import { html, useEffect, useState } from './vendor/preact.js';

export function Waiting({ names, text = 'Esperando a' }) {
  if (!names.length) return null;
  return html`<p class="muted">${text}: ${names.join(', ')}</p>`;
}

export function Force({ isHost, send, label }) {
  if (!isHost) return null;
  return html`<button class="secondary" onClick=${() => send({ type: 'skip' })}>${label}</button>`;
}

export function Countdown({ seconds }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    setLeft(seconds);
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    return () => clearInterval(timer);
  }, [seconds]);
  return html`<p class="muted">⏱ ${left} s</p>`;
}
