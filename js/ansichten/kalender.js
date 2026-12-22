// Kalender: Tag, Woche, Monat und Agenda. Termine anlegen, Aufgaben sehen und einplanen.
// Seit 10.3.0 im Dashboard-Look: Der Zeitraum steht als Titel zwischen runden Pfeilen (antippen öffnet
// die Datumswahl), darunter der Umschalter. Zeitraster, Monat und Listen sind weiße Karten.
// Termine und Aufgaben-Blöcke bleiben in den Grün-Blau-Tönen bzw. in ihrer Kategoriefarbe.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { waehle } from '../bausteine/fenster.js';
import { Raster } from '../bausteine/kalender-raster.js';
import { TerminBlatt, Zeitangabe } from '../bausteine/termin-blatt.js';
import { oeffneAufgabe } from '../bausteine/aufgabe-blatt.js';
import { useDaten } from '../haken.js';
import * as store from '../store.js';
import * as aufgaben from '../aufgaben.js';
import * as termine from '../termine.js';
import {
  heute, plusTage, plusMonate, montagVon, monatsErster, monatLesbar, tagAusfuehrlich, tagAlsTitel, wocheLesbar,
  tagLesbar, wochentagKurz, datumAusText, minZuZeit, zeitZuMin, aufhellen,
} from '../hilfen.js';
import { WOCHENTAGE } from '../typen.js';

const ANSICHTEN = [
  { wert: 'tag', name: 'Tag' },
  { wert: 'woche', name: 'Woche' },
  { wert: 'monat', name: 'Monat' },
  { wert: 'agenda', name: 'Agenda' },
];
const TERMIN_FARBE = '#7ba6a5';
const AUFGABEN_FARBE = '#4c6f72';

// Der zuletzt gezeigte Tag bleibt erhalten, solange die App offen ist.
let gemerkterTag = null;

function farbeVon(termin) {
  const kategorie = termin.kategorieId ? store.hole(termin.kategorieId) : null;
  return kategorie && !kategorie.geloeschtAm ? kategorie.farbe : TERMIN_FARBE;
}

