// Übersicht (seit 10.5.0 im Dashboard-Look): oben die Suche, darunter sechs Kacheln mit Inhalt
// und zwei Karten mit den übrigen Bereichen. Während der Suche stehen die Treffer an Stelle der Kacheln.

import { html, useState, useRef } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { useDaten, geheZu } from '../haken.js';
import * as store from '../store.js';
import * as aufgaben from '../aufgaben.js';
import * as habits from '../habits.js';
import * as notizen from '../notizen.js';
import * as ziele from '../ziele.js';
import * as zyklus from '../zyklus.js';
import * as pools from '../pools.js';
import * as tagesroutinen from '../tagesroutinen.js';
import { backupStatus } from '../backup.js';
import { prozent } from '../tagesfortschritt.js';
import { heute, vorTagen } from '../hilfen.js';
import { TYP_EINZAHL } from '../typen.js';
import { GartenKlein } from './garten.js';
import { PhasenStreifen } from './zyklus.js';
import { SuchErgebnis } from './suche.js';

const VORSCHAU = 2;          // so viele Zeilen Inhalt zeigt eine Kachel
const KATEGORIE_PUNKTE = 6;  // so viele Farbpunkte stehen höchstens bei „Kategorien“

// Farbe des Symbols je Bereich. Was hier fehlt, bleibt grau.
const FARBEN = {
  habits: '#82a886',
  notizen: '#d3b061',
  ziele: '#7fa3c7',
  zyklus: '#d9998f',
  merkliste: '#a796c6',
  tagesroutinen: '#d9a066',
  pools: '#7ba6a5',
};

// Öffnet man einen Treffer auf einer anderen Seite, steht die Suche beim nächsten Öffnen
// der Übersicht noch einmal da. Sonst beginnt sie leer.
let gemerkteSuche = '';

function holeGemerkteSuche() {
  const text = gemerkteSuche;
  gemerkteSuche = '';
  return text;
}

function mehrzahl(anzahl, eins, viele) {
  return anzahl === 1 ? `1 ${eins}` : `${anzahl} ${viele}`;
}

const farbStil = (route) => (FARBEN[route] ? `--k:${FARBEN[route]}` : null);

export function Uebersicht() {
  useDaten();
  const [text, setText] = useState(holeGemerkteSuche);
  return html`
    <div class="seite karten">
      <h1 class="versteckt">Übersicht</h1>
      <${Suchfeld} text=${text} onText=${setText} />
      ${text
        ? html`<${SuchErgebnis} text=${text} onVerlassen=${() => { gemerkteSuche = text; }} />`
        : html`<${Kacheln} /><${Planen} /><${Verwalten} />`}
    </div>
  `;
}

function Suchfeld({ text, onText }) {
  const feld = useRef(null);
  return html`
    <form class="u-suche" role="search" onSubmit=${(e) => { e.preventDefault(); feld.current.blur(); }}>
      <${Icon} name="search" groesse=${19} />
      <input ref=${feld} type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off"
        aria-label="Suchbegriff" placeholder="Suchen" value=${text}
        onInput=${(e) => onText(e.target.value)}
        onKeyDown=${(e) => { if (e.key === 'Escape') onText(''); }} />
      ${text && html`
        <button type="button" aria-label="Suche beenden" onClick=${() => { onText(''); feld.current.blur(); }}>
          <${Icon} name="x" groesse=${17} />
        </button>
      `}
    </form>
  `;
}

// ---------- Kacheln ----------

function Kacheln() {
  return html`
    <ul class="l-kacheln">
      <li class="u-garten"><${GartenKlein} /></li>
      <${HabitsKachel} />
      <${NotizenKachel} />
      <${ZieleKachel} />
      <${ZyklusKachel} />
      <${MerklisteKachel} />
    </ul>
  `;
}

//   zahl       – groß rechts oben, zum Beispiel 5 oder „2/4“ (leer: keine)
//   zahlLang   – dieselbe Angabe zum Vorlesen, zum Beispiel „2 von 4“
//   unterzeile – leise unter dem Namen
//   children   – der Inhalt unter der Linie, höchstens zwei Zeilen
function Kachel({ route, icon, name, zahl = null, zahlLang = null, unterzeile, children }) {
  return html`
    <li>
      <button class="l-kachel" type="button" style=${farbStil(route)} onClick=${() => geheZu(route)}>
        <span class="l-kachel-kopf">
          <span class="l-icon"><${Icon} name=${icon} groesse=${19} /></span>
          ${zahl && html`<b aria-label=${zahlLang}>${zahl}</b>`}
        </span>
        <strong>${name}</strong>
        <span class="l-kachel-kategorie">${unterzeile}</span>
        <span class="l-kachel-vorschau">${children}</span>
      </button>
    </li>
  `;
}

