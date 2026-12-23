// Tagesbereich im Dashboard-Look (seit 10.0.0): der Stand eines Tages, normalerweise des heutigen.
//
// Oben stehen eine Karte mit Begrüßung, Datum, Tagesfortschritt und dem kleinen Garten mit Level
// und darunter die Wochenleiste (Mo–So mit Fortschrittsring je Tag, Pfeile für Vor- und Folgewoche).
// Antippen eines Tages zeigt diesen Tag: #/heute/2026-11-20. An vergangenen Tagen lassen sich Habits
// und Tagesroutinen nachtragen, kommende Tage sind eine Vorschau. Der Zeitraum über der Wochenleiste
// öffnet die Datumswahl.
//
// Darunter die Bereiche als Karten (Termine, Habits, Tagesroutinen, Überfällig, Aufgaben, Vorschläge, Zyklus)
// in der Reihenfolge, die die Nutzerin gewählt hat. Sie lassen sich ausblenden (heute-layout.js).
// Langes Drücken auf die Überschrift eines Bereichs öffnet sein Menü, unten auf der Seite steht „Ansicht anpassen“.

import { html, useState, useEffect } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { Blatt, melde, waehle, oeffneBlatt } from '../bausteine/fenster.js';
import { AufgabenGruppe } from '../bausteine/aufgabe-zeile.js';
import { RoutineZeile } from '../bausteine/routine-zeile.js';
import { SortierListe } from '../bausteine/sortieren.js';
import { Angaben, Tupfer } from '../bausteine/karten-teile.js';
import { oeffneAufgabe } from '../bausteine/aufgabe-blatt.js';
import { oeffneBackup } from '../bausteine/backup-dialoge.js';
import { registriere } from '../bausteine/lang-druck.js';
import { useDaten, geheZu } from '../haken.js';
import { backupStatus } from '../backup.js';
import * as store from '../store.js';
import * as aufgaben from '../aufgaben.js';
import * as tagesroutinen from '../tagesroutinen.js';
import * as pools from '../pools.js';
import * as termine from '../termine.js';
import * as habits from '../habits.js';
import * as layout from '../heute-layout.js';
import { fortschrittAm } from '../tagesfortschritt.js';
import { TerminBlatt, Zeitangabe } from '../bausteine/termin-blatt.js';
import { HabitZeile } from '../bausteine/habit-teile.js';
import { ZyklusHeute } from './zyklus.js';
import { GartenKlein } from './garten.js';
import {
  heute, istInstalliert, vorTagen, tagLesbar, tagImSatz, dauerLesbar, jetztMin, datumAusText, datumLokal,
  plusTage, tageZwischen, tagAusfuehrlich, montagVon, wochentagKurz, wocheLesbar,
} from '../hilfen.js';

const TERMIN_FARBE = '#7ba6a5';

// ---------- Welcher Tag gezeigt wird ----------

export function tagAusRoute(teil) {
  if (teil && /^\d{4}-\d{2}-\d{2}$/.test(teil) && !Number.isNaN(datumAusText(teil).getTime())) return teil;
  return heute();
}

export function geheZuTag(tag) {
  geheZu(tag === heute() ? 'heute' : `heute/${tag}`);
}

function tagTitel(tag) {
  const abstand = tageZwischen(heute(), tag);
  if (abstand === 0) return 'Heute';
  if (abstand === -1) return 'Gestern';
  if (abstand === 1) return 'Morgen';
  if (abstand === -2) return 'Vorgestern';
  if (abstand === 2) return 'Übermorgen';
  return abstand > 0 ? `In ${abstand} Tagen` : `Vor ${-abstand} Tagen`;
}

// Begrüßung nach Tageszeit: 5 bis 11 Uhr Morgen, 11 bis 18 Uhr Tag, sonst Abend.
function begruessung(stunde = new Date().getHours()) {
  if (stunde >= 5 && stunde < 11) return 'Guten Morgen';
  if (stunde >= 11 && stunde < 18) return 'Guten Tag';
  return 'Guten Abend';
}

