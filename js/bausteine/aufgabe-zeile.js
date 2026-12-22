// Eine Aufgabe als Zeile in einer Liste: Haken, Titel, Angaben, Unteraufgaben.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from './icon.js';
import { melde } from './fenster.js';
import { oeffneAufgabe } from './aufgabe-blatt.js';
import { Angaben, KartenPlus, Tupfer } from './karten-teile.js';
import * as store from '../store.js';
import * as aufgaben from '../aufgaben.js';
import { beschreibeRegel } from '../regeln.js';
import { tagLesbar, tagImSatz, dauerLesbar } from '../hilfen.js';
import { PRIORITAETEN } from '../typen.js';

// zeigeDatum:  Plandatum in der Zeile nennen (in Listen, die nicht nach Tagen gruppiert sind)
// zeigeListe:  Liste oder Kategorie nennen
// mitMorgen:   Knopf "auf morgen verschieben" zeigen
export function AufgabeZeile({ aufgabe, zeigeDatum = false, zeigeListe = true, mitMorgen = false }) {
  const [offen, setOffen] = useState(false);
  const erledigt = Boolean(aufgabe.erledigtAm);
  const { gesamt, erledigt: teilErledigt } = aufgaben.fortschritt(aufgabe);
  const serie = aufgaben.serieVon(aufgabe);
  const projekt = aufgaben.projektVon(aufgabe);
  const kategorie = aufgaben.kategorieVon(aufgabe);
  const ueberfaellig = aufgaben.istUeberfaellig(aufgabe);
  const lage = aufgaben.deadlineLage(aufgabe);
  const hatNotiz = Boolean(aufgabe.notiz) || aufgabe.checkliste.length > 0;
  const eintrag = aufgabe.poolEintragId ? store.hole(aufgabe.poolEintragId) : null;
  const pool = eintrag ? store.hole(eintrag.poolId) : null;
  const herkunft = projekt && !projekt.istMerkliste ? projekt.name : pool && !pool.geloeschtAm ? pool.name : kategorie ? kategorie.name : null;

  const aufMorgen = () => {
    const zurueck = aufgaben.verschiebeAufMorgen(aufgabe.id);
    melde('Auf morgen verschoben', { aktion: 'Rückgängig', beiAktion: zurueck });
  };

  return html`
    <li class=${`aufgabe ${erledigt ? 'erledigt' : ''}`} data-lang=${`aufgabe:${aufgabe.id}`}>
      <div class="aufgabe-zeile">
        <button class="haken" type="button" aria-pressed=${erledigt}
          aria-label=${erledigt ? `${aufgabe.titel} wieder öffnen` : `${aufgabe.titel} abhaken`}
          onClick=${() => aufgaben.schalteErledigt(aufgabe.id)}>
          <span class="haken-kreis">${erledigt && html`<${Icon} name="check" groesse=${15} strich=${2.6} />`}</span>
        </button>

        <button class="aufgabe-haupt" type="button" onClick=${() => oeffneAufgabe({ id: aufgabe.id })}>
          <span class="aufgabe-titel">
            ${aufgabe.icon && html`<${Icon} name=${aufgabe.icon} groesse=${18} />`}
            ${aufgabe.titel}
          </span>
          <${Angaben} teile=${[
            aufgabe.prioritaet > 0 && html`
              <span class=${aufgabe.prioritaet === 3 ? 'warnung' : aufgabe.prioritaet === 2 ? 'mittel' : ''}>
                <${Icon} name="flag" groesse=${13} /> ${PRIORITAETEN[aufgabe.prioritaet].name}
              </span>
            `,
            zeigeDatum && aufgabe.plandatum && html`<span class=${ueberfaellig ? 'warnung' : ''}>${tagLesbar(aufgabe.plandatum)}</span>`,
            aufgabe.startzeit && aufgabe.plandatum && `${aufgabe.startzeit} Uhr`,
            aufgabe.dauerMin && dauerLesbar(aufgabe.dauerMin),
            serie && beschreibeRegel(serie.regel, serie.modus),
            aufgabe.deadline && html`
              <span class=${lage ? 'warnung' : ''}>${lage === 'vorbei' ? 'Deadline war' : 'Deadline'} ${tagImSatz(aufgabe.deadline)}</span>
            `,
            hatNotiz && html`<span role="img" aria-label="Mit Notiz"><${Icon} name="text" groesse=${13} /></span>`,
            zeigeListe && herkunft && html`<span>${kategorie && html`<${Tupfer} kategorie=${kategorie} />`}${herkunft}</span>`,
          ]} />
        </button>

        <span class="aufgabe-neben">
          ${gesamt > 0 && html`
            <button type="button" aria-expanded=${offen}
              aria-label=${`Unteraufgaben ${offen ? 'einklappen' : 'zeigen'}: ${teilErledigt} von ${gesamt} erledigt`}
              onClick=${() => setOffen(!offen)}>
              ${teilErledigt}/${gesamt}
              <${Icon} name=${offen ? 'chevron-up' : 'chevron-down'} groesse=${16} />
            </button>
          `}
          ${mitMorgen && !erledigt && html`
            <button type="button" aria-label=${`${aufgabe.titel} auf morgen verschieben`} onClick=${aufMorgen}>
              <${Icon} name="sunrise" groesse=${20} />
            </button>
          `}
        </span>
      </div>

      ${offen && gesamt > 0 && html`
        <ul class="unterliste">
          ${aufgabe.unteraufgaben.map((u) => html`
            <li key=${u.id} class=${u.erledigt ? 'erledigt' : ''}>
              <button class="haken klein" type="button" aria-pressed=${u.erledigt}
                aria-label=${u.erledigt ? `${u.text} wieder öffnen` : `${u.text} abhaken`}
                onClick=${() => aufgaben.schalteUnteraufgabe(aufgabe.id, u.id)}>
                <span class="haken-kreis">${u.erledigt && html`<${Icon} name="check" groesse=${13} strich=${2.6} />`}</span>
              </button>
              <span>${u.text}</span>
            </li>
          `)}
        </ul>
      `}
    </li>
  `;
}

