// Routinen: Vorlagen für Aufgaben mit festem Paket an Unteraufgaben (seit 10.9.0 als Kacheln).
// „Einplanen“ öffnet das Aufgaben-Fenster mit allem vorbelegt.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { IconWahl } from '../bausteine/icon-wahl.js';
import { PunktListe, DauerWahl } from '../bausteine/felder.js';
import { Blatt, oeffneBlatt } from '../bausteine/fenster.js';
import { loescheEinfach } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { SeitenKopf, Tupfer } from '../bausteine/karten-teile.js';
import { oeffneAufgabe } from '../bausteine/aufgabe-blatt.js';
import { useDaten } from '../haken.js';
import * as store from '../store.js';
import * as routinen from '../routinen.js';
import { neuerPunkt } from '../aufgaben.js';
import { heute, dauerLesbar } from '../hilfen.js';

const VORSCHAU = 4; // So viele Zeilen hat die Vorschau einer Kachel

export function Routinen({ zurueck }) {
  useDaten();
  const [offen, setOffen] = useState(null); // null | { neu: true } | { id }
  const liste = routinen.alle();

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Routinen" zurueck=${zurueck} />

      ${liste.length ? html`
        <ul class="l-kacheln">
          ${liste.map((r) => html`<${RoutineKachel} key=${r.id} routine=${r} onOeffnen=${() => setOffen({ id: r.id })} />`)}
        </ul>
        <button class="knopf-plus" type="button" aria-label="Routine anlegen" onClick=${() => setOffen({ neu: true })}>
          <${Icon} name="plus" groesse=${26} />
        </button>
      ` : html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="clipboard-list" groesse=${28} strich=${1.4} /></span>
          <h2>Noch keine Routinen</h2>
          <p class="text-leise">
            Eine Routine ist eine Aufgabe mit immer demselben Paket an Unteraufgaben, zum Beispiel „Selfcare-Routine“.
            Du planst sie mit einem Tipp ein, einmalig oder wiederkehrend.
          </p>
          <button class="knopf" type="button" onClick=${() => setOffen({ neu: true })}>
            <${Icon} name="plus" /> Routine anlegen
          </button>
        </section>
      `}

      ${offen && html`<${RoutineBlatt} offen=${offen} onSchliessen=${() => setOffen(null)} />`}
    </div>
  `;
}

// Kachel mit den ersten Unteraufgaben. Antippen öffnet die Routine, „Einplanen“ macht eine Aufgabe daraus.
function RoutineKachel({ routine, onOeffnen }) {
  const kategorie = routine.kategorieId ? store.hole(routine.kategorieId) : null;
  const kategorieDa = kategorie && !kategorie.geloeschtAm;
  const punkte = routine.unteraufgaben;
  const sichtbar = punkte.slice(0, punkte.length > VORSCHAU ? VORSCHAU - 1 : VORSCHAU);
  const rest = punkte.length - sichtbar.length;

  return html`
    <li data-lang=${`routine:${routine.id}`}>
      <div class="l-kachel r-kachel" style=${kategorieDa ? `--k:${kategorie.farbe}` : null}>
        <button class="r-haupt" type="button" onClick=${onOeffnen}>
          <span class="l-kachel-kopf">
            <span class="l-icon"><${Icon} name=${routine.icon || 'clipboard-list'} groesse=${19} /></span>
            ${routine.dauerMin && html`<span class="r-dauer">${dauerLesbar(routine.dauerMin)}</span>`}
          </span>
          <strong>${routine.titel}</strong>
          <span class="l-kachel-kategorie">${kategorieDa && html`<${Tupfer} kategorie=${kategorie} />`}${kategorieDa ? kategorie.name : 'Ohne Kategorie'}</span>
          <span class="l-kachel-vorschau">
            ${sichtbar.map((u) => html`<span key=${u.id}>${u.text}</span>`)}
            ${rest > 0 && html`<span>+${rest} weitere</span>`}
            ${!punkte.length && html`<span>Ohne Unteraufgaben</span>`}
          </span>
        </button>
        <button class="zeilen-knopf" type="button" aria-label=${`${routine.titel} einplanen`}
          onClick=${() => oeffneAufgabe({ vorgaben: { ...routinen.vorgabenAus(routine), plandatum: heute() } })}>
          Einplanen
        </button>
      </div>
    </li>
  `;
}

registriere('routine', { bearbeiten: (r) => oeffneBlatt((zu) => html`<${RoutineBlatt} offen=${{ id: r.id }} onSchliessen=${zu} />`) });

function RoutineBlatt({ offen, onSchliessen }) {
  const vorhanden = offen.id ? store.hole(offen.id) : null;
  const [titel, setTitel] = useState(vorhanden ? vorhanden.titel : '');
  const [dauerMin, setDauerMin] = useState(vorhanden ? vorhanden.dauerMin : null);
  const [kategorieId, setKategorieId] = useState(vorhanden ? vorhanden.kategorieId : null);
  const [icon, setIcon] = useState(vorhanden ? vorhanden.icon : null);
  const [punkte, setPunkte] = useState(vorhanden ? vorhanden.unteraufgaben : []);
  const [entwurf, setEntwurf] = useState('');
  const [fehler, setFehler] = useState('');
  const kategorien = store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = titel.trim();
    if (!sauber) {
      setFehler('Gib der Routine einen Namen.');
      return;
    }
    const unteraufgaben = [...punkte, neuerPunkt(entwurf)]
      .map((p) => ({ id: p.id, text: p.text.trim(), erledigt: false }))
      .filter((p) => p.text);
    const felder = { titel: sauber, dauerMin, kategorieId, icon, unteraufgaben };
    if (vorhanden) store.aendern(vorhanden.id, felder);
    else routinen.neu(felder);
    onSchliessen();
  };

  const loeschen = async () => {
    if (await loescheEinfach(vorhanden)) onSchliessen();
  };

  const fuss = html`
    <button class="knopf breit" type="button" onClick=${speichern}>${vorhanden ? 'Änderungen speichern' : 'Routine anlegen'}</button>
  `;

  return html`
    <${Blatt} titel=${vorhanden ? 'Routine bearbeiten' : 'Neue Routine'} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <form onSubmit=${speichern}>
          <input class="feld gross" type="text" maxlength="200" enterkeyhint="done" aria-label="Name der Routine"
            placeholder="zum Beispiel Selfcare-Routine" value=${titel}
            onInput=${(e) => { setTitel(e.target.value); setFehler(''); }} />
        </form>
        ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}

        <fieldset class="feld-gruppe">
          <legend>Unteraufgaben</legend>
          <${PunktListe} punkte=${punkte} onAendern=${setPunkte} entwurf=${entwurf} onEntwurf=${setEntwurf}
            platzhalter="Unteraufgabe hinzufügen" ohneHaken=${true} />
        </fieldset>

        <fieldset class="feld-gruppe">
          <legend>Dauer</legend>
          <${DauerWahl} wert=${dauerMin} onWahl=${setDauerMin} />
        </fieldset>

        <label class="feld-gruppe">
          <span>Kategorie</span>
          <select class="feld" value=${kategorieId || ''} onChange=${(e) => setKategorieId(e.target.value || null)}>
            <option value="">Keine Kategorie</option>
            ${kategorien.map((k) => html`<option value=${k.id}>${k.name}</option>`)}
          </select>
        </label>

        <fieldset class="feld-gruppe">
          <legend>Icon</legend>
          <${IconWahl} wert=${icon} ohneErlaubt=${true} onWahl=${setIcon} />
        </fieldset>

        ${vorhanden && html`
          <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
            <${Icon} name="trash-2" groesse=${20} /> Routine löschen
          </button>
        `}
      </div>
    <//>
  `;
}