// Zeichnet die Komponente jede Minute neu (für die Begrüßung, wenn die App lange offen bleibt).
function useMinutentakt() {
  const [, setTakt] = useState(0);
  useEffect(() => {
    const zeit = setInterval(() => setTakt((n) => n + 1), 60000);
    return () => clearInterval(zeit);
  }, []);
}

// ---------- Kopf: Begrüßung, Datum, Fortschritt, Garten mit Level ----------

function KopfKarte({ tag }) {
  useMinutentakt();
  const istHeute = tag === heute();
  const f = fortschrittAm(tag);
  const zahlText = f.gesamt ? `${f.erledigt} von ${f.gesamt} erledigt` : 'Nichts zu erledigen';
  return html`
    <section class="d-karte d-kopf">
      <div class="d-gruss">
        <h1>${istHeute ? begruessung() : tagTitel(tag)}</h1>
        <p>${tagAusfuehrlich(tag)}</p>
      </div>
      <div class="d-stand">
        <div class="d-prozent" role="group"
          aria-label=${`Tagesfortschritt ${istHeute ? 'heute' : tagImSatz(tag)}: ${f.gesamt ? `${f.prozent} Prozent, ` : ''}${zahlText}`}>
          <strong aria-hidden="true">${f.gesamt ? f.prozent : '–'}${f.gesamt > 0 && html`<small>%</small>`}</strong>
          <span aria-hidden="true">${zahlText}</span>
        </div>
        <${GartenKlein} />
      </div>
    </section>
  `;
}

// ---------- Wochenleiste ----------

const FORMAT_TAG_LANG = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

// Ring um die Tageszahl: Anteil des Erledigten. Ist alles erledigt, wird er grün.
function TagesRing({ nummer, anteil, gesamt }) {
  const r = 14.5;
  const umfang = 2 * Math.PI * r;
  const voll = gesamt > 0 && anteil >= 1;
  return html`
    <span class=${`d-ring ${voll ? 'voll' : ''} ${gesamt ? '' : 'nichts'}`}>
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <circle class="d-ring-spur" cx="18" cy="18" r=${r} fill="none" stroke-width="2.6" />
        ${anteil > 0 && html`
          <circle class="d-ring-wert" cx="18" cy="18" r=${r} fill="none" stroke-width="2.6" stroke-linecap="round"
            stroke-dasharray=${`${umfang * anteil} ${umfang}`} transform="rotate(-90 18 18)" />
        `}
      </svg>
      <b>${nummer}</b>
    </span>
  `;
}

