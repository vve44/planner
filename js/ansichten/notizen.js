// Notizbereich: alle Notizen als kleine Blätter, Textnotizen auf liniertem Papier mit Blöcken
// (Text, Checkliste, Tabelle), Unternotizen, Messwert-Tracker mit Verlaufskurve, Sperren mit PIN.

import { html, useState, useEffect, useLayoutEffect, useRef } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { Blatt, melde, waehle, oeffneBlatt } from '../bausteine/fenster.js';
import { loescheNotiz, loescheMesswert } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { PunktListe } from '../bausteine/felder.js';
import { Angaben, KartenPlus, SeitenKopf, Tupfer } from '../bausteine/karten-teile.js';
import { TextAnsicht, SchreibBild, ersteTextzeilen, formatiere, setzeListeFort } from '../bausteine/notiz-text.js';
import { PinSperre, PinBlatt } from '../bausteine/pin-teile.js';
import { useDaten, geheZu } from '../haken.js';
import * as store from '../store.js';
import * as notizen from '../notizen.js';
import * as pin from '../pin.js';
import { neuerPunkt } from '../aufgaben.js';
import { heute, plusTage, datumAusText, datumLokal, datumKurz, datumMitZeit, tagLesbar, tagImSatz, tageZwischen } from '../hilfen.js';

// Eine frisch angelegte Textnotiz öffnet sich gleich zum Schreiben.
let frischAngelegt = null;

function kategorien() {
  return store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);
}

// Was eine Notiz in einer Zeile zeigt. Von gesperrten Notizen erscheint nur der Titel.
function unterzeile(notiz) {
  if (notizen.istGesperrt(notiz)) return ['Gesperrt'];
  if (notiz.art === 'tracker') {
    const letzter = notizen.letzterWert(notiz);
    return letzter ? [mitEinheit(notiz, letzter.wert), tagImSatz(letzter.datum)] : ['Noch keine Werte'];
  }
  return [notizen.auszug(notiz) || 'Leer'];
}

const mitEinheit = (notiz, wert) => `${notizen.zahlText(wert)}${notiz.einheit ? ` ${notiz.einheit}` : ''}`;

function NotizZeile({ notiz }) {
  const gesperrt = notizen.istGesperrt(notiz);
  return html`
    <li class="zeile" data-lang=${`notiz:${notiz.id}`}>
      <button class="zeile-haupt" type="button" onClick=${() => geheZu(`notiz/${notiz.id}`)}>
        <span class="l-icon klein"><${Icon} name=${gesperrt ? 'lock' : notiz.art === 'tracker' ? 'chart-line' : 'file-text'} groesse=${18} /></span>
        <span class="zeile-text">
          <strong>${notiz.titel}</strong>
          <span class="einzeilig">${unterzeile(notiz).join(' · ')}</span>
        </span>
        <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
      </button>
    </li>
  `;
}

// ---------- Alle Notizen ----------

// Der gewählte Filter bleibt gemerkt, solange die App offen ist: 'alle', 'ohne' oder die Kennung einer Kategorie.
let gemerkterFilter = 'alle';

const gruppeVon = (notiz) => { const k = notizen.kategorieVon(notiz); return k ? k.id : 'ohne'; };

// "heute", "gestern", sonst kurz "18.12."
function kurzerTag(zeitpunkt) {
  const tag = datumLokal(new Date(zeitpunkt));
  const lesbar = tagLesbar(tag);
  return tageZwischen(heute(), tag) >= -1 ? lesbar.toLowerCase() : lesbar.replace(/^[^,]*, /, '');
}

const ZEILEN_JE_KACHEL = 5;

// Die ersten Zeilen einer Textnotiz, so wie sie auf dem Blatt stehen.
function ersteZeilen(notiz) {
  const zeilen = [];
  (notiz.bloecke || []).forEach((b) => {
    if (b.art === 'checkliste') b.punkte.forEach((p) => zeilen.push(html`<i class=${p.erledigt ? 'an' : ''}></i>${p.text}`));
    else if (b.art === 'tabelle') b.zeilen.forEach((z) => { const zellen = z.filter((t) => t.trim()); if (zellen.length) zeilen.push(zellen.join(' · ')); });
    else zeilen.push(...ersteTextzeilen(b.text, ZEILEN_JE_KACHEL));
  });
  return zeilen.slice(0, ZEILEN_JE_KACHEL);
}

// Der Verlauf im Kleinen: die letzten Werte als Linie.
function MiniKurve({ werte }) {
  if (werte.length < 2) return null;
  const zahlen = werte.map((m) => m.wert);
  const min = Math.min(...zahlen);
  const spanne = Math.max(...zahlen) - min || 1;
  const punkte = zahlen.map((z, i) => [3 + (i / (zahlen.length - 1)) * 140, 44 - ((z - min) / spanne) * 38]);
  const letzter = punkte[punkte.length - 1];
  return html`
    <svg class="n-mini" viewBox="0 0 147 48" aria-hidden="true">
      <polyline points=${punkte.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />
      <circle cx=${letzter[0]} cy=${letzter[1]} r="3.6" />
    </svg>
  `;
}

// Eine Notiz als kleines Blatt: Titel, erste Zeilen, unten Kategorie und letzte Änderung.
function NotizKachel({ notiz }) {
  const gesperrt = notizen.istGesperrt(notiz);
  const kategorie = notizen.kategorieVon(notiz);
  const kinder = notizen.kinderVon(notiz).length;
  const werte = notiz.art === 'tracker' && !gesperrt ? notizen.messwerte(notiz) : [];
  const zeilen = notiz.art === 'text' && !gesperrt ? ersteZeilen(notiz) : [];

  const inhalt = () => {
    if (gesperrt) return html`<span class="n-schloss"><${Icon} name="lock" groesse=${20} /><span class="versteckt">Gesperrt</span></span>`;
    if (notiz.art === 'tracker') {
      if (!werte.length) return html`<span class="n-leer">Noch keine Werte</span>`;
      return html`
        <span class="n-wert"><b>${notizen.zahlText(werte[werte.length - 1].wert)}</b> ${notiz.einheit}</span>
        <${MiniKurve} werte=${werte.slice(-14)} />
      `;
    }
    if (!zeilen.length) return html`<span class="n-leer">Noch leer</span>`;
    return html`<span class="n-zeilen">${zeilen.map((z) => html`<span>${z}</span>`)}</span>`;
  };

  return html`
    <li data-lang=${`notiz:${notiz.id}`}>
      <button class="n-kachel" type="button" onClick=${() => geheZu(`notiz/${notiz.id}`)}>
        <strong>${notiz.titel}</strong>
        ${inhalt()}
        <span class="n-fuss">
          <span class="n-kategorie">${kategorie && html`<${Tupfer} kategorie=${kategorie} />${kategorie.name}`}</span>
          ${kinder > 0 && html`<span class="n-kinder" aria-label=${kinder === 1 ? '1 Unternotiz' : `${kinder} Unternotizen`}><${Icon} name="files" groesse=${13} />${kinder}</span>`}
          <span>${kurzerTag(notizen.letzteAenderung(notiz))}</span>
        </span>
      </button>
    </li>
  `;
}

