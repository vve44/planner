// Aufgaben: die Übersicht nach Tagen ("Geplant"), alle Projekte und Listen ("Listen")
// und die Ansicht einer einzelnen Liste samt Merkliste. Listen lassen sich auch als Board zeigen.
// Seit 10.4.0 im Dashboard-Look: Karten mit Titel, Anzahl und kleinem Plus, Listen als Kacheln.

import { html, useState, useRef } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { IconWahl } from '../bausteine/icon-wahl.js';
import { SeitenKopf, Tupfer } from '../bausteine/karten-teile.js';
import { Blatt, oeffneBlatt } from '../bausteine/fenster.js';
import { loescheProjekt } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { AufgabeZeile, AufgabenGruppe } from '../bausteine/aufgabe-zeile.js';
import { oeffneAufgabe } from '../bausteine/aufgabe-blatt.js';
import { useDaten, geheZu } from '../haken.js';
import * as store from '../store.js';
import * as aufgaben from '../aufgaben.js';
import { heute, plusTage } from '../hilfen.js';
import * as kanban from '../kanban.js';
import { Board } from './kanban.js';

const OHNE_DATUM_ZUERST = 5;  // so viele Aufgaben zeigt die Karte „Ohne Datum“ zunächst
const KACHEL_VORSCHAU = 2;    // so viele Aufgaben stehen in der Kachel einer Liste

// Merkt sich, welche der beiden Ansichten zuletzt offen war.
let gemerkteAnsicht = 'geplant';

export function Aufgaben() {
  useDaten();
  const [ansicht, setAnsicht] = useState(gemerkteAnsicht);
  const wechsle = (neu) => { gemerkteAnsicht = neu; setAnsicht(neu); };

  return html`
    <div class="seite karten">
      <h1 class="versteckt">Aufgaben</h1>
      <div class="wahl schmal" role="group" aria-label="Ansicht">
        <button type="button" class=${ansicht === 'geplant' ? 'aktiv' : ''} aria-pressed=${ansicht === 'geplant'} onClick=${() => wechsle('geplant')}>Geplant</button>
        <button type="button" class=${ansicht === 'listen' ? 'aktiv' : ''} aria-pressed=${ansicht === 'listen'} onClick=${() => wechsle('listen')}>Listen</button>
      </div>
      ${ansicht === 'geplant' ? html`<${Geplant} />` : html`<${Listen} />`}
    </div>
  `;
}

// ---------- Geplant: nach Tagen ----------