export function Kalender() {
  useDaten();
  const [datum, setDatumRoh] = useState(gemerkterTag || heute());
  const [terminOffen, setTerminOffen] = useState(null);
  const [entwurf, setEntwurf] = useState('');
  const ansicht = store.einstellung('kalender.ansicht', 'tag');
  // Wochenansicht: alle Tage auf einen Blick (Standard) oder breitere Spalten zum seitlichen Scrollen.
  const wocheBreit = store.einstellung('kalender.wocheBreit', false) === true;
  // Tagesansicht: kleine Stunden (Standard) oder groß wie bis Version 9.1.0.
  const tagGross = store.einstellung('kalender.tagGross', false) === true;
  const tag0 = heute();

  const setDatum = (d) => { gemerkterTag = d; setDatumRoh(d); };
  const setAnsicht = (a) => store.setzeEinstellung('kalender.ansicht', a);

  const montag = montagVon(datum);
  const woche = Array.from({ length: 7 }, (_, i) => plusTage(montag, i));

  const blaettere = (richtung) => {
    if (ansicht === 'tag') setDatum(plusTage(datum, richtung));
    else if (ansicht === 'woche') setDatum(plusTage(datum, richtung * 7));
    else if (ansicht === 'monat') setDatum(plusMonate(monatsErster(datum), richtung));
    else setDatum(plusTage(datum, richtung * 14));
  };

  let titel = tagAlsTitel(datum);
  let zeigtHeute = datum === tag0;
  if (ansicht === 'woche') { titel = wocheLesbar(woche[0]); zeigtHeute = woche.includes(tag0); }
  if (ansicht === 'monat') { titel = monatLesbar(datum); zeigtHeute = datum.slice(0, 7) === tag0.slice(0, 7); }
  if (ansicht === 'agenda') titel = datum === tag0 ? 'Ab heute' : `Ab ${tagAlsTitel(datum)}`;

  const oeffneWahl = (e) => {
    try { if (e.currentTarget.showPicker) e.currentTarget.showPicker(); } catch (fehler) { /* iOS öffnet die Wahl selbst */ }
  };

  const oeffneTermin = (v) => setTerminOffen({ id: v.termin.id, start: v.start });
  const neuerTermin = (tag, min) => {
    const vorgaben = { datum: tag, bisDatum: tag };
    if (min !== undefined) {
      vorgaben.von = minZuZeit(min);
      vorgaben.bis = minZuZeit(Math.min(23 * 60 + 59, min + 60));
    }
    setTerminOffen({ neu: vorgaben });
  };

  const plus = async () => {
    const wahl = await waehle({
      titel: 'Was möchtest du anlegen?',
      optionen: [
        { wert: 'termin', name: 'Termin' },
        { wert: 'aufgabe', name: 'Aufgabe', art: 'leise' },
      ],
    });
    if (wahl === 'termin') neuerTermin(datum);
    if (wahl === 'aufgabe') oeffneAufgabe({ vorgaben: { plandatum: datum } });
  };

  const schnellAufgabe = (e) => {
    e.preventDefault();
    const text = entwurf.trim();
    if (!text) return;
    aufgaben.neueAufgabe({ titel: text, plandatum: datum }, null);
    setEntwurf('');
  };

  return html`
    <div class="kalender">
      <div class="kal-kopf">
        <div class="kal-nav">
          <button class="d-pfeil" type="button" aria-label="Zurück blättern" onClick=${() => blaettere(-1)}>
            <${Icon} name="chevron-left" groesse=${19} />
          </button>
          <div class=${`kal-titel tag-wahl ${titel.length > 18 ? 'lang' : ''}`}>
            <h1>${titel}</h1>
            <input class="tag-wahl-feld" type="date" value=${datum} aria-label="Datum wählen"
              onClick=${oeffneWahl} onChange=${(e) => { if (e.target.value) setDatum(e.target.value); }} />
          </div>
          <button class="d-pfeil" type="button" aria-label="Vor blättern" onClick=${() => blaettere(1)}>
            <${Icon} name="chevron-right" groesse=${19} />
          </button>
          ${!zeigtHeute && html`<button class="d-pille" type="button" onClick=${() => setDatum(tag0)}>Heute</button>`}
        </div>
        <div class="wahl" role="group" aria-label="Ansicht">
          ${ANSICHTEN.map((a) => html`
            <button type="button" class=${ansicht === a.wert ? 'aktiv' : ''} aria-pressed=${ansicht === a.wert} onClick=${() => setAnsicht(a.wert)}>${a.name}</button>
          `)}
        </div>
      </div>

      ${ansicht === 'tag' && html`
        <${Raster} key="tag" tage=${[datum]} modus="tag" eng=${!tagGross} onTermin=${oeffneTermin} onLeer=${neuerTermin}
          ecke=${html`
            <button class="kal-zoom" type="button" aria-pressed=${tagGross}
              aria-label=${tagGross ? 'Stunden kleiner zeigen' : 'Stunden größer zeigen'}
              onClick=${() => store.setzeEinstellung('kalender.tagGross', !tagGross)}>
              <${Icon} name=${tagGross ? 'zoom-out' : 'zoom-in'} groesse=${20} />
            </button>
          `}
          eingabe=${html`
            <form class="eingabe-zeile" onSubmit=${schnellAufgabe}>
              <input type="text" maxlength="200" enterkeyhint="done" aria-label="Neue Aufgabe für diesen Tag"
                placeholder="Aufgabe für diesen Tag" value=${entwurf} onInput=${(e) => setEntwurf(e.target.value)} />
              <button type="submit" aria-label="Aufgabe hinzufügen"><${Icon} name="plus" groesse=${19} /></button>
            </form>
          `} />
      `}
      ${ansicht === 'woche' && html`
        <${Raster} key="woche" tage=${woche} modus=${wocheBreit ? 'breit' : 'kompakt'} onTermin=${oeffneTermin} onLeer=${neuerTermin}
          onTag=${(tag) => { setDatum(tag); setAnsicht('tag'); }}
          ecke=${html`
            <button class="kal-zoom" type="button" aria-pressed=${wocheBreit}
              aria-label=${wocheBreit ? 'Alle 7 Tage auf einen Blick zeigen' : 'Tage größer zeigen und seitlich scrollen'}
              onClick=${() => store.setzeEinstellung('kalender.wocheBreit', !wocheBreit)}>
              <${Icon} name=${wocheBreit ? 'zoom-out' : 'zoom-in'} groesse=${19} />
            </button>
          `} />
      `}
      ${ansicht === 'monat' && html`
        <${Monat} datum=${datum} onTag=${setDatum} onTagOeffnen=${(tag) => { setDatum(tag); setAnsicht('tag'); }} onTermin=${oeffneTermin} />
      `}
      ${ansicht === 'agenda' && html`<${Agenda} datum=${datum} onTermin=${oeffneTermin} />`}

      <button class="kal-plus" type="button" aria-label="Termin oder Aufgabe anlegen" onClick=${plus}>
        <${Icon} name="plus" groesse=${26} />
      </button>

      ${terminOffen && html`<${TerminBlatt} key=${terminOffen.id || 'neu'} offen=${terminOffen} onSchliessen=${() => setTerminOffen(null)} />`}
    </div>
  `;
}