// Mo bis So der Woche des gezeigten Tages. Die Pfeile blättern nur die Leiste,
// erst das Antippen eines Tages zeigt ihn unten. Die Komponente steht mit key=tag:
// Wechselt der Tag, beginnt die Leiste wieder bei seiner Woche.
function Wochenleiste({ tag }) {
  const [versatz, setVersatz] = useState(0);
  const tag0 = heute();
  const montag = plusTage(montagVon(tag), versatz * 7);
  const tage = Array.from({ length: 7 }, (_, i) => plusTage(montag, i));
  const zeigeHeute = tag !== tag0 || montag !== montagVon(tag0);

  const zuHeute = () => {
    if (tag === tag0) setVersatz(0);
    else geheZuTag(tag0);
  };
  const oeffneWahl = (e) => {
    try { if (e.currentTarget.showPicker) e.currentTarget.showPicker(); } catch (fehler) { /* iOS öffnet die Wahl selbst */ }
  };

  return html`
    <section class="d-woche" aria-label="Woche">
      <div class="d-woche-kopf">
        <button class="d-pfeil" type="button" aria-label="Vorige Woche" onClick=${() => setVersatz(versatz - 1)}>
          <${Icon} name="chevron-left" groesse=${19} />
        </button>
        <span class="d-woche-name tag-wahl">
          ${wocheLesbar(montag)}
          <input class="tag-wahl-feld" type="date" value=${tag} aria-label="Tag wählen"
            onClick=${oeffneWahl} onChange=${(e) => { if (e.target.value) geheZuTag(e.target.value); }} />
        </span>
        <button class="d-pfeil" type="button" aria-label="Folgewoche" onClick=${() => setVersatz(versatz + 1)}>
          <${Icon} name="chevron-right" groesse=${19} />
        </button>
        ${zeigeHeute && html`<button class="d-pille" type="button" onClick=${zuHeute}>Heute</button>`}
      </div>
      <div class="d-tage">
        ${tage.map((t) => {
          const f = fortschrittAm(t);
          const gewaehlt = t === tag;
          const istHeute = t === tag0;
          const stand = f.gesamt ? `${f.erledigt} von ${f.gesamt} erledigt` : 'nichts zu erledigen';
          return html`
            <button key=${t} type="button" class=${`d-tag ${gewaehlt ? 'gewaehlt' : ''} ${istHeute ? 'ist-heute' : ''}`}
              aria-pressed=${gewaehlt} aria-label=${`${FORMAT_TAG_LANG.format(datumAusText(t))}${istHeute ? ' (heute)' : ''}: ${stand}`}
              onClick=${() => geheZuTag(t)}>
              <span class="d-tag-name">${wochentagKurz(t)}</span>
              <${TagesRing} nummer=${datumAusText(t).getDate()} anteil=${f.anteil} gesamt=${f.gesamt} />
            </button>
          `;
        })}
      </div>
    </section>
  `;
}

// ---------- Die Seite ----------

export function Heute({ teil }) {
  useDaten();
  const tag0 = heute();
  const tag = tagAusRoute(teil);
  const istHeute = tag === tag0;
  const kommend = tag > tag0;
  const status = backupStatus();
  const alle = aufgaben.alleAufgaben();
  const lang = (id) => `bereich:${id}:${tag}`;

  const ueberfaellig = istHeute ? aufgaben.sortiere(alle.filter((a) => aufgaben.istUeberfaellig(a, tag))) : [];
  const offen = aufgaben.sortiere(alle.filter((a) => !a.erledigtAm && a.plandatum === tag));
  const geschafft = aufgaben.sortiereErledigte(alle.filter((a) => a.erledigtAm && datumLokal(new Date(a.erledigtAm)) === tag));
  const aufgabenTitel = istHeute ? 'Aufgaben für heute'
    : tageZwischen(tag0, tag) === 1 ? 'Aufgaben für morgen'
      : tageZwischen(tag0, tag) === -1 ? 'Aufgaben von gestern'
        : `Aufgaben ${kommend ? 'für' : 'vom'} ${tagLesbar(tag)}`;
  const leerText = istHeute
    ? 'Für heute ist nichts geplant. Mit dem Plus legst du eine Aufgabe an.'
    : kommend ? 'Für diesen Tag ist nichts geplant. Mit dem Plus legst du eine Aufgabe dafür an.' : 'An diesem Tag war nichts geplant.';

  const bereiche = {
    termine:() => html`<${TermineAm} tag=${tag} kopfLang=${lang('termine')} />`,
    habits: () => html`<${HabitsAm} tag=${tag} kommend=${kommend} kopfLang=${lang('habits')} />`,
    tagesroutinen: () => html`<${Tagesroutinen} tag=${tag} kommend=${kommend} kopfLang=${lang('tagesroutinen')} />`,
    ueberfaellig: () => (istHeute ? html`
      <${AufgabenGruppe} titel="Überfällig" liste=${ueberfaellig} warnung=${true} zeigeDatum=${true} mitMorgen=${true} kopfLang=${lang('ueberfaellig')} />
    ` : null),
    aufgaben: () => html`
      <${AufgabenGruppe} titel=${aufgabenTitel} liste=${[...offen, ...geschafft]} mitMorgen=${istHeute} leerText=${leerText}
        stand=${`${geschafft.length}/${offen.length + geschafft.length}`} kopfLang=${lang('aufgaben')} />
    `,
    vorschlaege: () => (istHeute ? html`<${Vorschlaege} tag=${tag} kopfLang=${lang('vorschlaege')} />` : null),
    zyklus: () => html`<${ZyklusHeute} tag=${tag} kopfLang=${lang('zyklus')} />`,
  };
  const reihe = layout.reihenfolge().filter((id) => !layout.ausgeblendet(id, tag));
  const versteckt = layout.ausgeblendeteAm(tag);

  return html`
    <div class="seite">
      ${istHeute && !istInstalliert() && html`<${InstallHinweis} />`}
      ${istHeute && html`<${BackupKarte} status=${status} />`}

      <${KopfKarte} tag=${tag} />
      <${Wochenleiste} key=${tag} tag=${tag} />

      ${reihe.map((id) => html`<div class="bereich" data-bereich=${id} key=${id}>${bereiche[id]()}</div>`)}

      <div class="heute-fuss">
        ${versteckt.length > 0 && html`<p>Ausgeblendet: ${versteckt.map(layout.nameVon).join(', ')}</p>`}
        <button class="knopf-text" type="button" onClick=${() => oeffneAnpassen(tag)}>
          <${Icon} name="sliders-horizontal" groesse=${17} /> Ansicht anpassen
        </button>
      </div>

      <button class="knopf-plus" type="button" aria-label=${kommend ? 'Aufgabe für diesen Tag anlegen' : 'Aufgabe für heute anlegen'}
        onClick=${() => oeffneAufgabe({ vorgaben: { plandatum: kommend ? tag : tag0 } })}>
        <${Icon} name="plus" groesse=${26} />
      </button>
    </div>
  `;
}

