// Ilustraciones propias en SVG: no dependen de fuentes ni imágenes externas.
import { html } from './vendor/preact.js';

const line = (body, box = '0 0 64 64') => html`
  <svg class="art" viewBox=${box} fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const icons = {
  // Sin Contexto: una nube de ideas.
  cartas: () => line(html`
    <path d="M18 40a10 10 0 0 1-1-20 14 14 0 0 1 27-3 11.5 11.5 0 0 1 3 23z"/>
    <path d="M20 49c0 5 5 7 12 7s12-2 12-7M26 30h.1M38 30h.1"/><path d="M32 3v4M12 9l3 3M52 9l-3 3"/>`),
  // Dedocracia: un dedo que señala.
  probable: () => line(html`
    <path d="M8 30h16M24 24h30a5 5 0 0 1 0 10H38"/><path d="M24 24c4-8 10-10 16-8l-6 8"/>
    <path d="M38 34a5 5 0 0 1 0 9M37 43a4.5 4.5 0 0 1-2 8H24c-6 0-10-3-16-3V26c6 0 9-2 16-2"/>`),
  // Confesionario: un globo de texto.
  preguntas: () => line(html`
    <path d="M32 10c14 0 25 8 25 20S46 50 32 50c-3 0-6-.4-9-1L10 55l4-11c-4-4-7-8-7-14 0-12 11-20 25-20z"/>
    <path d="M21 30h.1M32 30h.1M43 30h.1" stroke-width="6"/>`),
  // Sin Salida: una puerta entreabierta.
  sinsalida: () => line(html`
    <path d="M14 56V8h30v10M44 46v10H8h48"/><path d="M14 8l18 8v46l-18-6"/><path d="M26 36h.1" stroke-width="6"/>
    <path d="M44 24v16"/>`),
};

export const Icon = ({ id }) => icons[id]();

export const Crown = () => html`
  <svg class="crown" viewBox="0 0 48 36" fill="currentColor" aria-hidden="true">
    <path d="M4 30 1 8l13 9L24 2l10 15 13-9-3 22z"/><rect x="5" y="32" width="38" height="4" rx="2"/>
  </svg>`;

export const Logo = () => html`<div class="logo"><${Crown} /><span>MGAN</span></div>`;

export const Mascot = () => html`
  <div class="mascot">
    <svg viewBox="0 0 120 100" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M22 92c-8-42 10-62 30-62s36 18 28 62"/>
      <path d="M36 24 32 8l11 8 8-12 7 13 12-6-7 17" stroke="#ffcc3d"/>
      <path d="M42 54h.1M62 54h.1" stroke-width="6"/><path d="M45 66c4 5 10 5 14 0"/>
      <path d="m76 72 8-22 16 6-8 22zM86 50l12-5 11 25-11 5"/>
    </svg>
    <p>Piensa. Elige. Juega.</p>
  </div>`;

export const Trophy = () => html`
  <svg class="trophy" viewBox="0 0 120 120" aria-hidden="true">
    <g fill="none" stroke="#e09b12" stroke-width="8"><path d="M32 26H16c0 20 8 30 24 32M88 26h16c0 20-8 30-24 32"/></g>
    <path fill="#ffcc3d" d="M30 14h60v30c0 20-13 34-30 34S30 64 30 44z"/>
    <path fill="#e09b12" d="M52 76h16l3 18H49z"/><rect fill="#ffcc3d" x="38" y="92" width="44" height="10" rx="3"/><rect fill="#e09b12" x="32" y="102" width="56" height="12" rx="3"/>
    <path fill="#fff3c4" d="m60 27 5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z"/>
  </svg>`;