// ---------- Was an einem Tag ansteht, als Liste (für Monat und Agenda) ----------

function eintraegeAlsListe(tag, liste, alleAufgaben) {
  const { ganztags, zeitlich } = termine.eintraegeAm(tag, liste);
  const eigene = alleAufgaben.filter((a) => a.plandatum === tag);
  const zeilen = [];
  ganztags.forEach((v) => zeilen.push({ art: 'termin', v, zeit: 'Ganztägig', sortierung: -1, titel: v.termin.titel, farbe: farbeVon(v.termin) }));
  zeitlich.forEach((v) => zeilen.push({ art: 'termin', v, zeit: termine.zeitText(v, tag), sortierung: v.vonMin, titel: v.termin.titel, farbe: farbeVon(v.termin) }));
  eigene.filter((a) => a.startzeit).forEach((a) => zeilen.push({ art: 'aufgabe', a, zeit: a.startzeit, sortierung: zeitZuMin(a.startzeit), titel: a.titel, farbe: AUFGABEN_FARBE }));
  aufgaben.sortiere(eigene.filter((a) => !a.startzeit && !a.erledigtAm))
    .forEach((a) => zeilen.push({ art: 'aufgabe', a, zeit: 'Aufgabe', sortierung: 2000, titel: a.titel, farbe: AUFGABEN_FARBE }));
  return zeilen.sort((x, y) => x.sortierung - y.sortierung);
}

function TagesListe({ zeilen, onTermin }) {
  return html`
    <ul class="gruppe">
      ${zeilen.map((z) => {
        const fertig = z.art === 'aufgabe' && Boolean(z.a.erledigtAm);
        const kategorie = z.art === 'termin' && z.v.termin.kategorieId ? store.hole(z.v.termin.kategorieId) : null;
        return html`
          <li key=${z.art === 'termin' ? `${z.v.termin.id}-${z.v.start}` : z.a.id}
            data-lang=${z.art === 'termin' ? `termin:${z.v.termin.id}:${z.v.start}` : `aufgabe:${z.a.id}`}>
            <button type="button" class=${`agenda-zeile ${fertig ? 'erledigt' : ''}`}
              onClick=${() => (z.art === 'termin' ? onTermin(z.v) : oeffneAufgabe({ id: z.a.id }))}>
              <${Zeitangabe} text=${z.zeit} />
              <i class="agenda-farbe" style=${`background:${z.farbe}`}></i>
              <span class="agenda-text">
                <strong>${z.titel}</strong>
                ${z.art === 'aufgabe' && z.zeit !== 'Aufgabe' && html`<span>Aufgabe</span>`}
                ${kategorie && !kategorie.geloeschtAm && html`<span>${kategorie.name}</span>`}
              </span>
              ${z.art === 'aufgabe' && html`<${Icon} name=${fertig ? 'circle-check' : 'list-checks'} groesse=${17} klasse="agenda-art" />`}
            </button>
          </li>
        `;
      })}
    </ul>
  `;
}

// ---------- Monat: jeder Tag eine Kachel mit seinen Einträgen als kleine Schilder ----------

const SCHILDER = 3; // So viele Zeilen passen in eine Kachel. Bei mehr Einträgen steht in der letzten "+n".

