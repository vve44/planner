// Habit-Bereich: alle Habits als Wochentabelle, Pausen und Urlaubszeiten,
// und je Habit eine Seite mit Streak, Woche, Verlauf (Heatmap) und Auswertung.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { Blatt, melde, waehle, oeffneBlatt } from '../bausteine/fenster.js';
import { loescheHabit, loescheUrlaub as loescheUrlaubEintrag } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { SeitenKopf, Tupfer } from '../bausteine/karten-teile.js';
import { TagKreis, MengenSymbole, mitSymbolen, HabitTagBlatt } from '../bausteine/habit-teile.js';
import { HabitBlatt } from '../bausteine/habit-blatt.js';
import { useDaten, geheZu } from '../haken.js';
import * as store from '../store.js';
import * as habits from '../habits.js';
import { heute, plusTage, montagVon, datumAusText, tagLesbar, tagImSatz, tagAusfuehrlich, spanneLesbar, datumKurz, wocheLesbar } from '../hilfen.js';

const WOCHENTAG_BUCHSTABEN = ['M', 'D', 'M', 'D', 'F', 'S', 'S'];
const wocheAb = (montag) => Array.from({ length: 7 }, (_, i) => plusTage(montag, i));

function kategorieVon(habit) {
  const k = habit.kategorieId ? store.hole(habit.kategorieId) : null;
  return k && !k.geloeschtAm ? k : null;
}

function HabitIcon({ habit }) {
  const kategorie = kategorieVon(habit);
  return html`<span class="l-icon klein" style=${kategorie ? `--k:${kategorie.farbe}` : ''}><${Icon} name=${habit.icon || 'flame'} groesse=${18} /></span>`;
}

// ---------- Alle Habits ----------