function Geplant() {
  const [zeigeErledigte, setZeigeErledigte] = useState(false);
  const tag = heute();
  const morgen = plusTage(tag, 1);
  const merk = aufgaben.merkliste();
  const alle = aufgaben.alleAufgaben();
  const offene = alle.filter((a) => !a.erledigtAm);

  const ueberfaellig = aufgaben.sortiere(offene.filter((a) => a.plandatum && a.plandatum < tag));
  const fuerHeute = aufgaben.sortiere(offene.filter((a) => a.plandatum === tag));
  const heuteGeschafft = aufgaben.sortiereErledigte(alle.filter((a) => aufgaben.heuteErledigt(a)));
  const fuerMorgen = aufgaben.sortiere(offene.filter((a) => a.plandatum === morgen));
  const spaeter = aufgaben.sortiere(offene.filter((a) => a.plandatum && a.plandatum > morgen));
  // Was in der Merkliste steht, taucht hier nicht noch einmal auf.
  const ohneDatum = aufgaben.sortiere(offene.filter((a) => !a.plandatum && (!merk || a.projektId !== merk.id)));
  const frueherErledigt = aufgaben.sortiereErledigte(alle.filter((a) => a.erledigtAm && !aufgaben.heuteErledigt(a)));

  const leer = !alle.filter((a) => !merk || a.projektId !== merk.id).length;
  // Das kleine Plus einer Karte legt die Aufgabe gleich für diesen Tag an.
  const plus = (name, plandatum) => ({ name: `Aufgabe ${name} anlegen`, onKlick: () => oeffneAufgabe({ vorgaben: { plandatum } }) });

  return html`
    ${leer ? html`
      <section class="leer">
        <span class="leer-icon"><${Icon} name="list-checks" groesse=${28} strich=${1.4} /></span>
        <h2>Noch keine Aufgaben</h2>
        <p class="text-leise">Leg deine erste Aufgabe an. Titel reicht, alles andere ist freiwillig.</p>
        <button class="knopf" type="button" onClick=${() => oeffneAufgabe({ vorgaben: { plandatum: tag } })}>
          <${Icon} name="plus" /> Aufgabe anlegen
        </button>
      </section>
    ` : html`
      <${AufgabenGruppe} titel="Überfällig" liste=${ueberfaellig} warnung=${true} zeigeDatum=${true} mitMorgen=${true} />
      <${AufgabenGruppe} titel="Heute" liste=${[...fuerHeute, ...heuteGeschafft]} mitMorgen=${true} leerText="Für heute ist nichts geplant."
        stand=${`${heuteGeschafft.length}/${fuerHeute.length + heuteGeschafft.length}`} plus=${plus('für heute', tag)} />
      <${AufgabenGruppe} titel="Morgen" liste=${fuerMorgen} leerText="Für morgen ist nichts geplant." plus=${plus('für morgen', morgen)} />
      <${AufgabenGruppe} titel="Später" liste=${spaeter} zeigeDatum=${true} />
      <${AufgabenGruppe} titel="Ohne Datum" liste=${ohneDatum} zuerst=${OHNE_DATUM_ZUERST} plus=${plus('ohne Datum', null)} />

      ${frueherErledigt.length > 0 && html`
        <button class="pille-weiss" type="button" aria-expanded=${zeigeErledigte} onClick=${() => setZeigeErledigte(!zeigeErledigte)}>
          ${zeigeErledigte ? 'Früher Erledigtes ausblenden' : `Früher Erledigtes zeigen (${frueherErledigt.length})`}
          <${Icon} name=${zeigeErledigte ? 'chevron-up' : 'chevron-down'} groesse=${16} />
        </button>
        ${zeigeErledigte && html`
          <section class="abschnitt">
            <ul class="gruppe">
              ${frueherErledigt.slice(0, 100).map((a) => html`<${AufgabeZeile} key=${a.id} aufgabe=${a} zeigeDatum=${true} />`)}
            </ul>
          </section>
        `}
      `}

      <button class="knopf-plus" type="button" aria-label="Aufgabe anlegen"
        onClick=${() => oeffneAufgabe({ vorgaben: { plandatum: tag } })}>
        <${Icon} name="plus" groesse=${26} />
      </button>
    `}
  `;
}

// ---------- Listen: eine Kachel je Liste ----------

function aufgabenIn(projekt) {
  return aufgaben.alleAufgaben().filter((a) => a.projektId === projekt.id);
}

function kategorieDer(projekt) {
  const kategorie = projekt.kategorieId ? store.hole(projekt.kategorieId) : null;
  return kategorie && !kategorie.geloeschtAm ? kategorie : null;
}

