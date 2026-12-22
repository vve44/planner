// Treffer der Suche über Listen, Aufgaben, Termine, Notizen, Habits und Ziele.
// Von gesperrten Notizen wird nur der Titel durchsucht und gezeigt.
// Das Suchfeld selbst steht seit 10.5.0 oben in der Übersicht (uebersicht.js).

import { html, useState, Fragment } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { oeffneAufgabe } from '../bausteine/aufgabe-blatt.js';
import { TerminBlatt } from '../bausteine/termin-blatt.js';
import { useDaten, geheZu } from '../haken.js';
import * as aufgaben from '../aufgaben.js';
import * as termine from '../termine.js';
import * as notizen from '../notizen.js';
import * as habits from '../habits.js';
import * as ziele from '../ziele.js';
import { tagLesbar } from '../hilfen.js';

const MINDESTENS = 2; // ab so vielen Zeichen wird gesucht

function enthaelt(texte, woerter) {
  const alles = texte.filter(Boolean).join('\n').toLowerCase();
  return woerter.every((w) => alles.includes(w));
}

function suche(text) {
  const woerter = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!woerter.length) return null;

  const gefundeneListen = aufgaben.projekte().filter((p) => enthaelt([p.name], woerter));

  const gefundeneAufgaben = aufgaben.alleAufgaben()
    .filter((a) => enthaelt([a.titel, a.notiz, ...(a.unteraufgaben || []).map((p) => p.text), ...(a.checkliste || []).map((p) => p.text)], woerter))
    .sort((a, b) => Number(Boolean(a.erledigtAm)) - Number(Boolean(b.erledigtAm)) || (a.geaendertAm < b.geaendertAm ? 1 : -1));

  const gefundeneTermine = termine.alle()
    .filter((t) => enthaelt([t.titel], woerter))
    .sort((a, b) => (a.datum < b.datum ? 1 : -1));

  const gefundeneNotizen = notizen.alle()
    .filter((n) => enthaelt(notizen.istGesperrt(n) ? [n.titel] : [n.titel, notizen.textVon(n), n.einheit], woerter))
    .sort((a, b) => (a.geaendertAm < b.geaendertAm ? 1 : -1));

  const gefundeneHabits = habits.alle().filter((h) => enthaelt([h.name, h.menge ? h.menge.einheit : ''], woerter));

  const gefundeneZiele = ziele.alle().filter((z) => enthaelt([z.titel], woerter));

  return {
    listen: gefundeneListen, aufgaben: gefundeneAufgaben, termine: gefundeneTermine,
    notizen: gefundeneNotizen, habits: gefundeneHabits, ziele: gefundeneZiele,
  };
}

function Treffer({ icon, titel, text, blass = false, lang = null, onClick }) {
  return html`
    <li class="zeile" data-lang=${lang}>
      <button class=${`zeile-haupt ${blass ? 'blass' : ''}`} type="button" onClick=${onClick}>
        <span class="listen-icon"><${Icon} name=${icon} groesse=${20} /></span>
        <span class="zeile-text">
          <strong>${titel}</strong>
          ${text && html`<span class="einzeilig">${text}</span>`}
        </span>
        <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
      </button>
    </li>
  `;
}

