// Langfristige Ziele (seit 10.8.0 im Dashboard-Look): alle Ziele als Kacheln mit Ring und je Ziel
// eine Seite mit Fortschritt und den verknüpften Listen, Aufgaben und Habits.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { Blatt, melde, waehle, oeffneBlatt } from '../bausteine/fenster.js';
import { loescheZiel } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { Angaben, SeitenKopf, Tupfer } from '../bausteine/karten-teile.js';
import { AufgabeZeile } from '../bausteine/aufgabe-zeile.js';
import { oeffneAufgabe } from '../bausteine/aufgabe-blatt.js';
import { useDaten, geheZu } from '../haken.js';
import * as store from '../store.js';
import * as ziele from '../ziele.js';
import { prozent } from '../tagesfortschritt.js';
import * as aufgaben from '../aufgaben.js';
import * as habits from '../habits.js';
import { datumAusText, datumKurz, datumLokal, tagImSatz, tagLesbar } from '../hilfen.js';

function kategorieVon(datensatz) {
  const k = datensatz.kategorieId ? store.hole(datensatz.kategorieId) : null;
  return k && !k.geloeschtAm ? k : null;
}

// „heute“, „gestern“, „am Do., 3.12.“
const erreichtWann = (ziel) => tagImSatz(datumLokal(new Date(ziel.erreichtAm)));
const satzanfang = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Ring mit dem Anteil erledigter Aufgaben, in der Mitte die Prozente.
// Erreichte Ziele haben einen vollen Ring mit Haken.
function Ring({ ziel, f, gross = false }) {
  const groesse = gross ? 116 : 58;
  const dicke = gross ? 11 : 6;
  const mitte = groesse / 2;
  const r = mitte - dicke / 2;
  const umfang = 2 * Math.PI * r;
  const anteil = ziel.erreichtAm ? 1 : f.anteil;
  const kreis = (mehr) => html`<circle cx=${mitte} cy=${mitte} r=${r} fill="none" stroke-width=${dicke} ...${mehr} />`;
  return html`
    <span class=${`z-ring ${gross ? 'gross' : ''}`}>
      <svg width=${groesse} height=${groesse} viewBox=${`0 0 ${groesse} ${groesse}`} aria-hidden="true">
        ${kreis({ class: 'z-spur' })}
        ${anteil > 0 && kreis({
          class: 'z-wert',
          'stroke-linecap': 'round',
          'stroke-dasharray': `${umfang * anteil} ${umfang}`,
          transform: `rotate(-90 ${mitte} ${mitte})`,
        })}
      </svg>
      ${ziel.erreichtAm
        ? html`<${Icon} name="check" groesse=${gross ? 46 : 24} strich=${2.2} />`
        : html`<b>${f.gesamt ? html`${prozent(f.erledigt, f.gesamt)}<small>%</small>` : '–'}</b>`}
    </span>
  `;
}

// ---------- Alle Ziele ----------

function ZielKachel({ ziel }) {
  const f = ziele.fortschritt(ziel);
  const kategorie = kategorieVon(ziel);
  const anzahlHabits = ziele.habitsVon(ziel).length;
  const rest = ziele.restText(ziel);
  let stand = `${f.erledigt} von ${f.gesamt}`;
  if (!f.gesamt) stand = anzahlHabits ? `${anzahlHabits} ${anzahlHabits === 1 ? 'Habit' : 'Habits'}` : 'Noch leer';
  if (ziel.erreichtAm) stand = `${satzanfang(erreichtWann(ziel))} erreicht`;
  return html`
    <li data-lang=${`ziel:${ziel.id}`}>
      <button class="l-kachel z-kachel" type="button" onClick=${() => geheZu(`ziel/${ziel.id}`)}>
        <${Ring} ziel=${ziel} f=${f} />
        <strong>${ziel.titel}</strong>
        ${kategorie && html`<span class="l-kachel-kategorie"><${Tupfer} kategorie=${kategorie} />${kategorie.name}</span>`}
        <span class="z-fuss"><span>
          <span>${stand}</span>
          ${rest && html`<span class=${ziele.istUeberfaellig(ziel) ? 'warnung' : ''}>${rest}</span>`}
        </span></span>
      </button>
    </li>
  `;
}