// Kachel: Icon in der Farbe der Kategorie, Zahl der offenen Aufgaben, Name, Kategorie, die nächsten Aufgaben.
function ListenKachel({ projekt }) {
  const eigene = aufgabenIn(projekt);
  const offene = aufgaben.sortiere(eigene.filter((a) => !a.erledigtAm));
  const kategorie = kategorieDer(projekt);
  const unterzeile = kategorie ? kategorie.name : projekt.istMerkliste ? 'Dinge ohne Termin' : 'Ohne Kategorie';
  const vorschau = offene.length
    ? offene.slice(0, KACHEL_VORSCHAU).map((a) => a.titel)
    : [eigene.length ? 'Alles erledigt' : 'Noch leer'];
  return html`
    <li data-lang=${projekt.istMerkliste ? null : `projekt:${projekt.id}`}>
      <button class="l-kachel" type="button" style=${kategorie ? `--k:${kategorie.farbe}` : null}
        aria-label=${`${projekt.name}, ${unterzeile}, ${offene.length} offen`}
        onClick=${() => geheZu(projekt.istMerkliste ? 'merkliste' : `liste/${projekt.id}`)}>
        <span class="l-kachel-kopf">
          <span class="l-icon"><${Icon} name=${projekt.icon || 'list'} groesse=${19} /></span>
          ${offene.length > 0 && html`<b>${offene.length}</b>`}
        </span>
        <strong>${projekt.name}</strong>
        <span class="l-kachel-kategorie">${kategorie && html`<${Tupfer} kategorie=${kategorie} />`}${unterzeile}</span>
        <span class="l-kachel-vorschau">${vorschau.map((titel, i) => html`<span key=${i}>${titel}</span>`)}</span>
      </button>
    </li>
  `;
}

function Listen() {
  const [neu, setNeu] = useState(false);
  const merk = aufgaben.merkliste();
  const alle = aufgaben.projekte();
  const kategorien = store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);
  const bekannte = new Set(kategorien.map((k) => k.id));
  // Zuerst die Merkliste, dann nach Kategorie, zuletzt was keine Kategorie hat.
  const geordnet = [
    ...(merk ? [merk] : []),
    ...kategorien.flatMap((k) => alle.filter((p) => p.kategorieId === k.id)),
    ...alle.filter((p) => !p.kategorieId || !bekannte.has(p.kategorieId)),
  ];

  return html`
    <ul class="l-kacheln">
      ${geordnet.map((p) => html`<${ListenKachel} key=${p.id} projekt=${p} />`)}
      <li key="neu">
        <button class="gestrichelt" type="button" onClick=${() => setNeu(true)}><${Icon} name="plus" groesse=${19} /> Neue Liste</button>
      </li>
    </ul>

    ${!alle.length && html`
      <p class="text-leise seite-text">
        Projekte und Listen bündeln Aufgaben, zum Beispiel „Umzug“ oder „Einkauf“. Jede Liste kann zu einer Kategorie gehören.
      </p>
    `}

    ${neu && html`<${ProjektBlatt} onSchliessen=${() => setNeu(false)} />`}
  `;
}

// ---------- Eine einzelne Liste ----------

export function Liste({ teil, zurueck }) {
  useDaten();
  const projekt = teil ? store.hole(teil) : null;
  if (!projekt || projekt.geloeschtAm || projekt.typ !== 'projekt') {
    return html`
      <div class="seite">
        <section class="leer">
          <h2>Diese Liste gibt es nicht mehr</h2>
          <button class="knopf" type="button" onClick=${() => geheZu('aufgaben')}>Zu den Aufgaben</button>
        </section>
      </div>
    `;
  }
  return html`<${ListenInhalt} key=${projekt.id} projekt=${projekt} zurueck=${zurueck} />`;
}

export function Merkliste({ zurueck }) {
  useDaten();
  const projekt = aufgaben.merkliste();
  if (!projekt) return null;
  return html`<${ListenInhalt} projekt=${projekt} zurueck=${zurueck} />`;
}

// Kopf der Seite: zurück, Name, darunter Kategorie und Stand, rechts „Bearbeiten“ (nicht bei der Merkliste)
function ListenKopf({ projekt, zurueck, offen, erledigt, onBearbeiten }) {
  const kategorie = kategorieDer(projekt);
  return html`
    <${SeitenKopf} titel=${projekt.name} zurueck=${zurueck} angaben=${[
      kategorie && html`<${Tupfer} kategorie=${kategorie} />${kategorie.name}`,
      offen ? `${offen} offen` : erledigt ? 'Alles erledigt' : 'Noch leer',
      offen > 0 && erledigt > 0 && `${erledigt} erledigt`,
    ]}>
      ${onBearbeiten && html`<button class="pille-weiss" type="button" onClick=${onBearbeiten}>Bearbeiten</button>`}
    <//>
  `;
}

