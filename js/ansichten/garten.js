// Garten: Level, Erfahrungspunkte (EP) und das Bild des Gartens.
// Dazu der kleine Garten mit Level-Zeile für den Kopf des Tabs „Heute“.

import { html, useMemo, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { waehle, frage, melde } from '../bausteine/fenster.js';
import { SeitenKopf } from '../bausteine/karten-teile.js';
import { useDaten, geheZu } from '../haken.js';
import * as punkte from '../punkte.js';
import { gartenSvg, VOLL_AB_LEVEL } from '../garten-bild.js';
import { heute, plusTage, tagAusfuehrlich, wochentagKurz } from '../hilfen.js';

const TAGE = 7;     // So viele Tage zeigt die Seite als Balken
const BALKEN = 78;  // Höhe des höchsten Balkens in Pixeln

const zahl = (n) => n.toLocaleString('de-DE');
const mehrzahl = (anzahl, eins, viele) => `${anzahl} ${anzahl === 1 ? eins : viele}`;

// Kleiner Garten im Kopf des Tabs „Heute“, darunter Level und EP bis zum nächsten Level.
// Antippen öffnet den Garten. (Bis 9.2.0 stand hier nur eine Level-Zeile.)
export function GartenKlein() {
  const s = punkte.stand();
  const bild = useMemo(() => gartenSvg(s.level), [s.level]);
  return html`
    <button class="d-garten" type="button" onClick=${() => geheZu('garten')}
      aria-label=${`Garten öffnen. Level ${s.level}, ${s.imLevel} von ${s.noetig} EP bis Level ${s.level + 1}`}>
      <span class="d-garten-bild" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: bild }}></span>
      <span class="d-garten-level">
        <strong>Level ${s.level}</strong>
        <span>${zahl(s.imLevel)} / ${zahl(s.noetig)} EP</span>
      </span>
      <span class="ep-balken"><i style=${`width:${Math.round(s.anteil * 100)}%`}></i></span>
    </button>
  `;
}

// Seite „Garten“ (seit 10.9.0 im Dashboard-Look)
export function Garten({ zurueck }) {
  useDaten();
  const [gewaehlt, setGewaehlt] = useState(null); // null = heute
  const s = punkte.stand();
  const bild = useMemo(() => gartenSvg(s.level), [s.level]);
  const jetzt = heute();
  const woche = Array.from({ length: TAGE }, (_, i) => plusTage(jetzt, i - TAGE + 1)).map((datum) => ({ datum, ...punkte.amTag(datum) }));
  // Liegt der gewählte Tag nicht mehr in der Woche (nach Mitternacht), gilt wieder heute.
  const tag = woche.find((t) => t.datum === gewaehlt) || woche[TAGE - 1];

  const mehr = async () => {
    const wahl = await waehle({ titel: 'Garten', optionen: [{ wert: 'zuruecksetzen', name: 'Garten zurücksetzen', art: 'leise gefahr-text' }] });
    if (wahl !== 'zuruecksetzen') return;
    const ja = await frage({
      titel: 'Garten zurücksetzen?',
      text: 'Dein Garten beginnt wieder bei Level 1 mit 0 EP. Was du bis jetzt abgehakt hast, zählt dann nicht mehr. Aufgaben, Habits und Streaks bleiben, wie sie sind.',
      ja: 'Zurücksetzen',
      gefahr: true,
    });
    if (!ja) return;
    const rueckgaengig = punkte.setzeZurueck();
    setGewaehlt(null);
    melde('Dein Garten beginnt von vorn.', { aktion: 'Rückgängig', beiAktion: rueckgaengig, dauer: 10000 });
  };

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Garten" zurueck=${zurueck} angaben=${[`${zahl(s.punkte)} EP insgesamt`]}>
        ${(s.punkte > 0 || s.level > 1) && html`
          <button class="kopf-zurueck" type="button" aria-label="Mehr: Garten zurücksetzen" onClick=${mehr}><${Icon} name="ellipsis" groesse=${20} /></button>
        `}
      <//>

      <section class="abschnitt g-karte">
        <div class="g-bild" dangerouslySetInnerHTML=${{ __html: bild }}></div>
        <p class="g-level"><strong>Level ${s.level}</strong><span>${zahl(s.imLevel)} / ${zahl(s.noetig)} EP</span></p>
        <span class="ep-balken"><i style=${`width:${Math.round(s.anteil * 100)}%`}></i></span>
        <p>
          ${s.level >= VOLL_AB_LEVEL
            ? `Noch ${zahl(s.fehlen)} EP bis Level ${s.level + 1}. Dein Garten steht in voller Blüte, die Level zählen weiter.`
            : `Noch ${zahl(s.fehlen)} EP bis Level ${s.level + 1}, dann wächst wieder etwas. Ab Level ${VOLL_AB_LEVEL} steht dein Garten in voller Blüte.`}
        </p>
      </section>

      <${Woche} woche=${woche} tag=${tag} onWahl=${setGewaehlt} />
      <${Tag} tag=${tag} />

      <section class="abschnitt">
        <div class="abschnitt-kopf"><h2>So sammelst du EP</h2></div>
        <dl class="h-zahlen">
          <div><dt>Aufgabe erledigt</dt><dd>${punkte.EP.aufgabe}</dd></div>
          <div><dt>Habit am Tag erfüllt</dt><dd>${punkte.EP.habit}</dd></div>
          <div><dt>Tagesroutine abgehakt</dt><dd>${punkte.EP.tagesroutine}</dd></div>
          ${punkte.MEILENSTEINE.map((m) => html`<div><dt>Streak eines Habits erreicht ${m.ab}</dt><dd>${m.ep}</dd></div>`)}
        </dl>
        <p class="karten-hinweis">
          Die Aufstiege werden immer langsamer: Der erste braucht ${punkte.aufstieg(1)} EP, dann ${punkte.aufstieg(2)}, ${punkte.aufstieg(3)}, ${punkte.aufstieg(4)} und so weiter.
          Nimmst du ein Häkchen zurück, werden die EP wieder abgezogen. Dein Level sinkt dabei nicht.
        </p>
      </section>
    </div>
  `;
}

// Die letzten sieben Tage als Balken. Antippen zeigt darunter, wofür es an diesem Tag EP gab.
function Woche({ woche, tag, onWahl }) {
  const hoechst = Math.max(1, ...woche.map((t) => t.gesamt));
  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf"><h2>Letzte sieben Tage</h2><span>${zahl(woche.reduce((summe, t) => summe + t.gesamt, 0))} EP</span></div>
      <div class="g-woche" role="group" aria-label="EP je Tag">
        ${woche.map((t) => html`
          <button type="button" key=${t.datum} class=${t === tag ? 'aktiv' : ''} aria-pressed=${t === tag}
            aria-label=${`${tagAusfuehrlich(t.datum)}: ${t.gesamt} EP`} onClick=${() => onWahl(t.datum)}>
            <b>${t.gesamt > 0 ? zahl(t.gesamt) : ''}</b>
            <i style=${`height:${Math.max(4, Math.round((t.gesamt / hoechst) * BALKEN))}px`}></i>
            <span>${wochentagKurz(t.datum)}</span>
          </button>
        `)}
      </div>
    </section>
  `;
}

// Wofür es an einem Tag EP gab
function Tag({ tag }) {
  const zeilen = [
    tag.aufgaben.anzahl && [`${mehrzahl(tag.aufgaben.anzahl, 'Aufgabe', 'Aufgaben')} erledigt`, tag.aufgaben.punkte],
    tag.habits.anzahl && [`${mehrzahl(tag.habits.anzahl, 'Habit', 'Habits')} erfüllt`, tag.habits.punkte],
    tag.tagesroutinen.anzahl && [`${mehrzahl(tag.tagesroutinen.anzahl, 'Tagesroutine', 'Tagesroutinen')} abgehakt`, tag.tagesroutinen.punkte],
    ...tag.streaks.map((st) => [`Streak ${`${st.schwelle} ${st.einheit}`.trim()}: ${st.name}`, st.punkte]),
  ].filter(Boolean);
  const istHeute = tag.datum === heute();
  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf">
        <h2>${istHeute ? 'Heute' : tagAusfuehrlich(tag.datum)}</h2>
        ${tag.gesamt > 0 && html`<span>+${zahl(tag.gesamt)} EP</span>`}
      </div>
      ${zeilen.length ? html`
        <dl class="h-zahlen g-tag">${zeilen.map(([text, ep]) => html`<div><dt>${text}</dt><dd>+${ep}</dd></div>`)}</dl>
      ` : html`<p class="leer-zeile">${istHeute ? 'Heute hast du noch keine EP gesammelt.' : 'An diesem Tag gab es keine EP.'}</p>`}
    </section>
  `;
}
