// Zeile einer Tagesroutine: Kreis zum Abhaken, Icon und Name (Tab „Heute“ und Seite „Tagesroutinen“).

import { html } from '../../bibliothek/preact-htm.js';
import { Icon } from './icon.js';
import * as tagesroutinen from '../tagesroutinen.js';

//   tag       – der Tag, für den abgehakt wird
//   fertig    – ist sie an diesem Tag abgehakt?
//   gesperrt  – kommende Tage sind nur zur Ansicht
//   onOeffnen – macht den Namen zum Knopf (Seite „Tagesroutinen“)
export function RoutineZeile({ routine, tag, fertig, gesperrt = false, onOeffnen = null }) {
  const name = html`
    ${routine.icon && html`<${Icon} name=${routine.icon} groesse=${18} />`}
    ${routine.titel}
  `;
  return html`
    <li class=${`routine-zeile ${fertig ? 'erledigt' : ''}`} data-lang=${`tagesroutine:${routine.id}`}>
      <button class="haken" type="button" aria-pressed=${fertig} disabled=${gesperrt}
        aria-label=${fertig ? `${routine.titel} wieder öffnen` : `${routine.titel} abhaken`}
        onClick=${() => tagesroutinen.schalte(routine.id, tag)}>
        <span class="haken-kreis">${fertig && html`<${Icon} name="check" groesse=${15} strich=${2.6} />`}</span>
      </button>
      ${onOeffnen
        ? html`<button class="routine-name" type="button" onClick=${onOeffnen}>${name}</button>`
        : html`<span class="routine-name">${name}</span>`}
    </li>
  `;
}
