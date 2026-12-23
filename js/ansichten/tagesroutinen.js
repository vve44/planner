// Tagesroutinen (seit 10.9.0 im Dashboard-Look): eine Karte je Tageszeit, abhaken, anlegen, ändern, sortieren.
// Abgehakt werden sie vor allem im Tab „Heute“.

import { html, useState, useRef } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { IconWahl } from '../bausteine/icon-wahl.js';
import { Blatt, oeffneBlatt } from '../bausteine/fenster.js';
import { loescheEinfach } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { SeitenKopf, Tupfer } from '../bausteine/karten-teile.js';
import { RoutineZeile } from '../bausteine/routine-zeile.js';
import { SortierListe } from '../bausteine/sortieren.js';
import { useDaten } from '../haken.js';
import * as store from '../store.js';
import * as tagesroutinen from '../tagesroutinen.js';
import { heute } from '../hilfen.js';

export function Tagesroutinen({ zurueck }) {
  useDaten();
  const [offen, setOffen] = useState(null);
  const [sortieren, setSortieren] = useState(false);
  const liste = tagesroutinen.alle();
  const tag = heute();
  const erledigt = tagesroutinen.erledigteAm(tag);

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Tagesroutinen" zurueck=${zurueck}>
        ${liste.length > 1 && html`<button class="pille-weiss" type="button" onClick=${() => setSortieren(true)}>Sortieren</button>`}
      <//>

      ${tagesroutinen.nachZeit(liste).map((zeit) => html`
        <section class="abschnitt" key=${zeit.wert}>
          <div class="abschnitt-kopf">
            <h2><${Tupfer} kategorie=${zeit} />${zeit.name}</h2>
            ${zeit.liste.length > 0 && html`<span>${zeit.liste.filter((r) => erledigt.has(r.id)).length}/${zeit.liste.length}</span>`}
          </div>
          ${zeit.liste.length > 0 && html`
            <ul class="gruppe">
              ${zeit.liste.map((r) => html`
                <${RoutineZeile} key=${r.id} routine=${r} tag=${tag} fertig=${erledigt.has(r.id)} onOeffnen=${() => setOffen(r.id)} />
              `)}
            </ul>
          `}
          <${NeueZeile} zeit=${zeit} />
        </section>
      `)}

      <p class="karten-text">Feste Punkte für jeden Tag, zum Beispiel „Vitamine nehmen“. Sie starten jeden Tag neu und haben keine Streak.</p>

      ${offen && html`<${RoutineBlatt} id=${offen} onSchliessen=${() => setOffen(null)} />`}
      ${sortieren && html`<${SortierBlatt} onSchliessen=${() => setSortieren(false)} />`}
    </div>
  `;
}

// Gestricheltes Feld unter den Einträgen einer Karte. Beim Antippen wird es zur Eingabezeile.
// Es ist von Anfang an ein Eingabefeld, sonst ginge auf dem iPhone die Tastatur nicht auf.
function NeueZeile({ zeit }) {
  const [entwurf, setEntwurf] = useState('');
  const [aktiv, setAktiv] = useState(false);
  const feld = useRef(null);

  // Nach dem Hinzufügen bleibt das Feld aktiv. Ein leeres Feld schließt die Eingabetaste.
  const hinzu = (e) => {
    e.preventDefault();
    const titel = entwurf.trim();
    if (!titel) {
      feld.current.blur();
      return;
    }
    tagesroutinen.neu(titel, { zeit: zeit.wert });
    setEntwurf('');
    feld.current.focus();
  };

  return html`
    <form class=${`neu-zeile ${aktiv || entwurf ? 'aktiv' : ''}`} onSubmit=${hinzu}>
      <input ref=${feld} type="text" maxlength="80" enterkeyhint="enter" aria-label=${`Neue Tagesroutine, ${zeit.name}`}
        placeholder=${aktiv ? 'Neue Tagesroutine' : '+ Tagesroutine'} value=${entwurf}
        onFocus=${() => setAktiv(true)} onBlur=${() => setAktiv(false)} onInput=${(e) => setEntwurf(e.target.value)} />
      ${/* pointerdown darf dem Feld den Fokus nicht nehmen, sonst klappt es vor dem Antippen zu */ ''}
      <button type="submit" aria-label="Hinzufügen" onPointerDown=${(e) => e.preventDefault()}><${Icon} name="plus" groesse=${19} /></button>
    </form>
  `;
}

// Reihenfolge und Tageszeit durch Ziehen ändern
function SortierBlatt({ onSchliessen }) {
  useDaten();
  const eintraege = tagesroutinen.nachZeit(tagesroutinen.alle()).flatMap((zeit) => [
    { id: zeit.wert, name: zeit.name, titel: true, inhalt: html`<${Tupfer} kategorie=${zeit} />${zeit.name}` },
    ...zeit.liste.map((r) => ({
      id: r.id,
      name: r.titel,
      inhalt: html`${r.icon && html`<${Icon} name=${r.icon} groesse=${18} />`}<span><strong>${r.titel}</strong></span>`,
    })),
  ]);

  // Was unter einer Zwischenüberschrift liegt, gehört zu dieser Tageszeit.
  const ordne = (ids) => {
    const gruppen = {};
    let zeit = null;
    ids.forEach((id) => {
      if (tagesroutinen.ZEITEN.some((z) => z.wert === id)) { zeit = id; gruppen[zeit] = []; } else gruppen[zeit].push(id);
    });
    tagesroutinen.ordne(gruppen);
  };

  return html`
    <${Blatt} titel="Tagesroutinen sortieren" onSchliessen=${onSchliessen}
      fuss=${html`<button class="knopf breit" type="button" onClick=${onSchliessen}>Fertig</button>`}>
      <div class="formular">
        <p class="text-leise">Ziehe eine Tagesroutine am Griff links an ihren Platz, auch in eine andere Tageszeit. Oder tippe den Griff an.</p>
        <${SortierListe} eintraege=${eintraege} onOrdnung=${ordne} />
      </div>
    <//>
  `;
}

registriere('tagesroutine', {
  bearbeiten: (r) => oeffneBlatt((zu) => html`<${RoutineBlatt} id=${r.id} onSchliessen=${zu} />`),
  weitere: tagesroutinen.ZEITEN.map((z) => ({
    wert: `zeit-${z.wert}`,
    name: `Zu „${z.name}“`,
    wenn: (r) => tagesroutinen.zeitVon(r) !== z.wert,
    tun: (r) => tagesroutinen.aendere(r.id, { zeit: z.wert }),
  })),
});

function RoutineBlatt({ id, onSchliessen }) {
  const routine = store.hole(id);
  const [titel, setTitel] = useState(routine.titel);
  const [icon, setIcon] = useState(routine.icon);
  const [zeit, setZeit] = useState(tagesroutinen.zeitVon(routine));
  const [fehler, setFehler] = useState('');

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = titel.trim();
    if (!sauber) {
      setFehler('Gib der Tagesroutine einen Namen.');
      return;
    }
    tagesroutinen.aendere(id, { titel: sauber, icon, zeit });
    onSchliessen();
  };

  const loeschen = async () => {
    if (await loescheEinfach(routine)) onSchliessen();
  };

  const fuss = html`<button class="knopf breit" type="button" onClick=${speichern}>Änderungen speichern</button>`;

  return html`
    <${Blatt} titel="Tagesroutine" onSchliessen=${onSchliessen} fuss=${fuss}>
      <form class="formular" onSubmit=${speichern}>
        <label class="feld-gruppe">
          <span>Name</span>
          <input class="feld" type="text" maxlength="80" enterkeyhint="done" value=${titel}
            onInput=${(e) => { setTitel(e.target.value); setFehler(''); }} />
        </label>
        ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
        <fieldset class="feld-gruppe">
          <legend>Wann</legend>
          <div class="wahl" role="group" aria-label="Wann">
            ${tagesroutinen.ZEITEN.map((z) => html`
              <button type="button" class=${zeit === z.wert ? 'aktiv' : ''} aria-pressed=${zeit === z.wert} onClick=${() => setZeit(z.wert)}>${z.name}</button>
            `)}
          </div>
        </fieldset>
        <fieldset class="feld-gruppe">
          <legend>Icon</legend>
          <${IconWahl} wert=${icon} ohneErlaubt=${true} onWahl=${setIcon} />
        </fieldset>
        <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
          <${Icon} name="trash-2" groesse=${20} /> Tagesroutine löschen
        </button>
      </form>
    <//>
  `;
}
