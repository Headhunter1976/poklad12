// Proste, własne symbole rysowane kodem (zastępują grafikę, gdy brak pliku).
export function drawSymbol(c, name, s, color) {
  // rysuje w kwadracie s x s
  c.save(); c.scale(s / 100, s / 100);
  c.fillStyle = c.strokeStyle = color; c.lineWidth = 9; c.lineCap = c.lineJoin = 'round';
  const cloud = () => { c.beginPath(); c.arc(32, 56, 16, 0, 7); c.arc(51, 44, 21, 0, 7); c.arc(70, 57, 15, 0, 7); c.rect(32, 54, 38, 18); c.fill(); };
  const moon = () => { c.beginPath(); c.arc(50, 50, 28, 0.55, 5.1); c.arc(65, 41, 24, 4.45, 1.05, true); c.closePath(); c.fill(); };
  const line = (...p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
  const at = (x, y, k, f) => { c.save(); c.translate(x, y); c.scale(k, k); f(); c.restore(); };
  switch (name) {
    case 'cloud': cloud(); break;
    case 'moon': moon(); break;
    case 'double': at(-2, 0, 0.66, cloud); at(36, 34, 0.66, moon); break;
    case 'up': line([50, 76], [50, 26]); line([29, 46], [50, 25], [71, 46]); break;
    case 'warn': line([50, 22], [80, 74], [20, 74], [50, 22]); line([50, 44], [50, 55]); c.beginPath(); c.arc(50, 65, 4.5, 0, 7); c.fill(); break;
    case 'calm': [38, 56, 74].forEach((y) => { c.beginPath(); c.moveTo(20, y); c.bezierCurveTo(35, y - 16, 40, y - 16, 50, y); c.bezierCurveTo(60, y + 16, 65, y + 16, 80, y); c.stroke(); }); break;
    case 'crate': c.strokeRect(25, 27, 50, 48); line([25, 43], [75, 43]); line([50, 43], [50, 56]); break;
    case 'dash': line([32, 50], [68, 50]); break;
    case 'foe': c.beginPath(); c.moveTo(24, 24); c.lineTo(38, 38); c.lineTo(62, 38); c.lineTo(76, 24); c.lineTo(72, 58); c.lineTo(50, 78); c.lineTo(28, 58); c.closePath(); c.fill(); break;
    case 'step': line([24, 50], [70, 50]); line([52, 30], [72, 50], [52, 70]); break;
    case 'team': c.beginPath(); c.arc(36, 36, 11, 0, 7); c.arc(66, 36, 11, 0, 7); c.fill(); c.beginPath(); c.arc(36, 74, 19, Math.PI, 0); c.closePath(); c.fill(); c.beginPath(); c.arc(66, 74, 19, Math.PI, 0); c.closePath(); c.fill(); break;
    case 'wave': [12, 25, 38].forEach((r) => { c.beginPath(); c.arc(30, 70, r, -Math.PI / 2, 0); c.stroke(); }); break;
    case 'shield': c.beginPath(); c.moveTo(50, 20); c.lineTo(76, 30); c.bezierCurveTo(76, 58, 64, 72, 50, 80); c.bezierCurveTo(36, 72, 24, 58, 24, 30); c.closePath(); c.fill(); break;
    case 'heart': c.beginPath(); c.moveTo(50, 78); c.bezierCurveTo(8, 48, 22, 20, 50, 38); c.bezierCurveTo(78, 20, 92, 48, 50, 78); c.fill(); break;
    case 'star': c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 11 : 32, a = i * Math.PI / 4 - Math.PI / 2; c.lineTo(50 + r * Math.cos(a), 50 + r * Math.sin(a)); } c.closePath(); c.fill(); break;
    case 'body': c.beginPath(); c.arc(50, 31, 12, 0, 7); c.fill(); c.beginPath(); c.moveTo(30, 48); c.lineTo(70, 48); c.lineTo(62, 80); c.lineTo(38, 80); c.closePath(); c.fill(); break;
    case 'tea': c.beginPath(); c.ellipse(46, 56, 22, 18, 0, 0, 7); c.fill(); line([64, 58], [80, 42]); c.beginPath(); c.arc(46, 38, 15, Math.PI, 0); c.stroke(); break;
    case 'book': c.strokeRect(22, 28, 27, 44); c.strokeRect(51, 28, 27, 44); line([31, 42], [40, 42]); line([31, 54], [40, 54]); c.beginPath(); c.arc(64.5, 50, 7, 0, 7); c.fill(); break;
    case 'wall': [28, 46, 64].forEach((y, i) => { c.fillRect(20, y, i % 2 ? 26 : 38, 13); c.fillRect(i % 2 ? 50 : 62, y, i % 2 ? 30 : 18, 13); }); break;
    case 'goal': c.beginPath(); c.moveTo(34, 80); c.lineTo(34, 20); c.lineTo(76, 34); c.lineTo(39, 50); c.stroke(); break;
    case 'medal': for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.beginPath(); c.arc(50 + 20 * Math.cos(a), 50 + 20 * Math.sin(a), 9, 0, 7); c.fill(); } c.beginPath(); c.arc(50, 50, 6, 0, 7); c.fill(); break;
    case 'cannon': c.save(); c.translate(48, 48); c.rotate(-0.35); c.fillRect(-28, -11, 58, 22); c.fillRect(26, -14, 9, 28); c.restore(); c.beginPath(); c.arc(42, 70, 12, 0, 7); c.fill(); break;
    case 'parcel': c.strokeRect(24, 32, 52, 42); line([50, 32], [50, 74]); line([24, 46], [76, 46]); break;
    case 'mask': c.beginPath(); c.moveTo(26, 34); c.lineTo(74, 34); c.lineTo(68, 64); c.lineTo(50, 80); c.lineTo(32, 64); c.closePath(); c.fill(); line([30, 32], [20, 14]); line([70, 32], [80, 14]); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(40, 50, 5.5, 0, 7); c.arc(60, 50, 5.5, 0, 7); c.fill(); break;
    case 'hook': c.beginPath(); c.arc(46, 58, 20, -0.2, Math.PI); c.stroke(); line([66, 56], [66, 20]); line([26, 58], [36, 46]); break;
    case 'hammer': c.save(); c.translate(50, 50); c.rotate(0.7); c.fillRect(-5, -14, 10, 50); c.fillRect(-24, -34, 48, 24); c.restore(); break;
    case 'eye': c.beginPath(); c.moveTo(16, 50); c.quadraticCurveTo(50, 14, 84, 50); c.quadraticCurveTo(50, 86, 16, 50); c.stroke(); c.beginPath(); c.arc(50, 50, 11, 0, 7); c.fill(); break;
    case 'flame': c.beginPath(); c.moveTo(52, 14); c.bezierCurveTo(56, 34, 78, 42, 76, 62); c.bezierCurveTo(74, 88, 26, 88, 24, 62); c.bezierCurveTo(23, 48, 34, 44, 36, 34); c.bezierCurveTo(46, 42, 50, 30, 52, 14); c.fill(); break;
    case 'arrows': line([24, 36], [74, 36]); line([62, 24], [75, 36], [62, 48]); line([76, 66], [26, 66]); line([38, 54], [25, 66], [38, 78]); break;
    case 'hatch': c.strokeRect(24, 24, 52, 52); c.fillRect(33, 33, 34, 34); break;
    case 'scroll': c.strokeRect(28, 34, 44, 32); [[22], [78]].forEach(([x]) => line([x, 24], [x, 76])); line([39, 45], [61, 45]); line([39, 56], [54, 56]); break;
    case 'back': c.beginPath(); c.arc(50, 50, 26, 0, 7); c.stroke(); c.beginPath(); c.arc(50, 50, 8, 0, 7); c.fill(); break;
  }
  c.restore();
}
// kilka symboli obok siebie na jednym obrazku (karta rundy)
export function symbolsURL(names, color, size = 160) {
  const k = document.createElement('canvas'); k.width = k.height = size;
  const c = k.getContext('2d'), n = names.length || 1, z = n === 1 ? size : size * (n === 2 ? 0.52 : 0.46);
  const spots = { 1: [[0.5, 0.5]], 2: [[0.27, 0.5], [0.73, 0.5]], 3: [[0.27, 0.29], [0.73, 0.29], [0.5, 0.73]] }[n] || names.map((_, i) => [0.25 + (i % 2) * 0.5, 0.25 + Math.floor(i / 2) * 0.33]);
  (names.length ? names : ['calm']).forEach((x, i) => { c.save(); c.translate(spots[i][0] * size - z / 2, spots[i][1] * size - z / 2); drawSymbol(c, x, z, color); c.restore(); });
  return k.toDataURL();
}
export function symbolURL(name, color, size = 160) {
  const k = document.createElement('canvas'); k.width = k.height = size;
  drawSymbol(k.getContext('2d'), name, size, color);
  return k.toDataURL();
}