export function Ziele({ zurueck }) {
  useDaten();
  const [neu, setNeu] = useState(false);
  const liste = ziele.alle();
  const offene = liste.filter((z) => !z.erreichtAm);
  const erreichte = liste.filter((z) => z.erreichtAm).sort((a, b) => (a.erreichtAm < b.erreichtAm ? 1 : -1));
  const kacheln = (auswahl) => html`<ul class="l-kacheln">${auswahl.map((z) => html`<${ZielKachel} key=${z.id} ziel=${z} />`)}</ul>`;

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Ziele" zurueck=${zurueck} />

      ${!liste.length && html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="target" groesse=${28} strich=${1.4} /></span>
          <h2>Noch kein Ziel</h2>
          <p class="text-leise">
            Ein Ziel bündelt, was dich langfristig dorthin bringt: Listen, einzelne Aufgaben und Habits.
            Der Fortschritt ergibt sich aus den erledigten Aufgaben.
          </p>
          <button class="knopf" type="button" onClick=${() => setNeu(true)}><${Icon} name="plus" /> Ziel anlegen</button>
        </section>
      `}

      ${offene.length > 0 && kacheln(offene)}
      ${erreichte.length > 0 && html`
        <section class="z-erreicht">
          <h2>Erreicht</h2>
          ${kacheln(erreichte)}
        </section>
      `}

      ${liste.length > 0 && html`
        <button class="knopf-plus" type="button" aria-label="Ziel anlegen" onClick=${() => setNeu(true)}>
          <${Icon} name="plus" groesse=${26} />
        </button>
      `}
      ${neu && html`<${ZielBlatt} onSchliessen=${() => setNeu(false)} />`}
    </div>
  `;
}

// ---------- Ziel anlegen und bearbeiten ----------

registriere('ziel', { bearbeiten: (z) => oeffneBlatt((zu) => html`<${ZielBlatt} ziel=${z} onSchliessen=${zu} />`) });

function ZielBlatt({ ziel = null, onSchliessen }) {
  const [titel, setTitel] = useState(ziel ? ziel.titel : '');
  const [kategorieId, setKategorieId] = useState(ziel ? ziel.kategorieId : null);
  const [zieldatum, setZieldatum] = useState(ziel ? ziel.zieldatum || '' : '');
  const [fehler, setFehler] = useState('');
  const kategorien = store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = titel.trim();
    if (!sauber) {
      setFehler('Gib dem Ziel einen Titel.');
      return;
    }
    const felder = { titel: sauber, kategorieId, zieldatum: zieldatum || null };
    if (ziel) {
      store.aendern(ziel.id, felder);
      onSchliessen();
    } else {
      const neu = ziele.neu(felder);
      onSchliessen();
      geheZu(`ziel/${neu.id}`);
    }
  };

  const fuss = html`
    <div class="fuss-stapel">
      ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
      <button class="knopf breit" type="button" onClick=${speichern}>${ziel ? 'Änderungen speichern' : 'Ziel anlegen'}</button>
    </div>
  `;

  return html`
    <${Blatt} titel=${ziel ? 'Ziel bearbeiten' : 'Neues Ziel'} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <form onSubmit=${speichern}>
          <input class="feld gross" type="text" maxlength="100" enterkeyhint="done" aria-label="Titel des Ziels"
            placeholder="zum Beispiel Hausarbeit abgeben" value=${titel} onInput=${(e) => { setTitel(e.target.value); setFehler(''); }} />
        </form>
        <label class="feld-gruppe">
          <span>Kategorie</span>
          <select class="feld" value=${kategorieId || ''} onChange=${(e) => setKategorieId(e.target.value || null)}>
            <option value="">Keine Kategorie</option>
            ${kategorien.map((k) => html`<option value=${k.id}>${k.name}</option>`)}
          </select>
        </label>
        <label class="feld-gruppe">
          <span>Zieldatum (wenn du eines hast)</span>
          <input class="feld" type="date" value=${zieldatum} onInput=${(e) => setZieldatum(e.target.value)} />
        </label>
        ${zieldatum && html`<button class="knopf-text" type="button" onClick=${() => setZieldatum('')}>Ohne Zieldatum</button>`}
        ${!ziel && html`<p class="feld-hinweis">Listen, Aufgaben und Habits verknüpfst du im nächsten Schritt auf der Seite des Ziels.</p>`}
      </div>
    <//>
  `;
}

// ---------- Auswahl zum Verknüpfen ----------
//   eintraege – [{ id, name, text }]
//   gewaehlt  – Liste der verknüpften IDs
//   onFertig  – bekommt die neue Liste der IDs

