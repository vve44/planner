// Aufgabenpools (zum Beispiel der Putzplan): Pools als Kacheln und je Pool eine Seite mit seinen Einträgen
// (seit 10.9.0 im Dashboard-Look). Was wieder dran ist, erscheint als Vorschlag im Tab „Heute“.

import { html, useState } from '../../bibliothek/preact-htm.js';
import { Icon } from '../bausteine/icon.js';
import { Angaben, SeitenKopf, Tupfer } from '../bausteine/karten-teile.js';
import { IconWahl } from '../bausteine/icon-wahl.js';
import { DauerWahl, AbstandWahl } from '../bausteine/felder.js';
import { Blatt, melde, oeffneBlatt, waehle } from '../bausteine/fenster.js';
import { loeschePool, loescheEinfach } from '../bausteine/loeschen.js';
import { registriere } from '../bausteine/lang-druck.js';
import { useDaten, geheZu } from '../haken.js';
import * as store from '../store.js';
import * as aufgaben from '../aufgaben.js';
import * as pools from '../pools.js';
import { heute, dauerLesbar, tagImSatz, tagLesbar } from '../hilfen.js';

const FARBE = { spaet: 'warnung', dran: 'mittel', spaeter: '' };
const VORSCHAU = 3; // So viele Einträge zeigt eine Kachel

function kategorieVon(pool) {
  const k = pool.kategorieId ? store.hole(pool.kategorieId) : null;
  return k && !k.geloeschtAm ? k : null;
}

// ---------- Alle Pools ----------

