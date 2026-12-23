// Papierkorb: Gelöschtes 30 Tage lang wiederherstellen oder endgültig entfernen (seit 10.9.0 im Dashboard-Look).

import { html } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { Angaben, SeitenKopf } from '../bausteine/karten-teile.js';
import { frage, melde, waehle } from '../bausteine/fenster.js';
import { useDaten } from '../haken.js';
import * as store from '../store.js';
import { TYP_EINZAHL } from '../typen.js';
import { tageSeit, vorTagen } from '../hilfen.js';

const KNAPP = 3; // Ab so wenigen Tagen ist die Restzeit orange

// Icons wie in der Übersicht
const ICONS = {
  kategorie: 'tags',
  projekt: 'list',
  aufgabe: 'circle-check',
  termin: 'calendar-days',
  tagesroutine: 'sun',
  routine: 'clipboard-list',
  pool: 'repeat',
  poolEintrag: 'repeat',
  habit: 'flame',
  notiz: 'notebook-pen',
  ziel: 'target',
};

const nameVon = (d) => d.titel || d.name;
// Angefangene Tage, bis der Eintrag von selbst verschwindet (auf die Stunde genau 30 Tage nach dem Löschen).
const resttage = (d) => Math.max(0, Math.ceil(store.PAPIERKORB_TAGE - (Date.now() - new Date(d.geloeschtAm)) / 86400000));
const tageText = (n) => (n === 1 ? '1 Tag' : `${n} Tage`);

function wiederherstellen(d) {
  store.wiederherstellen(d.id);
  melde(`„${nameVon(d)}“ wiederhergestellt`);
}

async function endgueltig(d) {
  const ja = await frage({
    titel: `„${nameVon(d)}“ endgültig löschen?`,
    text: 'Das lässt sich nicht rückgängig machen.',
    ja: 'Endgültig löschen',
    gefahr: true,
  });
  if (ja) store.entfernen(d.id);
}

async function oeffne(d) {
  const wahl = await waehle({
    titel: nameVon(d),
    text: `${TYP_EINZAHL[d.typ]}, ${vorTagen(tageSeit(d.geloeschtAm))} gelöscht. Bleibt noch ${tageText(resttage(d))} hier.`,
    optionen: [
      { wert: 'zurueck', name: 'Wiederherstellen' },
      { wert: 'weg', name: 'Endgültig löschen', art: 'leise gefahr-text' },
    ],
  });
  if (wahl === 'zurueck') wiederherstellen(d);
  if (wahl === 'weg') endgueltig(d);
}

export function Papierkorb({ zurueck }) {
  useDaten();
  // Nur Einträge, die man selbst gelöscht hat (keine internen Hilfsdatensätze).
  const liste = store.papierkorb().filter((d) => TYP_EINZAHL[d.typ]);
  const anzahl = liste.length === 1 ? '1 Eintrag' : `${liste.length} Einträge`;

  const leeren = async () => {
    const ja = await frage({
      titel: 'Papierkorb leeren?',
      text: `${anzahl} ${liste.length === 1 ? 'wird' : 'werden'} endgültig gelöscht.`,
      ja: 'Papierkorb leeren',
      gefahr: true,
    });
    if (ja) {
      store.entfernen(liste.map((d) => d.id));
      melde('Papierkorb geleert');
    }
  };

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Papierkorb" zurueck=${zurueck} angaben=${[liste.length > 0 && anzahl]}>
        ${liste.length > 0 && html`<button class="pille-weiss" type="button" onClick=${leeren}>Leeren</button>`}
      <//>

      ${liste.length ? html`
        <section class="abschnitt">
          <ul class="gruppe">
            ${liste.map((d) => {
              const rest = resttage(d);
              return html`
                <li class="zeile" key=${d.id}>
                  <button class="zeile-haupt" type="button" onClick=${() => oeffne(d)}>
                    <span class="listen-icon"><${Icon} name=${ICONS[d.typ]} groesse=${19} /></span>
                    <span class="zeile-text">
                      <strong>${nameVon(d)}</strong>
                      <${Angaben} teile=${[TYP_EINZAHL[d.typ], html`<span class=${rest <= KNAPP ? 'mittel' : ''}>noch ${tageText(rest)}</span>`]} />
                    </span>
                  </button>
                  <button class="knopf-rund" type="button" aria-label=${`„${nameVon(d)}“ wiederherstellen`} onClick=${() => wiederherstellen(d)}>
                    <${Icon} name="undo-2" groesse=${20} />
                  </button>
                </li>
              `;
            })}
          </ul>
        </section>
        <p class="karten-text">Gelöschtes wird nach ${store.PAPIERKORB_TAGE} Tagen automatisch endgültig entfernt.</p>
      ` : html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="trash-2" groesse=${28} strich=${1.4} /></span>
          <h2>Der Papierkorb ist leer</h2>
          <p class="text-leise">Gelöschtes bleibt ${store.PAPIERKORB_TAGE} Tage hier liegen und lässt sich so lange wiederherstellen.</p>
        </section>
      `}
    </div>
  `;
}