function AuswahlBlatt({ titel, leerText, eintraege, gewaehlt, onFertig, onSchliessen }) {
  const [wahl, setWahl] = useState(gewaehlt.filter((id) => eintraege.some((e) => e.id === id)));
  const [suche, setSuche] = useState('');
  const woerter = suche.toLowerCase().split(/\s+/).filter(Boolean);
  const sichtbar = eintraege.filter((e) => woerter.every((w) => `${e.name} ${e.text || ''}`.toLowerCase().includes(w)));
  const schalte = (id) => setWahl(wahl.includes(id) ? wahl.filter((x) => x !== id) : [...wahl, id]);

  const fuss = html`
    <button class="knopf breit" type="button" onClick=${() => { onFertig(wahl); onSchliessen(); }}>
      Übernehmen${wahl.length ? ` (${wahl.length})` : ''}
    </button>
  `;

  return html`
    <${Blatt} titel=${titel} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        ${eintraege.length > 7 && html`
          <input class="feld" type="search" autocomplete="off" aria-label="Liste durchsuchen" placeholder="Suchen" value=${suche}
            onInput=${(e) => setSuche(e.target.value)} />
        `}
        ${!eintraege.length && html`<p class="text-leise">${leerText}</p>`}
        ${eintraege.length > 0 && !sichtbar.length && html`<p class="text-leise">Nichts gefunden.</p>`}
        ${sichtbar.length > 0 && html`
          <ul class="gruppe auswahl">
            ${sichtbar.map((e) => html`
              <li key=${e.id}>
                <button type="button" class="auswahl-zeile" role="checkbox" aria-checked=${wahl.includes(e.id)} onClick=${() => schalte(e.id)}>
                  <span class="haken-kreis">${wahl.includes(e.id) && html`<${Icon} name="check" groesse=${15} strich=${2.6} />`}</span>
                  <span class="zeile-text">
                    <strong>${e.name}</strong>
                    ${e.text && html`<span>${e.text}</span>`}
                  </span>
                </button>
              </li>
            `)}
          </ul>
        `}
      </div>
    <//>
  `;
}

// ---------- Ein Ziel ----------

export function Ziel({ teil, zurueck }) {
  useDaten();
  const [bearbeiten, setBearbeiten] = useState(false);
  const [auswahl, setAuswahl] = useState(null); // null | 'projekte' | 'aufgaben' | 'habits'
  const ziel = teil ? store.hole(teil) : null;

  if (!ziel || ziel.geloeschtAm || ziel.typ !== 'ziel') {
    return html`
      <div class="seite karten">
        <section class="leer">
          <h2>Dieses Ziel gibt es nicht mehr</h2>
          <button class="knopf" type="button" onClick=${() => geheZu('ziele')}>Zu den Zielen</button>
        </section>
      </div>
    `;
  }

  const kategorie = kategorieVon(ziel);
  const rest = ziele.restText(ziel);
  const datum = ziel.zieldatum && rest !== 'bis heute' ? `bis ${datumKurz(datumAusText(ziel.zieldatum))}` : null;

  const mehr = async () => {
    const wahl = await waehle({
      titel: ziel.titel,
      optionen: [
        { wert: 'bearbeiten', name: 'Bearbeiten', art: 'leise' },
        { wert: 'loeschen', name: 'Ziel löschen', art: 'leise gefahr-text' },
      ],
    });
    if (wahl === 'bearbeiten') setBearbeiten(true);
    if (wahl === 'loeschen' && await loescheZiel(ziel)) geheZu('ziele');
  };

  return html`
    <div class="seite karten z-seite">
      <${SeitenKopf} titel=${ziel.titel} zurueck=${zurueck} angaben=${[
        kategorie && html`<${Tupfer} kategorie=${kategorie} />${kategorie.name}`,
        datum,
        rest && html`<span class=${ziele.istUeberfaellig(ziel) ? 'warnung' : ''}>${rest}</span>`,
        !ziel.zieldatum && 'Ohne Zieldatum',
      ]}>
        <button class="kopf-zurueck" type="button" aria-label="Mehr: bearbeiten, löschen" onClick=${mehr}><${Icon} name="ellipsis" groesse=${20} /></button>
      <//>

      <${Stand} ziel=${ziel} />
      <${ZielListen} ziel=${ziel} onWaehlen=${() => setAuswahl('projekte')} />
      <${ZielAufgaben} ziel=${ziel} onWaehlen=${() => setAuswahl('aufgaben')} />
      <${ZielHabits} ziel=${ziel} onWaehlen=${() => setAuswahl('habits')} />

      ${bearbeiten && html`<${ZielBlatt} ziel=${ziel} onSchliessen=${() => setBearbeiten(false)} />`}
      ${auswahl && html`<${Verknuepfen} ziel=${ziel} art=${auswahl} onSchliessen=${() => setAuswahl(null)} />`}
    </div>
  `;
}