export function Pools({ zurueck }) {
  useDaten();
  const [neu, setNeu] = useState(false);
  const liste = pools.pools();

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel="Aufgabenpools" zurueck=${zurueck} />

      ${liste.length ? html`
        <ul class="l-kacheln">
          ${liste.map((p) => html`<${PoolKachel} key=${p.id} pool=${p} tag=${heute()} />`)}
          <li key="neu">
            <button class="gestrichelt" type="button" onClick=${() => setNeu(true)}><${Icon} name="plus" groesse=${19} /> Neuer Pool</button>
          </li>
        </ul>
      ` : html`
        <section class="leer">
          <span class="leer-icon"><${Icon} name="repeat" groesse=${28} strich=${1.4} /></span>
          <h2>Noch kein Aufgabenpool</h2>
          <p class="text-leise">
            Ein Pool sammelt Dinge, die in bestimmten Abständen dran sind, zum Beispiel ein Putzplan:
            Bad wöchentlich, Staubsaugen alle 2 Tage, Bettwäsche alle 2 Wochen. Was ansteht, erscheint
            als Vorschlag im Tab „Heute“.
          </p>
          <button class="knopf" type="button" onClick=${() => setNeu(true)}>
            <${Icon} name="plus" /> Pool anlegen
          </button>
        </section>
      `}

      ${neu && html`<${PoolBlatt} onSchliessen=${() => setNeu(false)} />`}
    </div>
  `;
}

// Kachel mit den nächsten Einträgen und der Zahl derer, die anstehen
function PoolKachel({ pool, tag }) {
  const kategorie = kategorieVon(pool);
  const eintraege = pools.eintraege(pool.id).map((e) => ({ ...e, eingeplant: Boolean(pools.offeneAufgabeZu(e)), lage: pools.lage(e, tag) }));
  const dran = eintraege.filter((e) => !e.eingeplant && e.lage !== 'spaeter').length;
  return html`
    <li data-lang=${`pool:${pool.id}`}>
      <button class="l-kachel p-kachel" type="button" style=${kategorie ? `--k:${kategorie.farbe}` : null} onClick=${() => geheZu(`pool/${pool.id}`)}>
        <span class="l-kachel-kopf">
          <span class="l-icon"><${Icon} name=${pool.icon || 'repeat'} groesse=${19} /></span>
          ${dran > 0 && html`<span class="p-dran">${dran} dran</span>`}
        </span>
        <strong>${pool.name}</strong>
        <span class="l-kachel-kategorie">${kategorie && html`<${Tupfer} kategorie=${kategorie} />`}${kategorie ? kategorie.name : 'Ohne Kategorie'}</span>
        <span class="l-kachel-vorschau">
          ${eintraege.slice(0, VORSCHAU).map((e) => html`
            <span class="p-paar" key=${e.id}>
              <span>${e.titel}</span>
              <small class=${e.eingeplant ? '' : FARBE[e.lage]}>${e.eingeplant ? 'eingeplant' : pools.wannText(e, tag)}</small>
            </span>
          `)}
          ${!eintraege.length && html`<span>Noch keine Einträge</span>`}
        </span>
      </button>
    </li>
  `;
}

// ---------- Ein einzelner Pool ----------

export function Pool({ teil, zurueck }) {
  useDaten();
  const [bearbeiten, setBearbeiten] = useState(false);
  const [offen, setOffen] = useState(null); // null | { neu: true } | { id }
  const pool = teil ? store.hole(teil) : null;
  const tag = heute();

  if (!pool || pool.geloeschtAm || pool.typ !== 'pool') {
    return html`
      <div class="seite karten">
        <section class="leer">
          <h2>Diesen Pool gibt es nicht mehr</h2>
          <button class="knopf" type="button" onClick=${() => geheZu('pools')}>Zu den Pools</button>
        </section>
      </div>
    `;
  }

  const kategorie = kategorieVon(pool);
  const liste = pools.eintraege(pool.id).map((eintrag) => ({ eintrag, aufgabe: pools.offeneAufgabeZu(eintrag) }));
  const gruppen = [
    { titel: 'Steht an', liste: liste.filter((e) => !e.aufgabe && pools.stehtAn(e.eintrag, tag)) },
    { titel: 'Als Aufgabe eingeplant', liste: liste.filter((e) => e.aufgabe) },
    { titel: 'Später', liste: liste.filter((e) => !e.aufgabe && !pools.stehtAn(e.eintrag, tag)) },
  ].filter((g) => g.liste.length);

  const mehr = async () => {
    const wahl = await waehle({
      titel: pool.name,
      optionen: [
        { wert: 'bearbeiten', name: 'Bearbeiten', art: 'leise' },
        { wert: 'loeschen', name: 'Pool mit allen Einträgen löschen', art: 'leise gefahr-text' },
      ],
    });
    if (wahl === 'bearbeiten') setBearbeiten(true);
    if (wahl === 'loeschen' && await loeschePool(pool)) geheZu('pools');
  };

  return html`
    <div class="seite karten">
      <${SeitenKopf} titel=${pool.name} zurueck=${zurueck} angaben=${[kategorie && html`<${Tupfer} kategorie=${kategorie} />${kategorie.name}`]}>
        <button class="kopf-zurueck" type="button" aria-label="Mehr: bearbeiten, löschen" onClick=${mehr}><${Icon} name="ellipsis" groesse=${20} /></button>
      <//>

      ${gruppen.map((g) => html`
        <section class="abschnitt" key=${g.titel}>
          <div class="abschnitt-kopf"><h2>${g.titel}</h2><span>${g.liste.length}</span></div>
          <ul class="gruppe">
            ${g.liste.map((e) => html`
              <${EintragZeile} key=${e.eintrag.id} ...${e} tag=${tag} onOeffnen=${() => setOffen({ id: e.eintrag.id })} />
            `)}
          </ul>
        </section>
      `)}
      ${!liste.length && html`
        <section class="abschnitt">
          <div class="abschnitt-kopf"><h2>Einträge</h2></div>
          <p class="leer-zeile">Noch keine Einträge. Mit dem Plus legst du den ersten an.</p>
        </section>
      `}

      <button class="knopf-plus" type="button" aria-label=${`Eintrag in „${pool.name}“ anlegen`} onClick=${() => setOffen({ neu: true })}>
        <${Icon} name="plus" groesse=${26} />
      </button>

      ${bearbeiten && html`<${PoolBlatt} pool=${pool} onSchliessen=${() => setBearbeiten(false)} />`}
      ${offen && html`<${EintragBlatt} pool=${pool} offen=${offen} onSchliessen=${() => setOffen(null)} />`}
    </div>
  `;
}

// Ein Eintrag: Haken, Name, wann er dran ist und ein Balken, wie viel vom Abstand schon vorbei ist.
// Ist er als Aufgabe eingeplant (aufgabe), steht rechts deren Tag. Abhaken erledigt sie mit.
function EintragZeile({ eintrag, aufgabe, tag, onOeffnen }) {
  const lage = pools.lage(eintrag, tag);
  let wann = pools.wannText(eintrag, tag);
  if (aufgabe) wann = aufgabe.plandatum ? `für ${tagImSatz(aufgabe.plandatum).replace(/^am /, '')}` : 'ohne Datum';

  const erledigt = () => {
    let zurueck;
    if (aufgabe) {
      aufgaben.erledige(aufgabe.id);
      zurueck = () => aufgaben.oeffneWieder(aufgabe.id);
    } else {
      const vorher = pools.markiereErledigt(eintrag.id, tag);
      zurueck = () => pools.setzeZurueck(eintrag.id, vorher);
    }
    melde(`„${eintrag.titel}“ erledigt, wieder dran: ${tagLesbar(store.hole(eintrag.id).naechsteFaelligkeit)}`, {
      aktion: 'Rückgängig',
      beiAktion: zurueck,
    });
  };

  return html`
    <li class="aufgabe" data-lang=${`poolEintrag:${eintrag.id}`}>
      <div class="aufgabe-zeile">
        <button class="haken" type="button" aria-pressed="false" aria-label=${`${eintrag.titel} als erledigt abhaken`} onClick=${erledigt}>
          <span class="haken-kreis"></span>
        </button>
        <button class="aufgabe-haupt p-eintrag" type="button" onClick=${onOeffnen}>
          <span class="p-paar">
            <span class="aufgabe-titel">${eintrag.titel}</span>
            <small class=${aufgabe ? '' : FARBE[lage]}>${wann}</small>
          </span>
          <${Angaben} teile=${[
            pools.abstandText(eintrag),
            eintrag.modus === 'fest' && 'fester Rhythmus',
            eintrag.dauerMin && dauerLesbar(eintrag.dauerMin),
          ]} />
          <span class=${`p-balken ${FARBE[lage]}`}><i style=${`width:${Math.round(pools.anteilVorbei(eintrag, tag) * 100)}%`}></i></span>
        </button>
      </div>
    </li>
  `;
}

// ---------- Pool anlegen und bearbeiten ----------

registriere('pool', { bearbeiten: (p) => oeffneBlatt((zu) => html`<${PoolBlatt} pool=${p} onSchliessen=${zu} />`) });
registriere('poolEintrag', {
  bearbeiten: (e) => oeffneBlatt((zu) => html`<${EintragBlatt} pool=${pools.poolVon(e)} offen=${{ id: e.id }} onSchliessen=${zu} />`),
});

function PoolBlatt({ pool = null, onSchliessen }) {
  const [name, setName] = useState(pool ? pool.name : '');
  const [kategorieId, setKategorieId] = useState(pool ? pool.kategorieId : null);
  const [icon, setIcon] = useState(pool ? pool.icon : 'spray-can');
  const [fehler, setFehler] = useState('');
  const kategorien = store.liste('kategorie').sort((a, b) => a.reihenfolge - b.reihenfolge);

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = name.trim();
    if (!sauber) {
      setFehler('Gib dem Pool einen Namen.');
      return;
    }
    if (pool) {
      store.aendern(pool.id, { name: sauber, kategorieId, icon });
      onSchliessen();
    } else {
      const neu = pools.neuerPool({ name: sauber, kategorieId, icon });
      onSchliessen();
      geheZu(`pool/${neu.id}`);
    }
  };

  const loeschen = async () => {
    if (!(await loeschePool(pool))) return;
    onSchliessen();
    geheZu('pools');
  };

  const fuss = html`<button class="knopf breit" type="button" onClick=${speichern}>${pool ? 'Änderungen speichern' : 'Pool anlegen'}</button>`;

  return html`
    <${Blatt} titel=${pool ? 'Pool bearbeiten' : 'Neuer Pool'} onSchliessen=${onSchliessen} fuss=${fuss}>
      <form class="formular" onSubmit=${speichern}>
        <label class="feld-gruppe">
          <span>Name</span>
          <input class="feld" type="text" maxlength="60" enterkeyhint="done" value=${name}
            placeholder="zum Beispiel Putzplan" onInput=${(e) => { setName(e.target.value); setFehler(''); }} />
        </label>
        ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}

        <label class="feld-gruppe">
          <span>Kategorie</span>
          <select class="feld" value=${kategorieId || ''} onChange=${(e) => setKategorieId(e.target.value || null)}>
            <option value="">Keine Kategorie</option>
            ${kategorien.map((k) => html`<option value=${k.id}>${k.name}</option>`)}
          </select>
        </label>

        <fieldset class="feld-gruppe">
          <legend>Icon</legend>
          <${IconWahl} wert=${icon} onWahl=${setIcon} />
        </fieldset>

        ${pool && html`
          <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
            <${Icon} name="trash-2" groesse=${20} /> Pool mit allen Einträgen löschen
          </button>
        `}
      </form>
    <//>
  `;
}

// ---------- Eintrag anlegen und bearbeiten ----------

function EintragBlatt({ pool, offen, onSchliessen }) {
  const vorhanden = offen.id ? store.hole(offen.id) : null;
  const [titel, setTitel] = useState(vorhanden ? vorhanden.titel : '');
  const [intervall, setIntervall] = useState(vorhanden ? vorhanden.intervall : { n: 1, einheit: 'wochen' });
  const [modus, setModus] = useState(vorhanden ? vorhanden.modus : 'abErledigung');
  const [faellig, setFaellig] = useState(vorhanden ? vorhanden.naechsteFaelligkeit : heute());
  const [dauerMin, setDauerMin] = useState(vorhanden ? vorhanden.dauerMin : null);
  const [fehler, setFehler] = useState('');

  const speichern = (e) => {
    if (e) e.preventDefault();
    const sauber = titel.trim();
    if (!sauber) {
      setFehler('Gib dem Eintrag einen Namen.');
      return;
    }
    if (!Number.isInteger(intervall.n) || intervall.n < 1) {
      setFehler('Der Abstand muss mindestens 1 sein.');
      return;
    }
    const felder = { titel: sauber, intervall, modus, dauerMin, naechsteFaelligkeit: faellig || heute() };
    if (vorhanden) store.aendern(vorhanden.id, felder);
    else pools.neuerEintrag({ poolId: pool.id, ...felder });
    onSchliessen();
  };

  const loeschen = async () => {
    if (await loescheEinfach(vorhanden)) onSchliessen();
  };

  const fuss = html`<button class="knopf breit" type="button" onClick=${speichern}>${vorhanden ? 'Änderungen speichern' : 'Eintrag anlegen'}</button>`;

  return html`
    <${Blatt} titel=${vorhanden ? 'Eintrag bearbeiten' : `Neuer Eintrag in „${pool.name}“`} onSchliessen=${onSchliessen} fuss=${fuss}>
      <div class="formular">
        <form onSubmit=${speichern}>
          <input class="feld gross" type="text" maxlength="200" enterkeyhint="done" aria-label="Name des Eintrags"
            placeholder="zum Beispiel Bettwäsche wechseln" value=${titel}
            onInput=${(e) => { setTitel(e.target.value); setFehler(''); }} />
        </form>
        ${fehler && html`<p class="fehlertext" role="alert">${fehler}</p>`}

        <fieldset class="feld-gruppe">
          <legend>Abstand</legend>
          <${AbstandWahl} n=${intervall.n} einheit=${intervall.einheit} onAendern=${(a) => { setIntervall(a); setFehler(''); }} />
          <div class="wahl" role="group" aria-label="Rhythmus">
            <button type="button" class=${modus === 'abErledigung' ? 'aktiv' : ''} aria-pressed=${modus === 'abErledigung'} onClick=${() => setModus('abErledigung')}>
              Ab Erledigung
            </button>
            <button type="button" class=${modus === 'fest' ? 'aktiv' : ''} aria-pressed=${modus === 'fest'} onClick=${() => setModus('fest')}>
              Fester Rhythmus
            </button>
          </div>
          <p class="feld-hinweis">
            ${modus === 'abErledigung'
              ? 'Der Abstand zählt ab dem Tag, an dem du den Eintrag abhakst.'
              : 'Der Eintrag ist nach dem Kalender dran, egal wann du ihn zuletzt abgehakt hast.'}
          </p>
        </fieldset>

        <div class="feld-gruppe">
          <span id="faellig-name">${vorhanden ? 'Das nächste Mal dran am' : 'Zum ersten Mal dran am'}</span>
          <input class="feld" type="date" aria-labelledby="faellig-name" value=${faellig}
            onInput=${(e) => setFaellig(e.target.value)} />
          <p class="feld-hinweis">Der Vorschlag erscheint ab Montag dieser Woche, bei Abständen unter einer Woche erst an diesem Tag.</p>
        </div>

        <fieldset class="feld-gruppe">
          <legend>Dauer</legend>
          <${DauerWahl} wert=${dauerMin} onWahl=${setDauerMin} />
        </fieldset>

        ${vorhanden && html`
          <button class="knopf breit leise gefahr-text" type="button" onClick=${loeschen}>
            <${Icon} name="trash-2" groesse=${20} /> Eintrag löschen
          </button>
        `}
      </div>
    <//>
  `;
}
