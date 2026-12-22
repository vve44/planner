// Bausteine für Habits: die Zeile in Listen, die Kreise der Wochenansicht, Mengen zum Antippen
// und das Fenster für einen einzelnen Tag (abhaken, Teilmengen eintragen, auslassen).

import { html, useState, useRef } from '../../bibliothek/preact-htm.js';
import { Icon } from './icon.js';
import { Angaben } from './karten-teile.js';
import { Blatt, melde, oeffneBlatt } from './fenster.js';
import { registriere } from './lang-druck.js';
import { geheZu, useDaten } from '../haken.js';
import * as store from '../store.js';
import * as habits from '../habits.js';
import { heute, tagAusfuehrlich, tagLesbar, tagImSatz } from '../hilfen.js';

// Ring mit dem Fortschritt einer angefangenen Menge
function MengenRing({ anteil, klasse }) {
  const umfang = 2 * Math.PI * 10.5;
  return html`
    <svg class=${klasse} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#f5f5f7" stroke="var(--zart-2)" stroke-width="3" />
      ${anteil > 0 && html`
        <circle cx="12" cy="12" r="10.5" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round"
          stroke-dasharray=${`${umfang * Math.min(1, anteil)} ${umfang}`} transform="rotate(-90 12 12)" />
      `}
    </svg>
  `;
}

// ---------- Woche ----------

const ZEICHEN_TEXT = {
  erledigt: 'erledigt', teil: 'angefangen', ruhe: 'Ruhetag', offen: 'offen', verpasst: 'nicht erledigt', kommt: 'steht noch an', nichts: 'nicht dran',
};

// Ein Tag eines Habits als Kreis. Antippen hakt ab oder nimmt zurück, bei Mengen öffnet sich das Fenster
// für den Tag. Gedrückt halten öffnet dieses Fenster immer, dort lässt sich der Tag auch auslassen.
//   kopf – Buchstabe des Wochentags über dem Kreis (auf der Seite eines Habits)
export function TagKreis({ habit, tag, kopf = null }) {
  const heuteTag = heute();
  const zeichen = habits.zeichenAm(habit, tag, heuteTag);
  const kommend = tag > heuteTag;
  const tippe = () => {
    if (habit.menge) oeffneTag(habit, tag);
    else habits.schalteErledigt(habit, tag);
  };
  return html`
    <button class=${`h-tag ${tag === heuteTag ? 'heute' : ''}`} type="button" disabled=${kommend}
      data-lang=${kommend ? null : `habitTag:${habit.id}:${tag}`}
      aria-label=${`${habit.name}, ${tagAusfuehrlich(tag)}: ${ZEICHEN_TEXT[zeichen]}`} onClick=${tippe}>
      ${kopf && html`<span>${kopf}</span>`}
      ${zeichen === 'teil'
        ? html`<${MengenRing} klasse="h-kreis" anteil=${habits.wertAm(habit, tag) / habits.tagesziel(habit)} />`
        : html`<i class=${`h-kreis ${zeichen}`}>${zeichen === 'erledigt' && html`<${Icon} name="check" groesse=${14} strich=${2.6} />`}</i>`}
    </button>
  `;
}

// Öffnet das Fenster für einen Tag. So kommt man auch mit langem Drücken auf einen Kreis dorthin.
const oeffneTag = (habit, tag) => oeffneBlatt((zu) => html`<${HabitTagBlatt} habitId=${habit.id} tag=${tag} onSchliessen=${zu} />`);
registriere('habitTag', { menue: (id, [tag]) => { const habit = store.hole(id); if (habit && !habit.geloeschtAm) oeffneTag(habit, tag); } });

// ---------- Mengen zum Antippen ----------

const HOECHSTENS = 12;

// Lässt sich die Menge mit einem Symbol je Einheit zeigen? Nur bei kleinen, ganzen Tageszielen.
export function mitSymbolen(habit) {
  return Boolean(habit.menge) && Number.isInteger(habit.menge.ziel) && habit.menge.ziel >= 2 && habit.menge.ziel <= HOECHSTENS;
}

// Je Einheit ein Symbol, zum Beispiel acht Tropfen für acht Gläser. Antippen füllt bis zu dieser Stelle,
// Antippen des letzten gefüllten nimmt eine Einheit zurück.
export function MengenSymbole({ habit, tag, nurLesen = false }) {
  const wert = habits.wertAm(habit, tag);
  const einheit = habit.menge.einheit || 'Einheiten';
  return html`
    <div class=${`h-symbole ${habit.icon === 'droplet' ? 'wasser' : ''}`} role="group" aria-label=${`${habit.name}: ${habits.mengeText(habit, wert)}`}>
      ${Array.from({ length: habit.menge.ziel }, (_, i) => i + 1).map((n) => html`
        <button key=${n} type="button" class=${n <= wert ? 'an' : ''} disabled=${nurLesen} aria-pressed=${n <= wert}
          aria-label=${`${n} ${einheit}`} onClick=${() => habits.setzeWert(habit, tag, n === wert ? n - 1 : n)}>
          <${Icon} name=${habit.icon || 'droplet'} groesse=${26} strich=${1.5} />
        </button>
      `)}
    </div>
  `;
}