// ---------- Bereiche verschieben und ausblenden ----------

function oeffneAnpassen(tag) {
  oeffneBlatt((zu) => html`<${AnpassenBlatt} tag=${tag} onSchliessen=${zu} />`);
}

// Menü beim langen Drücken auf die Überschrift eines Bereichs.
async function bereichMenue(id, [tag = heute()]) {
  const istHeute = tag === heute();
  // Was gerade auf der Seite zu sehen ist, in dieser Reihenfolge
  const sichtbar = [...document.querySelectorAll('[data-bereich]')]
    .filter((el) => el.childElementCount > 0)
    .map((el) => el.dataset.bereich);
  const i = sichtbar.indexOf(id);
  const optionen = [];
  if (i > 0) optionen.push({ wert: 'oben', name: 'Ganz nach oben' }, { wert: 'hoch', name: 'Eins nach oben' });
  if (i >= 0 && i < sichtbar.length - 1) optionen.push({ wert: 'runter', name: 'Eins nach unten' });
  optionen.push(
    { wert: 'tag', name: istHeute ? 'Nur heute ausblenden' : 'Nur an diesem Tag ausblenden' },
    { wert: 'aus', name: 'Bis auf Weiteres ausblenden' },
    { wert: 'anpassen', name: 'Ansicht anpassen' },
  );
  const wahl = await waehle({ titel: layout.nameVon(id), optionen });
  if (!wahl) return;
  if (wahl === 'anpassen') { oeffneAnpassen(tag); return; }
  const zurueck = layout.sichern();
  const name = layout.nameVon(id);
  if (wahl === 'oben') await layout.setzeVor(id, sichtbar[0]);
  else if (wahl === 'hoch') await layout.setzeVor(id, sichtbar[i - 1]);
  else if (wahl === 'runter') await layout.setzeHinter(id, sichtbar[i + 1]);
  else {
    await layout.blendeAus(id, wahl === 'tag' ? tag : null);
    const wann = wahl === 'tag' ? (istHeute ? 'für heute' : `für ${tagImSatz(tag).replace(/^am /, 'den ')}`) : 'bis auf Weiteres';
    melde(`„${name}“ ${wann} ausgeblendet`, { aktion: 'Rückgängig', beiAktion: zurueck });
  }
}

