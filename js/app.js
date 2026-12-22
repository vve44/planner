// Einstieg der App: lädt die Daten, baut Kopfleiste, Inhalt und untere Leiste auf.

import { html, render, useState, useEffect, useRef } from '../bibliothek/preact-htm.js';
import * as store from './store.js';
import * as aufgaben from './aufgaben.js';
import { useDaten, useRoute, geheZu } from './haken.js';
import { Icon } from './bausteine/icon.js';
import { Dienste, melde } from './bausteine/fenster.js';
import { richteEin as richteLangDruckEin } from './bausteine/lang-druck.js';
import { BackupDialoge } from './bausteine/backup-dialoge.js';
import { AufgabenFenster } from './bausteine/aufgabe-blatt.js';
import { starteOfflineBetrieb, abonniereUpdate, updateBereit, uebernimmUpdate } from './aktualisierung.js';
import { Heute } from './ansichten/heute.js';
import { Kalender } from './ansichten/kalender.js';
import { Aufgaben, Liste, Merkliste } from './ansichten/aufgaben.js';
import { Uebersicht } from './ansichten/uebersicht.js';
import { Tagesroutinen } from './ansichten/tagesroutinen.js';
import { Routinen } from './ansichten/routinen.js';
import { Pools, Pool } from './ansichten/pools.js';
import { Habits, Habit } from './ansichten/habits.js';
import { Notizen, Notiz } from './ansichten/notizen.js';
import { Ziele, Ziel } from './ansichten/ziele.js';
import { Zyklus } from './ansichten/zyklus.js';
import { Garten } from './ansichten/garten.js';
import * as punkte from './punkte.js';
import { VOLL_AB_LEVEL } from './garten-bild.js';
import * as notizen from './notizen.js';
import * as kanban from './kanban.js';
import * as habits from './habits.js';
import { Kategorien } from './ansichten/kategorien.js';
import { Papierkorb } from './ansichten/papierkorb.js';
import { Einstellungen, gewaehlteSchrift } from './ansichten/einstellungen.js';
import { richteBildschirmEin } from './bildschirm.js';

// Alle Seiten der App.
//   tab      – welcher Punkt der unteren Leiste leuchtet
//   zurueck  – wohin der Zurück-Pfeil führt. 'herkunft' heißt: zu dem Hauptbereich,
//              von dem aus die Seite geöffnet wurde (manche Seiten sind von mehreren aus erreichbar).
const SEITEN = {
  heute: { titel: 'Heute', ansicht: Heute, tab: 'heute' },
  kalender: { titel: 'Kalender', ansicht: Kalender, tab: 'kalender' },
  aufgaben: { titel: 'Aufgaben', ansicht: Aufgaben, tab: 'aufgaben' },
  uebersicht: { titel: 'Übersicht', ansicht: Uebersicht, tab: 'uebersicht' },
  liste: { titel: 'Liste', ansicht: Liste, tab: 'aufgaben', zurueck: 'aufgaben' },
  merkliste: { titel: 'Merkliste', ansicht: Merkliste, tab: 'uebersicht', zurueck: 'herkunft' },
  tagesroutinen: { titel: 'Tagesroutinen', ansicht: Tagesroutinen, tab: 'uebersicht', zurueck: 'herkunft' },
  routinen: { titel: 'Routinen', ansicht: Routinen, tab: 'uebersicht', zurueck: 'uebersicht' },
  pools: { titel: 'Aufgabenpools', ansicht: Pools, tab: 'uebersicht', zurueck: 'herkunft' },
  pool: { titel: 'Pool', ansicht: Pool, tab: 'uebersicht', zurueck: 'pools' },
  habits: { titel: 'Habits', ansicht: Habits, tab: 'uebersicht', zurueck: 'herkunft' },
  habit: { titel: 'Habit', ansicht: Habit, tab: 'uebersicht', zurueck: 'habits' },
  notizen: { titel: 'Notizen', ansicht: Notizen, tab: 'uebersicht', zurueck: 'herkunft' },
  notiz: { titel: 'Notiz', ansicht: Notiz, tab: 'uebersicht', zurueck: 'notizen' },
  ziele: { titel: 'Ziele', ansicht: Ziele, tab: 'uebersicht', zurueck: 'herkunft' },
  ziel: { titel: 'Ziel', ansicht: Ziel, tab: 'uebersicht', zurueck: 'ziele' },
  zyklus: { titel: 'Zyklus', ansicht: Zyklus, tab: 'uebersicht', zurueck: 'herkunft' },
  garten: { titel: 'Garten', ansicht: Garten, tab: 'uebersicht', zurueck: 'herkunft' },
  kategorien: { titel: 'Kategorien', ansicht: Kategorien, tab: 'uebersicht', zurueck: 'uebersicht' },
  papierkorb: { titel: 'Papierkorb', ansicht: Papierkorb, tab: 'uebersicht', zurueck: 'uebersicht' },
  einstellungen: { titel: 'Einstellungen', ansicht: Einstellungen, tab: 'uebersicht', zurueck: 'uebersicht' },
};

