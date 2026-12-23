// Fenster und Hinweise: Blatt von unten, Rückfrage, kurze Meldung.

import { html, useState, useEffect, Fragment } from '../../bibliothek/preact-htm.js';
import { Icon } from './icon.js';

// ---------- Blatt: schiebt sich von unten ins Bild ----------
// "fuss" bleibt unten stehen (zum Beispiel der Speichern-Knopf), der Inhalt darüber scrollt.

export function Blatt({ titel, onSchliessen, fuss, children }) {
  useEffect(() => {
    const beiTaste = (e) => { if (e.key === 'Escape') onSchliessen(); };
    document.addEventListener('keydown', beiTaste);
    return () => document.removeEventListener('keydown', beiTaste);
  }, [onSchliessen]);

  return html`
    <div class="blatt-hintergrund" onClick=${(e) => { if (e.target === e.currentTarget) onSchliessen(); }}>
      <section class="blatt" role="dialog" aria-modal="true" aria-label=${titel}>
        <div class="blatt-griff" aria-hidden="true"></div>
        <header class="blatt-kopf">
          <h2>${titel}</h2>
          <button class="knopf-rund" type="button" aria-label="Schließen" onClick=${onSchliessen}>
            <${Icon} name="x" />
          </button>
        </header>
        <div class="blatt-inhalt">${children}</div>
        ${fuss && html`<footer class="blatt-fuss">${fuss}</footer>`}
      </section>
    </div>
  `;
}

// ---------- Rückfrage und Meldung (von überall aufrufbar) ----------

let setzeFrage = null;
let setzeMeldung = null;
let setzeBlatt = null;

// Öffnet ein Blatt von überall aus, zum Beispiel aus dem Menü beim langen Drücken.
//   zeichne(onSchliessen) liefert das Blatt.
export function oeffneBlatt(zeichne) {
  if (setzeBlatt) setzeBlatt({ zeichne, schluessel: Date.now() });
}

// Lässt zwischen mehreren Möglichkeiten wählen. Antwort: der "wert" der gewählten
// Möglichkeit oder null bei "Abbrechen".
//   optionen: [{ wert, name, art }]   art: 'gefahr' oder 'leise' (optional)
export function waehle({ titel, text, optionen, abbrechen = 'Abbrechen' }) {
  return new Promise((antwort) => {
    if (!setzeFrage) { antwort(null); return; }
    setzeFrage({ titel, text, optionen, abbrechen, antwort });
  });
}

// Stellt eine Ja/Nein-Frage. Antwort: true oder false.
export async function frage({ titel, text, ja = 'Ja', nein = 'Abbrechen', gefahr = false }) {
  const wahl = await waehle({ titel, text, optionen: [{ wert: true, name: ja, art: gefahr ? 'gefahr' : '' }], abbrechen: nein });
  return wahl === true;
}

// ---------- Kurze Meldungen am unteren Rand ----------
// Es ist immer nur eine zu sehen. Eine neue ersetzt die alte, außer sie soll warten.

const PAUSE = 400;    // Zwischen zwei Meldungen, damit ein Doppeltipp auf „Rückgängig“ nicht die nächste trifft
const GELESEN = 3000; // Wird eine Meldung mit „danach“ früher verdrängt, kommt sie noch einmal
let meldungUhr = null;
let steht = null;  // die Meldung, die gerade zu sehen ist
let wartet = null; // eine, die danach kommt

// Zeigt eine Meldung, optional mit einer Aktion (z. B. "Rückgängig").
//   danach – kommt erst, wenn keine andere Meldung mehr steht und kein Fenster offen ist (neues Level).
//            Sonst würde sie ein „Rückgängig“ verdrängen oder ungesehen hinter einem Fenster ablaufen.
export function melde(text, { aktion = null, beiAktion = null, dauer = 5000, danach = false } = {}) {
  const meldung = { text, aktion, beiAktion, dauer, danach };
  if (danach) {
    wartet = meldung;
    zeigeWartende();
  } else zeige(meldung);
}

function zeige(meldung) {
  if (!setzeMeldung) return;
  clearTimeout(meldungUhr);
  if (steht && steht.danach && !wartet && Date.now() - steht.seit < GELESEN) wartet = steht;
  steht = { ...meldung, seit: Date.now() };
  setzeMeldung(steht);
  meldungUhr = setTimeout(beende, meldung.dauer);
}

function beende() {
  clearTimeout(meldungUhr);
  steht = null;
  if (setzeMeldung) setzeMeldung(null);
  setTimeout(zeigeWartende, PAUSE);
}

function zeigeWartende() {
  if (!wartet || steht) return;
  if (document.querySelector('.blatt-hintergrund, .frage-hintergrund')) {
    setTimeout(zeigeWartende, PAUSE);
    return;
  }
  const meldung = wartet;
  wartet = null;
  zeige(meldung);
}

// Wird einmal ganz oben in der App eingehängt.
export function Dienste() {
  const [offeneFrage, setOffeneFrage] = useState(null);
  const [meldung, setMeldung] = useState(null);
  const [blatt, setBlatt] = useState(null);

  useEffect(() => {
    setzeFrage = setOffeneFrage;
    setzeMeldung = setMeldung;
    setzeBlatt = setBlatt;
    return () => { setzeFrage = null; setzeMeldung = null; setzeBlatt = null; };
  }, []);

  const antworte = (wert) => {
    offeneFrage.antwort(wert);
    setOffeneFrage(null);
  };

  return html`
    ${blatt && html`<${Fragment} key=${blatt.schluessel}>${blatt.zeichne(() => setBlatt(null))}</${Fragment}>`}
    ${offeneFrage && html`
      <div class="frage-hintergrund">
        <section class="frage" role="alertdialog" aria-modal="true" aria-label=${offeneFrage.titel}>
          <h2>${offeneFrage.titel}</h2>
          ${offeneFrage.text && html`<p>${offeneFrage.text}</p>`}
          <div class="frage-knoepfe">
            ${offeneFrage.optionen.map((o) => html`
              <button class=${`knopf breit ${o.art || ''}`} type="button" onClick=${() => antworte(o.wert)}>${o.name}</button>
            `)}
            <button class="knopf breit leise" type="button" onClick=${() => antworte(null)}>${offeneFrage.abbrechen}</button>
          </div>
        </section>
      </div>
    `}
    ${meldung && html`
      <div class="meldung" role="status">
        <span>${meldung.text}</span>
        ${meldung.aktion && html`
          <button type="button" onClick=${() => { beende(); if (meldung.beiAktion) meldung.beiAktion(); }}>
            ${meldung.aktion}
          </button>
        `}
      </div>
    `}
  `;
}