//   text        – der Suchbegriff
//   onVerlassen – wird aufgerufen, bevor ein Treffer eine andere Seite öffnet
export function SuchErgebnis({ text, onVerlassen }) {
  useDaten();
  const [termin, setTermin] = useState(null);

  const ergebnis = text.trim().length >= MINDESTENS ? suche(text) : null;
  const anzahl = ergebnis ? Object.values(ergebnis).reduce((summe, liste) => summe + liste.length, 0) : 0;

  const oeffne = (route) => {
    onVerlassen();
    geheZu(route);
  };

  const listeText = (p) => {
    const offen = aufgaben.alleAufgaben().filter((a) => a.projektId === p.id && !a.erledigtAm).length;
    return offen ? `${offen} offen` : 'Nichts offen';
  };

  const aufgabeText = (a) => {
    const teile = [];
    if (a.erledigtAm) teile.push('Erledigt');
    if (a.plandatum) teile.push(tagLesbar(a.plandatum));
    const liste = aufgaben.projektVon(a);
    if (liste) teile.push(liste.name);
    return teile.join(', ');
  };

  const terminText = (t) => {
    const teile = [tagLesbar(t.datum)];
    if (!t.ganztaegig && t.von) teile.push(`${t.von} Uhr`);
    const wiederholung = termine.wiederholungText(t.wiederholung);
    if (wiederholung) teile.push(wiederholung);
    return teile.join(', ');
  };

  const notizText = (n) => {
    if (notizen.istGesperrt(n)) return 'Gesperrt';
    if (n.art === 'tracker') return 'Messwert-Tracker';
    return notizen.auszug(n);
  };

  const gruppen = ergebnis ? [
    { name: 'Listen', liste: ergebnis.listen.map((p) => html`
      <${Treffer} key=${p.id} lang=${`projekt:${p.id}`} icon=${p.icon || 'list'} titel=${p.name} text=${listeText(p)} onClick=${() => oeffne(`liste/${p.id}`)} />`) },
    { name: 'Aufgaben', liste: ergebnis.aufgaben.map((a) => html`
      <${Treffer} key=${a.id} lang=${`aufgabe:${a.id}`} icon=${a.erledigtAm ? 'circle-check' : 'circle'} titel=${a.titel} text=${aufgabeText(a)} blass=${Boolean(a.erledigtAm)}
        onClick=${() => oeffneAufgabe({ id: a.id })} />`) },
    { name: 'Termine', liste: ergebnis.termine.map((t) => html`
      <${Treffer} key=${t.id} lang=${`termin:${t.id}:${t.datum}`} icon="calendar" titel=${t.titel} text=${terminText(t)} onClick=${() => setTermin({ id: t.id, start: t.datum })} />`) },
    { name: 'Notizen', liste: ergebnis.notizen.map((n) => html`
      <${Treffer} key=${n.id} lang=${`notiz:${n.id}`} icon=${notizen.istGesperrt(n) ? 'lock' : n.art === 'tracker' ? 'chart-line' : 'file-text'} titel=${n.titel} text=${notizText(n)}
        onClick=${() => oeffne(`notiz/${n.id}`)} />`) },
    { name: 'Habits', liste: ergebnis.habits.map((h) => html`
      <${Treffer} key=${h.id} lang=${`habit:${h.id}`} icon=${h.icon || 'flame'} titel=${h.name} text=${habits.frequenzText(h)} onClick=${() => oeffne(`habit/${h.id}`)} />`) },
    { name: 'Ziele', liste: ergebnis.ziele.map((z) => {
      const f = ziele.fortschritt(z);
      const text = [z.erreichtAm ? 'Erreicht' : null, f.gesamt ? `${f.erledigt} von ${f.gesamt} Aufgaben erledigt` : null, ziele.fristText(z) || null].filter(Boolean).join(', ');
      return html`<${Treffer} key=${z.id} lang=${`ziel:${z.id}`} icon="target" titel=${z.titel} text=${text} blass=${Boolean(z.erreichtAm)} onClick=${() => oeffne(`ziel/${z.id}`)} />`;
    }) },
  ].filter((g) => g.liste.length) : [];

  return html`
    <${Fragment}>
      ${!ergebnis && html`
        <p class="text-leise seite-text">
          Gib mindestens zwei Zeichen ein. Durchsucht werden Titel und Inhalte. Von gesperrten Notizen nur der Titel.
        </p>
      `}
      ${ergebnis && html`
        <p class="text-leise seite-text" role="status">${anzahl ? `${anzahl} Treffer` : `Nichts gefunden für „${text.trim()}“.`}</p>
      `}

      ${gruppen.map((g) => html`
        <section class="abschnitt" key=${g.name}>
          <div class="abschnitt-kopf"><h2>${g.name}</h2><span>${g.liste.length}</span></div>
          <ul class="gruppe">${g.liste}</ul>
        </section>
      `)}

      ${termin && html`<${TerminBlatt} key=${termin.id} offen=${termin} onSchliessen=${() => setTermin(null)} />`}
    <//>
  `;
}
