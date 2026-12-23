// Einstellungen: Backup, Schrift, PIN für Notizen, Version und Speicher (seit 10.9.0 im Dashboard-Look).

import { html, useState, useEffect } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { melde } from '../bausteine/fenster.js';
import { SeitenKopf } from '../bausteine/karten-teile.js';
import { oeffneBackup } from '../bausteine/backup-dialoge.js';
import { PinBlatt } from '../bausteine/pin-teile.js';
import * as pin from '../pin.js';
import { useDaten } from '../haken.js';
import * as store from '../store.js';
import { backupStatus, ERINNERUNG_TAGE } from '../backup.js';
import { datumMitZeit, vorTagen, istInstalliert } from '../hilfen.js';
import { APP_VERSION, ETAPPE, ETAPPE_NAME } from '../version.js';
import { sucheUpdate, updateBereit, uebernimmUpdate, abonniereUpdate, offlineUnterstuetzt } from '../aktualisierung.js';

export const SCHRIFTEN = [
  { wert: 'outfit', name: 'Outfit', text: 'Modern und weich' },
  { wert: 'manrope', name: 'Manrope', text: 'Sachlich, gut lesbar' },
  { wert: 'figtree', name: 'Figtree', text: 'Schlicht und warm' },
  { wert: 'montserrat', name: 'Montserrat', text: 'Breit und markant' },
];

// Die gespeicherte Schrift, falls es sie noch gibt, sonst Outfit.
export function gewaehlteSchrift() {
  const wert = store.einstellung('schrift', 'outfit');
  return SCHRIFTEN.some((s) => s.wert === wert) ? wert : 'outfit';
}