registriere('bereich', { menue: bereichMenue });

// Blatt „Ansicht anpassen“: Reihenfolge per Griff ziehen, Bereiche ein- und ausblenden.
function AnpassenBlatt({ tag, onSchliessen }) {
  useDaten();
  // Der Stand vor dem Zurücksetzen, solange danach nichts mehr geändert wurde. Eine Meldung mit „Rückgängig“
  // läge hinter diesem Blatt. Sie kommt deshalb erst beim Schließen, bis dahin gibt es den Knopf im Blatt.
  const [davor, setDavor] = useState(null);
  const istHeute = tag === heute();

  const schalte = (id, an) => {
    setDavor(null);
    if (an) layout.blendeEin(id, tag);
    else layout.blendeAus(id, null);
  };

  const eintraege = layout.reihenfolge().map((id) => {
    const b = layout.BEREICHE.find((x) => x.id === id);
    const aus = layout.ausgeblendet(id, tag);
    return {
      id,
      name: b.name,
      klasse: aus ? 'aus' : '',
      inhalt: html`
        <${Icon} name=${b.icon} groesse=${18} />
        <span>
          <strong>${b.name}</strong>
          ${aus === 'tag' && html`<small>${istHeute ? 'Nur heute ausgeblendet' : 'An diesem Tag ausgeblendet'}</small>`}
          ${aus === 'dauerhaft' && html`<small>Ausgeblendet</small>`}
        </span>
      `,
      rechts: html`
        <button class="schalter" type="button" role="switch" aria-checked=${!aus} aria-label=${`${b.name} zeigen`}
          onClick=${() => schalte(id, Boolean(aus))}>
        </button>
      `,
    };
  });

  const schliesse = () => {
    onSchliessen();
    if (davor) melde('Ansicht zurückgesetzt', { aktion: 'Rückgängig', beiAktion: davor.zurueck });
  };

  const fuss = html`<button class="knopf breit" type="button" onClick=${schliesse}>Fertig</button>`;

  return html`
    <${Blatt} titel="Ansicht anpassen" onSchliessen=${schliesse} fuss=${fuss}>
      <div class="formular">
        <p class="text-leise">
          Ziehe einen Bereich am Griff links an seinen Platz oder tippe den Griff an. Mit dem Schalter blendest du
          ihn aus, bis du ihn wieder einschaltest. Der Kopf mit Fortschritt und Garten, die Wochenleiste und die
          Hinweise zu Backup und Installation stehen immer oben.
        </p>
        <${SortierListe} eintraege=${eintraege} onOrdnung=${(ids) => { setDavor(null); layout.setzeReihenfolge(ids); }} />
        ${davor && html`
          <button class="knopf leise breit" type="button" onClick=${() => { davor.zurueck(); setDavor(null); }}>
            <${Icon} name="undo-2" groesse=${18} /> Zurücksetzen rückgängig machen
          </button>
        `}
        ${!davor && !layout.istStandard() && html`
          <button class="knopf leise breit" type="button" onClick=${() => { setDavor({ zurueck: layout.sichern() }); layout.zuruecksetzen(); }}>
            <${Icon} name="rotate-ccw" groesse=${18} /> Ursprüngliche Ansicht wiederherstellen
          </button>
        `}
      </div>
    </${Blatt}>
  `;
}

// ---------- Termine des Tages (nur wenn es welche gibt) ----------

