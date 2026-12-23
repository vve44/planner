// Liste zum Sortieren: Griff halten und die Zeile an ihren Platz ziehen.
// Genutzt im Blatt „Ansicht anpassen“ (Tab „Heute“), bei Tagesroutinen und bei Kategorien.
// Antippen des Griffs öffnet ein kleines Menü als zweiten Weg ohne Ziehen.
//
//   eintraege – [{ id, name, inhalt, rechts, klasse, titel }]
//     name    – für das Menü und für Bildschirmleser
//     inhalt  – was in der Zeile steht
//     rechts  – was am rechten Rand steht, zum Beispiel ein Schalter (optional)
//     klasse  – zusätzliche Klasse der Zeile (optional)
//     titel   – true bei einer Zwischenüberschrift: Sie lässt sich nicht ziehen, Einträge wandern über sie hinweg
//   onOrdnung(ids) – bekommt nach dem Loslassen alle ids in der neuen Reihenfolge, auch die der Zwischenüberschriften

import { html, useState, useRef, useLayoutEffect } from '../../bibliothek/preact-htm.js';
import { Icon } from './icon.js';
import { waehle } from './fenster.js';

const RAND = 52;      // So nah am Rand rollt der Inhalt beim Ziehen weiter (in Pixeln)
const TEMPO = 8;      // So viele Pixel je Bild
const TOLERANZ = 4;   // Bis hierhin gilt es als Antippen
const GLEITEN = 170;  // So lange brauchen die Zeilen an ihren neuen Platz (in Millisekunden)