export function Habits({ zurueck }) {
  useDaten();
  const [neu, setNeu] = useState(false);
  const [urlaubOffen, setUrlaubOffen] = useState(null); // null | { neu: true } | { id }
  const [versatz, setVersatz] = useState(0); // 0 = diese Woche, 1 = die Woche davor …
  const tag = heute();
  const liste = habits.alle();
  const aktive = liste.filter((h) => !habits.istPausiert(h));
  const pausierte = liste.filter((h) => habits.istPausiert(h));
  const urlaub = habits.urlaubAm(tag);
  const urlaube = [...habits.urlaube()].reverse();

  if (!liste.length) {
    return html`
      <div class="seite karten">
        <${SeitenKopf} titel="Habits" zurueck=${zurueck} />
        <section class="leer">
          <span class="leer-icon"><${Icon} name="flame" groesse=${28} strich=${1.4} /></span>
          <h2>Noch kein Habit</h2>
          <p class="text-leise">
            Ein Habit ist eine Gewohnheit, die du regelmäßig abhakst, zum Beispiel täglich lesen,
            dreimal pro Woche Sport oder acht Gläser Wasser am Tag. Die App zählt deine Streak
            und zeigt dir den Verlauf.
          </p>
          <button class="knopf" type="button" onClick=${() => setNeu(true)}>
            <${Icon} name="plus" /> Habit anlegen
          </button>
        </section>
        ${neu && html`<${HabitBlatt} onSchliessen=${() => setNeu(false)} />`}
      </div>
    `;
  }

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Habits" zurueck=${zurueck}>
        ${versatz > 0 && html`<button class="d-pille" type="button" onClick=${() => setVersatz(0)}>Heute</button>`}
      <//>

      ${urlaub && html`
        <section class="karte hinweis-karte">
          <span class="karte-icon"><${Icon} name="tree-palm" /></span>
          <div>
            <h2>Urlaub bis ${tagLesbar(urlaub.bis)}</h2>
            <p>Alle Habits ruhen, die Streaks bleiben erhalten. Abhaken kannst du trotzdem.</p>
          </div>
        </section>
      `}

      ${aktive.length > 0 && html`
        <${WochenTafel} liste=${aktive} tag=${tag} montag=${plusTage(montagVon(tag), -7 * versatz)}
          onFrueher=${() => setVersatz(versatz + 1)} onSpaeter=${versatz > 0 ? () => setVersatz(versatz - 1) : null} />
      `}

      ${pausierte.length > 0 && html`
        <section class="abschnitt">
          <div class="abschnitt-kopf"><h2>Pausiert</h2><span>${pausierte.length}</span></div>
          <ul class="gruppe">
            ${pausierte.map((h) => html`
              <li class="zeile" key=${h.id} data-lang=${`habit:${h.id}`}>
                <button class="zeile-haupt" type="button" onClick=${() => geheZu(`habit/${h.id}`)}>
                  <${HabitIcon} habit=${h} />
                  <span class="zeile-text"><strong>${h.name}</strong><span>${seitWann(h)}</span></span>
                </button>
                <button class="zeilen-knopf" type="button" onClick=${() => { habits.setzeFort(h); melde(`„${h.name}“ läuft wieder.`); }}>Fortsetzen</button>
              </li>
            `)}
          </ul>
        </section>
      `}

      <section class="abschnitt">
        <div class="abschnitt-kopf">
          <h2>Urlaub</h2>
          <span class="kopf-rechts"><button class="zeilen-knopf" type="button" aria-label="Urlaub eintragen" onClick=${() => setUrlaubOffen({ neu: true })}>Eintragen</button></span>
        </div>
        ${urlaube.length ? html`
          <ul class="gruppe">
            ${urlaube.map((u) => html`
              <li class=${`zeile ${u.bis < tag ? 'vorbei' : ''}`} key=${u.id} data-lang=${`urlaub:${u.id}`}>
                <button class="zeile-haupt" type="button" onClick=${() => setUrlaubOffen({ id: u.id })}>
                  <span class="l-icon klein"><${Icon} name="tree-palm" groesse=${18} /></span>
                  <span class="zeile-text">
                    <strong>${u.von === u.bis ? datumKurz(datumAusText(u.von)) : spanneLesbar(u.von, u.bis)}</strong>
                    <span>${u.bis < tag ? 'Vorbei' : u.von <= tag ? 'Läuft gerade' : `Beginnt ${tagImSatz(u.von)}`}</span>
                  </span>
                </button>
                <span class="zeile-knoepfe">
                  <button class="knopf-rund" type="button" aria-label="Urlaub löschen" onClick=${() => loescheUrlaubEintrag(u)}>
                    <${Icon} name="trash-2" groesse=${19} />
                  </button>
                </span>
              </li>
            `)}
          </ul>
        ` : html`<p class="leer-zeile">Im Urlaub ruhen alle Habits. Die Streaks bleiben erhalten.</p>`}
      </section>

      <button class="knopf-plus" type="button" aria-label="Habit anlegen" onClick=${() => setNeu(true)}>
        <${Icon} name="plus" groesse=${26} />
      </button>

      ${neu && html`<${HabitBlatt} onSchliessen=${() => setNeu(false)} />`}
      ${urlaubOffen && html`<${UrlaubBlatt} offen=${urlaubOffen} onSchliessen=${() => setUrlaubOffen(null)} />`}
    </div>
  `;
}

// „seit heute“, „seit Do., 3.12.“
const seitWann = (habit) => `seit ${tagImSatz(habit.pausiertSeit).replace(/^am /, '')}`;

// Alle Habits einer Woche: je Zeile ein Habit, je Spalte ein Tag.
function WochenTafel({ liste, tag, montag, onFrueher, onSpaeter }) {
  const woche = wocheAb(montag);
  return html`
    <section class="abschnitt h-tafel">
      <div class="h-tafel-kopf">
        <button class="h-pfeil" type="button" aria-label="Woche davor" onClick=${onFrueher}><${Icon} name="chevron-left" groesse=${18} /></button>
        <h2>${wocheLesbar(montag)}</h2>
        <button class="h-pfeil" type="button" aria-label="Woche danach" disabled=${!onSpaeter} onClick=${onSpaeter}><${Icon} name="chevron-right" groesse=${18} /></button>
      </div>
      <div class="h-zeile h-tage" aria-hidden="true">
        <span></span>
        ${woche.map((d, i) => html`<span class=${d === tag ? 'heute' : ''}><small>${WOCHENTAG_BUCHSTABEN[i]}</small><b>${Number(d.slice(8))}</b></span>`)}
      </div>
      ${liste.map((habit) => html`
        <div class="h-zeile" key=${habit.id} data-lang=${`habit:${habit.id}`}>
          <button class="h-name" type="button" aria-label=${`${habit.name}: Seite öffnen`} onClick=${() => geheZu(`habit/${habit.id}`)}>
            <${HabitIcon} habit=${habit} />
            <span><strong>${habit.name}</strong><${Kurzstand} habit=${habit} tag=${tag} /></span>
          </button>
          ${woche.map((d) => html`<${TagKreis} key=${d} habit=${habit} tag=${d} />`)}
        </div>
      `)}
      <p class="h-hinweis">Antippen hakt einen Tag ab. Gedrückt halten: auslassen oder ändern.</p>
    </section>
  `;
}

// Unter dem Namen: die laufende Streak, sonst wie oft das Habit dran ist
function Kurzstand({ habit, tag }) {
  const s = habits.streak(habit, tag);
  const stand = habits.periodenStand(habit, tag);
  if (!s.aktuell) return html`<small>${stand ? `${stand.ist}/${stand.soll} ${stand.wort}` : habits.frequenzText(habit)}</small>`;
  return html`<small class="gold"><${Icon} name="flame" groesse=${12} /> ${s.text}</small>`;
}

// ---------- Urlaub eintragen und ändern ----------

registriere('urlaub', { bearbeiten: (u) => oeffneBlatt((zu) => html`<${UrlaubBlatt} offen=${{ id: u.id }} onSchliessen=${zu} />`) });

function UrlaubBlatt({ offen, onSchliessen }) {
  const vorhanden = offen.id ? store.hole(offen.id) : null;
  const [von, setVon] = useState(vorhanden ? vorhanden.von : heute());
  const [bis, setBis] = useState(vorhanden ? vorhanden.bis : plusTage(heute(), 6));
  const [fehler, setFehler] = useState('');

  const speichern = () => {
    if (!von || !bis) return setFehler('Gib den ersten und den letzten Tag an.');
    if (bis < von) return setFehler('Der letzte Tag liegt vor dem ersten.');
    if (vorhanden) store.aendern(vorhanden.id, { von, bis });
    else habits.neuerUrlaub(von, bis);
    onSchliessen();
    return null;
  };

  const fuss = html`
    <div class="fuss-stapel">
      ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
      <button class="knopf breit" type="button" onClick=${speichern}>${vorhanden ? 'Änderungen speichern' : 'Urlaub eintragen'}</button>
    </div>
  `;

  return html`
    <${Blatt} titel=${vorhanden ? 'Urlaub ändern' : 'Urlaub eintragen'} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <label class="feld-gruppe">
          <span>Erster Tag</span>
          <input class="feld" type="date" value=${von}
            onInput=${(e) => { setVon(e.target.value); if (e.target.value > bis) setBis(e.target.value); setFehler(''); }} />
        </label>
        <label class="feld-gruppe">
          <span>Letzter Tag</span>
          <input class="feld" type="date" value=${bis} min=${von} onInput=${(e) => { setBis(e.target.value); setFehler(''); }} />
        </label>
        <p class="feld-hinweis">
          In dieser Zeit ruhen alle Habits. Die Tage brechen keine Streak und zählen auch nicht mit.
          Was du trotzdem abhakst, zählt.
        </p>
      </div>
    <//>
  `;
}

// ---------- Ein einzelnes Habit: Auswertung und Verlauf ----------

export function Habit({ teil, zurueck }) {
  useDaten();
  const [bearbeiten, setBearbeiten] = useState(false);
  const habit = teil ? store.hole(teil) : null;
  const tag = heute();

  if (!habit || habit.geloeschtAm || habit.typ !== 'habit') {
    return html`
      <div class="seite karten">
        <section class="leer">
          <h2>Dieses Habit gibt es nicht mehr</h2>
          <button class="knopf" type="button" onClick=${() => geheZu('habits')}>Zu den Habits</button>
        </section>
      </div>
    `;
  }

  const kategorie = kategorieVon(habit);
  const pausiert = habits.istPausiert(habit);

  const mehr = async () => {
    const wahl = await waehle({
      titel: habit.name,
      optionen: [
        { wert: 'bearbeiten', name: 'Bearbeiten', art: 'leise' },
        pausiert ? { wert: 'fortsetzen', name: 'Fortsetzen', art: 'leise' } : { wert: 'pausieren', name: 'Pausieren', art: 'leise' },
        { wert: 'loeschen', name: 'Habit löschen', art: 'leise gefahr-text' },
      ],
    });
    if (wahl === 'bearbeiten') setBearbeiten(true);
    if (wahl === 'fortsetzen') habits.setzeFort(habit);
    if (wahl === 'pausieren') {
      habits.pausiere(habit);
      melde(`„${habit.name}“ pausiert. Die Streak bleibt.`);
    }
    if (wahl === 'loeschen' && await loescheHabit(habit)) geheZu('habits');
  };

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel=${habit.name} zurueck=${zurueck} angaben=${[
        kategorie && html`<${Tupfer} kategorie=${kategorie} />${kategorie.name}`,
        habits.frequenzText(habit),
        habit.menge && habits.mengeText(habit),
      ]}>
        <button class="kopf-zurueck" type="button" aria-label="Mehr: bearbeiten, pausieren, löschen" onClick=${mehr}><${Icon} name="ellipsis" groesse=${20} /></button>
      <//>

      ${pausiert && html`
        <section class="karte hinweis-karte">
          <span class="karte-icon"><${Icon} name="pause" /></span>
          <div>
            <h2>Pausiert ${seitWann(habit)}</h2>
            <p>Das Habit ruht und erscheint nicht im Tab „Heute“. Die Streak bleibt erhalten.</p>
            <button class="knopf" type="button" onClick=${() => habits.setzeFort(habit)}>
              <${Icon} name="play" groesse=${20} /> Fortsetzen
            </button>
          </div>
        </section>
      `}

      <${Stand} habit=${habit} tag=${tag} />
      <${Verlauf} habit=${habit} tag=${tag} />
      <${Auswertung} habit=${habit} tag=${tag} />

      ${bearbeiten && html`<${HabitBlatt} habit=${habit} onSchliessen=${() => setBearbeiten(false)} />`}
    </div>
  `;
}