function TermineAm({ tag, kopfLang }) {
  const [offen, setOffen] = useState(null);
  const { ganztags, zeitlich } = termine.eintraegeAm(tag);
  const tag0 = heute();
  const jetzt = jetztMin();
  const vorbeiAm = (v) => tag < tag0 || (tag === tag0 && v.bisMin <= jetzt);
  const zeilen = [
    ...ganztags.map((v) => ({ v, zeit: 'Ganztägig', vorbei: tag < tag0 })),
    ...zeitlich.map((v) => ({ v, zeit: termine.zeitText(v, tag), vorbei: vorbeiAm(v) })),
  ];
  if (!zeilen.length && !offen) return null;

  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf" data-lang=${kopfLang}>
        <h2>Termine</h2>
        <span class="kopf-rechts">
          <span>${zeilen.length}</span>
          <button class="knopf-text" type="button" onClick=${() => geheZu('kalender')}>Kalender</button>
        </span>
      </div>
      <ul class="gruppe">
        ${zeilen.map(({ v, zeit, vorbei }) => {
          const kategorie = v.termin.kategorieId ? store.hole(v.termin.kategorieId) : null;
          const kategorieDa = kategorie && !kategorie.geloeschtAm;
          return html`
            <li key=${`${v.termin.id}-${v.start}`} data-lang=${`termin:${v.termin.id}:${v.start}`}>
              <button type="button" class=${`agenda-zeile ${vorbei ? 'vorbei' : ''}`} onClick=${() => setOffen({ id: v.termin.id, start: v.start })}>
                <${Zeitangabe} text=${zeit} />
                <i class="agenda-farbe" style=${`background:${kategorieDa ? kategorie.farbe : TERMIN_FARBE}`}></i>
                <span class="agenda-text">
                  <strong>${v.termin.titel}</strong>
                  ${kategorieDa && html`<span>${kategorie.name}</span>`}
                </span>
              </button>
            </li>
          `;
        })}
      </ul>
      ${offen && html`<${TerminBlatt} key=${offen.id} offen=${offen} onSchliessen=${() => setOffen(null)} />`}
    </section>
  `;
}

// ---------- Habits, die an diesem Tag anstehen ----------

function HabitsAm({ tag, kommend = false, kopfLang }) {
  const alle = habits.alle();
  const urlaub = habits.urlaubAm(tag);
  // Was heute nicht dran ist oder ruht, erscheint hier nicht.
  // Habits erscheinen erst ab ihrem ersten Tag (Beginn oder früherer Eintrag, seit 10.1.0).
  const sichtbar = alle
    .filter((habit) => habits.ersterTag(habit) <= tag)
    .map((habit) => ({ habit, lage: habits.lageAm(habit, tag) }))
    .filter(({ lage }) => lage !== 'frei' && lage !== 'ruht');
  const liste = [...sichtbar.filter((x) => x.lage === 'offen'), ...sichtbar.filter((x) => x.lage !== 'offen')];
  const erledigt = sichtbar.filter((x) => x.lage === 'erledigt').length;
  const zuTun = sichtbar.filter((x) => x.lage === 'offen' || x.lage === 'erledigt').length;

  let leerText = tag === heute() ? 'Heute steht kein Habit an.' : 'An diesem Tag steht kein Habit an.';
  if (!alle.length) leerText = 'Gewohnheiten mit Streak und Statistik, zum Beispiel täglich lesen oder dreimal pro Woche Sport.';
  else if (urlaub && !liste.length) leerText = `Urlaub bis ${tagLesbar(urlaub.bis)}: Alle Habits ruhen, die Streaks bleiben.`;

  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf" data-lang=${kopfLang}>
        <h2>Habits</h2>
        <span class="kopf-rechts">
          ${zuTun > 0 && html`<span>${erledigt}/${zuTun}</span>`}
          <button class="knopf-text" type="button" onClick=${() => geheZu('habits')}>${alle.length ? 'Alle' : 'Einrichten'}</button>
        </span>
      </div>
      ${liste.length ? html`
        <ul class="gruppe">
          ${liste.map(({ habit }) => html`<${HabitZeile} key=${habit.id} habit=${habit} tag=${tag} nurLesen=${kommend} />`)}
        </ul>
      ` : html`<div class="gruppe"><p class="leer-zeile">${leerText}</p></div>`}
    </section>
  `;
}

// ---------- Tagesroutinen: täglich einzeln abhaken, ohne Streak ----------