export function Notizen({ zurueck }) {
  useDaten();
  const [neu, setNeu] = useState(null); // null | { art }
  const [filter, setFilter] = useState(gemerkterFilter);
  const liste = notizen.oberste();
  const gruppen = [
    ...kategorien().map((k) => ({ wert: k.id, name: k.name, kategorie: k })),
    { wert: 'ohne', name: 'Ohne', kategorie: null },
  ].filter((g) => liste.some((n) => gruppeVon(n) === g.wert));
  // Gibt es in der gewählten Kategorie keine Notiz mehr, erscheinen wieder alle.
  const aktiv = gruppen.length > 1 && gruppen.some((g) => g.wert === filter) ? filter : 'alle';
  const gezeigt = aktiv === 'alle' ? liste : liste.filter((n) => gruppeVon(n) === aktiv);

  const setze = (wert) => {
    gemerkterFilter = wert;
    setFilter(wert);
  };

  const waehleArt = async () => {
    const art = await waehle({
      titel: 'Was möchtest du anlegen?',
      optionen: [
        { wert: 'text', name: 'Notiz' },
        { wert: 'tracker', name: 'Messwert-Tracker' },
      ],
    });
    if (art) setNeu({ art });
  };

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Notizen" zurueck=${zurueck} />

      ${!liste.length && html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="notebook-pen" groesse=${28} strich=${1.4} /></span>
          <h2>Noch keine Notiz</h2>
          <p class="text-leise">
            Notizen enthalten Text, Checklisten und Tabellen. Ein Messwert-Tracker sammelt Zahlen mit Datum
            und zeigt ihren Verlauf, zum Beispiel dein Gewicht. Beides lässt sich mit einer PIN sperren.
          </p>
          <div class="knopf-stapel">
            <button class="knopf" type="button" onClick=${() => setNeu({ art: 'text' })}><${Icon} name="plus" /> Notiz anlegen</button>
            <button class="knopf leise" type="button" onClick=${() => setNeu({ art: 'tracker' })}><${Icon} name="chart-line" groesse=${20} /> Messwert-Tracker anlegen</button>
          </div>
        </section>
      `}

      ${gruppen.length > 1 && html`
        <div class="chips n-filter" role="group" aria-label="Kategorie">
          <button class=${`chip ${aktiv === 'alle' ? 'aktiv' : ''}`} type="button" aria-pressed=${aktiv === 'alle'} onClick=${() => setze('alle')}>Alle</button>
          ${gruppen.map((g) => html`
            <button key=${g.wert} class=${`chip ${aktiv === g.wert ? 'aktiv' : ''}`} type="button" aria-pressed=${aktiv === g.wert} onClick=${() => setze(g.wert)}>
              ${g.kategorie && html`<${Tupfer} kategorie=${g.kategorie} />`}${g.name}
            </button>
          `)}
        </div>
      `}

      ${gezeigt.length > 0 && html`
        <ul class="n-kacheln">
          ${gezeigt.map((n) => html`<${NotizKachel} key=${n.id} notiz=${n} />`)}
        </ul>
        <button class="knopf-plus" type="button" aria-label="Notiz oder Tracker anlegen" onClick=${waehleArt}>
          <${Icon} name="plus" groesse=${26} />
        </button>
      `}
      ${neu && html`<${NotizNeuBlatt} art=${neu.art} kategorie=${aktiv === 'alle' || aktiv === 'ohne' ? null : aktiv} onSchliessen=${() => setNeu(null)} />`}
    </div>
  `;
}

// Fenster zum Anlegen einer Notiz oder eines Trackers und zum Ändern der Angaben eines Trackers.
// Langes Drücken: „Bearbeiten“ ändert Titel und Kategorie, bei Messwerten den Eintrag.
registriere('notiz', { bearbeiten: (n) => oeffneBlatt((zu) => html`<${NotizNeuBlatt} art=${n.art} vorhanden=${n} onSchliessen=${zu} />`) });
registriere('messwert', {
  bearbeiten: (m) => oeffneBlatt((zu) => html`<${MesswertBlatt} notiz=${store.hole(m.notizId)} messwert=${m} onSchliessen=${zu} />`),
});

// kategorie: Vorschlag für eine neue Notiz (die gerade gefilterte Kategorie).
function NotizNeuBlatt({ art, eltern = null, vorhanden = null, kategorie = null, onSchliessen }) {
  const [titel, setTitel] = useState(vorhanden ? vorhanden.titel : '');
  const [kategorieId, setKategorieId] = useState(vorhanden ? vorhanden.kategorieId : kategorie);
  const [einheit, setEinheit] = useState(vorhanden ? vorhanden.einheit : '');
  const [fehler, setFehler] = useState('');
  const feld = useRef(null);
  const tracker = art === 'tracker';
  const mitKategorie = !eltern && !(vorhanden && notizen.elternVon(vorhanden));

  useEffect(() => {
    if (!vorhanden && feld.current) feld.current.focus();
  }, []);

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = titel.trim();
    if (!sauber) {
      setFehler(tracker ? 'Gib dem Tracker einen Namen.' : 'Gib der Notiz einen Titel.');
      return;
    }
    if (vorhanden) {
      store.aendern(vorhanden.id, { titel: sauber, einheit: einheit.trim(), kategorieId: mitKategorie ? kategorieId : null });
      onSchliessen();
      return;
    }
    const neu = notizen.neu({ art, titel: sauber, kategorieId, elternId: eltern ? eltern.id : null, einheit: einheit.trim() });
    if (!tracker) frischAngelegt = neu.id;
    onSchliessen();
    geheZu(`notiz/${neu.id}`);
  };

  const ueberschrift = vorhanden ? (tracker ? 'Tracker bearbeiten' : 'Notiz bearbeiten') : tracker ? 'Neuer Messwert-Tracker' : eltern ? 'Neue Unternotiz' : 'Neue Notiz';
  const fuss = html`
    <div class="fuss-stapel">
      ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
      <button class="knopf breit" type="button" onClick=${speichern}>${vorhanden ? 'Änderungen speichern' : 'Anlegen'}</button>
    </div>
  `;

  return html`
    <${Blatt} titel=${ueberschrift} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <form onSubmit=${speichern}>
          <input ref=${feld} class="feld gross" type="text" maxlength="100" enterkeyhint="done"
            aria-label=${tracker ? 'Name des Trackers' : 'Titel der Notiz'}
            placeholder=${tracker ? 'zum Beispiel Gewicht' : 'Titel'} value=${titel}
            onInput=${(e) => { setTitel(e.target.value); setFehler(''); }} />
        </form>
        ${tracker && html`
          <label class="feld-gruppe">
            <span>Einheit</span>
            <input class="feld" type="text" maxlength="12" placeholder="zum Beispiel kg" value=${einheit} onInput=${(e) => setEinheit(e.target.value)} />
          </label>
        `}
        ${mitKategorie && html`
          <label class="feld-gruppe">
            <span>Kategorie</span>
            <select class="feld" value=${kategorieId || ''} onChange=${(e) => setKategorieId(e.target.value || null)}>
              <option value="">Keine Kategorie</option>
              ${kategorien().map((k) => html`<option value=${k.id}>${k.name}</option>`)}
            </select>
          </label>
        `}
        ${eltern && html`<p class="feld-hinweis">Gehört zu „${eltern.titel}“.</p>`}
      </div>
    <//>
  `;
}