function ListenInhalt({ projekt, zurueck }) {
  const [bearbeiten, setBearbeiten] = useState(false);
  const [zeigeErledigte, setZeigeErledigte] = useState(false);
  const [entwurf, setEntwurf] = useState('');
  const feld = useRef(null);

  const eigene = aufgabenIn(projekt);
  const offene = aufgaben.sortiere(eigene.filter((a) => !a.erledigtAm));
  const erledigte = aufgaben.sortiereErledigte(eigene.filter((a) => a.erledigtAm));

  // Nach dem Hinzufügen bleibt das Feld aktiv, damit man gleich den nächsten Eintrag tippen kann.
  const schnellHinzu = (e) => {
    e.preventDefault();
    const titel = entwurf.trim();
    if (titel) {
      aufgaben.neueAufgabe({ titel, projektId: projekt.id }, null);
      setEntwurf('');
    }
    if (feld.current) feld.current.focus();
  };

  const ansicht = projekt.istMerkliste ? 'liste' : kanban.ansichtVon(projekt);
  const kopf = html`
    <${ListenKopf} projekt=${projekt} zurueck=${zurueck} offen=${offene.length} erledigt=${erledigte.length}
      onBearbeiten=${projekt.istMerkliste ? null : () => setBearbeiten(true)} />
    ${!projekt.istMerkliste && html`
      <div class="wahl schmal" role="group" aria-label="Ansicht der Liste">
        <button type="button" class=${ansicht === 'liste' ? 'aktiv' : ''} aria-pressed=${ansicht === 'liste'}
          onClick=${() => store.aendern(projekt.id, { ansicht: 'liste' })}>Liste</button>
        <button type="button" class=${ansicht === 'board' ? 'aktiv' : ''} aria-pressed=${ansicht === 'board'}
          onClick=${() => store.aendern(projekt.id, { ansicht: 'board' })}>Board</button>
      </div>
    `}
  `;

  // Als Board: Kopf fest, darunter die Spalten. Die Seite selbst scrollt dann nicht.
  if (ansicht === 'board') {
    return html`
      <div class="board-seite">
        <div class="board-kopf">${kopf}</div>
        <${Board} projekt=${projekt} />
        ${bearbeiten && html`<${ProjektBlatt} projekt=${projekt} onSchliessen=${() => setBearbeiten(false)} />`}
      </div>
    `;
  }

  return html`
    <div class="seite karten">
      ${kopf}

      <section class="abschnitt">
        <form class="eingabe-zeile" onSubmit=${schnellHinzu}>
          <input ref=${feld} type="text" maxlength="200" enterkeyhint="enter"
            aria-label=${projekt.istMerkliste ? 'Neuer Eintrag' : `Neue Aufgabe in „${projekt.name}“`}
            placeholder=${projekt.istMerkliste ? 'Woran willst du denken?' : 'Neue Aufgabe'}
            value=${entwurf} onInput=${(e) => setEntwurf(e.target.value)} />
          <button type="submit" aria-label="Hinzufügen"><${Icon} name="plus" groesse=${19} /></button>
        </form>

        ${offene.length ? html`
          <ul class="gruppe">
            ${offene.map((a) => html`<${AufgabeZeile} key=${a.id} aufgabe=${a} zeigeDatum=${true} zeigeListe=${false} />`)}
          </ul>
        ` : html`
          <p class="leer-zeile">
            ${projekt.istMerkliste
              ? 'Die Merkliste ist leer. Hier sammelst du Dinge ohne Termin, an die du denken willst.'
              : erledigte.length ? 'Alles erledigt.' : 'Noch keine Aufgaben in dieser Liste.'}
          </p>
        `}

        ${erledigte.length > 0 && html`
          <button class="karte-mehr" type="button" aria-expanded=${zeigeErledigte} onClick=${() => setZeigeErledigte(!zeigeErledigte)}>
            ${zeigeErledigte ? 'Erledigtes ausblenden' : `Erledigtes zeigen (${erledigte.length})`}
            <${Icon} name=${zeigeErledigte ? 'chevron-up' : 'chevron-down'} groesse=${16} />
          </button>
          ${zeigeErledigte && html`
            <ul class="gruppe">
              ${erledigte.slice(0, 100).map((a) => html`<${AufgabeZeile} key=${a.id} aufgabe=${a} zeigeListe=${false} />`)}
            </ul>
          `}
        `}
      </section>

      <button class="knopf-plus" type="button" aria-label=${`Aufgabe in „${projekt.name}“ anlegen`}
        onClick=${() => oeffneAufgabe({ vorgaben: { projektId: projekt.id } })}>
        <${Icon} name="plus" groesse=${26} />
      </button>

      ${bearbeiten && html`<${ProjektBlatt} projekt=${projekt} onSchliessen=${() => setBearbeiten(false)} />`}
    </div>
  `;
}

