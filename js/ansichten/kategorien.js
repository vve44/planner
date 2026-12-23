// Kategorien: anlegen, ändern, sortieren, löschen (seit 10.9.0 im Dashboard-Look).
// Eine Kategorie gilt einheitlich für Aufgaben, Listen, Termine, Habits, Notizen und Ziele.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { IconWahl } from '../bausteine/icon-wahl.js';
import { Blatt, oeffneBlatt } from '../bausteine/fenster.js';
import { loescheEinfach } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { SeitenKopf } from '../bausteine/karten-teile.js';
import { SortierListe } from '../bausteine/sortieren.js';
import { useDaten } from '../haken.js';
import * as store from '../store.js';
import { KATEGORIE_FARBEN } from '../typen.js';
import { farbeDarauf } from '../hilfen.js';

function sortiert() {
  return store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);
}

// Runder Punkt mit Farbe und Icon
function Marke({ kategorie, gross = false }) {
  return html`
    <span class=${`farb-marke ${gross ? 'gross' : ''}`} style=${`background:${kategorie.farbe};color:${farbeDarauf(kategorie.farbe)}`}>
      <${Icon} name=${kategorie.icon} groesse=${gross ? 26 : 19} />
    </span>
  `;
}

export function Kategorien({ zurueck }) {
  useDaten();
  const [offen, setOffen] = useState(null); // null | { neu: true } | { id }
  const [sortieren, setSortieren] = useState(false);
  const liste = sortiert();

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Kategorien" zurueck=${zurueck}>
        ${liste.length > 1 && html`<button class="pille-weiss" type="button" onClick=${() => setSortieren(true)}>Sortieren</button>`}
      <//>

      ${liste.length ? html`
        <section class="abschnitt">
          <ul class="gruppe">
            ${liste.map((k) => html`
              <li class="zeile" key=${k.id} data-lang=${`kategorie:${k.id}`}>
                <button class="zeile-haupt" type="button" onClick=${() => setOffen({ id: k.id })}>
                  <${Marke} kategorie=${k} />
                  <span class="zeile-text"><strong>${k.name}</strong></span>
                  <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
                </button>
              </li>
            `)}
          </ul>
        </section>
        <button class="knopf-plus" type="button" aria-label="Kategorie anlegen" onClick=${() => setOffen({ neu: true })}>
          <${Icon} name="plus" groesse=${26} />
        </button>
      ` : html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="tags" groesse=${28} strich=${1.4} /></span>
          <h2>Noch keine Kategorien</h2>
          <p class="text-leise">
            Kategorien wie „Gesundheit“ oder „Universität“ geben Aufgaben, Terminen, Habits,
            Notizen und Zielen eine gemeinsame Farbe und ein Icon.
          </p>
          <button class="knopf" type="button" onClick=${() => setOffen({ neu: true })}>
            <${Icon} name="plus" /> Kategorie anlegen
          </button>
        </section>
      `}

      ${offen && html`<${KategorieBlatt} offen=${offen} anzahl=${liste.length} onSchliessen=${() => setOffen(null)} />`}
      ${sortieren && html`<${SortierBlatt} onSchliessen=${() => setSortieren(false)} />`}
    </div>
  `;
}

// Reihenfolge durch Ziehen ändern. Sie gilt überall, wo Kategorien zur Auswahl stehen.
function SortierBlatt({ onSchliessen }) {
  useDaten();
  const ordne = (ids) => store.stapel(() => {
    ids.forEach((id, i) => { if (store.hole(id).reihenfolge !== i + 1) store.aendern(id, { reihenfolge: i + 1 }); });
  });
  return html`
    <${Blatt} titel="Kategorien sortieren" onSchliessen=${onSchliessen}
      fuss=${html`<button class="knopf breit" type="button" onClick=${onSchliessen}>Fertig</button>`}>
      <div class="formular">
        <p class="text-leise">Ziehe eine Kategorie am Griff links an ihren Platz oder tippe den Griff an.</p>
        <${SortierListe} onOrdnung=${ordne} eintraege=${sortiert().map((k) => ({
          id: k.id,
          name: k.name,
          inhalt: html`<${Marke} kategorie=${k} /><span><strong>${k.name}</strong></span>`,
        }))} />
      </div>
    <//>
  `;
}

registriere('kategorie', { bearbeiten: (k) => oeffneBlatt((zu) => html`<${KategorieBlatt} offen=${{ id: k.id }} anzahl=${0} onSchliessen=${zu} />`) });

function KategorieBlatt({ offen, anzahl, onSchliessen }) {
  const vorhanden = offen.id ? store.hole(offen.id) : null;
  const [name, setName] = useState(vorhanden ? vorhanden.name : '');
  const [farbe, setFarbe] = useState(vorhanden ? vorhanden.farbe : KATEGORIE_FARBEN[anzahl % KATEGORIE_FARBEN.length].wert);
  const [icon, setIcon] = useState(vorhanden ? vorhanden.icon : 'tag');
  const [fehler, setFehler] = useState('');

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = name.trim();
    if (!sauber) {
      setFehler('Gib der Kategorie einen Namen.');
      return;
    }
    if (vorhanden) {
      store.aendern(vorhanden.id, { name: sauber, farbe, icon });
    } else {
      const letzte = sortiert().pop();
      store.anlegen('kategorie', { name: sauber, farbe, icon, reihenfolge: letzte ? letzte.reihenfolge + 1 : 1 });
    }
    onSchliessen();
  };

  const loeschen = async () => {
    if (await loescheEinfach(vorhanden)) onSchliessen();
  };

  const fuss = html`
    <button class="knopf breit" type="button" onClick=${speichern}>${vorhanden ? 'Änderungen speichern' : 'Kategorie anlegen'}</button>
  `;

  return html`
    <${Blatt} titel=${vorhanden ? 'Kategorie bearbeiten' : 'Neue Kategorie'} onSchliessen=${onSchliessen} fuss=${fuss}>
      <form class="formular" onSubmit=${speichern}>
        <div class="vorschau-kategorie">
          <${Marke} kategorie=${{ farbe, icon }} gross=${true} />
          <span>${name.trim() || 'Name der Kategorie'}</span>
        </div>

        <label class="feld-gruppe">
          <span>Name</span>
          <input class="feld" type="text" maxlength="40" enterkeyhint="done" value=${name}
            placeholder="zum Beispiel Gesundheit"
            onInput=${(e) => { setName(e.target.value); setFehler(''); }} />
        </label>
        ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}

        <fieldset class="feld-gruppe">
          <legend>Farbe</legend>
          <div class="farb-wahl">
            ${KATEGORIE_FARBEN.map((f) => html`
              <button type="button" class=${`farb-punkt ${farbe === f.wert ? 'aktiv' : ''}`}
                style=${`background:${f.wert};color:${farbeDarauf(f.wert)}`} aria-label=${f.name} aria-pressed=${farbe === f.wert}
                onClick=${() => setFarbe(f.wert)}>
                ${farbe === f.wert && html`<${Icon} name="check" groesse=${18} strich=${2.4} />`}
              </button>
            `)}
          </div>
        </fieldset>

        <fieldset class="feld-gruppe">
          <legend>Icon</legend>
          <${IconWahl} wert=${icon} onWahl=${setIcon} />
        </fieldset>

        ${vorhanden && html`
          <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
            <${Icon} name="trash-2" groesse=${20} /> Kategorie löschen
          </button>
        `}
      </form>
    <//>
  `;
}
