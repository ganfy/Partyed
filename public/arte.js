// Ilustraciones de Partyed (public/img).
import { html } from './vendor/preact.js';

const img = (name, className) => html`<img class=${className} src=${`img/${name}.png`} alt="" />`;
const ICONS = { cartas: 'contexto', probable: 'dedocracia', preguntas: 'confesionario', sinsalida: 'salida' };

export const Icon = ({ id }) => img(ICONS[id], 'art');
export const Crown = () => img('corona', 'crown');
export const Logo = () => html`<div class="logo"><${Crown} /><span>Partyed</span></div>`;
export const Mascot = () => html`
  <div class="mascot">
    ${img('mascota', '')}
    <p><span>Piensa.</span> <span>Elige.</span> <span>Juega.</span></p>
  </div>`;
export const Trophy = () => img('trofeo', 'trophy');

const glyph = (className, path) => html`
  <svg class=${className} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${path} /></svg>`;
export const HomeGlyph = () => glyph('glyph', 'M3 11l9-8 9 8M5.5 9.500V20h13V9.500');
export const NextGlyph = () => glyph('glyph', 'M9 5l7 7-7 7');