// Großer Ring, daneben der Stand in Worten und der Knopf „Als erreicht markieren“.
// Sind alle Aufgaben erledigt, wird der Knopf schwarz.
function Stand({ ziel }) {
  const f = ziele.fortschritt(ziel);
  const alles = f.gesamt > 0 && f.erledigt === f.gesamt;
  const einheit = f.gesamt === 1 ? 'Aufgabe' : 'Aufgaben';
  let titel = `${f.erledigt} von ${f.gesamt}`;
  let zeilen = [`${einheit} erledigt`];
  if (!f.gesamt) {
    titel = '0 Aufgaben';
    zeilen = ['Verknüpfe unten eine Liste oder einzelne Aufgaben.'];
  }
  if (ziel.erreichtAm) {
    titel = 'Erreicht';
    zeilen = [satzanfang(erreichtWann(ziel)), f.gesamt > 0 && `${f.erledigt} von ${f.gesamt} ${einheit} erledigt`];
  }
  return html`
    <section class="abschnitt z-stand">
      <${Ring} ziel=${ziel} f=${f} gross=${true} />
      <div>
        <strong>${titel}</strong>
        ${zeilen.map((zeile) => zeile && html`<p>${zeile}</p>`)}
        ${ziel.erreichtAm ? html`
          <button class="zeilen-knopf" type="button" onClick=${() => ziele.setzeErreicht(ziel, false)}>Wieder öffnen</button>
        ` : html`
          <button class=${`zeilen-knopf ${alles ? 'schwarz' : ''}`} type="button"
            onClick=${() => { ziele.setzeErreicht(ziel, true); melde(`„${ziel.titel}“ erreicht`); }}>Als erreicht markieren</button>
        `}
      </div>
    </section>
  `;
}

// Kopf einer Karte: Name, Anzahl und „Wählen“
function KartenKopf({ name, zahl, onWaehlen }) {
  return html`
    <div class="abschnitt-kopf">
      <h2>${name}</h2>
      <span class="kopf-rechts">
        ${zahl && html`<span>${zahl}</span>`}
        <button class="zeilen-knopf" type="button" aria-label=${`${name} wählen`} onClick=${onWaehlen}>Wählen</button>
      </span>
    </div>
  `;
}

// Zeile, die zu einer Liste oder einem Habit führt
function Verweis({ eintrag, icon, route, children }) {
  const kategorie = kategorieVon(eintrag);
  return html`
    <li class="zeile">
      <button class="zeile-haupt" type="button" onClick=${() => geheZu(`${route}/${eintrag.id}`)}>
        <span class="l-icon klein" style=${kategorie ? `--k:${kategorie.farbe}` : null}><${Icon} name=${eintrag.icon || icon} groesse=${18} /></span>
        <span class="zeile-text"><strong>${eintrag.name}</strong>${children}</span>
        <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
      </button>
    </li>
  `;
}

function ZielListen({ ziel, onWaehlen }) {
  const projekte = ziele.projekteVon(ziel);
  return html`
    <section class="abschnitt">
      <${KartenKopf} name="Listen und Projekte" zahl=${projekte.length || null} onWaehlen=${onWaehlen} />
      ${projekte.length ? html`
        <ul class="gruppe">
          ${projekte.map((p) => {
            const liste = ziele.aufgabenImProjekt(p);
            const fertig = liste.filter((a) => a.erledigtAm).length;
            return html`
              <${Verweis} key=${p.id} eintrag=${p} icon="list-checks" route="liste">
                <span>${liste.length ? `${fertig} von ${liste.length} erledigt` : 'Noch keine Aufgaben'}</span>
              <//>
            `;
          })}
        </ul>
      ` : html`<p class="leer-zeile">Alle Aufgaben darin zählen zum Fortschritt.</p>`}
    </section>
  `;
}

