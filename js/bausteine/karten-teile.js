// Kleine Bausteine für Karten und Zeilen im Dashboard-Look (seit 10.4.0).

import { html } from '../../bibliothek/preact-htm.js';
import { Icon } from './icon.js';
import { geheZu } from '../haken.js';

// Angaben unter einem Titel: ruhiger Text mit Punkten dazwischen, zum Beispiel „Do., 10.12. · 17:00 Uhr · 1 Std“.
// Symbole stehen nur noch, wo Text allein nicht reicht (Fahne für Priorität, Flamme für Streaks, Notiz).
//   teile – Text oder Elemente in der gewünschten Reihenfolge. Was fehlt (null, false, ''), fällt weg.
// Jede Angabe bleibt beim Umbrechen zusammen, der Punkt steht immer hinter ihr.
export function Angaben({ teile }) {
  const da = teile.filter(Boolean);
  if (!da.length) return null;
  return html`
    <span class="angaben">
      ${da.map((teil, i) => html`<span class="teil">${teil}${i < da.length - 1 && html`<i aria-hidden="true">\u00a0·</i>`}</span>${' '}`)}
    </span>
  `;
}

// Farbpunkt einer Kategorie
export function Tupfer({ kategorie }) {
  return html`<i class="farb-tupfer" style=${`background:${kategorie.farbe}`}></i>`;
}

// Kleines schwarzes Plus im Kopf einer Karte
export function KartenPlus({ name, onKlick }) {
  return html`
    <button class="karte-plus" type="button" aria-label=${name} onClick=${onKlick}>
      <${Icon} name="plus" groesse=${17} strich=${2.2} />
    </button>
  `;
}

// Kopf einer Unterseite: Zurück, Titel mit Angaben und rechts die Knöpfe (children).
//   titel – fehlt nur, wo er schon groß auf der Seite steht (Notizen)
export function SeitenKopf({ titel = null, angaben = [], zurueck, children }) {
  return html`
    <header class="l-kopf">
      <button class="kopf-zurueck" type="button" aria-label="Zurück" onClick=${() => geheZu(zurueck)}>
        <${Icon} name="chevron-left" groesse=${21} />
      </button>
      <div class="l-kopf-text">${titel && html`<h1>${titel}</h1>`}<${Angaben} teile=${angaben} /></div>
      ${children}
    </header>
  `;
}
