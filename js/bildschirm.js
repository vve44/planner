// Unterer Bildschirmrand auf dem iPhone.
//
// Es gibt zwei Fälle, je nachdem, wann das Icon zum Home-Bildschirm hinzugefügt wurde:
//
// 1. Icon bis Version 10.2.0 (Statusleiste "black-translucent"): Die App zeichnet unter der
//    Statusleiste, endet dafür aber ein Stück über dem unteren Bildschirmrand (um die Höhe der
//    Statusleiste, beim iPhone 13 sind es 47 Punkte). Darunter zeigt das iPhone nur die
//    Hintergrundfarbe der Seite. Alles, was die App dorthin schiebt, wird abgeschnitten.
//    Deshalb bleibt die App in ihrem Bereich, und der Streifen darunter hat die Farbe der Seiten.
//    Der Sicherheitsabstand für den Home-Balken liegt damit schon in diesem Streifen. Er wird hier
//    gemessen und in app.css vom Abstand abgezogen (Variable --unten-luecke), damit die Seiten
//    unten nicht doppelt Platz lassen.
//
// 2. Icon ab Version 10.2.1: Die App beginnt unter der Statusleiste und reicht bis zum unteren
//    Rand. Sie ist genauso hoch wie im ersten Fall, die fehlende Höhe liegt aber oben. Unten gibt
//    es keine Lücke, der Abstand für den Home-Balken gilt voll.
//
// Unterschieden wird über den Abstand zur Statusleiste (--oben-sicher): Im zweiten Fall ist er 0.

export function richteBildschirmEin() {
  // navigator.standalone gibt es nur auf iPhone und iPad.
  if (window.navigator.standalone !== true) return;
  const wurzel = document.documentElement;
  const app = document.getElementById('app');
  const hochformat = window.matchMedia('(orientation: portrait)');

  // Unsichtbarer Fühler, so hoch wie der Abstand zur Statusleiste.
  const fuehler = document.createElement('div');
  fuehler.setAttribute('aria-hidden', 'true');
  fuehler.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:var(--oben-sicher);visibility:hidden;pointer-events:none';
  document.body.appendChild(fuehler);

  const miss = () => {
    if (!app) return;
    const unterStatusleiste = fuehler.getBoundingClientRect().height > 0;
    // screen.width und screen.height drehen sich auf dem iPhone nicht mit.
    const lang = Math.max(window.screen.width, window.screen.height);
    const luecke = unterStatusleiste && hochformat.matches ? Math.round(lang - app.getBoundingClientRect().height) : 0;
    wurzel.style.setProperty('--unten-luecke', `${luecke > 0 && luecke <= 80 ? luecke : 0}px`);
  };

  miss();
  window.addEventListener('resize', miss);
  window.addEventListener('orientationchange', () => setTimeout(miss, 250));
  // Der Abstand zur Statusleiste kann erst kurz nach dem Start feststehen.
  if (window.ResizeObserver) new ResizeObserver(miss).observe(fuehler);
}