function Tagesroutinen({ tag, kommend = false, kopfLang }) {
  // Nur die Tagesroutinen, die es an diesem Tag schon gab (seit 10.1.0).
  const gibtWelche = tagesroutinen.alle().length > 0;
  const liste = tagesroutinen.alleAm(tag);
  const erledigt = tagesroutinen.erledigteAm(tag);
  const stand = (teil) => `${teil.filter((r) => erledigt.has(r.id)).length}/${teil.length}`;
  // Zwischenüberschriften gibt es erst, wenn mindestens eine Tagesroutine morgens oder abends dran ist (seit 10.9.0).
  const gruppen = tagesroutinen.nachZeit(liste).filter((g) => g.liste.length > 0);
  const geteilt = gruppen.some((g) => g.wert !== 'jederzeit');

  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf" data-lang=${kopfLang}>
        <h2>Tagesroutinen</h2>
        <span class="kopf-rechts">
          ${liste.length > 0 && html`<span>${stand(liste)}</span>`}
          <button class="knopf-text" type="button" onClick=${() => geheZu('tagesroutinen')}>
            ${gibtWelche ? 'Bearbeiten' : 'Einrichten'}
          </button>
        </span>
      </div>
      ${gruppen.map((g) => html`
        ${geteilt && html`<h3 class="d-zeit"><${Tupfer} kategorie=${g} />${g.name}<span>${stand(g.liste)}</span></h3>`}
        <ul class="gruppe" key=${g.wert}>
          ${g.liste.map((r) => html`<${RoutineZeile} key=${r.id} routine=${r} tag=${tag} fertig=${erledigt.has(r.id)} gesperrt=${kommend} />`)}
        </ul>
      `)}
      ${!liste.length && html`
        <div class="gruppe">
          <p class="leer-zeile">
            ${gibtWelche
              ? 'An diesem Tag gab es noch keine Tagesroutinen.'
              : 'Feste Punkte, die du jeden Tag abhakst, zum Beispiel „Vitamine nehmen“. Ohne Streak.'}
          </p>
        </div>
      `}
    </section>
  `;
}

// ---------- Vorschläge: was laut Putzplan und anderen Pools ansteht ----------

function Vorschlaege({ tag, kopfLang }) {
  const liste = pools.vorschlaege(tag);
  const gibtPools = pools.pools().length > 0;

  const erledigt = (eintrag) => {
    const vorher = pools.markiereErledigt(eintrag.id, tag);
    const danach = store.hole(eintrag.id);
    melde(`„${eintrag.titel}“ erledigt, wieder dran: ${tagLesbar(danach.naechsteFaelligkeit)}`, {
      aktion: 'Rückgängig',
      beiAktion: () => pools.setzeZurueck(eintrag.id, vorher),
    });
  };

  const einplanen = (eintrag) => {
    const zurueck = aufgaben.ausPoolEintrag(eintrag.id);
    melde(`„${eintrag.titel}“ für heute eingeplant`, { aktion: 'Rückgängig', beiAktion: zurueck });
  };

  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf" data-lang=${kopfLang}>
        <h2>Vorschläge</h2>
        <span class="kopf-rechts">
          ${liste.length > 0 && html`<span>${liste.length}</span>`}
          <button class="knopf-text" type="button" onClick=${() => geheZu('pools')}>${gibtPools ? 'Pools' : 'Einrichten'}</button>
        </span>
      </div>
      ${liste.length ? html`
        <ul class="gruppe">
          ${liste.map((e) => {
            const pool = pools.poolVon(e);
            const zuSpaet = e.naechsteFaelligkeit < tag;
            return html`
              <li class="aufgabe" key=${e.id}>
                <div class="aufgabe-zeile">
                  <button class="haken" type="button" aria-pressed="false" aria-label=${`${e.titel} als erledigt abhaken`} onClick=${() => erledigt(e)}>
                    <span class="haken-kreis"></span>
                  </button>
                  <div class="aufgabe-haupt">
                    <span class="aufgabe-titel">${e.titel}</span>
                    <${Angaben} teile=${[
                      pool.name,
                      html`<span class=${zuSpaet ? 'warnung' : ''}>${zuSpaet ? 'War dran:' : 'Dran:'} ${tagLesbar(e.naechsteFaelligkeit)}</span>`,
                      e.dauerMin && dauerLesbar(e.dauerMin),
                    ]} />
                  </div>
                  <button class="zeilen-knopf" type="button" aria-label=${`${e.titel} für heute einplanen`} onClick=${() => einplanen(e)}>
                    Einplanen
                  </button>
                </div>
              </li>
            `;
          })}
        </ul>
      ` : html`
        <div class="gruppe">
          <p class="leer-zeile">
            ${gibtPools
              ? 'Gerade steht nichts an.'
              : 'Ein Aufgabenpool wie der Putzplan schlägt dir hier vor, was wieder dran ist.'}
          </p>
        </div>
      `}
    </section>
  `;
}

