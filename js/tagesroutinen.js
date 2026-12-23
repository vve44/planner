// Tagesroutinen: feste Punkte, die jeden Tag einzeln abgehakt werden. Ohne Streak
// und ohne Statistik. Pro Tag gibt es einen Datensatz mit den abgehakten Punkten.

import * as store from './store.js';
import { heute, datumLokal } from './hilfen.js';

export function alle() {
  return store.liste('tagesroutine').sort((a, b) => a.reihenfolge - b.reihenfolge);
}

// Tageszeiten (seit 10.9.0). Was keine hat, zählt zu „Jederzeit“.
export const ZEITEN = [
  { wert: 'morgens', name: 'Morgens', farbe: '#d9a066' },
  { wert: 'abends', name: 'Abends', farbe: '#b79ac8' },
  { wert: 'jederzeit', name: 'Jederzeit', farbe: '#b4b5ba' },
];

export function zeitVon(routine) {
  return ZEITEN.some((z) => z.wert === routine.zeit) ? routine.zeit : 'jederzeit';
}

// Teilt Tagesroutinen nach Tageszeit auf: ZEITEN, jeweils mit ihrer liste.
export function nachZeit(liste) {
  return ZEITEN.map((z) => ({ ...z, liste: liste.filter((r) => zeitVon(r) === z.wert) }));
}

function naechsterPlatz() {
  const letzte = alle().pop();
  return letzte ? letzte.reihenfolge + 1 : 1;
}

export function neu(titel, { icon = null, zeit = 'jederzeit' } = {}) {
  return store.anlegen('tagesroutine', { titel, icon, zeit, reihenfolge: naechsterPlatz() });
}

// Ändert Felder einer Tagesroutine. Kommt sie in eine andere Tageszeit, steht sie dort am Ende.
export function aendere(id, felder) {
  const wechselt = felder.zeit && felder.zeit !== zeitVon(store.hole(id));
  store.aendern(id, wechselt ? { ...felder, reihenfolge: naechsterPlatz() } : felder);
}

// Speichert Reihenfolge und Tageszeit. gruppen: { morgens: [id, …], abends: […], jederzeit: […] }
export function ordne(gruppen) {
  store.stapel(() => {
    let platz = 0;
    ZEITEN.forEach((z) => (gruppen[z.wert] || []).forEach((id) => {
      platz += 1;
      const r = store.hole(id);
      if (r && (r.reihenfolge !== platz || zeitVon(r) !== z.wert)) store.aendern(id, { reihenfolge: platz, zeit: z.wert });
    }));
  });
}

// Der Tag, ab dem eine Tagesroutine zählt: der Tag, an dem sie angelegt wurde,
// oder ein früherer Tag, an dem sie schon abgehakt ist (seit 10.1.0).
export function ersterTag(routine) {
  let erster = routine.erstelltAm ? datumLokal(new Date(routine.erstelltAm)) : heute();
  store.liste('tagesroutineHaken').forEach((h) => {
    if (h.datum < erster && h.erledigt.includes(routine.id)) erster = h.datum;
  });
  return erster;
}

// Die Tagesroutinen, die es an diesem Tag schon gab (Tab „Heute“ und Tagesfortschritt).
export function alleAm(tag = heute()) {
  return alle().filter((r) => ersterTag(r) <= tag);
}

function hakenVon(tag) {
  return store.liste('tagesroutineHaken').find((h) => h.datum === tag) || null;
}

// Die IDs der Routinen, die an diesem Tag abgehakt sind.
export function erledigteAm(tag = heute()) {
  const haken = hakenVon(tag);
  return new Set(haken ? haken.erledigt : []);
}

export function schalte(id, tag = heute()) {
  const haken = hakenVon(tag);
  if (!haken) {
    store.anlegen('tagesroutineHaken', { datum: tag, erledigt: [id] });
    return;
  }
  const hat = haken.erledigt.includes(id);
  store.aendern(haken.id, { erledigt: hat ? haken.erledigt.filter((x) => x !== id) : [...haken.erledigt, id] });
}