function ZielAufgaben({ ziel, onWaehlen }) {
  const alle = ziele.einzelAufgaben(ziel);
  const offene = aufgaben.sortiere(alle.filter((a) => !a.erledigtAm));
  const fertige = alle.filter((a) => a.erledigtAm);
  const neueAufgabe = () => oeffneAufgabe({
    vorgaben: { kategorieId: ziel.kategorieId },
    beiAngelegt: (neu) => store.aendern(ziel.id, { aufgabenIds: [...(store.hole(ziel.id).aufgabenIds || []), neu.id] }),
  });
  return html`
    <section class="abschnitt">
      <${KartenKopf} name="Einzelne Aufgaben" zahl=${alle.length ? `${fertige.length}/${alle.length}` : null} onWaehlen=${onWaehlen} />
      ${alle.length > 0 && html`
        <ul class="gruppe">
          ${[...offene, ...fertige].map((a) => html`<${AufgabeZeile} key=${a.id} aufgabe=${a} zeigeDatum=${true} />`)}
        </ul>
      `}
      <button class="z-neu" type="button" onClick=${neueAufgabe}><${Icon} name="plus" groesse=${20} /> Neue Aufgabe für dieses Ziel</button>
    </section>
  `;
}

function ZielHabits({ ziel, onWaehlen }) {
  const liste = ziele.habitsVon(ziel);
  return html`
    <section class="abschnitt">
      <${KartenKopf} name="Habits" zahl=${liste.length || null} onWaehlen=${onWaehlen} />
      ${liste.length ? html`
        <ul class="gruppe">
          ${liste.map((h) => {
            const q = habits.quote(h);
            const s = habits.streak(h);
            return html`
              <${Verweis} key=${h.id} eintrag=${h} icon="flame" route="habit">
                <${Angaben} teile=${[
                  html`<span class=${s.aktuell ? 'gold' : ''}><${Icon} name="flame" groesse=${13} /> ${s.text}</span>`,
                  q ? `Quote ${Math.round(q.anteil * 100)} %` : 'Quote noch offen',
                ]} />
              <//>
            `;
          })}
        </ul>
      ` : html`<p class="leer-zeile">Habits zählen nicht zum Fortschritt.</p>`}
    </section>
  `;
}

// Fenster zum Verknüpfen von Listen, Aufgaben oder Habits
function Verknuepfen({ ziel, art, onSchliessen }) {
  if (art === 'projekte') {
    const eintraege = store.liste('projekt')
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
      .map((p) => {
        const liste = ziele.aufgabenImProjekt(p);
        return { id: p.id, name: p.name, text: liste.length ? `${liste.filter((a) => a.erledigtAm).length} von ${liste.length} erledigt` : 'Noch leer' };
      });
    return html`
      <${AuswahlBlatt} titel="Listen und Projekte wählen" leerText="Es gibt noch keine Liste. Du legst sie unter Aufgaben, Listen an."
        eintraege=${eintraege} gewaehlt=${ziel.projektIds || []}
        onFertig=${(ids) => store.aendern(ziel.id, { projektIds: ids })} onSchliessen=${onSchliessen} />
    `;
  }
  if (art === 'aufgaben') {
    const verknuepft = new Set(ziel.aufgabenIds || []);
    const eintraege = aufgaben.sortiere(aufgaben.alleAufgaben().filter((a) => !a.erledigtAm || verknuepft.has(a.id)))
      .map((a) => {
        const liste = aufgaben.projektVon(a);
        return { id: a.id, name: a.titel, text: [a.erledigtAm ? 'Erledigt' : null, a.plandatum ? tagLesbar(a.plandatum) : 'Ohne Datum', liste ? liste.name : null].filter(Boolean).join(', ') };
      });
    return html`
      <${AuswahlBlatt} titel="Aufgaben wählen" leerText="Es gibt noch keine offene Aufgabe."
        eintraege=${eintraege} gewaehlt=${ziel.aufgabenIds || []}
        onFertig=${(ids) => store.aendern(ziel.id, { aufgabenIds: ids })} onSchliessen=${onSchliessen} />
    `;
  }
  return html`
    <${AuswahlBlatt} titel="Habits wählen" leerText="Es gibt noch kein Habit. Du legst es unter Übersicht, Habits an."
      eintraege=${habits.alle().map((h) => ({ id: h.id, name: h.name, text: habits.frequenzText(h) }))} gewaehlt=${ziel.habitIds || []}
      onFertig=${(ids) => store.aendern(ziel.id, { habitIds: ids })} onSchliessen=${onSchliessen} />
  `;
}