// ---------- Eine Notiz ----------

export function Notiz({ teil, zurueck }) {
  useDaten();
  const notiz = teil ? store.hole(teil) : null;
  if (!notiz || notiz.geloeschtAm || notiz.typ !== 'notiz') {
    return html`
      <div class="seite karten">
        <section class="leer">
          <h2>Diese Notiz gibt es nicht mehr</h2>
          <button class="knopf" type="button" onClick=${() => geheZu('notizen')}>Zu den Notizen</button>
        </section>
      </div>
    `;
  }
  if (notizen.istGesperrt(notiz) && !pin.istEntsperrt()) {
    return html`<${PinSperre} key=${notiz.id} kopf=${html`<${NotizKopf} notiz=${notiz} zurueck=${zurueck} titel=${notiz.titel} />`} />`;
  }
  if (notiz.art === 'tracker') return html`<${Tracker} key=${notiz.id} notiz=${notiz} zurueck=${zurueck} />`;
  return html`<${TextNotiz} key=${notiz.id} notiz=${notiz} zurueck=${zurueck} />`;
}

// Kopf einer Notiz: Zurück, Kategorie (oder die Notiz, zu der sie gehört) und rechts die Knöpfe.
//   titel  – nur, wo der Titel nicht auf dem Blatt steht (Tracker, gesperrte Notiz)
//   zusatz – weitere Angabe, zum Beispiel „in km“
function NotizKopf({ notiz, zurueck, titel, zusatz, children }) {
  const kategorie = notizen.kategorieVon(notiz);
  const eltern = notizen.elternVon(notiz);
  const angaben = [
    eltern ? `In „${eltern.titel}“` : kategorie && html`<${Tupfer} kategorie=${kategorie} />${kategorie.name}`,
    zusatz,
    notizen.istGesperrt(notiz) && html`<${Icon} name="lock" groesse=${13} /> PIN`,
  ];
  return html`<${SeitenKopf} titel=${titel} angaben=${angaben} zurueck=${zurueck}>${children}<//>`;
}

function TextNotiz({ notiz, zurueck }) {
  const [bearbeiten, setBearbeiten] = useState(() => {
    const neu = frischAngelegt === notiz.id;
    if (neu) frischAngelegt = null;
    return neu;
  });

  if (bearbeiten) return html`<${Editor} notiz=${notiz} zurueck=${zurueck} onFertig=${() => setBearbeiten(false)} />`;

  const schaltePunkt = (blockId, punktId) => {
    store.aendern(notiz.id, {
      bloecke: notiz.bloecke.map((b) => (b.id !== blockId ? b
        : { ...b, punkte: b.punkte.map((p) => (p.id === punktId ? { ...p, erledigt: !p.erledigt } : p)) })),
    });
  };

  return html`
    <div class="seite karten">
      <${NotizKopf} notiz=${notiz} zurueck=${zurueck}>
        <${MehrKnopf} notiz=${notiz} />
        <button class="pille-weiss" type="button" onClick=${() => setBearbeiten(true)}>Bearbeiten</button>
      <//>

      <article class="papier">
        <h1>${notiz.titel}</h1>
        <p class="papier-stand">Geändert ${datumMitZeit(notiz.geaendertAm)}</p>
        ${notizen.istLeer(notiz) && html`<p class="papier-leer">Diese Notiz ist noch leer. Tippe auf „Bearbeiten“, um zu schreiben.</p>`}
        ${notiz.bloecke.map((b) => {
          if (b.art === 'checkliste') {
            if (!b.punkte.length) return null;
            return html`
              <ul class="notiz-haken" key=${b.id}>
                ${b.punkte.map((p) => html`
                  <li class=${p.erledigt ? 'erledigt' : ''} key=${p.id}>
                    <button class="haken klein" type="button" aria-pressed=${p.erledigt}
                      aria-label=${p.erledigt ? `${p.text} wieder öffnen` : `${p.text} abhaken`}
                      onClick=${() => schaltePunkt(b.id, p.id)}>
                      <span class="haken-kreis">${p.erledigt && html`<${Icon} name="check" groesse=${13} strich=${2.6} />`}</span>
                    </button>
                    <span>${p.text}</span>
                  </li>
                `)}
              </ul>
            `;
          }
          if (b.art === 'tabelle') return html`<${TabelleAnsicht} key=${b.id} block=${b} />`;
          if (!b.text.trim()) return null;
          return html`<${TextAnsicht} key=${b.id} text=${b.text} />`;
        })}
        <div class="papier-rest" aria-hidden="true"></div>
      </article>

      <${Unternotizen} notiz=${notiz} />
    </div>
  `;
}

