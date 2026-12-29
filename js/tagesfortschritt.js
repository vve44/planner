// Tagesfortschritt für den Kopf des Tabs „Heute“ und die Ringe der Wochenleiste.
//
// Gezählt wird, was in den Bereichen Habits, Tagesroutinen und Aufgaben dieses Tages steht:
//   Habits         – die an dem Tag dran oder erledigt sind (habits.standAm, wie die Zahl „1/3“ im Bereich).
//                    Ausgelassene, ruhende und nicht fällige zählen nicht, ebenso Habits vor
//                    ihrem ersten Tag (seit 10.1.0) und offene „x-mal pro Woche oder Monat“ (seit 10.10.0).
//   Tagesroutinen  – alle, die es an dem Tag schon gab (tagesroutinen.alleAm, seit 10.1.0),
//                    erledigt sind die an dem Tag abgehakten.
//   Aufgaben       – offene mit Plandatum an dem Tag und alle an dem Tag erledigten
//                    (genau die Liste „Aufgaben für heute“). Offene überfällige Aufgaben
//                    stehen im Bereich „Überfällig“ und zählen nicht.
// Ein Bereich, der an dem Tag ausgeblendet ist, zählt nicht mit.

import * as aufgaben from './aufgaben.js';
import * as habits from './habits.js';
import * as tagesroutinen from './tagesroutinen.js';
import * as layout from './heute-layout.js';
import { datumLokal } from './hilfen.js';

export function fortschrittAm(tag) {
  let erledigt = 0;
  let gesamt = 0;

  if (!layout.ausgeblendet('habits', tag)) {
    const stand = habits.standAm(tag);
    erledigt += stand.erledigt;
    gesamt += stand.gesamt;
  }

  if (!layout.ausgeblendet('tagesroutinen', tag)) {
    const liste = tagesroutinen.alleAm(tag);
    const fertig = tagesroutinen.erledigteAm(tag);
    gesamt += liste.length;
    erledigt += liste.filter((r) => fertig.has(r.id)).length;
  }

  if (!layout.ausgeblendet('aufgaben', tag)) {
    aufgaben.alleAufgaben().forEach((a) => {
      if (a.erledigtAm) {
        if (datumLokal(new Date(a.erledigtAm)) === tag) { erledigt += 1; gesamt += 1; }
      } else if (a.plandatum === tag) {
        gesamt += 1;
      }
    });
  }

  return { erledigt, gesamt, anteil: gesamt ? erledigt / gesamt : 0, prozent: prozent(erledigt, gesamt) };
}

// Ganze Prozent. 100 erst, wenn alles erledigt ist, und nicht 0, sobald etwas erledigt ist.
export function prozent(erledigt, gesamt) {
  if (!gesamt) return 0;
  let p = Math.round((erledigt / gesamt) * 100);
  if (p === 100 && erledigt < gesamt) p = 99;
  if (p === 0 && erledigt > 0) p = 1;
  return p;
}
