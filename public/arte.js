// Ilustraciones de MGAN (public/img).
import { html } from './vendor/preact.js';

const img = (name, className) => html`<img class=${className} src=${`img/${name}.png`} alt="" />`;
const ICONS = { cartas: 'contexto', probable: 'dedocracia', preguntas: 'confesionario', sinsalida: 'salida' };

export const Icon = ({ id }) => img(ICONS[id], 'art');
export const Crown = () => img('corona', 'crown');
export const Logo = () => html`<div class="logo"><${Crown} /><span>MGAN</span></div>`;
export const Mascot = () => html`
  <div class="mascot">
    ${img('mascota', '')}
    <p>Piensa. Elige. Juega.</p>
  </div>`;
export const Trophy = () => img('trofeo', 'trophy');