// Die Tabs der Menüleiste oben (seit 10.1.0 nur Text, wie in der Vorlage).
const TABS = [
  { route: 'heute', name: 'Heute' },
  { route: 'kalender', name: 'Kalender' },
  { route: 'aufgaben', name: 'Aufgaben' },
  { route: 'uebersicht', name: 'Übersicht' },
];

// Der Hauptbereich, der zuletzt offen war.
let letzterHauptbereich = 'heute';

function App() {
  useDaten();
  const route = useRoute();
  const seite = SEITEN[route.name] || SEITEN.heute;
  const inhalt = useRef(null);
  const [, setUpdateZaehler] = useState(0);

  // Gewählte Schrift auf die ganze App anwenden.
  const schrift = gewaehlteSchrift();
  useEffect(() => {
    document.documentElement.dataset.schrift = schrift;
  }, [schrift]);

  if (TABS.some((t) => t.route === route.name)) letzterHauptbereich = route.name;

  let tab = seite.tab;
  let zurueck = seite.zurueck;
  if (zurueck === 'herkunft') {
    zurueck = letzterHauptbereich === 'kalender' ? 'uebersicht' : letzterHauptbereich;
    tab = zurueck;
  } else if (route.name === 'pool' || route.name === 'habit' || route.name === 'notiz' || route.name === 'ziel') {
    // Ein einzelner Pool (ein einzelnes Habit) leuchtet unter dem Bereich, aus dem die Liste geöffnet wurde.
    tab = letzterHauptbereich === 'kalender' ? 'uebersicht' : letzterHauptbereich;
  }

  let titel = seite.titel;
  if (route.name === 'liste' || route.name === 'pool') {
    const eintrag = route.teil ? store.hole(route.teil) : null;
    if (eintrag && eintrag.name) titel = eintrag.name;
  }
  // Kalender und Board füllen die Seite selbst und scrollen in sich.
  let fest = route.name === 'kalender';
  if (route.name === 'liste') {
    const projekt = route.teil ? store.hole(route.teil) : null;
    fest = Boolean(projekt && projekt.typ === 'projekt' && !projekt.geloeschtAm && kanban.ansichtVon(projekt) === 'board');
  }
  if (route.name === 'ziel') {
    const ziel = route.teil ? store.hole(route.teil) : null;
    if (ziel && ziel.typ === 'ziel' && !ziel.geloeschtAm) titel = ziel.titel;
  }
  if (route.name === 'notiz') {
    const notiz = route.teil ? store.hole(route.teil) : null;
    // Aus einer Unternotiz führt der Pfeil zurück zu ihrer Notiz.
    const eltern = notiz && notiz.typ === 'notiz' && !notiz.geloeschtAm ? notizen.elternVon(notiz) : null;
    if (eltern) zurueck = `notiz/${eltern.id}`;
  }

  // Der Tab „Heute“ hat seit 10.0.0 den Dashboard-Look: hellgrau mit weißen Karten.
  const dashboard = route.name === 'heute';
  // Diese Seiten haben keine Titelzeile. Was dort stünde, steht in der Seite: Begrüßung, Zeitraum, Name der Liste, Suchfeld.
  // Listen, Notizen und Habits bekommen dafür den Weg zurück mit (zurueck).
  const ohneTitel = dashboard || ['kalender', 'aufgaben', 'liste', 'merkliste', 'uebersicht', 'notizen', 'notiz', 'habits', 'habit', 'ziele', 'ziel', 'zyklus'].includes(route.name);

  // Beim Seitenwechsel nach oben springen.
  useEffect(() => {
    if (inhalt.current) inhalt.current.scrollTop = 0;
  }, [route.name, route.teil]);

  useEffect(() => abonniereUpdate(() => setUpdateZaehler((n) => n + 1)), []);

  const Ansicht = seite.ansicht;

  return html`
    <div class="status-band" aria-hidden="true"></div>
    <header class=${`kopf ${ohneTitel ? 'ohne-titel' : ''}`}>
      <nav class="menue" aria-label="Bereiche">
        ${TABS.map((t) => html`
          <button type="button" key=${t.route} class=${`menue-pille ${tab === t.route ? 'aktiv' : ''}`}
            aria-current=${tab === t.route ? 'page' : null} onClick=${() => geheZu(t.route)}>
            ${t.name}
          </button>
        `)}
      </nav>
      ${!ohneTitel && html`
        <div class="kopf-zeile">
          ${zurueck && html`
            <button class="kopf-zurueck" type="button" aria-label="Zurück" onClick=${() => geheZu(zurueck)}>
              <${Icon} name="chevron-left" groesse=${21} />
            </button>
          `}
          <div class="kopf-text">
            <h1>${titel}</h1>
          </div>
        </div>
      `}
    </header>

    <main class=${`inhalt ${fest ? 'fest' : ''} ${dashboard ? 'dashboard' : ''}`} ref=${inhalt}>
      ${updateBereit() && html`
        <div class="update-band">
          <span>Eine neue Version liegt bereit.</span>
          <button type="button" onClick=${uebernimmUpdate}>Jetzt aktualisieren</button>
        </div>
      `}
      <${Ansicht} teil=${route.teil} zurueck=${zurueck} />
    </main>

    <${AufgabenFenster} />
    <${BackupDialoge} />
    <${Dienste} />
  `;
}