function InstallHinweis() {
  return html`
    <section class="karte hinweis-karte">
      <span class="karte-icon"><${Icon} name="smartphone" /></span>
      <div>
        <h2>Zum Home-Bildschirm hinzufügen</h2>
        <p>
          Tippe in Safari auf das Teilen-Symbol und wähle „Zum Home-Bildschirm“.
          Starte den Planner danach immer über das neue Icon.
        </p>
        <p>Trag deine Daten erst dort ein. Was du hier im Browser-Tab eingibst, landet nicht in der installierten App.</p>
      </div>
    </section>
  `;
}

// Frisch zum Home-Bildschirm hinzugefügt und noch ohne Daten: Jedes Icon hat seinen eigenen Speicher
// und startet leer (neues Icon, neues Handy). Dann geht es zuerst ums Einspielen eines Backups (seit 10.3.0).
function istLeer() {
  return store.alleDatensaetze().every((d) => d.istMerkliste);
}

function BackupKarte({ status }) {
  if (!status.eingerichtet && istInstalliert() && istLeer()) {
    return html`
      <section class="karte hinweis-karte">
        <span class="karte-icon"><${Icon} name="upload" /></span>
        <div>
          <h2>Schon ein Backup?</h2>
          <p>
            Dieses Icon startet ohne Daten. Hast du ein Backup, spiel es jetzt ein,
            bevor du etwas einträgst. Danach ist alles wieder da.
          </p>
          <button class="knopf" type="button" onClick=${() => oeffneBackup('wiederherstellen')}>Backup wiederherstellen</button>
          <button class="knopf leise" type="button" onClick=${() => oeffneBackup('einrichten')}>Nein, Backup einrichten</button>
        </div>
      </section>
    `;
  }
  if (!status.eingerichtet) {
    return html`
      <section class="karte hinweis-karte">
        <span class="karte-icon"><${Icon} name="shield-check" /></span>
        <div>
          <h2>Backup einrichten</h2>
          <p>
            Deine Daten liegen nur auf diesem Handy. Lege ein Backup-Passwort fest,
            dann sicherst du sie als verschlüsselte Datei in iCloud.
          </p>
          <button class="knopf" type="button" onClick=${() => oeffneBackup('einrichten')}>Backup einrichten</button>
        </div>
      </section>
    `;
  }
  if (!status.faellig) return null;
  return html`
    <section class="karte hinweis-karte faellig">
      <span class="karte-icon"><${Icon} name="shield-check" /></span>
      <div>
        <h2>Zeit für dein Backup</h2>
        <p>
          ${status.tage === null
            ? 'Du hast noch kein Backup erstellt.'
            : `Dein letztes Backup ist ${vorTagen(status.tage)} entstanden.`}
        </p>
        <button class="knopf" type="button" onClick=${() => oeffneBackup('erstellen')}>Backup erstellen</button>
      </div>
    </section>
  `;
}