function TabelleAnsicht({ block }) {
  const leer = block.zeilen.every((z) => z.every((zelle) => !zelle.trim()));
  if (leer) return null;
  const [kopf, ...rest] = block.kopf ? block.zeilen : [null, ...block.zeilen];
  return html`
    <div class="tab-rahmen lesen">
      <table class=${`notiz-tabelle ${block.zeilen[0].length >= 5 ? 'eng' : ''}`}>
        ${kopf && html`<thead><tr>${kopf.map((zelle) => html`<th scope="col">${zelle}</th>`)}</tr></thead>`}
        <tbody>
          ${rest.map((zeile) => html`<tr>${zeile.map((zelle) => html`<td>${zelle}</td>`)}</tr>`)}
        </tbody>
      </table>
    </div>
  `;
}

// Unternotizen einer Notiz der ersten Ebene.
function Unternotizen({ notiz }) {
  const [neu, setNeu] = useState(null);
  if (notizen.elternVon(notiz)) return null;
  const kinder = notizen.kinderVon(notiz);

  const waehleArt = async () => {
    const art = await waehle({
      titel: 'Was soll dazu?',
      optionen: [
        { wert: 'text', name: 'Unternotiz' },
        { wert: 'tracker', name: 'Messwert-Tracker' },
      ],
    });
    if (art) setNeu({ art });
  };

  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf">
        <h2>Unternotizen</h2>
        <span class="kopf-rechts">
          ${kinder.length > 0 && html`<span>${kinder.length}</span>`}
          <${KartenPlus} name="Unternotiz hinzufügen" onKlick=${waehleArt} />
        </span>
      </div>
      ${kinder.length > 0 && html`
        <ul class="gruppe">
          ${kinder.map((k) => html`<${NotizZeile} key=${k.id} notiz=${k} />`)}
        </ul>
      `}
      ${neu && html`<${NotizNeuBlatt} art=${neu.art} eltern=${notiz} onSchliessen=${() => setNeu(null)} />`}
    </section>
  `;
}

// „…“ im Kopf: sperren, Sperre aufheben, löschen. Beim Tracker auch Name, Einheit und Kategorie (onAngaben).
function MehrKnopf({ notiz, onAngaben }) {
  const [pinFenster, setPinFenster] = useState(false);
  const eltern = notizen.elternVon(notiz);
  const ueberEltern = Boolean(eltern && eltern.gesperrt);

  const sperren = () => {
    if (!pin.istGesetzt()) {
      setPinFenster(true);
      return;
    }
    store.aendern(notiz.id, { gesperrt: true });
    melde('Gesperrt. Beim nächsten Öffnen der App fragt die Notiz nach der PIN.');
  };

  const oeffne = async () => {
    const wahl = await waehle({
      titel: notiz.titel,
      text: ueberEltern ? `Gesperrt über die Notiz „${eltern.titel}“.` : null,
      optionen: [
        onAngaben && { wert: 'angaben', name: 'Name, Einheit und Kategorie', art: 'leise' },
        !ueberEltern && !notiz.gesperrt && { wert: 'sperren', name: 'Mit PIN sperren', art: 'leise' },
        !ueberEltern && notiz.gesperrt && { wert: 'wieder', name: 'Jetzt wieder sperren', art: 'leise' },
        !ueberEltern && notiz.gesperrt && { wert: 'aufheben', name: 'Sperre aufheben', art: 'leise' },
        { wert: 'loeschen', name: notiz.art === 'tracker' ? 'Tracker löschen' : 'Notiz löschen', art: 'leise gefahr-text' },
      ].filter(Boolean),
    });
    if (wahl === 'angaben') onAngaben();
    if (wahl === 'sperren') sperren();
    if (wahl === 'wieder') pin.sperre();
    if (wahl === 'aufheben') {
      store.aendern(notiz.id, { gesperrt: false });
      melde('Die Sperre ist aufgehoben.');
    }
    if (wahl === 'loeschen' && await loescheNotiz(notiz)) geheZu(eltern ? `notiz/${eltern.id}` : 'notizen');
  };

  return html`
    <button class="kopf-zurueck" type="button" aria-label="Mehr: sperren oder löschen" onClick=${oeffne}><${Icon} name="ellipsis" groesse=${20} /></button>
    ${pinFenster && html`
      <${PinBlatt} modus="einrichten" onSchliessen=${() => setPinFenster(false)}
        onFertig=${() => { store.aendern(notiz.id, { gesperrt: true }); melde('PIN festgelegt, die Notiz ist gesperrt.'); }} />
    `}
  `;
}

// ---------- Schreiben: Titel, Kategorie und Blöcke ----------
// Änderungen werden laufend gespeichert (kurz nach der letzten Eingabe und beim Verlassen).

const BLOCK_NAMEN = { text: 'Text', checkliste: 'Checkliste', tabelle: 'Tabelle' };

const FORMATE = [
  { art: 'ueberschrift', icon: 'heading', name: 'Überschrift' },
  { art: 'fett', icon: 'bold', name: 'Fett' },
  { art: 'kursiv', icon: 'italic', name: 'Kursiv' },
  { art: 'unterstrichen', icon: 'underline', name: 'Unterstrichen' },
  { art: 'durchgestrichen', icon: 'strikethrough', name: 'Durchgestrichen' },
  { art: 'marker', icon: 'highlighter', name: 'Marker' },
  { art: 'liste', icon: 'list', name: 'Liste' },
  { art: 'nummern', icon: 'list-ordered', name: 'Nummerierte Liste' },
];

function Editor({ notiz, zurueck, onFertig }) {
  const [titel, setTitel] = useState(notiz.titel);
  const [kategorieId, setKategorieId] = useState(notiz.kategorieId);
  const [bloecke, setBloecke] = useState(notiz.bloecke && notiz.bloecke.length ? notiz.bloecke : [notizen.neuerBlock('text')]);
  const [entwuerfe, setEntwuerfe] = useState({}); // angefangene, noch nicht hinzugefügte Checklistenpunkte
  const [schreibt, setSchreibt] = useState(null); // Kennung des Textblocks, in dem die Schreibmarke steht (sonst null)
  const felder = useRef({}); // Kennung eines Textblocks -> Funktion, die dort formatiert
  const leiste = useRef(null);
  const stand = useRef(null);
  const gespeichert = useRef(JSON.stringify({ titel: notiz.titel, kategorieId: notiz.kategorieId, bloecke: notiz.bloecke }));
  const eltern = notizen.elternVon(notiz);
  const kategorie = kategorien().find((k) => k.id === kategorieId) || null;
  stand.current = { titel, kategorieId, bloecke, entwuerfe };

  const speichere = (mitEntwuerfen) => {
    const s = stand.current;
    const fertig = s.bloecke.map((b) => {
      const offen = mitEntwuerfen && b.art === 'checkliste' ? (s.entwuerfe[b.id] || '').trim() : '';
      return offen ? { ...b, punkte: [...b.punkte, neuerPunkt(offen)] } : b;
    });
    const angaben = { titel: s.titel.trim() || 'Ohne Titel', kategorieId: s.kategorieId, bloecke: fertig };
    const text = JSON.stringify(angaben);
    if (text === gespeichert.current) return;
    gespeichert.current = text;
    store.aendern(notiz.id, angaben);
  };

  useEffect(() => {
    const uhr = setTimeout(() => speichere(false), 600);
    return () => clearTimeout(uhr);
  }, [titel, kategorieId, bloecke]);
  useEffect(() => () => speichere(true), []);
  useEffect(() => haltSichtbar(leiste.current), []);

  const aendereBlock = (id, angaben) => setBloecke((alt) => alt.map((b) => (b.id === id ? { ...b, ...angaben } : b)));
  const verschiebe = (index, um) => setBloecke((alt) => {
    const neu = [...alt];
    const [block] = neu.splice(index, 1);
    neu.splice(index + um, 0, block);
    return neu;
  });
  const entferne = (block) => {
    const vorher = bloecke;
    setBloecke(bloecke.filter((b) => b.id !== block.id));
    melde(`${BLOCK_NAMEN[block.art]} entfernt`, { aktion: 'Rückgängig', beiAktion: () => setBloecke(vorher) });
  };
  const inText = bloecke.some((b) => b.id === schreibt);

  return html`
    <div class="seite karten">
      <h1 class="versteckt">Notiz bearbeiten</h1>
      <header class="l-kopf">
        <button class="kopf-zurueck" type="button" aria-label="Zurück" onClick=${() => geheZu(zurueck)}>
          <${Icon} name="chevron-left" groesse=${21} />
        </button>
        <div class="l-kopf-text">
          ${eltern ? html`<${Angaben} teile=${[`In „${eltern.titel}“`]} />` : html`
            <label class="pille-weiss n-wahl">
              ${kategorie && html`<${Tupfer} kategorie=${kategorie} />`}
              <span>${kategorie ? kategorie.name : 'Kategorie'}</span>
              <${Icon} name="chevron-down" groesse=${16} />
              <select aria-label="Kategorie" value=${kategorieId || ''} onChange=${(e) => setKategorieId(e.target.value || null)}>
                <option value="">Keine Kategorie</option>
                ${kategorien().map((k) => html`<option value=${k.id}>${k.name}</option>`)}
              </select>
            </label>
          `}
        </div>
        <button class="pille-weiss schwarz" type="button" onClick=${onFertig}>Fertig</button>
      </header>

      <div class="n-leiste" ref=${leiste}>
        <div role="toolbar" aria-label="Formatierung">
          ${FORMATE.map((f) => html`
            <button type="button" aria-label=${f.name} title=${f.name} disabled=${!inText}
              onMouseDown=${(e) => e.preventDefault()} onClick=${() => felder.current[schreibt](f.art)}>
              <${Icon} name=${f.icon} groesse=${19} />
            </button>
          `)}
        </div>
      </div>

      <article class="papier" onFocusCapture=${(e) => setSchreibt(e.target.dataset.block || null)}>
        <${WachsFeld} klasse="papier-titel" text=${titel} name="Titel der Notiz" platzhalter="Titel" laenge=${100} einzeilig=${true}
          onAendern=${setTitel} />

        ${bloecke.map((b, i) => html`
          <section class="n-block" key=${b.id}>
            ${bloecke.length > 1 && html`
              <div class="n-block-kopf">
                <span>${BLOCK_NAMEN[b.art]}</span>
                <button type="button" aria-label=${`${BLOCK_NAMEN[b.art]} nach oben`} disabled=${i === 0} onClick=${() => verschiebe(i, -1)}>
                  <${Icon} name="arrow-up" groesse=${17} />
                </button>
                <button type="button" aria-label=${`${BLOCK_NAMEN[b.art]} nach unten`} disabled=${i === bloecke.length - 1} onClick=${() => verschiebe(i, 1)}>
                  <${Icon} name="arrow-down" groesse=${17} />
                </button>
                <button type="button" aria-label=${`${BLOCK_NAMEN[b.art]} entfernen`} onClick=${() => entferne(b)}>
                  <${Icon} name="trash-2" groesse=${17} />
                </button>
              </div>
            `}
            ${b.art === 'text' && html`
              <${TextBlock} text=${b.text} kennung=${b.id} onAendern=${(text) => aendereBlock(b.id, { text })}
                anmelden=${(formatieren) => { felder.current[b.id] = formatieren; }} />
            `}
            ${b.art === 'checkliste' && html`
              <${PunktListe} punkte=${b.punkte} onAendern=${(punkte) => aendereBlock(b.id, { punkte })}
                entwurf=${entwuerfe[b.id] || ''} onEntwurf=${(text) => setEntwuerfe({ ...entwuerfe, [b.id]: text })}
                platzhalter="Punkt hinzufügen" />
            `}
            ${b.art === 'tabelle' && html`<${TabelleBlock} block=${b} onAendern=${(angaben) => aendereBlock(b.id, angaben)} />`}
          </section>
        `)}

        <div class="n-neu" role="group" aria-label="Block hinzufügen">
          ${Object.keys(BLOCK_NAMEN).map((art) => html`
            <button class="gestrichelt" type="button" onClick=${() => setBloecke([...bloecke, notizen.neuerBlock(art)])}>
              <${Icon} name="plus" groesse=${15} /> ${BLOCK_NAMEN[art]}
            </button>
          `)}
        </div>
      </article>

      <button class="knopf breit" type="button" onClick=${onFertig}>Fertig</button>
    </div>
  `;
}

// Hält die Leiste mit den Formaten im Bild. Öffnet sich die Tastatur, schiebt das iPhone die ganze App nach
// oben und damit den Rand, an dem die Leiste klebt, aus dem Bild. Sie rückt dann um dieses Stück nach.
function haltSichtbar(leiste) {
  const sicht = window.visualViewport;
  if (!sicht || !leiste) return undefined;
  const bereich = leiste.closest('.inhalt');
  const miss = () => {
    const tippt = document.activeElement && document.activeElement.matches('textarea, input');
    const verdeckt = tippt ? Math.max(0, Math.round(sicht.offsetTop - bereich.getBoundingClientRect().top)) : 0;
    leiste.style.top = `${verdeckt}px`;
  };
  const anlaesse = [[sicht, 'resize'], [sicht, 'scroll'], [document, 'focusin'], [document, 'focusout']];
  anlaesse.forEach(([ziel, name]) => ziel.addEventListener(name, miss));
  return () => anlaesse.forEach(([ziel, name]) => ziel.removeEventListener(name, miss));
}

// Das iPhone rückt den Text in mehrzeiligen Feldern links und rechts um ein paar Punkte ein, ohne es zu verraten.
// Einmal gemessen: Ab welcher Breite passt eine Zeile noch auf eine Zeile?
let feldRand = null;
function messeFeldRand() {
  if (feldRand !== null) return feldRand;
  const stil = 'position:absolute;left:-999px;top:0;margin:0;padding:0;border:0;min-height:0;font:16px/20px monospace;letter-spacing:0;visibility:hidden;';
  const zeile = document.createElement('span');
  const feld = document.createElement('textarea');
  zeile.style.cssText = `${stil}white-space:pre`;
  feld.style.cssText = `${stil}height:0;overflow:hidden;resize:none;overflow-wrap:anywhere`;
  zeile.textContent = 'xxxxxxxxxx';
  feld.value = zeile.textContent;
  document.body.append(zeile, feld);
  const breite = Math.ceil(zeile.getBoundingClientRect().width);
  let mehr = 0;
  while (mehr < 14) {
    feld.style.width = `${breite + mehr}px`;
    if (feld.scrollHeight < 30) break;
    mehr += 1;
  }
  zeile.remove();
  feld.remove();
  feldRand = mehr < 14 ? Math.floor(mehr / 2) : 0;
  return feldRand;
}

// Mehrzeiliges Feld, das mit dem Text wächst: Ein Zwilling mit demselben Text liegt dahinter und gibt die Höhe vor.
//   gemalt    – der Zwilling ist zu sehen (formatiert), der Text im Feld selbst durchsichtig
//   einzeilig – Umbrüche gibt es nur, wo die Zeile voll ist (Titel). Enter schließt die Tastatur.
function WachsFeld({ klasse = '', text, name, platzhalter, laenge, einzeilig = false, gemalt = false, kennung = null, feld = null, onAendern, onEingabe }) {
  const eigenes = useRef(null);
  const huelle = useRef(null);
  const ref = feld || eigenes;
  const [passt, setPasst] = useState(true);

  useLayoutEffect(() => { huelle.current.style.setProperty('--feld-rand', `${messeFeldRand()}px`); }, []);
  // Ganz selten bricht das Feld anders um als sein Zwilling (Rundung an den Rändern der Formate). Dann läge die
  // Schreibmarke neben dem gemalten Text, und das Feld zeigt seinen Text lieber selbst, ohne Formatierung.
  useLayoutEffect(() => {
    const el = ref.current;
    el.style.cssText = 'height:0;min-height:0';
    const hoehe = el.scrollHeight;
    el.style.cssText = '';
    const bild = huelle.current.firstElementChild;
    const gleich = Math.abs(bild.lastElementChild.getBoundingClientRect().bottom - bild.getBoundingClientRect().top - hoehe) < 4;
    if (!gleich) el.style.height = `${hoehe}px`;
    setPasst(gleich);
  }, [text]);

  const eingabe = (e) => (onEingabe ? onEingabe(e) : onAendern(einzeilig ? e.target.value.replace(/\s*\n\s*/g, ' ') : e.target.value));
  return html`
    <div class=${`wachs ${klasse} ${gemalt && passt ? 'gemalt' : ''}`} ref=${huelle}>
      <${SchreibBild} text=${text} />
      <textarea ref=${ref} rows="1" aria-label=${name} placeholder=${platzhalter} maxlength=${laenge || null} enterkeyhint=${einzeilig ? 'done' : null}
        data-block=${kennung} value=${text} onInput=${eingabe}
        onKeyDown=${einzeilig ? (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } } : null}></textarea>
    </div>
  `;
}

// Textblock auf dem linierten Blatt. Die Leiste oben formatiert in dem Block, in dem die Schreibmarke steht.
//   anmelden – übergibt der Leiste die Funktion, die hier formatiert
function TextBlock({ text, kennung, onAendern, anmelden }) {
  const feld = useRef(null);
  const auswahl = useRef(null); // nach dem nächsten Zeichnen zu setzende Auswahl

  // Gleich nach dem Zeichnen, noch bevor die nächste Eingabe ankommt.
  useLayoutEffect(() => {
    if (auswahl.current && feld.current) {
      const { von, bis } = auswahl.current;
      auswahl.current = null;
      feld.current.focus();
      feld.current.setSelectionRange(von, bis);
    }
  });

  const wende = (ergebnis) => {
    auswahl.current = { von: ergebnis.von, bis: ergebnis.bis };
    onAendern(ergebnis.text);
  };

  anmelden((art) => {
    const el = feld.current;
    if (el) wende(formatiere(art, el.value, el.selectionStart, el.selectionEnd));
  });

  const eingabe = (e) => {
    const el = e.target;
    const neu = el.value;
    // Nach einem Zeilenumbruch in einer Liste geht die Liste weiter.
    if (neu.length === text.length + 1 && el.selectionStart === el.selectionEnd) {
      const weiter = setzeListeFort(neu, el.selectionStart);
      if (weiter) {
        wende(weiter);
        return;
      }
    }
    onAendern(neu);
  };

  return html`<${WachsFeld} klasse="papier-text" feld=${feld} text=${text} name="Text" platzhalter="Schreib los …" gemalt=${true}
    kennung=${kennung} onEingabe=${eingabe} />`;
}

const MAX_SPALTEN = 6;

function TabelleBlock({ block, onAendern }) {
  const zeilen = block.zeilen;
  const spalten = zeilen[0].length;
  const setze = (z, s, text) => onAendern({ zeilen: zeilen.map((zeile, i) => (i === z ? zeile.map((zelle, j) => (j === s ? text : zelle)) : zeile)) });

  return html`
    <div class="tab-block">
      <div class="tab-rahmen">
        <table class="tab-bearbeiten">
          <tbody>
            ${zeilen.map((zeile, z) => html`
              <tr class=${block.kopf && z === 0 ? 'kopfzeile' : ''}>
                ${zeile.map((zelle, s) => html`
                  <td>
                    <input class="feld" type="text" value=${zelle} aria-label=${`Zeile ${z + 1}, Spalte ${s + 1}`}
                      onInput=${(e) => setze(z, s, e.target.value)} />
                  </td>
                `)}
                <td class="tab-knopf">
                  <button class="knopf-rund" type="button" aria-label=${`Zeile ${z + 1} entfernen`} disabled=${zeilen.length === 1}
                    onClick=${() => onAendern({ zeilen: zeilen.filter((_, i) => i !== z) })}>
                    <${Icon} name="x" groesse=${17} />
                  </button>
                </td>
              </tr>
            `)}
            <tr>
              ${zeilen[0].map((_, s) => html`
                <td class="tab-knopf">
                  <button class="knopf-rund" type="button" aria-label=${`Spalte ${s + 1} entfernen`} disabled=${spalten === 1}
                    onClick=${() => onAendern({ zeilen: zeilen.map((zeile) => zeile.filter((__, j) => j !== s)) })}>
                    <${Icon} name="x" groesse=${17} />
                  </button>
                </td>
              `)}
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="chips">
        <button class="chip" type="button" onClick=${() => onAendern({ zeilen: [...zeilen, zeilen[0].map(() => '')] })}><${Icon} name="plus" groesse=${16} /> Zeile</button>
        <button class="chip" type="button" disabled=${spalten >= MAX_SPALTEN} onClick=${() => onAendern({ zeilen: zeilen.map((zeile) => [...zeile, '']) })}><${Icon} name="plus" groesse=${16} /> Spalte</button>
        <button class=${`chip ${block.kopf ? 'aktiv' : ''}`} type="button" aria-pressed=${block.kopf} onClick=${() => onAendern({ kopf: !block.kopf })}>Erste Zeile als Kopf</button>
      </div>
    </div>
  `;
}

// ---------- Messwert-Tracker ----------

const ZEITRAEUME = [
  { wert: 30, name: '30 Tage' },
  { wert: 90, name: '90 Tage' },
  { wert: 365, name: '1 Jahr' },
  { wert: 0, name: 'Alles' },
];

function leseZahl(text) {
  const sauber = text.trim().replace(',', '.');
  if (!sauber) return null;
  const zahl = Number(sauber);
  return Number.isFinite(zahl) ? zahl : null;
}

function Tracker({ notiz, zurueck }) {
  const [datum, setDatum] = useState(heute());
  const [eingabe, setEingabe] = useState('');
  const [fehler, setFehler] = useState('');
  const [zeitraum, setZeitraum] = useState(90);
  const [alleZeigen, setAlleZeigen] = useState(false);
  const [offen, setOffen] = useState(null); // Messwert, der gerade bearbeitet wird
  const [bearbeiten, setBearbeiten] = useState(false);
  const tag = heute();
  const alle = notizen.messwerte(notiz);
  const gezeigt = zeitraum ? alle.filter((m) => m.datum >= plusTage(tag, -zeitraum + 1)) : alle;
  const neueste = [...alle].reverse();
  const liste = alleZeigen ? neueste : neueste.slice(0, 7);

  const hinzu = (e) => {
    e.preventDefault();
    const zahl = leseZahl(eingabe);
    if (zahl === null) return setFehler('Gib eine Zahl ein, zum Beispiel 64,5.');
    if (!datum) return setFehler('Wähle ein Datum.');
    if (datum > tag) return setFehler('Das Datum liegt in der Zukunft.');
    const art = notizen.setzeMesswert(notiz, datum, zahl);
    setEingabe('');
    setFehler('');
    melde(art === 'ersetzt' ? `Wert vom ${datumKurz(datumAusText(datum))} ersetzt` : 'Wert eingetragen');
    return null;
  };

  const werte = gezeigt.map((m) => m.wert);
  const letzter = gezeigt[gezeigt.length - 1];
  const unterschied = gezeigt.length > 1 ? letzter.wert - gezeigt[0].wert : null;

  return html`
    <div class="seite karten">
      <${NotizKopf} notiz=${notiz} zurueck=${zurueck} titel=${notiz.titel} zusatz=${notiz.einheit ? `Messwerte in ${notiz.einheit}` : 'Messwerte'}>
        <${MehrKnopf} notiz=${notiz} onAngaben=${() => setBearbeiten(true)} />
      <//>

      <section class="abschnitt">
        <div class="abschnitt-kopf"><h2>Neuer Wert</h2></div>
        <form class="wert-neu" novalidate onSubmit=${hinzu}>
          <label>
            <span>Datum</span>
            <input class="feld" type="date" max=${tag} value=${datum} onInput=${(e) => { setDatum(e.target.value); setFehler(''); }} />
          </label>
          <label>
            <span>Wert${notiz.einheit ? ` in ${notiz.einheit}` : ''}</span>
            <input class="feld" type="text" inputmode="decimal" enterkeyhint="done" placeholder="0" value=${eingabe}
              onInput=${(e) => { setEingabe(e.target.value); setFehler(''); }} />
          </label>
          <button class="punkt-plus" type="submit" aria-label="Wert eintragen"><${Icon} name="plus" groesse=${20} /></button>
          ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
        </form>
      </section>

      <section class="abschnitt n-verlauf">
        <div class="abschnitt-kopf"><h2>Verlauf</h2></div>
        <div class="wahl" role="group" aria-label="Zeitraum">
          ${ZEITRAEUME.map((z) => html`
            <button type="button" class=${zeitraum === z.wert ? 'aktiv' : ''} aria-pressed=${zeitraum === z.wert} onClick=${() => setZeitraum(z.wert)}>${z.name}</button>
          `)}
        </div>
        ${letzter ? html`
          <div class="n-stand">
            <div>
              <strong>${notizen.zahlText(letzter.wert)}${notiz.einheit && html` <small>${notiz.einheit}</small>`}</strong>
              <span>${tagLesbar(letzter.datum)}</span>
            </div>
            ${unterschied !== null && html`
              <div>
                <b>${unterschied > 0 ? '+' : unterschied < 0 ? '−' : '±'}${mitEinheit(notiz, Math.abs(unterschied))}</b>
                <span>im Zeitraum</span>
              </div>
            `}
          </div>
          <${Kurve} werte=${gezeigt} einheit=${notiz.einheit} />
          <dl class="n-grenzen">
            <div><dt>Niedrigster Wert</dt><dd>${mitEinheit(notiz, Math.min(...werte))}</dd></div>
            <div><dt>Höchster Wert</dt><dd>${mitEinheit(notiz, Math.max(...werte))}</dd></div>
          </dl>
        ` : html`
          <p class="leer-zeile">${alle.length ? 'In diesem Zeitraum gibt es keine Werte.' : 'Noch keine Werte. Trag oben den ersten ein.'}</p>
        `}
      </section>

      ${alle.length > 0 && html`
        <section class="abschnitt">
          <div class="abschnitt-kopf"><h2>Einträge</h2><span>${alle.length}</span></div>
          <ul class="gruppe n-eintraege">
            ${liste.map((m) => html`
              <li class="zeile" key=${m.id} data-lang=${`messwert:${m.id}`}>
                <button class="zeile-haupt" type="button" onClick=${() => setOffen(m)}>
                  <span class="zeile-text"><strong>${tagLesbar(m.datum)}</strong></span>
                  <span class="zeile-zahl">${mitEinheit(notiz, m.wert)}</span>
                  <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
                </button>
              </li>
            `)}
          </ul>
          ${neueste.length > 7 && html`
            <button class="karte-mehr" type="button" onClick=${() => setAlleZeigen(!alleZeigen)}>
              ${alleZeigen ? 'Weniger zeigen' : `Alle ${neueste.length} Einträge zeigen`}
            </button>
          `}
        </section>
      `}

      ${offen && html`<${MesswertBlatt} notiz=${notiz} messwert=${offen} onSchliessen=${() => setOffen(null)} />`}
      ${bearbeiten && html`<${NotizNeuBlatt} art="tracker" vorhanden=${notiz} onSchliessen=${() => setBearbeiten(false)} />`}
    </div>
  `;
}

function MesswertBlatt({ notiz, messwert, onSchliessen }) {
  const [datum, setDatum] = useState(messwert.datum);
  const [eingabe, setEingabe] = useState(notizen.zahlText(messwert.wert));
  const [fehler, setFehler] = useState('');
  const tag = heute();

  const speichern = () => {
    const zahl = leseZahl(eingabe);
    if (zahl === null) return setFehler('Gib eine Zahl ein, zum Beispiel 64,5.');
    if (!datum || datum > tag) return setFehler('Wähle ein Datum, das nicht in der Zukunft liegt.');
    notizen.setzeMesswert(notiz, datum, zahl, messwert.id);
    onSchliessen();
    return null;
  };

  const loeschen = async () => {
    if (await loescheMesswert(messwert)) onSchliessen();
  };

  const fuss = html`
    <div class="fuss-stapel">
      ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
      <button class="knopf breit" type="button" onClick=${speichern}>Änderungen speichern</button>
    </div>
  `;

  return html`
    <${Blatt} titel="Eintrag ändern" onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <label class="feld-gruppe">
          <span>Datum</span>
          <input class="feld" type="date" max=${tag} value=${datum} onInput=${(e) => { setDatum(e.target.value); setFehler(''); }} />
        </label>
        <label class="feld-gruppe">
          <span>Wert${notiz.einheit ? ` in ${notiz.einheit}` : ''}</span>
          <input class="feld" type="text" inputmode="decimal" value=${eingabe} onInput=${(e) => { setEingabe(e.target.value); setFehler(''); }} />
        </label>
        <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
          <${Icon} name="trash-2" groesse=${20} /> Eintrag löschen
        </button>
      </div>
    <//>
  `;
}

// Verlaufskurve als Zeichnung. Die Tage liegen maßstäblich auf der Achse.
function Kurve({ werte, einheit }) {
  const B = 340;
  const H = 180;
  const links = 40;
  const rechts = 12;
  const oben = 14;
  const unten = 26;
  const zahlen = werte.map((m) => m.wert);
  let min = Math.min(...zahlen);
  let max = Math.max(...zahlen);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const rand = (max - min) * 0.1;
  min -= rand;
  max += rand;
  const erster = werte[0].datum;
  const spanne = Math.max(1, tageZwischen(erster, werte[werte.length - 1].datum));
  const x = (m) => (werte.length === 1 ? links + (B - links - rechts) / 2 : links + (tageZwischen(erster, m.datum) / spanne) * (B - links - rechts));
  const y = (wert) => oben + (1 - (wert - min) / (max - min)) * (H - oben - unten);
  const punkte = werte.map((m) => [x(m), y(m.wert)]);
  const linie = punkte.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  const flaeche = `${linie} L${punkte[punkte.length - 1][0].toFixed(1)} ${H - unten} L${punkte[0][0].toFixed(1)} ${H - unten} Z`;
  const stufen = [max - rand, (min + max) / 2, min + rand];
  const letzter = punkte[punkte.length - 1];
  const beschreibung = `Verlauf von ${notizen.zahlText(werte[0].wert)} am ${datumKurz(datumAusText(erster))} bis ${notizen.zahlText(werte[werte.length - 1].wert)} am ${datumKurz(datumAusText(werte[werte.length - 1].datum))}${einheit ? `, in ${einheit}` : ''}`;

  return html`
    <svg class="kurve" viewBox=${`0 0 ${B} ${H}`} role="img" aria-label=${beschreibung}>
      ${stufen.map((wert) => html`
        <line x1=${links} x2=${B - rechts} y1=${y(wert)} y2=${y(wert)} class="kurve-linie" />
        <text x=${links - 6} y=${y(wert) + 4} text-anchor="end" class="kurve-zahl">${notizen.zahlText(Math.round(wert * 10) / 10)}</text>
      `)}
      ${werte.length > 1 && html`<path d=${flaeche} class="kurve-flaeche" />`}
      ${werte.length > 1 && html`<path d=${linie} class="kurve-strich" />`}
      ${werte.length <= 45 && punkte.slice(0, -1).map(([px, py]) => html`<circle cx=${px} cy=${py} r="2.6" class="kurve-punkt" />`)}
      <circle cx=${letzter[0]} cy=${letzter[1]} r="4.5" class="kurve-letzter" />
      <text x=${links} y=${H - 7} text-anchor="start" class="kurve-zahl">${datumKurz(datumAusText(erster))}</text>
      ${werte.length > 1 && html`<text x=${B - rechts} y=${H - 7} text-anchor="end" class="kurve-zahl">${datumKurz(datumAusText(werte[werte.length - 1].datum))}</text>`}
    </svg>
  `;
}
