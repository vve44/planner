// Zyklus (seit 10.8.0 im Dashboard-Look): Periodenbeginn und -ende eintragen, Zyklustag und geschätzte
// Phase als Ring, darunter die eingetragenen Zyklen als Balken und die Einstellungen.
// Dazu die Karte für den Tagesbereich und der Streifen für die Kachel in der Übersicht.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { Blatt, melde, oeffneBlatt } from '../bausteine/fenster.js';
import { loeschePeriode } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { SeitenKopf } from '../bausteine/karten-teile.js';
import { useDaten, geheZu } from '../haken.js';
import * as store from '../store.js';
import * as zyklus from '../zyklus.js';
import { heute, tageZwischen, tageKurz } from '../hilfen.js';

const HINWEIS = 'Die Phase ist eine grobe Schätzung aus deinen Einträgen. Sie eignet sich nicht zur Verhütung und nicht für medizinische Entscheidungen. Deine Angaben bleiben auf diesem Gerät.';

// Streifen mit den vier Phasen und einer Marke für heute (Kachel in der Übersicht).
export function PhasenStreifen({ st }) {
  const tage = zyklus.phasenTage(st);
  if (!tage) return null;
  const stelle = Math.min(100, ((st.zyklustag - 0.5) / tage.laenge) * 100);
  return html`
    <span class="phasen-balken" aria-hidden="true">
      ${zyklus.PHASEN.map((p) => tage[p.wert] > 0 && html`<i class=${`phase-${p.wert}`} style=${`flex:${tage[p.wert]}`}></i>`)}
      <b style=${`left:${stelle}%`}></b>
    </span>
  `;
}

// Überschrift und Text zum heutigen Stand.
function standText(st) {
  if (st.veraltet) {
    return {
      titel: 'Keine aktuelle Schätzung',
      text: `Der letzte eingetragene Periodenbeginn liegt ${st.zyklustag - 1} Tage zurück. Trag deine letzte Periode ein, dann schätzt die App wieder.`,
    };
  }
  if (st.brauchtLaenge) {
    return { titel: `Zyklustag ${st.zyklustag}`, text: 'Für die Phase fehlt noch deine übliche Zykluslänge.' };
  }
  return { titel: zyklus.phaseName(st.phase), text: zyklus.phasenText(st.phase) };
}

// ---------- Karte im Tagesbereich ----------