// ---------- Zeile im Tab „Heute“ ----------

// Ein Habit als Zeile: Haken oder Mengenring, Name, Streak und Stand, rechts „Auslassen“.
// Kleine Mengen stehen darunter zum Antippen.
//   tag       – für welchen Tag die Zeile gilt (normalerweise heute)
//   nurLesen  – nichts abhaken (kommende Tage)
export function HabitZeile({ habit, tag = heute(), nurLesen = false }) {
  const [tagOffen, setTagOffen] = useState(false);
  const lage = habits.lageAm(habit, tag);
  const erledigt = lage === 'erledigt';
  const wert = habits.wertAm(habit, tag);
  const stand = habits.periodenStand(habit, tag);
  const s = habits.streak(habit, tag);
  const gedaempft = lage === 'ausgelassen' || lage === 'zielErreicht' || lage === 'ruht' || lage === 'frei';
  const istHeute = tag === heute();

  const haken = () => {
    if (habit.menge) setTagOffen(true);
    else habits.schalteErledigt(habit, tag);
  };

  const auslassen = () => {
    const an = lage !== 'ausgelassen';
    habits.setzeAusgelassen(habit, tag, an);
    if (an) {
      melde(`„${habit.name}“ ${istHeute ? 'für heute' : tagImSatz(tag)} ausgelassen. Die Streak bleibt.`, {
        aktion: 'Rückgängig',
        beiAktion: () => habits.setzeAusgelassen(habit, tag, false),
      });
    }
  };

  let hinweis = null;
  if (lage === 'ausgelassen') hinweis = istHeute ? 'Heute ausgelassen' : 'Ausgelassen';
  else if (lage === 'zielErreicht') hinweis = stand.wort === 'diese Woche' ? 'Wochenziel erreicht' : 'Monatsziel erreicht';
  else if (lage === 'ruht') hinweis = habits.istPausiert(habit) ? 'Pausiert' : 'Ruht im Urlaub';
  else if (lage === 'frei') {
    const dran = habits.naechstesMal(habit, tag);
    hinweis = dran ? `Wieder dran: ${tagLesbar(dran)}` : istHeute ? 'Heute nicht dran' : 'Nicht dran';
  }

  return html`
    <li class=${`aufgabe habit ${erledigt ? 'erledigt' : ''} ${gedaempft ? 'gedaempft' : ''}`} data-lang=${`habit:${habit.id}`}>
      <div class="aufgabe-zeile">
        <button class="haken" type="button" aria-pressed=${erledigt}
          aria-label=${habit.menge
            ? `${habit.name}: Menge eintragen, bisher ${habits.mengeText(habit, wert)}`
            : erledigt ? `${habit.name}: Häkchen zurücknehmen` : `${habit.name} abhaken`}
          disabled=${nurLesen} onClick=${haken}>
          ${habit.menge && !erledigt
            ? html`<${MengenRing} klasse="mengen-kreis" anteil=${wert / habits.tagesziel(habit)} />`
            : html`<span class=${`haken-kreis ${erledigt ? 'voll' : ''}`}>${erledigt && html`<${Icon} name="check" groesse=${15} strich=${2.6} />`}</span>`}
        </button>

        <button class="aufgabe-haupt" type="button" aria-label=${`${habit.name}: Seite öffnen`} onClick=${() => geheZu(`habit/${habit.id}`)}>
          <span class="aufgabe-titel">
            ${habit.icon && html`<${Icon} name=${habit.icon} groesse=${18} />`}
            ${habit.name}
          </span>
          <${Angaben} teile=${[
            s.aktuell > 0 && html`<span class="gold"><${Icon} name="flame" groesse=${13} /> ${s.text}</span>`,
            habit.menge && habits.mengeText(habit, wert),
            stand && `${stand.ist}/${stand.soll} ${stand.wort}`,
            hinweis,
          ]} />
        </button>

        ${!nurLesen && (lage === 'offen' || lage === 'ausgelassen') && html`
          <span class="aufgabe-neben">
            <button type="button" aria-label=${lage === 'ausgelassen' ? `${habit.name}: Auslassen zurücknehmen` : `${habit.name} ${istHeute ? 'heute' : tagImSatz(tag)} auslassen`}
              onClick=${auslassen}>
              <${Icon} name=${lage === 'ausgelassen' ? 'undo-2' : 'skip-forward'} groesse=${19} />
            </button>
          </span>
        `}
      </div>
      ${mitSymbolen(habit) && lage !== 'ruht' && html`<${MengenSymbole} habit=${habit} tag=${tag} nurLesen=${nurLesen} />`}
      ${tagOffen && html`<${HabitTagBlatt} habitId=${habit.id} tag=${tag} onSchliessen=${() => setTagOffen(false)} />`}
    </li>
  `;
}

