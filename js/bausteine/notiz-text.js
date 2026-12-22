// Text mit einfacher Formatierung für Notizen.
//
// Geschrieben wird in einem gewöhnlichen Textfeld. Die Formatierung steht als kurze
// Zeichen im Text, die Knöpfe der Leiste setzen sie:
//   **fett**   *kursiv*   __unterstrichen__   ~~durchgestrichen~~   ==Marker==
//   # Überschrift   ## kleinere Überschrift
//   - Listenpunkt   1. nummerierter Punkt
// Die Leseansicht zeigt den Text formatiert, ohne die Zeichen. Beim Schreiben malt SchreibBild
// denselben Text hinter das Feld: ebenfalls formatiert, die Zeichen stehen blass daneben.

import { html, Component } from '../../bibliothek/preact-htm.js';

const LISTE = /^- (.*)$/;
const NUMMER = /^(\d+)\. (.*)$/;
const ZEILENANFANG = /^(?:#{1,2} |- |\d+\. )/;

const FORMAT_VON = { '**': 'fett', '*': 'kursiv', __: 'unterstrichen', '~~': 'durchgestrichen', '==': 'marker' };
const ZEICHEN_VON = Object.fromEntries(Object.entries(FORMAT_VON).map(([z, name]) => [name, z]));

// ---------- Zerlegen ----------
// Eine Zeile wird zu einer Folge von Stücken: { text, formate: ['fett', …] } und { zeichen: '**' }.
// Zeichen gelten nur als Paar in derselben Zeile. Alles andere bleibt gewöhnlicher Text,
// zum Beispiel „2 * 3“, „a == b“ oder eine Linie aus Unterstrichen.

function findeZeichen(zeile) {
  const funde = [];
  const muster = /\*+|_+|~+|=+/g;
  for (let m = muster.exec(zeile); m; m = muster.exec(zeile)) {
    const n = m[0].length;
    if (m[0][0] === '*') {
      if (n === 1) funde.push({ stelle: m.index, zeichen: '*' });
      if (n === 2 || n === 3) funde.push({ stelle: m.index, zeichen: '**' });
      if (n === 3) funde.push({ stelle: m.index + 2, zeichen: '*' });
    } else if (n === 2) funde.push({ stelle: m.index, zeichen: m[0] });
  }
  return funde;
}

export function zerlege(zeile) {
  const funde = findeZeichen(zeile);
  const paare = new Set();
  Object.keys(FORMAT_VON).forEach((zeichen) => {
    let offen = null;
    funde.filter((f) => f.zeichen === zeichen).forEach((f) => {
      const danach = zeile[f.stelle + zeichen.length];
      if (!offen) {
        if (danach && danach !== ' ') offen = f;
      } else if (zeichen[0] === '*' || zeile[f.stelle - 1] !== ' ') {
        paare.add(offen);
        paare.add(f);
        offen = null;
      }
    });
  });

  const stuecke = [];
  const an = new Set();
  let stelle = 0;
  const text = (bis) => { if (bis > stelle) stuecke.push({ text: zeile.slice(stelle, bis), formate: [...an] }); };
  funde.filter((f) => paare.has(f)).forEach((f) => {
    text(f.stelle);
    const name = FORMAT_VON[f.zeichen];
    if (an.has(name)) an.delete(name); else an.add(name);
    stuecke.push({ zeichen: f.zeichen });
    stelle = f.stelle + f.zeichen.length;
  });
  text(zeile.length);
  return stuecke;
}

// ---------- Anzeigen ----------

const ELEMENTE = {
  fett: (i) => html`<strong>${i}</strong>`,
  kursiv: (i) => html`<em>${i}</em>`,
  unterstrichen: (i) => html`<u>${i}</u>`,
  durchgestrichen: (i) => html`<s>${i}</s>`,
  marker: (i) => html`<mark>${i}</mark>`,
};
const REIHENFOLGE = ['fett', 'kursiv', 'unterstrichen', 'durchgestrichen', 'marker'];

const kleide = (stueck) => REIHENFOLGE.filter((f) => stueck.formate.includes(f)).reduce((innen, f) => ELEMENTE[f](innen), stueck.text);

function inZeile(text) {
  return zerlege(text).filter((s) => !s.zeichen).map(kleide);
}

// Die ersten Zeilen formatiert, ohne Listenzeichen und Leerzeilen (für die kleinen Blätter in der Notizliste).
export function ersteTextzeilen(text, anzahl) {
  return (text || '').split('\n').filter((z) => z.trim()).slice(0, anzahl).map((z) => inZeile(z.replace(ZEILENANFANG, '')));
}

export function TextAnsicht({ text }) {
  const zeilen = (text || '').replace(/\s+$/, '').split('\n');
  const teile = [];
  let i = 0;
  while (i < zeilen.length) {
    const zeile = zeilen[i];
    if (!zeile.trim()) {
      // Eine Leerzeile bleibt auf dem linierten Blatt eine leere Zeile, am Anfang fällt sie weg.
      if (teile.length) teile.push(html`<div class="leerzeile"></div>`);
      i += 1;
    } else if (zeile.startsWith('## ')) {
      teile.push(html`<h4>${inZeile(zeile.slice(3))}</h4>`);
      i += 1;
    } else if (zeile.startsWith('# ')) {
      teile.push(html`<h3>${inZeile(zeile.slice(2))}</h3>`);
      i += 1;
    } else if (LISTE.test(zeile)) {
      const punkte = [];
      while (i < zeilen.length && LISTE.test(zeilen[i])) {
        punkte.push(zeilen[i].slice(2));
        i += 1;
      }
      teile.push(html`<ul>${punkte.map((p) => html`<li>${inZeile(p)}</li>`)}</ul>`);
    } else if (NUMMER.test(zeile)) {
      const punkte = [];
      while (i < zeilen.length && NUMMER.test(zeilen[i])) {
        punkte.push(NUMMER.exec(zeilen[i])[2]);
        i += 1;
      }
      teile.push(html`<ol>${punkte.map((p) => html`<li>${inZeile(p)}</li>`)}</ol>`);
    } else {
      const absatz = [];
      while (i < zeilen.length && zeilen[i].trim() && !zeilen[i].startsWith('# ') && !zeilen[i].startsWith('## ')
        && !LISTE.test(zeilen[i]) && !NUMMER.test(zeilen[i])) {
        absatz.push(zeilen[i]);
        i += 1;
      }
      teile.push(html`<p>${absatz.map((z, n) => (n ? [html`<br />`, inZeile(z)] : inZeile(z)))}</p>`);
    }
  }
  return html`<div class="notiz-text">${teile}</div>`;
}

// Derselbe Text wie im Feld, Zeichen für Zeichen, nur formatiert. Nichts davon ändert die Breite der
// Buchstaben (Fettes ist nachgezogen statt aus dem fetten Schnitt), damit die Schreibmarke im Feld
// davor genau passt.
export function SchreibBild({ text }) {
  return html`<div class="wachs-bild" aria-hidden="true">${text.split('\n').map((zeile, i) => html`<${SchreibZeile} key=${i} text=${zeile} />`)}</div>`;
}

// Eine Zeile davon. Beim Tippen zeichnet sich nur die geänderte neu, das hält auch lange Notizen flüssig.
class SchreibZeile extends Component {
  shouldComponentUpdate(neu) {
    return neu.text !== this.props.text;
  }

  render({ text }) {
    const kopf = ZEILENANFANG.exec(text);
    const anfang = kopf ? kopf[0] : '';
    const rest = zerlege(text.slice(anfang.length)).map((s) => (s.zeichen ? html`<span class="m-zeichen">${s.zeichen}</span>` : kleide(s)));
    return html`<div>${anfang && html`<span class="m-zeichen">${anfang}</span>`}${anfang.startsWith('#') ? html`<strong>${rest}</strong>` : rest}</div>`;
  }
}

// Der Text ohne Formatierungszeichen (für Vorschau und Suche).
export function schlicht(text) {
  return (text || '')
    .split('\n')
    .map((z) => zerlege(z.replace(ZEILENANFANG, '')).map((s) => s.text || '').join(''))
    .join('\n');
}

// ---------- Formatieren im Textfeld ----------
// Jede Funktion bekommt Text und Auswahl und gibt beides geändert zurück: { text, von, bis }.

const PAARE = ['**', '*', '__', '~~', '=='];

// Die Formatzeichen, die eine Stelle direkt umschließen, von innen nach außen.
function umgebung(text, von, bis) {
  const kette = [];
  let a = von;
  let b = bis;
  for (;;) {
    const zeichen = PAARE.find((p) => a >= p.length && text.slice(a - p.length, a) === p && text.slice(b, b + p.length) === p);
    if (!zeichen) return kette;
    a -= zeichen.length;
    b += zeichen.length;
    kette.push({ zeichen, von: a, bis: b });
  }
}

// Zerlegt die Auswahl in ein Stück je Zeile. Listenzeichen, Leerzeichen am Rand und mit
// ausgewählte Formatzeichen gehören nicht dazu.
function stueckeDerAuswahl(text, von, bis) {
  if (von === bis) return [{ von, bis }];
  const stuecke = [];
  let stelle = von;
  text.slice(von, bis).split('\n').forEach((zeile) => {
    let a = stelle;
    let b = stelle + zeile.length;
    stelle = b + 1;
    const kopf = a === 0 || text[a - 1] === '\n' ? ZEILENANFANG.exec(zeile) : null;
    if (kopf) a += kopf[0].length;
    while (a < b && text[a] === ' ') a += 1;
    while (b > a && text[b - 1] === ' ') b -= 1;
    // Zeichen am Rand der Auswahl zählen nicht mit, wenn ihr Gegenstück auch am Rand steht (innen oder direkt daneben).
    for (let weiter = true; weiter;) {
      weiter = false;
      PAARE.forEach((z) => {
        const n = z.length;
        const vorn = b - a > n && text.startsWith(z, a);
        const hinten = b - a > n && text.slice(b - n, b) === z;
        if (!vorn && !hinten) return;
        if (text.slice(vorn ? a + n : a, hinten ? b - n : b).includes(z)) return;
        if (vorn && !hinten && text.slice(b, b + n) !== z) return;
        if (hinten && !vorn && (a < n || text.slice(a - n, a) !== z)) return;
        if (vorn) a += n;
        if (hinten) b -= n;
        weiter = true;
      });
    }
    if (b > a) stuecke.push({ von: a, bis: b });
  });
  return stuecke.length ? stuecke : [{ von: bis, bis }];
}

// Setzt Formatzeichen um die Auswahl. Ist schon alles so formatiert, werden sie entfernt.
function umschliesse(text, von, bis, zeichen) {
  const n = zeichen.length;
  const stuecke = stueckeDerAuswahl(text, von, bis).map((s) => ({
    ...s, paar: umgebung(text, s.von, s.bis).find((u) => u.zeichen === zeichen) || null,
  }));
  const entfernen = stuecke.every((s) => s.paar);
  let neu = '';
  let stelle = 0;
  let anfang = null;
  let ende = 0;
  stuecke.forEach((s) => {
    if (entfernen) {
      neu += text.slice(stelle, s.paar.von) + text.slice(s.paar.von + n, s.von);
      if (anfang === null) anfang = neu.length;
      neu += text.slice(s.von, s.bis);
      ende = neu.length;
      neu += text.slice(s.bis, s.paar.bis - n);
      stelle = s.paar.bis;
      return;
    }
    neu += text.slice(stelle, s.von) + (s.paar ? '' : zeichen);
    if (anfang === null) anfang = neu.length;
    // Schon formatierte Teile innerhalb der Auswahl gehen im neuen Paar auf.
    const innen = text.slice(s.von, s.bis);
    neu += s.paar ? innen : zeichen === '*' ? innen.replace(/\*\*|\*/g, (z) => (z === '**' ? z : '')) : innen.split(zeichen).join('');
    ende = neu.length;
    neu += s.paar ? '' : zeichen;
    stelle = s.bis;
  });
  return { text: neu + text.slice(stelle), von: anfang, bis: ende };
}

// Wendet eine Änderung auf alle Zeilen an, die die Auswahl berührt.
function jeZeile(text, von, bis, aendere) {
  const anfang = text.lastIndexOf('\n', von - 1) + 1;
  let ende = text.indexOf('\n', bis);
  if (ende === -1) ende = text.length;
  const zeilen = text.slice(anfang, ende).split('\n');
  const neu = aendere(zeilen).join('\n');
  return { text: text.slice(0, anfang) + neu + text.slice(ende), von: anfang + neu.length, bis: anfang + neu.length };
}

const ohneZeichen = (zeile) => zeile.replace(ZEILENANFANG, '');

export function formatiere(art, text, von, bis) {
  if (ZEICHEN_VON[art]) return umschliesse(text, von, bis, ZEICHEN_VON[art]);
  if (art === 'ueberschrift') {
    // Wechselt reihum: Überschrift, kleinere Überschrift, normaler Text.
    return jeZeile(text, von, bis, (zeilen) => zeilen.map((z) => {
      if (z.startsWith('## ')) return ohneZeichen(z);
      if (z.startsWith('# ')) return `## ${ohneZeichen(z)}`;
      return `# ${ohneZeichen(z)}`;
    }));
  }
  if (art === 'liste') {
    return jeZeile(text, von, bis, (zeilen) => {
      const alleSchon = zeilen.every((z) => LISTE.test(z));
      return zeilen.map((z) => (alleSchon ? ohneZeichen(z) : `- ${ohneZeichen(z)}`));
    });
  }
  if (art === 'nummern') {
    return jeZeile(text, von, bis, (zeilen) => {
      const alleSchon = zeilen.every((z) => NUMMER.test(z));
      return zeilen.map((z, i) => (alleSchon ? ohneZeichen(z) : `${i + 1}. ${ohneZeichen(z)}`));
    });
  }
  return { text, von, bis };
}

// Nach einem Zeilenumbruch in einer Liste geht die Liste weiter. Ein Umbruch auf einem
// leeren Listenpunkt beendet sie. "stelle" ist die Schreibmarke direkt nach dem Umbruch.
// Rückgabe: { text, von, bis } oder null, wenn nichts zu tun ist.
export function setzeListeFort(text, stelle) {
  if (text[stelle - 1] !== '\n') return null;
  const anfang = text.lastIndexOf('\n', stelle - 2) + 1;
  const davor = text.slice(anfang, stelle - 1);
  const liste = LISTE.exec(davor);
  const nummer = NUMMER.exec(davor);
  if (!liste && !nummer) return null;
  const inhalt = liste ? liste[1] : nummer[2];
  if (!inhalt.trim()) {
    // Leerer Punkt: Zeichen und Umbruch entfernen, die Liste ist zu Ende.
    const neu = text.slice(0, anfang) + text.slice(stelle);
    return { text: neu, von: anfang, bis: anfang };
  }
  const zeichen = liste ? '- ' : `${Number(nummer[1]) + 1}. `;
  const neu = text.slice(0, stelle) + zeichen + text.slice(stelle);
  return { text: neu, von: stelle + zeichen.length, bis: stelle + zeichen.length };
}