export function Einstellungen({ zurueck }) {
  useDaten();
  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Einstellungen" zurueck=${zurueck} />
      <${Backup} />
      <${Schrift} />
      <${Pin} />
      <${Version} />
      <${Speicher} />
    </div>
  `;
}

// Eine Zeile, die etwas öffnet oder auslöst
function Zeile({ icon, name, info = null, ...rest }) {
  return html`
    <li class="zeile">
      <button class="zeile-haupt" type="button" ...${rest}>
        <span class="l-icon klein"><${Icon} name=${icon} groesse=${17} /></span>
        <span class="zeile-text"><strong>${name}</strong>${info && html`<span>${info}</span>`}</span>
        <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
      </button>
    </li>
  `;
}

// Steht ganz oben: Die Zeile „Einstellungen“ in der Übersicht zeigt, wie alt das Backup ist.
function Backup() {
  const status = backupStatus();
  const fehlt = !status.eingerichtet || status.faellig;
  let stand = 'Nicht eingerichtet';
  if (status.eingerichtet) stand = status.faellig ? 'Fällig' : vorTagen(status.tage);
  return html`
    <section class="abschnitt e-karte">
      <div class="abschnitt-kopf"><h2>Backup</h2><span class=${fehlt ? 'mittel' : ''}>${stand}</span></div>
      <dl class="h-zahlen">
        <div><dt>Letztes Backup</dt><dd>${status.letztesAm ? datumMitZeit(status.letztesAm) : 'Noch keines'}</dd></div>
        <div><dt>Erinnerung</dt><dd>${status.eingerichtet ? `Alle ${ERINNERUNG_TAGE} Tage im Tab „Heute“` : 'Nach dem Einrichten'}</dd></div>
      </dl>
      <button class="knopf" type="button" onClick=${() => oeffneBackup(status.eingerichtet ? 'erstellen' : 'einrichten')}>
        <${Icon} name="shield-check" groesse=${20} /> ${status.eingerichtet ? 'Backup erstellen' : 'Backup einrichten'}
      </button>
      <ul class="gruppe">
        <${Zeile} icon="upload" name="Backup wiederherstellen" onClick=${() => oeffneBackup('wiederherstellen')} />
        ${status.eingerichtet && html`<${Zeile} icon="key-round" name="Backup-Passwort ändern" onClick=${() => oeffneBackup('passwort-aendern')} />`}
      </ul>
    </section>
  `;
}

function Schrift() {
  const schrift = gewaehlteSchrift();
  return html`
    <section class="abschnitt e-karte">
      <div class="abschnitt-kopf"><h2>Schrift</h2></div>
      <div class="e-schriften" role="radiogroup" aria-label="Schrift">
        ${SCHRIFTEN.map((s) => html`
          <button type="button" role="radio" key=${s.wert} aria-checked=${schrift === s.wert} class=${schrift === s.wert ? 'aktiv' : ''}
            style=${`font-family:'${s.name}', var(--ersatz)`} onClick=${() => store.setzeEinstellung('schrift', s.wert)}>
            <strong>${s.name}</strong>
            <span>${s.text}</span>
          </button>
        `)}
      </div>
    </section>
  `;
}

function Pin() {
  const [fenster, setFenster] = useState(null); // null | 'einrichten' | 'aendern' | 'vergessen'
  const gesperrt = store.liste('notiz').filter((n) => n.gesperrt).length;
  return html`
    <section class="abschnitt e-karte">
      <div class="abschnitt-kopf"><h2>PIN für Notizen</h2><span>${pin.istGesetzt() ? 'Festgelegt' : 'Noch keine'}</span></div>
      <p class="karten-hinweis">
        Mit der vierstelligen PIN sperrst du einzelne Notizen und Messwert-Tracker. Der Rest der App bleibt offen.
        Die PIN ist ein Sichtschutz, keine Verschlüsselung.
      </p>
      <dl class="h-zahlen"><div><dt>Gesperrte Notizen</dt><dd>${gesperrt}</dd></div></dl>
      <ul class="gruppe">
        ${pin.istGesetzt() ? html`
          <${Zeile} icon="lock" name="PIN ändern" onClick=${() => setFenster('aendern')} />
          <${Zeile} icon="key-round" name="PIN vergessen" info="Mit dem Backup-Passwort zurücksetzen" onClick=${() => setFenster('vergessen')} />
        ` : html`<${Zeile} icon="lock" name="PIN festlegen" onClick=${() => setFenster('einrichten')} />`}
      </ul>
      ${fenster && html`<${PinBlatt} key=${fenster} modus=${fenster} onSchliessen=${() => setFenster(null)} />`}
    </section>
  `;
}

function Version() {
  const [, setZaehler] = useState(0);
  const [sucht, setSucht] = useState(false);
  useEffect(() => abonniereUpdate(() => setZaehler((n) => n + 1)), []);

  const suche = async () => {
    setSucht(true);
    const lief = await sucheUpdate();
    // Kurz warten: eine gefundene Version braucht einen Moment, bis sie bereitliegt.
    await new Promise((weiter) => setTimeout(weiter, 1500));
    setSucht(false);
    if (!lief) melde('Die Suche braucht eine Internetverbindung.');
    else if (!updateBereit()) melde('Der Planner ist auf dem neuesten Stand.');
  };

  return html`
    <section class="abschnitt e-karte">
      <div class="abschnitt-kopf"><h2>Version</h2><span>${APP_VERSION}</span></div>
      <dl class="h-zahlen"><div><dt>Etappe</dt><dd>${ETAPPE}: ${ETAPPE_NAME}</dd></div></dl>
      ${updateBereit() ? html`
        <button class="knopf" type="button" onClick=${uebernimmUpdate}><${Icon} name="rotate-ccw" groesse=${20} /> Neue Version übernehmen</button>
      ` : html`
        <ul class="gruppe">
          <${Zeile} icon="rotate-ccw" name=${sucht ? 'Suche läuft …' : 'Nach neuer Version suchen'} disabled=${sucht} onClick=${suche} />
        </ul>
      `}
    </section>
  `;
}

function Speicher() {
  const [dauerhaft, setDauerhaft] = useState(null);
  useEffect(() => {
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(setDauerhaft).catch(() => setDauerhaft(null));
    }
  }, []);
  const anzahl = store.alleDatensaetze().filter((d) => !d.geloeschtAm).length;
  return html`
    <section class="abschnitt e-karte">
      <div class="abschnitt-kopf"><h2>Speicher</h2></div>
      <dl class="h-zahlen">
        <div><dt>Ort der Daten</dt><dd>Nur auf diesem Gerät</dd></div>
        <div><dt>Gespeicherte Einträge</dt><dd>${anzahl.toLocaleString('de-DE')}</dd></div>
        <div><dt>Als App installiert</dt><dd>${istInstalliert() ? 'Ja' : 'Nein, läuft im Browser-Tab'}</dd></div>
        <div><dt>Dauerhafter Speicher</dt><dd>${dauerhaft === true ? 'Vom Browser zugesagt' : dauerhaft === false ? 'Nicht zugesagt' : 'Unbekannt'}</dd></div>
        <div><dt>Offline nutzbar</dt><dd>${offlineUnterstuetzt() ? 'Ja' : 'Von diesem Browser nicht unterstützt'}</dd></div>
      </dl>
      ${dauerhaft === false && html`
        <p class="karten-hinweis">
          Ohne Zusage kann der Browser Daten bei sehr knappem Speicher entfernen. Das wöchentliche Backup schützt dich davor.
        </p>
      `}
    </section>
  `;
}