// Mehrere Aufgaben als Gruppe mit Überschrift.
//   stand    – Text rechts im Kopf, zum Beispiel „7/11“ (sonst steht dort die Anzahl)
//   plus     – { name, onKlick } kleines Plus im Kopf
//   zuerst   – nur so viele Zeilen zeigen, „Alle … zeigen“ klappt den Rest auf (0 = immer alle)
//   kopfLang – Merkmal für langes Drücken auf die Überschrift (Bereiche im Tab „Heute“)
export function AufgabenGruppe({ titel, liste, warnung = false, leerText = null, stand = null, plus = null, zuerst = 0, kopfLang = null, ...optionen }) {
  const [alle, setAlle] = useState(false);
  if (!liste.length && !leerText) return null;
  // Eine einzelne Zeile zu verstecken lohnt nicht, der Knopf wäre genauso hoch.
  const kuerzbar = zuerst > 0 && liste.length > zuerst + 1;
  const sichtbar = kuerzbar && !alle ? liste.slice(0, zuerst) : liste;
  const zahl = liste.length > 0 && html`<span>${stand || liste.length}</span>`;
  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf" data-lang=${kopfLang}>
        <h2 class=${warnung ? 'warnung' : ''}>${titel}</h2>
        ${plus ? html`<span class="kopf-rechts">${zahl}<${KartenPlus} ...${plus} /></span>` : zahl}
      </div>
      ${liste.length ? html`
        <ul class="gruppe">
          ${sichtbar.map((a) => html`<${AufgabeZeile} key=${a.id} aufgabe=${a} ...${optionen} />`)}
        </ul>
      ` : html`<div class="gruppe"><p class="leer-zeile">${leerText}</p></div>`}
      ${kuerzbar && html`
        <button class="karte-mehr" type="button" aria-expanded=${alle} onClick=${() => setAlle(!alle)}>
          ${alle ? 'Weniger zeigen' : `Alle ${liste.length} zeigen`}
          <${Icon} name=${alle ? 'chevron-up' : 'chevron-down'} groesse=${16} />
        </button>
      `}
    </section>
  `;
}