// Name links, Wert rechts
function Paar({ name, wert }) {
  return html`<span class="u-paar"><span>${name}</span><em>${wert}</em></span>`;
}

function HabitsKachel() {
  const tag = heute();
  const alle = habits.alle();
  // Gezählt wird wie im Tab „Heute“: Was heute frei ist oder ruht, zählt nicht mit.
  const lagen = alle.filter((h) => habits.ersterTag(h) <= tag).map((h) => habits.lageAm(h, tag));
  const erledigt = lagen.filter((lage) => lage === 'erledigt').length;
  const gesamt = erledigt + lagen.filter((lage) => lage === 'offen').length;

  // Streaks zählen je nach Habit Tage, Wochen, Monate oder Male. Verglichen wird ihre Dauer in Tagen.
  const tageJeSchritt = ({ frequenz: f }) => ({ proWoche: 7, proMonat: 30, intervall: f.n }[f.art] || 1);
  const streaks = alle
    .map((habit) => ({ habit, streak: habits.streak(habit, tag) }))
    .filter(({ streak }) => streak.aktuell > 0)
    .sort((a, b) => b.streak.aktuell * tageJeSchritt(b.habit) - a.streak.aktuell * tageJeSchritt(a.habit))
    .slice(0, VORSCHAU);

  let unterzeile = 'heute erledigt';
  if (!alle.length) unterzeile = 'Noch keine angelegt';
  else if (!gesamt) unterzeile = habits.urlaubAm(tag) ? 'Urlaub' : 'heute frei';

  return html`
    <${Kachel} route="habits" icon="flame" name="Habits" unterzeile=${unterzeile}
      zahl=${gesamt ? `${erledigt}/${gesamt}` : null} zahlLang=${`${erledigt} von ${gesamt}`}>
      ${streaks.map(({ habit, streak }) => html`<${Paar} key=${habit.id} name=${habit.name} wert=${streak.text} />`)}
      ${!streaks.length && html`<span>${alle.length ? 'Noch keine Streak' : 'Mit Streak und Verlauf'}</span>`}
    <//>
  `;
}

function NotizenKachel() {
  const alle = notizen.nachAenderung(notizen.alle());
  // Von gesperrten Notizen steht auch in der Liste nur der Titel.
  return html`
    <${Kachel} route="notizen" icon="notebook-pen" name="Notizen" zahl=${alle.length || null}
      unterzeile=${alle.length ? 'zuletzt bearbeitet' : 'Noch keine angelegt'}>
      ${alle.slice(0, VORSCHAU).map((n) => html`<span key=${n.id}>${n.titel}</span>`)}
      ${!alle.length && html`<span>Text, Tabellen, Tracker</span>`}
    <//>
  `;
}

function ZieleKachel() {
  const alle = ziele.alle();
  const offene = alle.filter((z) => !z.erreichtAm);
  let unterzeile = offene.length === 1 ? 'offenes Ziel' : 'offene Ziele';
  if (!offene.length) unterzeile = alle.length ? 'alle erreicht' : 'Noch keine angelegt';
  return html`
    <${Kachel} route="ziele" icon="target" name="Ziele" zahl=${offene.length || null} unterzeile=${unterzeile}>
      ${offene.slice(0, VORSCHAU).map((ziel) => {
        const f = ziele.fortschritt(ziel);
        return html`
          <span class="u-ziel" key=${ziel.id}>
            <${Paar} name=${ziel.titel} wert=${f.gesamt ? `${prozent(f.erledigt, f.gesamt)} %` : '–'} />
            <span class="u-balken"><i style=${`width:${Math.round(f.anteil * 100)}%`}></i></span>
          </span>
        `;
      })}
      ${!offene.length && html`<span>${alle.length ? mehrzahl(alle.length, 'Ziel', 'Ziele') : 'Mit Fortschritt'}</span>`}
    <//>
  `;
}

// Tag und Phase stehen hier nur, wenn sie auch im Tab „Heute“ stehen dürfen
// (Schalter „Phase im Tab „Heute“ zeigen“ auf der Seite „Zyklus“).
function ZyklusKachel() {
  const st = zyklus.imTagesbereich() ? zyklus.stand() : null;
  let unterzeile = 'Perioden und Phasen';
  let inhalt = html`<span>Öffnen</span>`;
  if (zyklus.imTagesbereich()) {
    if (!st || st.veraltet) {
      unterzeile = st ? 'Länger kein Eintrag' : 'Noch nichts eingetragen';
      inhalt = html`<span>Beginn eintragen</span>`;
    } else {
      unterzeile = `Tag ${st.zyklustag}`;
      inhalt = st.phase
        ? html`<span>${zyklus.phaseName(st.phase)}</span><${PhasenStreifen} st=${st} />`
        : html`<span>Zykluslänge fehlt noch</span>`;
    }
  }
  return html`<${Kachel} route="zyklus" icon="droplet" name="Zyklus" unterzeile=${unterzeile}>${inhalt}<//>`;
}