async function starte() {
  const wurzel = document.getElementById('app');
  try {
    await store.initialisiere();
  } catch (fehler) {
    console.error(fehler);
    wurzel.innerHTML = `
      <div class="start-hinweis">
        <strong>Der Planner konnte seine Daten nicht öffnen.</strong><br>
        Schließe die App und öffne sie erneut. Im privaten Modus des Browsers kann der Planner keine Daten speichern.
      </div>`;
    return;
  }

  store.beiSpeicherfehler((fehler) => {
    console.error(fehler);
    melde('Die letzte Änderung konnte nicht gespeichert werden.', { dauer: 8000 });
  });

  aufgaben.sicherstelleMerkliste();
  habits.raeumeAuf();
  notizen.raeumeAuf();
  // EP und Level: einmal abgleichen (zählt auch rückwirkend), danach bei jeder Änderung.
  punkte.beiAufstieg((level) => {
    melde(`Level ${level} erreicht. ${level <= VOLL_AB_LEVEL ? 'In deinem Garten ist etwas gewachsen.' : ''}`.trim(), {
      aktion: 'Ansehen',
      beiAktion: () => geheZu('garten'),
      dauer: 7000,
    });
  });
  punkte.starte();
  // Langes Drücken auf Einträge öffnet ihr Menü (Bearbeiten, Löschen).
  richteLangDruckEin();
  document.documentElement.dataset.schrift = gewaehlteSchrift();
  richteBildschirmEin();

  wurzel.innerHTML = '';
  render(html`<${App} />`, wurzel);

  // Den Browser bitten, die Daten dauerhaft aufzubewahren.
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  starteOfflineBetrieb();

  // Wechselt der Tag, während die App offen ist, die Ansichten neu zeichnen.
  let tag = new Date().toDateString();
  const pruefeTag = () => {
    const jetzt = new Date().toDateString();
    if (jetzt !== tag) {
      tag = jetzt;
      store.zeichneNeu();
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pruefeTag(); });
  setInterval(pruefeTag, 60000);
}

starte();