// ---------- Projekt oder Liste anlegen und bearbeiten ----------

// Langes Drücken auf eine Liste: „Bearbeiten“ öffnet dieses Blatt.
registriere('projekt', { bearbeiten: (p) => oeffneBlatt((zu) => html`<${ProjektBlatt} projekt=${p} onSchliessen=${zu} />`) });

function ProjektBlatt({ projekt = null, onSchliessen }) {
  const [name, setName] = useState(projekt ? projekt.name : '');
  const [kategorieId, setKategorieId] = useState(projekt ? projekt.kategorieId : null);
  const [icon, setIcon] = useState(projekt ? projekt.icon : 'list');
  const [fehler, setFehler] = useState('');
  const kategorien = store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = name.trim();
    if (!sauber) {
      setFehler('Gib der Liste einen Namen.');
      return;
    }
    if (projekt) {
      store.aendern(projekt.id, { name: sauber, kategorieId, icon });
      onSchliessen();
    } else {
      const neu = aufgaben.neuesProjekt({ name: sauber, kategorieId, icon });
      onSchliessen();
      geheZu(`liste/${neu.id}`);
    }
  };

  const loeschen = async () => {
    if (!(await loescheProjekt(projekt))) return;
    onSchliessen();
    geheZu('aufgaben');
  };

  const fuss = html`
    <button class="knopf breit" type="button" onClick=${speichern}>${projekt ? 'Änderungen speichern' : 'Anlegen'}</button>
  `;

  return html`
    <${Blatt} titel=${projekt ? 'Liste bearbeiten' : 'Projekt oder Liste'} onSchliessen=${onSchliessen} fuss=${fuss}>
      <form class="formular" onSubmit=${speichern}>
        <label class="feld-gruppe">
          <span>Name</span>
          <input class="feld" type="text" maxlength="60" enterkeyhint="done" value=${name}
            placeholder="zum Beispiel Umzug" onInput=${(e) => { setName(e.target.value); setFehler(''); }} />
        </label>
        ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}

        <label class="feld-gruppe">
          <span>Kategorie</span>
          <select class="feld" value=${kategorieId || ''} onChange=${(e) => setKategorieId(e.target.value || null)}>
            <option value="">Keine Kategorie</option>
            ${kategorien.map((k) => html`<option value=${k.id}>${k.name}</option>`)}
          </select>
        </label>

        <fieldset class="feld-gruppe">
          <legend>Icon</legend>
          <${IconWahl} wert=${icon} onWahl=${setIcon} />
        </fieldset>

        ${projekt && html`
          <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
            <${Icon} name="trash-2" groesse=${20} /> Liste löschen
          </button>
        `}
      </form>
    <//>
  `;
}