// Fenster für einen einzelnen Tag eines Habits: abhaken oder Menge eintragen, auslassen.
// Dient auch zum Nachtragen vergangener Tage (aus dem Verlauf heraus).
export function HabitTagBlatt({ habitId, tag, onSchliessen }) {
  useDaten();
  const habit = store.hole(habitId);
  const [eingabe, setEingabe] = useState('');
  const [fehler, setFehler] = useState('');
  const feld = useRef(null);
  const wert = habits.wertAm(habit, tag);
  const ziel = habits.tagesziel(habit);
  const erfuellt = habits.erfuelltAm(habit, tag);
  const eintrag = habits.eintragAm(habit, tag);
  const ausgelassen = Boolean(eintrag && eintrag.ausgelassen);
  const ruht = habits.ruhtAm(habit, tag);
  const einheit = habit.menge && habit.menge.einheit ? ` ${habit.menge.einheit}` : '';

  const hinzu = (e) => {
    e.preventDefault();
    const zahl = Number(eingabe.trim().replace(',', '.'));
    if (!eingabe.trim() || !Number.isFinite(zahl) || zahl <= 0) {
      setFehler('Gib eine Zahl größer als 0 ein.');
      return;
    }
    habits.addiere(habit, tag, zahl);
    setEingabe('');
    setFehler('');
    if (feld.current) feld.current.focus();
  };

  const fuss = html`<button class="knopf breit" type="button" onClick=${onSchliessen}>Fertig</button>`;

  return html`
    <${Blatt} titel=${habit.name} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <p class="text-leise">${tagAusfuehrlich(tag)}${tag === heute() ? ' (heute)' : ''}</p>

        ${habit.menge ? html`
          <div class="menge-stand" aria-live="polite">
            <p><strong>${habits.zahlText(wert)}</strong> von ${habits.zahlText(ziel)}${einheit}</p>
            ${mitSymbolen(habit)
              ? html`<${MengenSymbole} habit=${habit} tag=${tag} />`
              : html`<div class="menge-balken"><i style=${`width:${Math.min(100, (wert / ziel) * 100)}%`}></i></div>`}
            ${erfuellt && html`<p class="menge-fertig"><${Icon} name="check" groesse=${16} strich=${2.6} /> Tagesziel erreicht</p>`}
          </div>

          <div class="feld-gruppe">
            <span id="menge-name">Menge hinzufügen</span>
            <form class="schnell-eingabe" onSubmit=${hinzu}>
              <input ref=${feld} class="feld" type="text" inputmode="decimal" enterkeyhint="done" aria-labelledby="menge-name"
                placeholder=${`zum Beispiel 2${einheit}`} value=${eingabe}
                onInput=${(e) => { setEingabe(e.target.value); setFehler(''); }} />
              <button class="knopf" type="submit" aria-label="Menge hinzufügen"><${Icon} name="plus" /></button>
            </form>
            ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
            <div class="chips">
              <button type="button" class="chip" onClick=${() => habits.addiere(habit, tag, 1)}>+ 1</button>
              ${!erfuellt && html`<button type="button" class="chip" onClick=${() => habits.setzeWert(habit, tag, ziel)}>Tagesziel erreicht</button>`}
              ${wert > 0 && html`<button type="button" class="chip" onClick=${() => habits.setzeWert(habit, tag, 0)}>Auf 0 setzen</button>`}
            </div>
          </div>
        ` : html`
          <button class=${`knopf breit ${erfuellt ? 'leise' : ''}`} type="button" onClick=${() => habits.schalteErledigt(habit, tag)}>
            <${Icon} name=${erfuellt ? 'undo-2' : 'check'} groesse=${20} />
            ${erfuellt ? 'Erledigt. Häkchen zurücknehmen' : 'Als erledigt eintragen'}
          </button>
        `}

        <div class="feld-gruppe">
          <div class="schalter-zeile">
            <span id="auslassen-name">Diesen Tag auslassen</span>
            <button type="button" class="schalter" role="switch" aria-checked=${ausgelassen && !erfuellt} aria-labelledby="auslassen-name"
              disabled=${erfuellt} onClick=${() => habits.setzeAusgelassen(habit, tag, !ausgelassen)}></button>
          </div>
          <p class="feld-hinweis">
            ${erfuellt
              ? 'Der Tag ist erledigt und zählt für die Streak.'
              : 'Ein ausgelassener Tag bricht die Streak nicht und zählt auch nicht mit.'}
          </p>
          ${ruht && html`<p class="feld-hinweis">An diesem Tag ruht das Habit ohnehin (Pause oder Urlaub).</p>`}
        </div>
      </div>
    <//>
  `;
}