export function ZyklusHeute({ tag, kopfLang = null }) {
  if (!zyklus.imTagesbereich()) return null;
  const st = zyklus.stand(tag);
  if (!st || st.veraltet) return null;
  const { titel, text } = standText(st);
  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf" data-lang=${kopfLang}>
        <h2>Zyklus</h2>
        <span class="kopf-rechts">
          ${!st.brauchtLaenge && html`<span>Tag ${st.zyklustag}</span>`}
          <button class="knopf-text" type="button" onClick=${() => geheZu('zyklus')}>Öffnen</button>
        </span>
      </div>
      <div class="karte hinweis-karte">
        <span class="karte-icon"><${Icon} name="droplet" /></span>
        <div>
          <h2>${titel}</h2>
          <p>${text}</p>
        </div>
      </div>
    </section>
  `;
}

// ---------- Seite ----------

export function Zyklus({ zurueck }) {
  useDaten();
  const [fenster, setFenster] = useState(null); // null | { neu: true } | { id, beenden } | 'laenge' | 'texte'
  const zu = () => setFenster(null);
  const alle = zyklus.perioden();
  const st = zyklus.stand();

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Zyklus" zurueck=${zurueck} />

      ${st ? html`
        <${Stand} st=${st} onEintragen=${setFenster} onLaenge=${() => setFenster('laenge')} />
        <${Zyklen} alle=${alle} st=${st} onOeffnen=${(p) => setFenster({ id: p.id })} />
      ` : html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="droplet" groesse=${28} strich=${1.4} /></span>
          <h2>Noch nichts eingetragen</h2>
          <p class="text-leise">
            Du trägst nur ein, wann deine Periode beginnt und endet. Daraus schätzt die App den Zyklustag
            und die Phase und zeigt beides im Tab „Heute“, mit einem kurzen Hinweis zur Phase.
          </p>
          <button class="knopf" type="button" onClick=${() => setFenster({ neu: true })}>
            <${Icon} name="plus" /> Periodenbeginn eintragen
          </button>
        </section>
      `}

      <${Einstellungen} onLaenge=${() => setFenster('laenge')} onTexte=${() => setFenster('texte')} />
      <p class="karten-text">${HINWEIS}</p>

      ${fenster && fenster !== 'laenge' && fenster !== 'texte' && html`<${PeriodeBlatt} offen=${fenster} onSchliessen=${zu} />`}
      ${fenster === 'laenge' && html`<${LaengeBlatt} onSchliessen=${zu} />`}
      ${fenster === 'texte' && html`<${TexteBlatt} onSchliessen=${zu} />`}
    </div>
  `;
}

// ---------- Stand heute: Ring, Phase und Knopf ----------

const RING = { groesse: 236, radius: 104, dicke: 20, luecke: 5 };

// Ring mit den vier Phasen des laufenden Zyklus, der Punkt zeigt heute. Oben beginnt der erste Zyklustag.
// Ohne bekannte Zykluslänge lassen sich die Phasen nicht verteilen, dann bleibt der Ring grau.
function PhasenRing({ st }) {
  const { groesse, radius, dicke, luecke } = RING;
  const mitte = groesse / 2;
  const umfang = 2 * Math.PI * radius;
  const tage = zyklus.phasenTage(st);
  const kreis = (mehr) => html`<circle cx=${mitte} cy=${mitte} r=${radius} fill="none" stroke-width=${dicke} ...${mehr} />`;

  let punkt = null;
  let boegen = kreis({ class: 'y-spur' });
  if (tage) {
    let davor = 0;
    boegen = zyklus.PHASEN.filter((p) => tage[p.wert] > 0).map((p) => {
      const laenge = (tage[p.wert] / tage.laenge) * umfang;
      const bogen = kreis({
        key: p.wert,
        class: st.phase === p.wert ? 'aktiv' : '',
        style: `stroke:var(--phase-${p.wert})`,
        'stroke-dasharray': `${Math.max(1, laenge - luecke)} ${umfang}`,
        // Jeder Bogen ist an seinen Anfang gedreht. Ein negativer Strichversatz ist in Safari fehleranfällig (WebKit 249307).
        transform: `rotate(${((davor + luecke / 2) / umfang) * 360 - 90} ${mitte} ${mitte})`,
      });
      davor += laenge;
      return bogen;
    });
    // Dauert der Zyklus länger als üblich, bleibt der Punkt am Ende des Rings stehen.
    const winkel = ((Math.min(st.zyklustag, tage.laenge) - 0.5) / tage.laenge) * 2 * Math.PI - Math.PI / 2;
    punkt = html`<circle class="y-punkt" cx=${mitte + radius * Math.cos(winkel)} cy=${mitte + radius * Math.sin(winkel)} r="12" />`;
  }

  return html`
    <div class="y-ring">
      <svg viewBox=${`0 0 ${groesse} ${groesse}`} aria-hidden="true">${boegen}${punkt}</svg>
      <p><span>Tag</span> <strong>${st.zyklustag}</strong> ${st.laenge && html`<span>von etwa ${st.laenge.tage}</span>`}</p>
    </div>
  `;
}

function Merksatz({ children }) {
  return html`<p class="y-merk"><${Icon} name="circle-alert" groesse=${17} /><span>${children}</span></p>`;
}

function Stand({ st, onEintragen, onLaenge }) {
  const { titel, text } = standText(st);
  const laufende = zyklus.laufende();
  return html`
    <section class="abschnitt y-stand">
      ${st.veraltet ? html`<span class="karte-icon"><${Icon} name="droplet" /></span>` : html`<${PhasenRing} st=${st} />`}
      ${!st.veraltet && zyklus.phasenTage(st) && html`
        <p class="y-legende" aria-hidden="true">
          ${zyklus.PHASEN.map((p) => html`<span class=${st.phase === p.wert ? 'aktiv' : ''}><i class=${`phase-${p.wert}`}></i>${p.kurz}</span>`)}
        </p>
      `}
      <h2>${st.brauchtLaenge ? 'Phase noch offen' : titel}</h2>
      <p>${text}</p>
      ${st.endeFehlt && html`<${Merksatz}>Das Ende der laufenden Periode ist noch nicht eingetragen.<//>`}
      ${st.laengerAlsUeblich && html`<${Merksatz}>Dieser Zyklus dauert schon länger als deine übliche Länge von ${st.laenge.tage} Tagen.<//>`}
      ${laufende ? html`
        <button class="knopf breit" type="button" onClick=${() => onEintragen({ id: laufende.id, beenden: true })}>
          <${Icon} name="check" groesse=${20} /> Periodenende eintragen
        </button>
      ` : html`
        <button class="knopf breit" type="button" onClick=${() => onEintragen({ neu: true })}>
          <${Icon} name="plus" groesse=${20} /> Periodenbeginn eintragen
        </button>
      `}
      ${st.brauchtLaenge && html`<button class="knopf breit leise" type="button" onClick=${onLaenge}>Übliche Zykluslänge angeben</button>`}
    </section>
  `;
}

// ---------- Deine Zyklen: Schnitt und je Zyklus ein Balken ----------

const ZUERST = 6;
const tageText = (zahl) => (zahl === 1 ? '1 Tag' : `${zahl} Tage`);

function Zyklen({ alle, st, onOeffnen }) {
  const [mehr, setMehr] = useState(false);
  const laenge = zyklus.zykluslaenge();
  const dauer = zyklus.periodenDauer();

  // Der jüngste Zyklus zuerst. Seine Länge steht erst fest, wenn der nächste beginnt.
  const zyklen = alle.map((p, i) => {
    const naechste = alle[i + 1];
    const tage = naechste ? tageZwischen(p.beginn, naechste.beginn) : null;
    let blutung = null;
    if (p.ende) blutung = tageZwischen(p.beginn, p.ende) + 1;
    else if (!naechste) blutung = Math.min(st.zyklustag, zyklus.PERIODE_OFFEN_MAX);
    return { periode: p, tage, blutung, zaehlt: tage >= zyklus.LAENGE_MIN && tage <= zyklus.LAENGE_MAX };
  }).reverse();
  // Alle Balken haben denselben Maßstab: Der längste Zyklus füllt die Breite.
  const voll = Math.max(28, ...zyklen.filter((z) => z.zaehlt).map((z) => z.tage), st.veraltet ? 0 : st.zyklustag);
  const kuerzbar = zyklen.length > ZUERST + 1;

  let quelle = 'Zyklus im Schnitt';
  if (laenge && laenge.quelle === 'angabe') quelle = 'Zyklus, deine Angabe';
  else if (laenge) quelle = laenge.anzahl === 1 ? 'aus einem Zyklus' : `Schnitt aus ${laenge.anzahl} Zyklen`;

  return html`
    <section class="abschnitt">
      <div class="abschnitt-kopf"><h2>Deine Zyklen</h2><span>${alle.length}</span></div>
      <dl class="y-schnitt">
        <div><dt>${quelle}</dt><dd>${laenge ? tageText(laenge.tage) : 'Noch offen'}</dd></div>
        <div><dt>Periode im Schnitt</dt><dd>${dauer ? tageText(dauer) : 'Noch offen'}</dd></div>
      </dl>
      <ul class="y-zyklen">
        ${(kuerzbar && !mehr ? zyklen.slice(0, ZUERST) : zyklen).map(({ periode: p, tage, zaehlt, blutung }) => {
          const laeuft = tage === null && !st.veraltet;
          let rechts = `Zyklus ${tageText(tage)}`;
          if (laeuft) rechts = `läuft, Tag ${st.zyklustag}`;
          else if (tage === null) rechts = 'noch offen';
          else if (!zaehlt) rechts = `${tageText(tage)}, zählt nicht mit`;
          const breite = laeuft ? st.zyklustag : tage === null ? blutung : Math.min(tage, voll);
          return html`
            <li key=${p.id} data-lang=${`periode:${p.id}`}>
              <button type="button" onClick=${() => onOeffnen(p)}>
                <span class="y-zeile">
                  <strong>${p.ende ? tageKurz(p.beginn, p.ende) : `${laeuft ? 'seit' : 'ab'} ${tageKurz(p.beginn, p.beginn)}`}</strong>
                  <span>${p.ende && tageText(blutung)}</span>
                  <span>${rechts}</span>
                </span>
                <span class=${`y-balken ${zaehlt || laeuft ? '' : 'blass'}`} style=${`width:${(breite / voll) * 100}%`} aria-hidden="true">
                  ${blutung && html`<i style=${`width:${Math.min(100, (blutung / breite) * 100)}%`}></i>`}
                </span>
              </button>
            </li>
          `;
        })}
      </ul>
      ${kuerzbar && html`
        <button class="karte-mehr" type="button" aria-expanded=${mehr} onClick=${() => setMehr(!mehr)}>
          ${mehr ? 'Weniger zeigen' : `Alle ${zyklen.length} zeigen`}
          <${Icon} name=${mehr ? 'chevron-up' : 'chevron-down'} groesse=${16} />
        </button>
      `}
    </section>
  `;
}

// ---------- Einstellungen ----------

function Einstellungen({ onLaenge, onTexte }) {
  const laenge = store.einstellung('zyklus.laenge', null);
  const an = zyklus.imTagesbereich();
  return html`
    <section class="abschnitt y-einstellungen">
      <div class="abschnitt-kopf"><h2>Einstellungen</h2></div>
      <ul class="gruppe">
        <li class="zeile">
          <button class="zeile-haupt" type="button" onClick=${onLaenge}>
            <span class="zeile-text"><strong>Übliche Zykluslänge</strong><span>Gilt, solange der Schnitt fehlt</span></span>
            <span class="zeile-zahl">${laenge ? tageText(laenge) : 'Noch offen'}</span>
            <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
          </button>
        </li>
        <li class="zeile">
          <div class="zeile-haupt">
            <span class="zeile-text" id="zyklus-heute"><strong>Phase im Tab „Heute“ zeigen</strong><span>Auch auf der Kachel in der Übersicht</span></span>
            <button type="button" class="schalter" role="switch" aria-checked=${an} aria-labelledby="zyklus-heute"
              onClick=${() => store.setzeEinstellung('zyklus.imTagesbereich', !an)}></button>
          </div>
        </li>
        <li class="zeile">
          <button class="zeile-haupt" type="button" onClick=${onTexte}>
            <span class="zeile-text"><strong>Texte zu den Phasen anpassen</strong></span>
            <${Icon} name="chevron-right" groesse=${18} klasse="zeile-pfeil" />
          </button>
        </li>
      </ul>
    </section>
  `;
}

// Übliche Zykluslänge angeben. Ein leeres Feld entfernt die Angabe.
function LaengeBlatt({ onSchliessen }) {
  const [text, setText] = useState(String(store.einstellung('zyklus.laenge', '') || ''));
  const [fehler, setFehler] = useState('');

  const speichern = (e) => {
    if (e) e.preventDefault();
    const zahl = text.trim() ? parseInt(text, 10) : null;
    if (zahl !== null && !(zahl >= zyklus.LAENGE_MIN && zahl <= zyklus.LAENGE_MAX)) {
      setFehler(`Gib eine Zahl zwischen ${zyklus.LAENGE_MIN} und ${zyklus.LAENGE_MAX} ein.`);
      return;
    }
    store.setzeEinstellung('zyklus.laenge', zahl);
    onSchliessen();
    melde(zahl ? 'Übliche Zykluslänge gespeichert' : 'Angabe entfernt');
  };

  const fuss = html`
    <div class="fuss-stapel">
      ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
      <button class="knopf breit" type="button" onClick=${speichern}>Speichern</button>
    </div>
  `;

  return html`
    <${Blatt} titel="Übliche Zykluslänge" onSchliessen=${onSchliessen} fuss=${fuss}>
      <form class="formular" novalidate onSubmit=${speichern}>
        <label class="feld-gruppe">
          <span>Länge in Tagen</span>
          <input class="feld" type="text" inputmode="numeric" enterkeyhint="done" placeholder="zum Beispiel 28" value=${text}
            onInput=${(e) => { setText(e.target.value); setFehler(''); }} />
        </label>
        <p class="feld-hinweis">
          Vom ersten Tag einer Periode bis zum Tag vor der nächsten. Die App rechnet damit, bis sie
          aus zwei eingetragenen Perioden deinen eigenen Durchschnitt kennt.
        </p>
      </form>
    <//>
  `;
}

// ---------- Periode eintragen und ändern ----------

registriere('periode', { bearbeiten: (p) => oeffneBlatt((zu) => html`<${PeriodeBlatt} offen=${{ id: p.id }} onSchliessen=${zu} />`) });

function PeriodeBlatt({ offen, onSchliessen }) {
  const vorhanden = offen.id ? store.hole(offen.id) : null;
  const tag = heute();
  const [beginn, setBeginn] = useState(vorhanden ? vorhanden.beginn : tag);
  const [ende, setEnde] = useState(vorhanden ? vorhanden.ende || (offen.beenden ? tag : '') : '');
  const [fehler, setFehler] = useState('');

  const speichern = () => {
    const meldung = zyklus.pruefe(beginn, ende || null, vorhanden ? vorhanden.id : null);
    if (meldung) {
      setFehler(meldung);
      return;
    }
    if (vorhanden) store.aendern(vorhanden.id, { beginn, ende: ende || null });
    else store.anlegen('periode', { beginn, ende: ende || null });
    onSchliessen();
  };

  const loeschen = async () => {
    if (await loeschePeriode(vorhanden)) onSchliessen();
  };

  const titel = !vorhanden ? 'Periode eintragen' : offen.beenden ? 'Periodenende eintragen' : 'Periode ändern';
  const fuss = html`
    <div class="fuss-stapel">
      ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}
      <button class="knopf breit" type="button" onClick=${speichern}>${vorhanden ? 'Speichern' : 'Eintragen'}</button>
    </div>
  `;

  return html`
    <${Blatt} titel=${titel} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <label class="feld-gruppe">
          <span>Erster Tag</span>
          <input class="feld" type="date" max=${tag} value=${beginn} onInput=${(e) => { setBeginn(e.target.value); setFehler(''); }} />
        </label>
        <label class="feld-gruppe">
          <span>Letzter Tag</span>
          <input class="feld" type="date" max=${tag} value=${ende} onInput=${(e) => { setEnde(e.target.value); setFehler(''); }} />
        </label>
        <p class="feld-hinweis">Läuft die Periode noch, lass den letzten Tag frei und trag ihn später nach.</p>
        ${ende && html`<button class="knopf-text" type="button" onClick=${() => { setEnde(''); setFehler(''); }}>Letzten Tag leeren</button>`}
        ${vorhanden && html`
          <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
            <${Icon} name="trash-2" groesse=${20} /> Eintrag löschen
          </button>
        `}
      </div>
    <//>
  `;
}

// ---------- Texte zu den Phasen ----------

function TexteBlatt({ onSchliessen }) {
  const [texte, setTexte] = useState(() => Object.fromEntries(zyklus.PHASEN.map((p) => [p.wert, zyklus.phasenText(p.wert)])));

  const speichern = () => {
    // Gespeichert wird nur, was vom mitgelieferten Text abweicht.
    const eigene = {};
    zyklus.PHASEN.forEach((p) => {
      const text = texte[p.wert].trim();
      if (text && text !== p.text) eigene[p.wert] = text;
    });
    store.setzeEinstellung('zyklus.texte', Object.keys(eigene).length ? eigene : null);
    onSchliessen();
    melde('Texte gespeichert');
  };

  const fuss = html`<button class="knopf breit" type="button" onClick=${speichern}>Texte speichern</button>`;

  return html`
    <${Blatt} titel="Texte zu den Phasen" onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <p class="text-leise">Die Texte sind allgemein gehalten. Schreib sie so um, wie es für dich passt.</p>
        ${zyklus.PHASEN.map((p) => html`
          <label class="feld-gruppe" key=${p.wert}>
            <span>${p.name}</span>
            <textarea class="feld" rows="4" value=${texte[p.wert]} onInput=${(e) => setTexte({ ...texte, [p.wert]: e.target.value })}></textarea>
          </label>
        `)}
        <button class="knopf-text" type="button"
          onClick=${() => setTexte(Object.fromEntries(zyklus.PHASEN.map((p) => [p.wert, p.text])))}>
          Mitgelieferte Texte wiederherstellen
        </button>
      </div>
    <//>
  `;
}