function MerklisteKachel() {
  const merkliste = aufgaben.merkliste();
  const offene = merkliste
    ? aufgaben.sortiere(aufgaben.alleAufgaben().filter((a) => a.projektId === merkliste.id && !a.erledigtAm))
    : [];
  return html`
    <${Kachel} route="merkliste" icon="bookmark" name="Merkliste" zahl=${offene.length || null} unterzeile="Dinge ohne Termin">
      ${offene.slice(0, VORSCHAU).map((a) => html`<span key=${a.id}>${a.titel}</span>`)}
      ${!offene.length && html`<span>Noch leer</span>`}
    <//>
  `;
}

// ---------- Die übrigen Bereiche als Zeilen ----------

function Zeile({ route, icon, name, info = null, wichtig = false, children }) {
  return html`
    <li class="zeile">
      <button class="zeile-haupt" type="button" style=${farbStil(route)} onClick=${() => geheZu(route)}>
        <span class="l-icon klein"><${Icon} name=${icon} groesse=${17} /></span>
        <span class="zeile-text"><strong>${name}</strong></span>
        ${children}
        ${info && html`<span class=${`zeile-zahl ${wichtig ? 'wichtig' : ''}`}>${info}</span>`}
        <${Icon} name="chevron-right" groesse=${17} klasse="zeile-pfeil" />
      </button>
    </li>
  `;
}

function Planen() {
  const tag = heute();
  const routinen = tagesroutinen.alleAm(tag);
  const geschafft = tagesroutinen.erledigteAm(tag);
  const erledigt = routinen.filter((r) => geschafft.has(r.id)).length;
  const vorlagen = store.liste('routine').length;
  const poolZahl = pools.pools().length;
  const stehenAn = pools.vorschlaege(tag).length;
  let poolInfo = poolZahl ? mehrzahl(poolZahl, 'Pool', 'Pools') : 'Noch keine';
  if (stehenAn) poolInfo = stehenAn === 1 ? '1 steht an' : `${stehenAn} stehen an`;
  return html`
    <section class="abschnitt u-bereiche">
      <div class="abschnitt-kopf"><h2>Planen</h2></div>
      <ul class="gruppe">
        <${Zeile} route="tagesroutinen" icon="sun" name="Tagesroutinen" info=${routinen.length ? `${erledigt}/${routinen.length} heute` : 'Noch keine'} />
        <${Zeile} route="routinen" icon="clipboard-list" name="Routinen" info=${vorlagen ? mehrzahl(vorlagen, 'Vorlage', 'Vorlagen') : 'Noch keine'} />
        <${Zeile} route="pools" icon="repeat" name="Aufgabenpools" info=${poolInfo} />
      </ul>
    </section>
  `;
}

function Verwalten() {
  const kategorien = store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);
  const geloescht = store.papierkorb().filter((d) => TYP_EINZAHL[d.typ]).length;
  const backup = backupStatus();
  let backupInfo = backup.letztesAm ? `Backup ${vorTagen(backup.tage)}` : 'Backup fehlt';
  if (!backup.eingerichtet) backupInfo = 'Backup einrichten';
  else if (backup.faellig) backupInfo = 'Backup fällig';
  return html`
    <section class="abschnitt u-bereiche">
      <div class="abschnitt-kopf"><h2>Verwalten</h2></div>
      <ul class="gruppe">
        <${Zeile} route="kategorien" icon="tags" name="Kategorien" info=${kategorien.length ? null : 'Noch keine'}>
          ${kategorien.length > 0 && html`
            <span class="u-punkte" role="img" aria-label=${mehrzahl(kategorien.length, 'Kategorie', 'Kategorien')}>
              ${kategorien.slice(0, KATEGORIE_PUNKTE).map((k) => html`<i key=${k.id} style=${`background:${k.farbe}`}></i>`)}
            </span>
          `}
        <//>
        <${Zeile} route="papierkorb" icon="trash-2" name="Papierkorb" info=${geloescht ? mehrzahl(geloescht, 'Eintrag', 'Einträge') : 'Leer'} />
        <${Zeile} route="einstellungen" icon="settings" name="Einstellungen" info=${backupInfo} wichtig=${!backup.eingerichtet || backup.faellig} />
      </ul>
    </section>
  `;
}
