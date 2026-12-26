// Szybkie dymki: gotowe hasła, które na chwilę pojawiają się nad pionkiem na wszystkich telefonach w pokoju.
// Serwer przesyła tylko numer hasła, dlatego nowe dopisuj na końcu listy. Kolejność w oknie ustala GROUPS.
export const PHRASES = ['Pomóż mi!', 'Idę do ciebie', 'Zostań tam', 'Uwaga, wróg!', 'Ten wróg jest mój', 'Zbierz żeton', 'Napraw to!', 'Chwila, myślę…', 'Zgoda!', 'Może inaczej?', 'Świetny ruch!', 'Dziękuję!', 'Pilnuj celu!', 'Ty zdecyduj'];
export const GROUPS = [['Plan', [0, 1, 2, 3, 4, 5, 6, 12]], ['Odpowiedź', [8, 9, 13, 7, 10, 11]]];
const LIFE = 5000, live = new Map(); let raf = 0;

// spot() zwraca miejsce na ekranie, nad którym stoi dymek; nowy dymek o tym samym kluczu zastępuje poprzedni
export function bubble(host, spot, { key, name, text, color }) {
  live.get(key)?.el.remove();
  const el = document.createElement('p'), b = document.createElement('b'), t = document.createElement('span');
  b.textContent = name; t.textContent = text; el.append(b, t); el.style.setProperty('--c', color); host.append(el);
  live.set(key, { el, end: performance.now() + LIFE, spot }); if (!raf) raf = requestAnimationFrame(follow);
}
export const clearBubbles = () => { live.forEach((x) => x.el.remove()); live.clear(); };
function follow() {
  const now = performance.now(), put = [];
  for (const [key, x] of live) {
    if (now > x.end) { x.el.remove(); live.delete(key); continue; }
    const p = x.spot(), w = x.el.offsetWidth, h = x.el.offsetHeight; if (!p) continue;
    const left = Math.max(8, Math.min(innerWidth - w - 8, p.x - w / 2)); let top = Math.max(p.min, Math.min(p.max - h, p.y - h - 10));
    // pionki stoją obok siebie: dymki układają się jeden nad drugim, a gdy brak miejsca, jeden pod drugim
    const hits = () => put.find((q) => left < q.left + q.w + 4 && q.left < left + w + 4 && top < q.top + q.h + 4 && q.top < top + h + 4);
    for (let q, k = 0; (q = hits()) && k < 4; k++) top = q.top - h - 6;
    if (top < p.min) { top = p.min; for (let q, k = 0; (q = hits()) && k < 4; k++) top = q.top + q.h + 6; }
    put.push({ left, top, w, h }); x.el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    x.el.style.setProperty('--tail', `${Math.max(14, Math.min(w - 14, p.x - left))}px`); x.el.classList.toggle('tail', Math.abs(top + h + 10 - p.y) < 3);
  }
  raf = live.size ? requestAnimationFrame(follow) : 0;
}