// Streak, diese Woche zum Abhaken und bei Mengen der Stand von heute
function Stand({ habit, tag }) {
  const [tagOffen, setTagOffen] = useState(false);
  const s = habits.streak(habit, tag);
  const stand = habits.periodenStand(habit, tag);
  const lage = habits.lageAm(habit, tag);
  const wert = habits.wertAm(habit, tag);
  const ausgelassen = lage === 'ausgelassen';

  const auslassen = () => {
    habits.setzeAusgelassen(habit, tag, !ausgelassen);
    if (!ausgelassen) melde(`„${habit.name}“ für heute ausgelassen. Die Streak bleibt.`, { aktion: 'Rückgängig', beiAktion: () => habits.setzeAusgelassen(habit, tag, false) });
  };

  return html`
    <section class="abschnitt h-stand">
      <div class="h-streaks">
        <div class=${s.aktuell ? 'gold' : ''}><strong><${Icon} name="flame" groesse=${24} strich=${1.8} /> ${s.text}</strong><span>aktuelle Streak</span></div>
        <div><b>${s.textLaengste}</b><span>längste Streak</span></div>
      </div>

      ${habit.menge && html`
        <div class="h-menge">
          <p><span>Heute</span><b>${habits.zahlText(wert)} von ${habits.mengeText(habit)}</b></p>
          ${mitSymbolen(habit) ? html`<${MengenSymbole} habit=${habit} tag=${tag} />` : html`
            <div class="menge-balken"><i style=${`width:${Math.min(100, (wert / habits.tagesziel(habit)) * 100)}%`}></i></div>
            <button class="zeilen-knopf" type="button" onClick=${() => setTagOffen(true)}><${Icon} name="plus" groesse=${15} /> Menge eintragen</button>
          `}
        </div>
      `}

      <div class="h-woche-name"><span>Diese Woche</span>${stand && stand.wort === 'diese Woche' && html`<b>${stand.ist} von ${stand.soll}</b>`}</div>
      <div class="h-woche">
        ${wocheAb(montagVon(tag)).map((d, i) => html`<${TagKreis} key=${d} habit=${habit} tag=${d} kopf=${WOCHENTAG_BUCHSTABEN[i]} />`)}
      </div>

      ${(lage === 'offen' || ausgelassen) && html`
        <button class="h-auslassen" type="button" onClick=${auslassen}>
          <${Icon} name=${ausgelassen ? 'undo-2' : 'skip-forward'} groesse=${16} /> ${ausgelassen ? 'Heute ausgelassen. Zurücknehmen' : 'Heute auslassen'}
        </button>
      `}
      ${tagOffen && html`<${HabitTagBlatt} habitId=${habit.id} tag=${tag} onSchliessen=${() => setTagOffen(false)} />`}
    </section>
  `;
}

