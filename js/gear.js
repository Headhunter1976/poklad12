// Wyposażenie z kart potencjału: proste, własne bryły doczepiane do pionka.
// Każda część: [kształt, wymiary, kolor, pozycja [x, y, z], obrót [x, y, z]]
// Miejsca są tak dobrane, by 6 kart jednego pionka nie wchodziło na siebie.
import * as THREE from 'three';

const GOLD = '#e0a93b', STEEL = '#aab6bb', DARK = '#3a4348', ICE = '#8fdcf2', FIRE = '#ff8a24', WOOD = '#7a4a2a';
const P = Math.PI;
export const GEAR = {
  // prawa ręka
  range:  [['cyl', [0.05, 0.05, 0.3], WOOD, [0.4, 0.42, 0.1], [0, 0, 0]], ['cone', [0.2, 0.34], GOLD, [0.46, 0.7, 0.1], [0, 0, 2.7]], ['tor', [0.18, 0.03], GOLD, [0.53, 0.85, 0.1], [P / 2, -0.45, 0]]],
  pull:   [['cyl', [0.05, 0.05, 0.3], WOOD, [0.4, 0.55, 0.1], [0, 0, 0]], ['tor', [0.07, 0.025], STEEL, [0.4, 0.33, 0.1], [0, 0, 0]], ['tor', [0.07, 0.025], STEEL, [0.4, 0.22, 0.1], [0, P / 2, 0]], ['hook', [0.13, 0.04], GOLD, [0.4, 0.06, 0.1], [0, 0, P]]],
  hammer: [['cyl', [0.04, 0.04, 0.85], WOOD, [0.44, 0.5, 0.1], [0, 0, -0.15]], ['box', [0.42, 0.24, 0.24], DARK, [0.5, 0.95, 0.1], [0, 0, -0.15]], ['box', [0.06, 0.28, 0.28], GOLD, [0.7, 0.92, 0.1], [0, 0, -0.15]]],
  swap:   [['box', [0.08, 0.5, 0.06], STEEL, [0.44, 0.45, 0.1], [0, 0, -0.2]], ['hook', [0.11, 0.045], STEEL, [0.51, 0.79, 0.1], [0, 0, -0.2]]],
  // lewa ręka
  duo:    [['cyl', [0.045, 0.045, 0.2], WOOD, [-0.42, 0.34, 0.1], [0, 0, 0.2]], ['box', [0.24, 0.05, 0.09], GOLD, [-0.44, 0.45, 0.1], [0, 0, 0.2]], ['blade', [0.13, 0.62], GOLD, [-0.51, 0.78, 0.1], [0, 0, 0.2]]],
  mind:   [['cyl', [0.035, 0.035, 0.8], WOOD, [-0.42, 0.45, 0.1], [0, 0, 0.1]], ['blade', [0.1, 0.42], '#a774c4', [-0.48, 1.02, 0.1], [0, 0, 0.1]], ['blade', [0.07, 0.28], '#a774c4', [-0.61, 0.94, 0.1], [0, 0, 0.3]], ['blade', [0.07, 0.28], '#a774c4', [-0.34, 0.97, 0.1], [0, 0, -0.1]]],
  walls:  [['cyl', [0.12, 0.12, 0.2], GOLD, [-0.42, 0.42, 0.1], [0, 0, 1.2]], ['cone', [0.13, 0.42], STEEL, [-0.7, 0.53, 0.1], [0, 0, 1.2]], ['tor', [0.09, 0.02], DARK, [-0.63, 0.5, 0.1], [0, P / 2 - 0.3, 0]]],
  // plecy
  crowd:  [['blade', [0.1, 0.9], STEEL, [0.2, 0.72, -0.26], [0, 0, -0.65]], ['blade', [0.1, 0.9], STEEL, [-0.2, 0.72, -0.26], [0, 0, 0.65]], ['box', [0.2, 0.14, 0.08], GOLD, [0, 0.45, -0.26], [0, 0, 0]]],
  jet:    [['cyl', [0.12, 0.12, 0.45], '#c0392b', [0.2, 0.5, -0.24], [0, 0, 0]], ['cyl', [0.12, 0.12, 0.45], '#c0392b', [-0.2, 0.5, -0.24], [0, 0, 0]], ['cone', [0.1, 0.3], FIRE, [0.2, 0.13, -0.24], [P, 0, 0]], ['cone', [0.1, 0.3], FIRE, [-0.2, 0.13, -0.24], [P, 0, 0]]],
  throw:  [['star', [0.2, 0.07], GOLD, [0.34, 0.98, -0.2], [0, 0, 0]], ['star', [0.2, 0.07], GOLD, [-0.34, 1.02, -0.2], [0, 0, 0.5]]],
  // głowa i ramię
  decoy:  [['cone', [0.07, 0.42], GOLD, [0.27, 1.06, 0], [0, 0, -0.6]], ['cone', [0.07, 0.42], GOLD, [-0.27, 1.06, 0], [0, 0, 0.6]], ['tor', [0.25, 0.045], '#8a3f8f', [0, 0.88, 0], [P / 2, 0, 0]]],
  freeze: [['oct', [0.13], ICE, [0, 1.2, 0], [0, 0, 0]], ['oct', [0.1], ICE, [0.21, 1.1, 0], [0, 0, -0.5]], ['oct', [0.1], ICE, [-0.21, 1.1, 0], [0, 0, 0.5]]],
  bird:   [['sph', [0.13], '#33566b', [0.4, 0.72, 0], [0, 0, 0]], ['sph', [0.085], '#33566b', [0.43, 0.88, 0.05], [0, 0, 0]], ['cone', [0.035, 0.1], GOLD, [0.45, 0.87, 0.16], [P / 2, 0, 0]], ['blade', [0.12, 0.3], '#24404f', [0.42, 0.62, -0.1], [-0.5, 0, P]]],
  // przód i boki
  heart:  [['heart', [0.17], '#ff5a6e', [0, 0.42, 0.3], [0, 0, 0]], ['tor', [0.2, 0.025], GOLD, [0, 0.42, 0.28], [0, 0, 0]]],
  body:   [['box', [0.2, 0.2, 0.22], '#1f8f86', [0.36, 0.24, 0.26], [0, 0, 0]], ['box', [0.2, 0.2, 0.22], '#1f8f86', [-0.36, 0.24, 0.26], [0, 0, 0]], ['box', [0.22, 0.05, 0.24], GOLD, [0.36, 0.36, 0.26], [0, 0, 0]], ['box', [0.22, 0.05, 0.24], GOLD, [-0.36, 0.36, 0.26], [0, 0, 0]]],
  // przy podstawce
  moves:  [['tor', [0.4, 0.06], '#3fb6d8', [0, 0.05, 0], [P / 2, 0, 0]], ['blade', [0.13, 0.36], ICE, [0.46, 0.18, -0.12], [0, 0, -0.8]], ['blade', [0.13, 0.36], ICE, [-0.46, 0.18, -0.12], [0, 0, 0.8]]],
  trail:  [['cone', [0.13, 0.5], FIRE, [0.4, 0.2, -0.3], [-0.2, 0, -0.35]], ['cone', [0.13, 0.5], FIRE, [-0.4, 0.2, -0.3], [-0.2, 0, 0.35]], ['cone', [0.08, 0.3], '#ffc22e', [0.52, 0.14, -0.1], [0, 0, -0.5]], ['cone', [0.08, 0.3], '#ffc22e', [-0.52, 0.14, -0.1], [0, 0, 0.5]]],
  entry:  [['oct', [0.12], '#8a7a62', [0.42, 0.08, 0.3], [0.4, 0, 0.3]], ['oct', [0.15], '#6f624f', [-0.42, 0.1, 0.26], [0, 0.5, 0.3]], ['oct', [0.11], '#8a7a62', [0.05, 0.06, 0.46], [0.2, 0, 0.8]], ['oct', [0.13], FIRE, [-0.38, 0.1, -0.34], [0, 0, 0]], ['oct', [0.13], FIRE, [0.38, 0.1, -0.34], [0, 0, 0]]],
  glide:  [['box', [0.95, 0.06, 0.34], ICE, [0, 0.02, 0.05], [0, 0, 0]], ['cone', [0.17, 0.22], ICE, [0.56, 0.05, 0.05], [0, 0, -P / 2 + 0.25]], ['oct', [0.12], '#d5f4fb', [-0.45, 0.14, -0.1], [0, 0, 0.4]]],
};
const flat = (shape, depth) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g; };
const MAKE = {
  box: (a) => new THREE.BoxGeometry(...a), cyl: ([a, b, h]) => new THREE.CylinderGeometry(a, b, h, 18), cone: ([r, h]) => new THREE.ConeGeometry(r, h, 18),
  sph: ([r]) => new THREE.SphereGeometry(r, 18, 12), oct: ([r]) => new THREE.OctahedronGeometry(r), tor: ([r, t]) => new THREE.TorusGeometry(r, t, 10, 28), hook: ([r, t]) => new THREE.TorusGeometry(r, t, 10, 20, P * 1.35),
  blade: ([w, h]) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2 - w); s.lineTo(-w / 2, h / 2); s.closePath(); return flat(s, 0.045); },
  star: ([r, q]) => { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const k = i % 2 ? q : r, a = i * P / 4; s[i ? 'lineTo' : 'moveTo'](k * Math.cos(a), k * Math.sin(a)); } s.closePath(); return flat(s, 0.05); },
  heart: ([r]) => { const s = new THREE.Shape(); s.moveTo(0, -r); s.bezierCurveTo(-r * 1.7, r * 0.1, -r * 0.8, r * 1.3, 0, r * 0.45); s.bezierCurveTo(r * 0.8, r * 1.3, r * 1.7, r * 0.1, 0, -r); return flat(s, 0.07); },
};
export function buildGear(cardId) {
  const g = new THREE.Group(); g.userData.id = cardId.replace('upg_', '');
  (GEAR[cardId.replace('upg_', '')] || []).forEach(([kind, size, color, pos, rot]) => {
    const m = new THREE.Mesh(MAKE[kind](size), new THREE.MeshStandardMaterial({ color, roughness: 0.45, side: THREE.DoubleSide }));
    m.position.set(...pos); m.rotation.set(...rot); m.castShadow = true; m.userData.home = m.position.clone(); g.add(m);
  });
  return g;
}

// Przesunięcia dla narysowanych postaci (są wyższe niż bryły): [x, y, z]
const FIT = {
  range: [0.02, 0.17, 0], pull: [0.03, 0.05, 0], hammer: [0, 0.12, 0], swap: [0, 0.22, 0], duo: [0, 0.2, 0], mind: [0, 0.15, 0], walls: [0.02, 0.16, 0],
  crowd: [0, 0.42, 0.1], jet: [0, 0.38, 0.1], throw: [0, 0.4, 0.1], decoy: [0, 0.5, 0], freeze: [0, 0.46, 0], bird: [-0.13, 0.42, 0.06],
  heart: [0, 0.6, -0.12], glide: [0, -0.05, -0.02], trail: [0.0, 0, 0.1],
};
export function fitGear(g) { if (g.userData.id === 'heart') g.scale.setScalar(0.72); g.position.set(...(FIT[g.userData.id] || [0, 0, 0])); return g; }