export function SortierListe({ eintraege, onOrdnung }) {
  const liste = useRef(null);
  const [zug, setZug] = useState(null); // null | { von, ziel, dy, hoehe }
  const vorher = useRef(null);          // null | { ids, oben }: wo die Zeilen vor dem Umordnen zu sehen waren

  // Beginnt die Liste mit einer Zwischenüberschrift, bleibt diese immer oben.
  const erster = eintraege.length && eintraege[0].titel ? 1 : 0;
  const letzter = eintraege.length - 1;

  const setze = (von, ziel) => {
    const ids = eintraege.map((e) => e.id);
    const oben = new Map([...liste.current.children].map((li, j) => [ids[j], li.getBoundingClientRect().top]));
    ids.splice(ziel, 0, ...ids.splice(von, 1));
    vorher.current = { ids: ids.join(), oben };
    if (ziel !== von) onOrdnung(ids);
  };

  // Nach dem Umordnen gleitet jede Zeile von dort, wo sie gerade zu sehen war, an ihren neuen Platz.
  useLayoutEffect(() => {
    const v = vorher.current;
    if (!v || zug || v.ids !== eintraege.map((e) => e.id).join()) return;
    vorher.current = null;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    [...liste.current.children].forEach((li, j) => {
      const weg = v.oben.get(eintraege[j].id) - li.getBoundingClientRect().top;
      if (Math.abs(weg) < 1) return;
      li.animate([{ transform: `translateY(${weg}px)` }, { transform: 'none' }], { duration: GLEITEN, easing: 'ease-out' });
    });
  });

  const oeffneMenue = async (von) => {
    const wahl = await waehle({
      titel: eintraege[von].name,
      optionen: [
        { wert: erster, name: 'Ganz nach oben', geht: von > erster + 1 },
        { wert: von - 1, name: 'Eins nach oben', geht: von > erster },
        { wert: von + 1, name: 'Eins nach unten', geht: von < letzter },
        { wert: letzter, name: 'Ganz nach unten', geht: von < letzter - 1 },
      ].filter((o) => o.geht).map((o) => ({ ...o, art: 'leise' })),
    });
    if (wahl !== null && liste.current) setze(von, wahl);
  };

  const ziehStart = (e, von) => {
    if (e.button || !e.isPrimary) return;
    e.preventDefault();
    // Alle Maße gelten im rollenden Inhalt, damit sie beim Weiterrollen stimmen.
    const rollt = liste.current.closest('.blatt-inhalt, .inhalt');
    const zeilen = [...liste.current.children].map((li) => {
      li.getAnimations().forEach((a) => a.finish()); // falls vom letzten Umordnen noch etwas gleitet
      const r = li.getBoundingClientRect();
      return { oben: r.top + rollt.scrollTop, hoehe: r.height };
    });
    const eigene = zeilen[von];
    const ende = zeilen[letzter];
    const hoechstens = ende.oben + ende.hoehe - eigene.oben - eigene.hoehe;
    const mindestens = zeilen[erster].oben - eigene.oben;
    const beginn = e.clientY;
    const start = beginn + rollt.scrollTop;
    let finger = beginn;
    let stand = null;
    let bild = null;

    const rechne = () => {
      const weg = finger + rollt.scrollTop - start;
      if (!stand && Math.abs(weg) <= TOLERANZ) return;
      const dy = Math.max(mindestens, Math.min(hoechstens, weg));
      const oben = eigene.oben + dy;
      // Eine Nachbarzeile weicht aus, sobald die gezogene über ihre Mitte ragt.
      let ziel = von;
      zeilen.forEach((z, j) => {
        const mitte = z.oben + z.hoehe / 2;
        if (j > von && oben + eigene.hoehe > mitte) ziel += 1;
        if (j < von && j >= erster && oben < mitte) ziel -= 1;
      });
      stand = { von, ziel, dy, hoehe: eigene.hoehe };
      setZug(stand);
    };
    const rolle = () => {
      const r = rollt.getBoundingClientRect();
      // Nur in die Richtung, in die gezogen wird. Sonst rollt es schon, wenn eine Zeile am Rand beginnt.
      let schritt = 0;
      if (finger < beginn && finger < r.top + RAND) schritt = -TEMPO;
      if (finger > beginn && finger > r.bottom - RAND) schritt = TEMPO;
      if (stand && schritt) {
        rollt.scrollTop += schritt;
        rechne();
      }
      bild = requestAnimationFrame(rolle);
    };
    const bewege = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      finger = ev.clientY;
      rechne();
    };
    const beende = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(bild);
      window.removeEventListener('pointermove', bewege);
      window.removeEventListener('pointerup', beende);
      window.removeEventListener('pointercancel', beende);
      setZug(null);
      if (stand) setze(von, ev.type === 'pointercancel' ? von : stand.ziel);
      else if (ev.type !== 'pointercancel') oeffneMenue(von);
    };
    window.addEventListener('pointermove', bewege);
    window.addEventListener('pointerup', beende);
    window.addEventListener('pointercancel', beende);
    bild = requestAnimationFrame(rolle);
  };

  // Verschiebung der übrigen Zeilen, während eine gezogen wird
  const versatz = (j) => {
    if (!zug) return 0;
    if (j === zug.von) return zug.dy;
    if (j > zug.von && j <= zug.ziel) return -zug.hoehe;
    if (j < zug.von && j >= zug.ziel) return zug.hoehe;
    return 0;
  };

  return html`
    <ul class=${`gruppe sortier-liste ${zug ? 'zieht' : ''}`} ref=${liste}>
      ${eintraege.map((e, j) => {
        const stil = `transform:translateY(${versatz(j)}px)`;
        if (e.titel) return html`<li key=${e.id} class="sortier-titel" style=${stil}>${e.inhalt}</li>`;
        return html`
          <li key=${e.id} class=${`sortier-zeile ${e.klasse || ''} ${zug && zug.von === j ? 'gezogen' : ''}`} style=${stil}>
            <button class="griff" type="button" aria-label=${`${e.name} verschieben`} onPointerDown=${(ev) => ziehStart(ev, j)}
              onKeyDown=${(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); oeffneMenue(j); } }}>
              <${Icon} name="grip-vertical" groesse=${20} />
            </button>
            <span class="sortier-name">${e.inhalt}</span>
            ${e.rechts}
          </li>
        `;
      })}
    </ul>
  `;
}