function Auswertung({ habit, tag }) {
  const q = habits.quote(habit, tag);
  const st = habits.statistik(habit, tag);
  const stand = habits.periodenStand(habit, tag);
  const tage = (zahl) => (zahl === 1 ? '1 Tag' : `${zahl} Tage`);
  const einheit = habit.menge && habit.menge.einheit ? ` ${habit.menge.einheit}` : '';
  const prozent = q ? Math.round(q.anteil * 100) : null;
  const zeilen = [['Erledigt insgesamt', tage(st.erfuellteTage)]];
  if (stand) zeilen.push([stand.wort === 'diese Woche' ? 'Diese Woche' : 'Dieser Monat', `${stand.ist} von ${stand.soll}`]);
  else zeilen.push(['Diesen Monat erledigt', tage(st.dieserMonat)]);
  if (habit.menge) {
    zeilen.push(['Menge insgesamt', `${habits.zahlText(st.summe)}${einheit}`]);
    zeilen.push(['Schnitt je Tag mit Eintrag', `${habits.zahlText(st.schnitt)}${einheit}`]);
  }
  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf"><h2>Auswertung</h2><span>seit ${datumKurz(datumAusText(st.seit))}</span></div>
      <dl class="h-zahlen">
        <div class="h-quote">
          <dt>Quote${q ? `, ${q.zeitraum}` : ''}</dt><dd>${q ? `${prozent} %` : 'Noch offen'}</dd>
          ${q && html`<span class="menge-balken" aria-hidden="true"><i style=${`width:${prozent}%`}></i></span>`}
        </div>
        ${zeilen.map(([name, wert]) => html`<div><dt>${name}</dt><dd>${wert}</dd></div>`)}
      </dl>
    </section>
  `;
}

// ---------- Verlauf: Kalender-Heatmap, eine Spalte je Woche ----------

const WOCHEN = 17;
const MONATE_KURZ = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const STUFEN_TEXT = { 0: 'nicht erledigt', 1: 'teilweise', 2: 'teilweise', 3: 'fast geschafft', 4: 'erledigt', ruhe: 'Ruhetag', vor: '' };

function Verlauf({ habit, tag }) {
  const [seite, setSeite] = useState(0); // 0 = bis heute, 1 = der Abschnitt davor …
  const [offenerTag, setOffenerTag] = useState(null);
  const letzterMontag = plusTage(montagVon(tag), -seite * WOCHEN * 7);
  const ersterMontag = plusTage(letzterMontag, -(WOCHEN - 1) * 7);
  const wochen = Array.from({ length: WOCHEN }, (_, w) => plusTage(ersterMontag, w * 7));
  const letzterTag = plusTage(letzterMontag, 6) > tag ? tag : plusTage(letzterMontag, 6);

  // Der Monatsname steht über der Woche, in der ein Monat beginnt. Ganz links steht
  // der laufende Monat, wenn dort Platz ist.
  const monatsNamen = wochen.map((montag) => {
    const sonntag = plusTage(montag, 6);
    const beginnt = montag.slice(5, 7) !== sonntag.slice(5, 7) || montag.slice(8) === '01';
    return beginnt ? MONATE_KURZ[Number(sonntag.slice(5, 7)) - 1] : '';
  });
  if (!monatsNamen[0] && !monatsNamen[1] && !monatsNamen[2]) monatsNamen[0] = MONATE_KURZ[Number(wochen[0].slice(5, 7)) - 1];

  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf">
        <h2>Verlauf</h2>
        <span>${spanneLesbar(ersterMontag, letzterTag)}</span>
      </div>
      <div class="verlauf">
        <div class="heat" style=${`--wochen:${WOCHEN}`}>
          <div class="heat-monate" aria-hidden="true">
            <span></span>
            ${monatsNamen.map((name) => html`<span>${name}</span>`)}
          </div>
          <div class="heat-raster">
            ${['Mo', '', 'Mi', '', 'Fr', '', 'So'].map((name) => html`<span class="heat-tag" aria-hidden="true">${name}</span>`)}
            ${wochen.map((montag) => Array.from({ length: 7 }, (_, i) => plusTage(montag, i)).map((d) => {
              if (d > tag) return html`<i class="heat-zelle zukunft" key=${d}></i>`;
              const stufe = habits.stufeAm(habit, d, tag);
              return html`
                <button type="button" key=${d} class=${`heat-zelle s-${stufe} ${d === tag ? 'heute' : ''}`}
                  aria-label=${`${tagAusfuehrlich(d)}${STUFEN_TEXT[stufe] ? `: ${STUFEN_TEXT[stufe]}` : ''}`}
                  onClick=${() => setOffenerTag(d)}></button>
              `;
            }))}
          </div>
        </div>

        <div class="heat-fuss">
          <span class="heat-legende">
            <span><i class="heat-zelle s-0"></i> offen</span>
            ${habit.menge && html`<span><i class="heat-zelle s-2"></i> teilweise</span>`}
            <span><i class="heat-zelle s-4"></i> erledigt</span>
            <span><i class="heat-zelle s-ruhe"></i> Ruhetag</span>
          </span>
          <span class="heat-nav">
            <button class="knopf-rund" type="button" aria-label="Früher" onClick=${() => setSeite(seite + 1)}>
              <${Icon} name="chevron-left" />
            </button>
            <button class="knopf-rund" type="button" aria-label="Später" disabled=${seite === 0} onClick=${() => setSeite(Math.max(0, seite - 1))}>
              <${Icon} name="chevron-right" />
            </button>
          </span>
        </div>
        <p class="feld-hinweis">Tippe einen Tag an, um ihn nachzutragen oder zu ändern.</p>
      </div>

      ${offenerTag && html`<${HabitTagBlatt} habitId=${habit.id} tag=${offenerTag} onSchliessen=${() => setOffenerTag(null)} />`}
    </section>
  `;
}