function Monat({ datum, onTag, onTagOeffnen, onTermin }) {
  const erster = monatsErster(datum);
  const start = montagVon(erster);
  const monat = erster.slice(0, 7);
  let tage = Array.from({ length: 42 }, (_, i) => plusTage(start, i));
  // Die sechste Woche nur zeigen, wenn sie noch Tage des Monats enthält.
  if (tage[35].slice(0, 7) !== monat) tage = tage.slice(0, 35);

  const liste = termine.vorkommenIm(tage[0], tage[tage.length - 1]);
  const alleAufgaben = aufgaben.alleAufgaben();
  const tag0 = heute();
  const zeilen = eintraegeAlsListe(datum, liste, alleAufgaben);

  return html`
    <div class="kal-scroll">
      <div class="monat">
        <div class="monat-wochentage" aria-hidden="true">
          ${WOCHENTAGE.map((w) => html`<span>${w.kurz}</span>`)}
        </div>
        <div class="monat-raster">
          ${tage.map((tag) => {
            const eintraege = eintraegeAlsListe(tag, liste, alleAufgaben).filter((z) => !(z.art === 'aufgabe' && z.a.erledigtAm));
            const klassen = ['monat-tag'];
            if (tag.slice(0, 7) !== monat) klassen.push('ausserhalb');
            if (tag === tag0) klassen.push('heute');
            if (tag === datum) klassen.push('gewaehlt');
            return html`
              <button type="button" class=${klassen.join(' ')} key=${tag}
                aria-label=${`${tagAusfuehrlich(tag)}, ${eintraege.length === 1 ? '1 Eintrag' : `${eintraege.length} Einträge`}`}
                aria-pressed=${tag === datum}
                onClick=${() => (tag === datum ? onTagOeffnen(tag) : onTag(tag))}>
                <span class="zahl">${datumAusText(tag).getDate()}</span>
                ${eintraege.slice(0, eintraege.length > SCHILDER ? SCHILDER - 1 : SCHILDER).map((z) => html`
                  <span class=${`monat-schild ${z.art}`}
                    style=${z.art === 'termin' ? `background:${aufhellen(z.farbe, 0.6)};border-left-color:${z.farbe}` : ''}>${z.titel}</span>
                `)}
                ${eintraege.length > SCHILDER && html`<span class="monat-mehr">+${eintraege.length - SCHILDER + 1}</span>`}
              </button>
            `;
          })}
        </div>
      </div>

      <section class="abschnitt kal-abschnitt">
        <div class="abschnitt-kopf">
          <h2>${tagAusfuehrlich(datum)}</h2>
          <button class="knopf-text" type="button" onClick=${() => onTagOeffnen(datum)}>Tag öffnen</button>
        </div>
        ${zeilen.length
          ? html`<${TagesListe} zeilen=${zeilen} onTermin=${onTermin} />`
          : html`<div class="gruppe"><p class="leer-zeile">An diesem Tag steht nichts an.</p></div>`}
      </section>
    </div>
  `;
}

// ---------- Agenda: die kommenden sechs Wochen als Liste ----------

function Agenda({ datum, onTermin }) {
  const tage = Array.from({ length: 42 }, (_, i) => plusTage(datum, i));
  const liste = termine.vorkommenIm(tage[0], tage[41]);
  const alleAufgaben = aufgaben.alleAufgaben();
  const tageMitEintrag = tage
    .map((tag) => ({ tag, zeilen: eintraegeAlsListe(tag, liste, alleAufgaben) }))
    .filter((t) => t.zeilen.length);

  return html`
    <div class="kal-scroll">
      ${tageMitEintrag.length ? tageMitEintrag.map((t) => html`
        <section class="abschnitt kal-abschnitt" key=${t.tag}>
          <div class="abschnitt-kopf">
            <h2>${tagLesbar(t.tag)}${['Heute', 'Morgen', 'Gestern'].includes(tagLesbar(t.tag)) ? `, ${wochentagKurz(t.tag)}.` : ''}</h2>
          </div>
          <${TagesListe} zeilen=${t.zeilen} onTermin=${onTermin} />
        </section>
      `) : html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="calendar-days" groesse=${28} strich=${1.4} /></span>
          <h2>Nichts geplant</h2>
          <p class="text-leise">In den sechs Wochen ab ${tagLesbar(datum)} stehen keine Termine und keine Aufgaben an.</p>
        </section>
      `}
    </div>
  `;
}
