// Widok 3D. Czyta dane i stan, niczego w stanie nie zmienia.
// Dotknięcia zgłasza na zewnątrz przez onPick({ type, index }).
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import * as D from '../data/game-data.js';
import { drawSymbol } from './symbols.js';
import { loadTexture, PATHS } from './assets.js';
import { Sky } from './sky.js';
import { buildGear, fitGear } from './gear.js';

const WALL_H = 0.34, WALL_T = 0.13, DOOR = 0.95;
const FLOOR_Y = 0.02;
const RING_H = 0.1;                       // grubość jednego kręgu pod pionkiem
const INK = '#17303a', SEA = '#6fb0d6';
const CORNERS = [[-1.04, -0.9], [1.04, -0.9], [-1.04, 0.9], [1.04, 0.9]]; // miejsce każdego pionka w sekcji
const STATION_X = [-3.6, -1.2, 1.2, 3.6], STATION_Z = 9.7;
const FOE_SPOTS = [[0, 0], [1.02, 0], [-1.02, 0], [0, -0.98]];   // miejsca wrogów w sekcji, dalsi piętrzą się
const PATH = '#e0a93b';
// Stojące obrazki: własne kolory bez cieni sceny i odchylenie do tyłu, bo kamera patrzy z góry
const LEAN = -0.32;
// Czy palec trafił w narysowaną część obrazka, a nie w jego przezroczyste tło
const masks = new WeakMap();
function drawn({ object: o, uv }) {
  const img = o.material?.alphaTest && uv && o.material.map?.image; if (!img) return true;
  let m = masks.get(img);
  if (!m) {
    const w = 64, h = Math.max(1, Math.round((64 * img.height) / img.width)), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, w, h);
    try { m = { w, h, d: c.getImageData(0, 0, w, h).data }; } catch { return true; }
    masks.set(img, m);
  }
  const x = Math.min(m.w - 1, Math.floor(uv.x * m.w)), y = Math.min(m.h - 1, Math.floor((1 - uv.y) * m.h));
  return m.d[(y * m.w + x) * 4 + 3] > 60;
}
const artMat = (t) => new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.3, transparent: true, toneMapped: false, side: THREE.DoubleSide });
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });
function canvasTexture(size, paint) {
  const k = document.createElement('canvas'); k.width = k.height = size;
  paint(k.getContext('2d'), size);
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const discTexture = (symbol, bg, fg) => canvasTexture(256, (c, s) => {
  c.fillStyle = bg; c.fillRect(0, 0, s, s);
  c.strokeStyle = fg; c.globalAlpha = 0.45; c.lineWidth = 7;
  c.beginPath(); c.arc(s / 2, s / 2, s * 0.43, 0, 7); c.stroke(); c.globalAlpha = 1;
  c.translate(s * 0.16, s * 0.16); drawSymbol(c, symbol, s * 0.68, fg);
});
const memo = new Map();
const cached = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
const numberTexture = (txt, fg, bg) => canvasTexture(128, (c, s) => {
  if (bg) { c.fillStyle = bg; c.beginPath(); c.arc(s / 2, s / 2, s * 0.47, 0, 7); c.fill(); }
  c.fillStyle = fg; c.font = `700 ${bg ? 78 : 88}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(txt, s / 2, s / 2 + 6);
});

export class BoardScene {
  constructor(canvas, { onPick, onHold }) {
    this.canvas = canvas; this.onPick = onPick; this.onHold = onHold;
    this.tweens = new Map(); this.dirty = true; this.pickables = [];
    this.turners = [];      // elementy, które obracają się przodem do gracza

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(SEA);
    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 200);

    this.scene.add(new THREE.HemisphereLight('#f4fbff', '#8a7a62', 1.9));
    const sun = new THREE.DirectionalLight('#fff1d8', 2.5);
    sun.position.set(-9, 17, -7); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 16, bottom: -16, near: 1, far: 45 });
    this.scene.add(sun);

    this.buildHull(); this.buildRooms(); this.buildMastery(); this.buildItem(); this.buildHatches(); this.buildFigures(); this.buildEnemies(); this.buildStations(); this.buildPawns();
    this.upgradeSkins = {};
    D.upgrade_cards.forEach((u) => this.skin(PATHS.upgrade(u.id), (t) => { this.upgradeSkins[u.id] = t; if (this.last) this.sync(...this.last, false); }));
    this.setupControls();
    this.flying = !calmMotion; this.lastTouch = this.lastSky = performance.now();
    addEventListener('pointerdown', () => { this.lastTouch = performance.now(); }, true);
    const loop = () => { requestAnimationFrame(loop); this.frame(); };
    requestAnimationFrame(loop);
  }

  mesh(geo, material, { shadow = true, parent = this.scene } = {}) {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
  }
  pickable(obj, type, index) { obj.traverse((o) => { o.userData.pick = { type, index }; }); this.pickables.push(obj); }
  async skin(path, apply) { const t = await loadTexture(path); if (t) { apply(t); this.dirty = true; } }

  // ---------- budowa ----------
  polyShape(poly, k = 1) { return new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x * k, -z * k))); }

  buildHull() {
    const right = [], left = [];
    // obrys kadłuba: skrajne punkty wszystkich sekcji
    const byZ = new Map();
    D.deck_rooms.forEach((r) => r.poly.forEach(([x, z]) => { const e = byZ.get(z) || [0, 0]; byZ.set(z, [Math.min(e[0], x), Math.max(e[1], x)]); }));
    [...byZ.keys()].sort((a, b) => a - b).forEach((z) => { left.unshift([byZ.get(z)[0], z]); right.push([byZ.get(z)[1], z]); });
    const outline = [...right, ...left];
    const hull = this.mesh(new THREE.ExtrudeGeometry(this.polyShape(outline, 1.035), { depth: 1.1, bevelEnabled: false }), mat('#28434d'));
    hull.rotation.x = -Math.PI / 2; hull.position.y = -1.12;
    this.sky = new Sky(this.scene);
  }

  buildRooms() {
    this.rooms = D.deck_rooms.map((r, i) => {
      const geo = new THREE.ShapeGeometry(this.polyShape(r.poly));
      // UV 0..1 w prostokącie otaczającym sekcję, żeby grafika kafelka pasowała od razu
      geo.computeBoundingBox();
      const { min, max } = geo.boundingBox, p = geo.attributes.position, uv = geo.attributes.uv;
      for (let j = 0; j < p.count; j++) uv.setXY(j, (p.getX(j) - min.x) / (max.x - min.x), (p.getY(j) - min.y) / (max.y - min.y));
      const w = max.x - min.x;
      const planks = canvasTexture(256, (c, s) => {
        c.fillStyle = r.tone; c.fillRect(0, 0, s, s);
        const n = Math.round(w / 0.42), pw = s / n;
        for (let k = 0; k < n; k++) {
          c.fillStyle = `rgba(${k % 2 ? '255,245,220' : '60,35,15'},${0.05 + ((k * 7 + i * 3) % 5) * 0.018})`; c.fillRect(k * pw, 0, pw, s);
          c.fillStyle = 'rgba(50,30,15,.32)'; c.fillRect(k * pw, 0, 1.6, s);
          c.fillRect(k * pw, ((k * 97 + i * 41) % s), pw, 1.6);
        }
      });
      const floor = this.mesh(geo, mat('#ffffff', { map: planks }), { shadow: false });
      floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y;
      this.pickable(floor, 'room', i);

      const glow = this.mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), { shadow: false });
      glow.rotation.x = -Math.PI / 2; glow.position.y = FLOOR_Y + 0.012; glow.receiveShadow = false;

      // ramka sekcji, do której aktywny pionek może przejść
      if (r.hatch) {                       // klapa w podłodze
        const lid = this.mesh(new THREE.PlaneGeometry(0.86, 0.86), mat('#ffffff', { map: canvasTexture(128, (c, z) => {
          c.fillStyle = '#5a2430'; c.fillRect(0, 0, z, z); c.fillStyle = '#4b3a52'; c.fillRect(9, 9, z - 18, z - 18);
          c.fillStyle = 'rgba(0,0,0,.35)'; [34, 63, 92].forEach((x) => c.fillRect(x, 9, 3, z - 18)); c.fillStyle = '#e0a93b'; c.fillRect(z - 24, z / 2 - 9, 17, 18);
        }) }), { shadow: false });
        this.skin(PATHS.item('hatch_closed'), (t) => { lid.material.map = t; lid.material.needsUpdate = true; });
        lid.rotation.x = -Math.PI / 2; lid.position.set(r.center[0] + r.hatch[0], FLOOR_Y + 0.006, r.center[1] + r.hatch[1]);
      }
      const [cx, cz] = r.center, inset = (k) => r.poly.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
      const ring = this.polyShape(inset(0.93)); ring.holes.push(this.polyShape(inset(0.85)));
      const frame = this.mesh(new THREE.ShapeGeometry(ring), new THREE.MeshBasicMaterial({ color: '#ffffff' }), { shadow: false });
      frame.rotation.x = -Math.PI / 2; frame.position.y = FLOOR_Y + 0.016;

      const center = V(cx, FLOOR_Y, cz);
      const number = this.mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: numberTexture(String(r.id), '#3b2614'), transparent: true, opacity: 0.85, depthWrite: false }), { shadow: false });
      number.receiveShadow = false;
      this.turner(number, center.x - (r.mastery ? 0.58 : 0), FLOOR_Y + 0.03, Math.max(...r.poly.map((q) => q[1])) - 0.48);
      this.skin(PATHS.section(r.id), (t) => { floor.material.map = t; floor.material.needsUpdate = true; });
      return { center, glow, frame };
    });
  }
  // Płaski napis lub symbol, który trzyma się "dołem" do gracza
  turner(m, x, y, z, offset = 0, parent = this.scene) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    m.rotation.x = -Math.PI / 2; m.position.z = offset;
    m.parent.remove(m); g.add(m); parent.add(g); g.userData.deck = parent !== this.scene; this.turners.push(g); return g;
  }

  wall(a, b, gap, height, color) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const parts = gap ? [[0, (len - gap) / 2], [(len + gap) / 2, len]] : [[0, len]];
    parts.forEach(([s, e]) => {
      const m = this.mesh(new THREE.BoxGeometry(e - s + (gap ? 0 : WALL_T), height, WALL_T), color, { parent: this.deck });
      const mid = (s + e) / 2;
      m.position.set(a[0] + dir[0] * mid, height / 2, a[1] + dir[1] * mid);
      m.rotation.y = -Math.atan2(dir[1], dir[0]);
    });
  }
  // Ściany, wejścia i złote ścieżki zależą od strony planszy (2-3 albo 4 graczy)
  setLayout(layout) {
    if (this.layout === layout) return;
    this.pads = {};
    this.layout = layout;
    if (this.deck) { this.scene.remove(this.deck); this.turners = this.turners.filter((g) => !g.userData.deck); }
    this.deck = new THREE.Group(); this.scene.add(this.deck);
    this.buildWalls(); this.buildPaths(); this.buildEntries();
  }
  buildWalls() {
    const shut = mat('#8f2f3f'), inner = mat('#75492a'), outer = mat('#3f2a1e');
    const edges = D.deck_rooms.map((r) => r.poly.map((p, i) => [p, r.poly[(i + 1) % r.poly.length]]));
    const shared = new Set(), EPS = 1e-6;
    // wspólny odcinek dwóch krawędzi leżących na jednej prostej
    const overlap = ([a, b], [c, d]) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const off = (p) => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]);
      if (off(c) > EPS || off(d) > EPS) return null;
      const t = (p) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
      const s = Math.max(0, Math.min(t(c), t(d))), e = Math.min(L, Math.max(t(c), t(d)));
      return e - s > EPS ? [[a[0] + u[0] * s, a[1] + u[1] * s], [a[0] + u[0] * e, a[1] + u[1] * e]] : null;
    };
    for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++)
      edges[i].forEach((ea, ai) => edges[j].forEach((eb, bi) => {
        const seg = overlap(ea, eb); if (!seg) return;
        shared.add(`${i}:${ai}`); shared.add(`${j}:${bi}`);
        const a = D.deck_rooms[i].id, b = D.deck_rooms[j].id;
        const door = D.deck_doors.find((x) => x.between.includes(a) && x.between.includes(b));
        this.wall(seg[0], seg[1], door ? DOOR : 0, WALL_H, inner);
        if (door && !door.open) {                 // zamknięte drzwi: czerwone skrzydło w przejściu
          const mid = [(seg[0][0] + seg[1][0]) / 2, (seg[0][1] + seg[1][1]) / 2], ang = Math.atan2(seg[1][1] - seg[0][1], seg[1][0] - seg[0][0]);
          const leaf = this.mesh(new THREE.BoxGeometry(DOOR, WALL_H + 0.1, 0.2), shut, { parent: this.deck });
          leaf.position.set(mid[0], (WALL_H + 0.1) / 2, mid[1]); leaf.rotation.y = -ang;
        }
      }));
    edges.forEach((list, i) => list.forEach((e, k) => {
      if (shared.has(`${i}:${k}`)) return;
      const entry = this.layout.entries.some((x) => x.room === D.deck_rooms[i].id && x.edge === k);
      this.wall(e[0], e[1], entry ? 1.15 : 0, WALL_H + 0.1, outer);
    }));
  }

  // złota ścieżka: od wejścia lub poprzedniej sekcji, przez środek, do następnej sekcji albo pola celu
  buildPaths() {
    // ścieżka jest malowana na jednej przezroczystej płachcie, więc zakręty nie nakładają się na siebie
    const W = 0.62, { path, entries, goals } = this.layout, lines = [], strip = (a, b) => lines.push([a, b]);
    const arrow = (a, b) => {
      const t = this.mesh(new THREE.CircleGeometry(0.2, 3), new THREE.MeshBasicMaterial({ color: '#8a5c10' }), { shadow: false, parent: this.deck });
      t.rotation.set(-Math.PI / 2, 0, -Math.atan2(b[1] - a[1], b[0] - a[0])); t.position.set(a[0] + (b[0] - a[0]) * 0.5, FLOOR_Y + 0.008, a[1] + (b[1] - a[1]) * 0.5);
    };
    const center = (id) => D.deck_rooms.find((r) => r.id === +id).center;
    Object.entries(path).forEach(([from, to]) => {
      const a = center(from);
      if (to !== 'goal') { strip(a, center(to)); arrow(a, center(to)); return; }
      const g = goals[from], b = [a[0] + g[0], a[1] + g[1]]; strip(a, b);
      const pad = this.mesh(new THREE.CylinderGeometry(0.4, 0.43, 0.07, 6), mat('#7c1f2b'), { parent: this.deck }); pad.position.set(b[0], FLOOR_Y + 0.03, b[1]);
      const ring = this.mesh(new THREE.RingGeometry(0.46, 0.62, 6), new THREE.MeshBasicMaterial({ color: '#ff3b1f' }), { parent: this.deck, shadow: false }); ring.rotation.x = -Math.PI / 2; ring.position.set(b[0], FLOOR_Y + 0.02, b[1]); ring.visible = false;
      this.pads[from] = { pad, ring, pos: V(b[0], FLOOR_Y, b[1]) };
      const sign = this.mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: cached('goal', () => canvasTexture(128, (c, z) => drawSymbol(c, 'goal', z, '#ffd98a'))), transparent: true }), { shadow: false }); sign.receiveShadow = false;
      this.turner(sign, b[0], FLOOR_Y + 0.075, b[1], 0, this.deck);
      this.skin(PATHS.goal(), (t) => { sign.material = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }); sign.scale.setScalar(1.34); });
    });
    entries.forEach((e) => { const { mid } = this.edge(e); strip(mid, center(e.room)); });
    const X0 = -4.8, Z0 = -8.2, w = 9.6, h = 14.5, K = 140, cv = document.createElement('canvas'); cv.width = w * K; cv.height = h * K;
    const c = cv.getContext('2d'); c.lineCap = c.lineJoin = 'round';
    const paint = (color, width) => { c.strokeStyle = color; c.lineWidth = width * K; lines.forEach(([p, q]) => { c.beginPath(); c.moveTo((p[0] - X0) * K, (p[1] - Z0) * K); c.lineTo((q[0] - X0) * K, (q[1] - Z0) * K); c.stroke(); }); };
    paint('#7a4e12', W + 0.07); paint('#f0b63f', W);
    c.globalCompositeOperation = 'source-atop';           // słoje desek tylko na ścieżce
    for (let n = 0, y = 0; y < cv.height; y += 0.172 * K, n++) {
      c.fillStyle = n % 2 ? 'rgba(255,240,190,.16)' : 'rgba(150,90,20,.10)'; c.fillRect(0, y, cv.width, 0.172 * K);
      c.fillStyle = 'rgba(95,55,10,.5)'; c.fillRect(0, y, cv.width, 2); for (let x = ((n * 211) % 170) - 170; x < cv.width; x += 330) c.fillRect(x, y, 2, 0.172 * K);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const sheet = this.mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.9, roughness: 0.9, depthWrite: false }), { shadow: false, parent: this.deck });
    sheet.rotation.x = -Math.PI / 2; sheet.position.set(X0 + w / 2, FLOOR_Y + 0.004, Z0 + h / 2); sheet.renderOrder = -1;
  }
  edge(en) {
    const poly = D.deck_rooms.find((r) => r.id === en.room).poly, a = poly[en.edge], b = poly[(en.edge + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n: [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] };
  }

  buildEntries() {
    this.entries = this.layout.entries.map((en) => {
      const { mid, n } = this.edge(en); // n: kierunek na zewnątrz
      const ramp = this.mesh(new THREE.BoxGeometry(1.05, 0.12, 0.7), mat(PATH), { parent: this.deck });
      ramp.position.set(mid[0] + n[0] * 0.3, -0.06, mid[1] + n[1] * 0.3); ramp.rotation.y = Math.atan2(n[0], n[1]);
      const x = mid[0] + n[0] * 1.05, z = mid[1] + n[1] * 1.05;
      const base = this.mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.2, 40), mat(INK), { parent: this.deck }); base.position.set(x, -0.06, z);
      const face = this.mesh(new THREE.CircleGeometry(0.66, 40), mat('#ffffff', { map: discTexture(en.symbol, '#f2f6f4', INK) }), { shadow: false });
      this.turner(face, x, 0.05, z, 0, this.deck);
      this.skin(PATHS.entry(en.symbol), (t) => { face.material.map = t; face.material.needsUpdate = true; });
      return { en, face, base };
    });
  }

  // Miejsca na żetony mistrzostwa (czajnik, komiks): symbol na podłodze, a na nim stosik żetonów
  buildMastery() {
    const face = mat('#ffffff', { map: discTexture('medal', '#f6f1e2', '#b07f1f') }), rim = mat('#cdbb8c');
    this.skin(PATHS.mastery(), (t) => { face.map = t; face.needsUpdate = true; });
    this.mastery = D.deck_rooms.map((room, i) => {
      if (!room.mastery) return null;
      const [x, z] = [room.center[0] + 0.02, room.center[1] + 1.0];
      const mark = this.mesh(new THREE.CircleGeometry(0.36, 36), new THREE.MeshBasicMaterial({ map: canvasTexture(128, (c, s) => { c.fillStyle = INK; c.fillRect(0, 0, s, s); drawSymbol(c, room.mastery, s, '#ffffff'); }) }), { shadow: false }); mark.receiveShadow = false;
      this.turner(mark, x, FLOOR_Y + 0.02, z);
      this.skin(PATHS.mark(room.mastery), (t) => { mark.material = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }); mark.scale.setScalar(1.3); });
      const g = new THREE.Group(); g.position.set(x, FLOOR_Y, z); this.scene.add(g);
      const chip = this.mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 32), rim, { parent: g }), top = this.mesh(new THREE.CircleGeometry(0.32, 32), face, { parent: g, shadow: false }); top.rotation.x = -Math.PI / 2;
      const num = this.mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), { parent: g, shadow: false }); num.receiveShadow = false; num.rotation.x = -Math.PI / 2;
      this.turners.push(g); this.pickable(g, 'mastery', i);
      return { g, chip, top, num };
    });
  }

  // przedmiot przygody: zwinięty pergamin unoszący się nad podłogą
  buildItem() {
    const g = this.item = new THREE.Group(); g.visible = false; this.scene.add(g);
    const roll = new THREE.Group(); g.add(roll);
    const paper = this.mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.62, 24), mat('#fff3d0'), { parent: roll }); paper.rotation.z = Math.PI / 2;
    [-1, 1].forEach((k) => { const c = this.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 24), mat('#b5301f'), { parent: roll }); c.rotation.z = Math.PI / 2; c.position.x = k * 0.35; });
    const band = this.mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 24), mat('#c73535'), { parent: roll }); band.rotation.z = Math.PI / 2;
    const halo = this.mesh(new THREE.RingGeometry(0.4, 0.5, 40), new THREE.MeshBasicMaterial({ color: '#ffd24a' }), { parent: g, shadow: false }); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.03; halo.receiveShadow = false;
    roll.position.y = 0.5; this.turners.push(g); this.pickable(g, 'item', 0);
    D.adventures.filter((a) => a.item).forEach((a) => this.skin(PATHS.item(a.item.id), (t) => {
      roll.visible = false; const lean = new THREE.Group(); lean.rotation.x = LEAN; g.add(lean);
      const c = this.mesh(new THREE.PlaneGeometry(1.05 * t.image.width / t.image.height, 1.05), artMat(t), { parent: lean }); c.receiveShadow = false; c.position.y = 0.6;
    }));
  }
  // żetony na klapach: otwarta dziura z księżycem albo pułapka
  buildHatches() {
    const hole = mat('#ffffff', { map: canvasTexture(192, (c, s) => { c.fillStyle = '#e8c15a'; c.fillRect(0, 0, s, s); c.fillStyle = '#0d1418'; c.fillRect(14, 14, s - 28, s - 28); c.translate(s * 0.2, s * 0.2); drawSymbol(c, 'moon', s * 0.6, '#f2f6f4'); }) });
    const trap = mat('#ffffff', { map: canvasTexture(192, (c, s) => { c.fillStyle = '#c96a08'; c.fillRect(0, 0, s, s); c.fillStyle = '#0d1418'; c.fillRect(14, 14, s - 28, s - 28); c.strokeStyle = '#f0a040'; c.lineWidth = 12; [52, 96, 140].forEach((x) => { c.beginPath(); c.moveTo(x, 14); c.lineTo(x, s - 14); c.stroke(); }); c.fillStyle = '#fff'; c.beginPath(); c.arc(s / 2, s / 2, 40, 0, 7); c.fill(); c.fillStyle = '#0d1418'; c.font = '750 58px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(D.ARMORED_POWER, s / 2, s / 2 + 4); }) });
    this.hatchSkins = { entry: hole, trap };
    Object.entries(this.hatchSkins).forEach(([k, m]) => this.skin(PATHS.item(`hatch_${k}`), (t) => { m.map = t; m.needsUpdate = true; }));
    this.hatches = D.deck_rooms.filter((r) => r.hatch).map((r) => {
      const g = new THREE.Group(); g.position.set(r.center[0] + r.hatch[0], FLOOR_Y, r.center[1] + r.hatch[1]); g.visible = false; this.scene.add(g);
      const rim = this.mesh(new THREE.BoxGeometry(0.98, 0.07, 0.98), mat('#3a2a1c'), { parent: g }); rim.position.y = 0.035;
      const top = this.mesh(new THREE.PlaneGeometry(0.94, 0.94), hole, { parent: g, shadow: false }); top.rotation.x = -Math.PI / 2; top.position.y = 0.073;
      this.turners.push(g); return { room: r.id, g, top, on: false };
    });
  }
  syncHatches(hatches, animate) {
    this.hatches.forEach((h) => {
      const on = !!hatches && hatches.rooms.includes(h.room);
      if (on) h.top.material = this.hatchSkins[hatches.kind];
      if (on === h.on) return; h.on = on; if (on) h.g.visible = true;
      this.tween(`hatch${h.room}`, animate ? 400 : 0, (k) => { h.g.scale.setScalar(Math.max(0.01, on ? k : 1 - k)); if (k === 1) h.g.visible = on; });
    });
  }
  // paczka, szef w masce i armata (przygody 4-6)
  buildFigures() {
    const M = (geo, color, parent, x, y, z) => { const m = this.mesh(geo, mat(color), { parent }); m.position.set(x, y, z); return m; };
    const make = (kind) => { const g = new THREE.Group(), body = new THREE.Group(); g.add(body); g.visible = false; this.scene.add(g); this.turners.push(g); return { g, body, on: false, kind }; };
    const c = this.courierFig = make('courier');
    M(new THREE.CylinderGeometry(0.4, 0.42, 0.08, 32), '#f3c64b', c.body, 0, 0.04, 0);
    M(new THREE.BoxGeometry(0.6, 0.44, 0.5), '#b98a55', c.body, 0, 0.3, 0);                                    // karton
    M(new THREE.BoxGeometry(0.1, 0.46, 0.52), '#c73535', c.body, 0, 0.3, 0); M(new THREE.BoxGeometry(0.62, 0.46, 0.1), '#c73535', c.body, 0, 0.3, 0);   // wstążka
    [-1, 1].forEach((d) => { const k = M(new THREE.TorusGeometry(0.1, 0.035, 10, 24), '#c73535', c.body, d * 0.1, 0.6, 0); k.rotation.z = d * -0.5; });   // kokarda
    const b = this.bossFig = make('boss');
    M(new THREE.CylinderGeometry(0.58, 0.62, 0.12, 8), '#1a1014', b.body, 0, 0.06, 0); M(new THREE.CylinderGeometry(0.34, 0.52, 0.8, 8), '#4a1822', b.body, 0, 0.5, 0);
    M(new THREE.BoxGeometry(0.95, 0.26, 0.42), '#2c1a30', b.body, 0, 0.86, 0); M(new THREE.SphereGeometry(0.27, 24, 16), '#7a4a3a', b.body, 0, 1.12, 0);
    b.mask = new THREE.Group(); b.body.add(b.mask);
    M(new THREE.SphereGeometry(0.31, 24, 16, 0, Math.PI), '#e8473a', b.mask, 0, 1.13, 0.02);
    [-1, 1].forEach((k) => { const h = M(new THREE.ConeGeometry(0.09, 0.55, 14), '#f3e3c0', b.mask, k * 0.27, 1.5, 0); h.rotation.z = -k * 0.35; });
    b.num = this.mesh(new THREE.CircleGeometry(0.3, 36), new THREE.MeshBasicMaterial({ map: numberTexture(String(D.boss.power), '#ffffff', '#7a1f2b'), transparent: true }), { parent: b.g, shadow: false }); b.num.receiveShadow = false; b.num.rotation.x = -Math.PI / 2; b.num.position.set(0, 0.14, 0.72);
    b.halo = this.mesh(new THREE.RingGeometry(0.66, 0.78, 40), new THREE.MeshBasicMaterial({ color: '#ffffff' }), { parent: b.g, shadow: false }); b.halo.rotation.x = -Math.PI / 2; b.halo.position.y = 0.02; b.halo.receiveShadow = false;
    const a = this.cannonFig = make('cannon'); a.barrel = [];
    M(new THREE.BoxGeometry(0.62, 0.2, 0.36), '#5a3a22', a.body, 0, 0.18, 0);
    [-0.2, 0.2].forEach((x) => [-0.21, 0.21].forEach((z) => { const w = M(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 20), '#2b1c12', a.body, x, 0.12, z); w.rotation.x = Math.PI / 2; }));
    [[0.13, 0.17, 0.8, 0], [0.17, 0.17, 0.09, 0.4]].forEach(([r1, r2, l, x]) => { const m = M(new THREE.CylinderGeometry(r1, r2, l, 24), '#3b4348', a.body, x, 0.38, 0); m.rotation.z = -Math.PI / 2; a.barrel.push(m); });
    a.halo = this.mesh(new THREE.RingGeometry(0.48, 0.58, 40), new THREE.MeshBasicMaterial({ color: '#ff3b1f' }), { parent: a.g, shadow: false }); a.halo.rotation.x = -Math.PI / 2; a.halo.position.y = 0.02; a.halo.receiveShadow = false;
    [c, b, a].forEach((f) => this.pickable(f.g, f.kind, 0));
    // własne grafiki: stojące figurki zamiast brył
    this.figSkins = {};
    const dress = (f, names) => names.forEach((n) => this.skin(PATHS.item(n), (t) => {
      this.figSkins[n] = t; f.body.visible = false;
if (!f.card) {
        const h = { boss: 2.15, cannon: 1.35, courier: 1.1 }[f.kind], lean = new THREE.Group(); lean.rotation.x = LEAN; f.g.add(lean);
        f.card = this.mesh(new THREE.PlaneGeometry(h * t.image.width / t.image.height, h), artMat(t), { parent: lean }); f.card.receiveShadow = false; f.card.position.y = h / 2;
        if (f.kind === 'boss') {             // podstawka i tarcza z siłą jak u wrogów
          const foot = this.mesh(new THREE.CylinderGeometry(0.6, 0.64, 0.1, 6), mat('#241a2a'), { parent: f.g }); foot.position.y = 0.05; lean.position.y = 0.09;
          lean.add(f.num); f.num.rotation.x = 0; f.num.position.set(0, 0.32, 0.14);
        }
      }
      if (this.last) this.sync(...this.last, false);
    }));
    dress(c, ['courier']); dress(b, ['boss_mask', 'boss_plain']); dress(a, ['cannon_broken', 'cannon_fixed']);
  }
  syncFigures(state, picked, animate) {
    const show = (f, on, pos, skin) => {
      if (on) { if (f.on) this.hop(f, f.kind, pos, animate); else { f.g.position.copy(pos); f.to = pos; } }
      if (f.card && this.figSkins[skin]) { f.card.material.map = this.figSkins[skin]; f.card.material.needsUpdate = true; }
      if (on === f.on) return; f.on = on; if (on) f.g.visible = true;
      this.tween(`grow_${f.kind}`, animate ? 420 : 0, (k) => { f.g.scale.setScalar(Math.max(0.01, on ? k : 1 - k)); if (k === 1) f.g.visible = on; });
    };
    const at = (r, dz = 0) => { const c = this.rooms[r - 1].center; return V(c.x, FLOOR_Y, c.z + dz); }, { courier, boss, cannon } = state;
    show(this.courierFig, !!courier, courier && at(courier.room), 'courier');
    show(this.bossFig, !!boss, boss && at(boss.room), boss?.mask ? 'boss_mask' : 'boss_plain');
    show(this.cannonFig, !!cannon, cannon && at(D.CANNON_ROOM, -1.15).add(V(this.cannonFig.card ? -0.82 : 0, 0, this.cannonFig.card ? 0 : -0.27)), cannon?.fixed ? 'cannon_fixed' : 'cannon_broken');
    if (boss) { this.bossFig.mask.visible = boss.mask; this.bossFig.num.visible = !boss.mask; }
    this.bossFig.halo.visible = picked.includes('boss');
    if (cannon) { this.cannonFig.barrel.forEach((m) => m.material.color.set(cannon.fixed ? '#e0a93b' : '#3b4348')); this.cannonFig.halo.visible = !cannon.fixed; }
  }
  syncItem(item, animate) {
    const on = !!item && !item.holder, g = this.item;
    if (on) { const c = this.rooms[item.room - 1].center; g.position.set(c.x + 0.02, FLOOR_Y, c.z + 1.0); }
    if (on === !!this.itemOn) return; this.itemOn = on; if (on) g.visible = true;
    this.tween('item', animate ? 450 : 0, (k) => { g.scale.setScalar(Math.max(0.01, on ? k : 1 - k)); if (k === 1) g.visible = on; });
  }

  // ---------- wrogowie: każdy żeton z planszy to jedna figurka ----------
  buildEnemies() {
    this.foes = new Map(); this.enemySkins = {};
    this.foeGeo = { foot: new THREE.CylinderGeometry(0.42, 0.44, 0.1, 6), lump: new THREE.CylinderGeometry(0.34, 0.4, 0.4, 6), horn: new THREE.ConeGeometry(0.08, 0.34, 12), disc: new THREE.CircleGeometry(0.33, 36), card: new THREE.PlaneGeometry(0.93, 1.48) };
    ['back', ...D.enemy_aspects.map((a) => a.id)].forEach((k) => this.skin(PATHS.enemy(`enemy_${k}`), (t) => { this.enemySkins[k] = t; this.foes.forEach((f) => this.dressEnemy(f)); }));
  }
  makeEnemy(e) {
    const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin); this.scene.add(g);
    const foot = this.mesh(this.foeGeo.foot, mat('#241a2a'), { parent: spin }); foot.position.y = 0.05;
    const body = this.mesh(this.foeGeo.lump, mat('#3a3142', { roughness: 0.6 }), { parent: spin }); body.position.y = 0.3;
    const horns = [-1, 1].map((k) => { const h = this.mesh(this.foeGeo.horn, mat('#e6dcc6'), { parent: spin }); h.position.set(k * 0.31, 0.56, -0.05); h.rotation.z = -k * 0.5; return h; });
    const disc = this.mesh(this.foeGeo.disc, new THREE.MeshBasicMaterial(), { parent: spin, shadow: false }); disc.rotation.x = -Math.PI / 2; disc.receiveShadow = false;
    const lean = new THREE.Group(); lean.position.set(0, 0.09, 0); lean.rotation.x = LEAN; spin.add(lean);
    const card = this.mesh(this.foeGeo.card, artMat(null), { parent: lean }); card.position.y = 0.74; card.receiveShadow = false;
    const halo = this.mesh(new THREE.RingGeometry(0.46, 0.58, 40), new THREE.MeshBasicMaterial({ color: '#ffffff' }), { parent: g, shadow: false }); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.015; halo.receiveShadow = false;
    const f = { id: e.id, g, spin, lean, body, horns, disc, card, halo, open: e.open };
    this.turners.push(g); this.pickable(g, 'enemy', e.id); this.foes.set(e.id, f); return f;
  }
  dressEnemy(f) {
    f.disc.position.set(0, 0.505, 0);
    const e = f.data, a = D.enemy_aspects.find((x) => x.id === e.aspect), steel = this.armorOn && e.open && e.power === D.ARMORED_POWER, t = this.enemySkins[e.open ? a.id : 'back'];
    f.body.material.color.set(steel ? '#8d979c' : e.open ? a.color : '#3a3142'); f.horns.forEach((h) => { h.visible = !t && e.open; });
    f.body.visible = !t; f.card.visible = !!t; if (t) { f.card.material.map = t; f.card.material.needsUpdate = true; }
    f.disc.material.map = e.open
      ? cached(`${a.id}${e.power}${steel}`, () => canvasTexture(192, (c, s) => { c.fillStyle = a.color; c.fillRect(0, 0, s, s); if (steel) { c.strokeStyle = '#c9d2d5'; c.lineWidth = 26; c.beginPath(); c.arc(s / 2, s / 2, s / 2 - 8, 0, 7); c.stroke(); } c.save(); c.translate(s * 0.34, s * 0.07); drawSymbol(c, a.symbol, s * 0.32, '#ffe2a0'); c.restore(); c.fillStyle = '#fff'; c.font = '750 104px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e.power, s / 2, s * 0.66); }))
      : cached('foeback', () => canvasTexture(192, (c, s) => { c.fillStyle = '#241a2a'; c.fillRect(0, 0, s, s); drawSymbol(c, 'foe', s, '#d9a43a'); }));
    f.disc.material.needsUpdate = true;
    // z grafiką: tarcza z siłą stoi z przodu u stóp, a zakryty wróg jej nie potrzebuje
    if (t) { f.lean.add(f.disc); f.disc.rotation.x = 0; f.disc.position.set(0, 0.24, 0.12); f.disc.scale.setScalar(0.86); f.disc.visible = e.open; }
  }
  syncEnemies(state, picked, animate, reached) {
    const count = {}, alive = new Set();
    state.enemies.forEach((e) => {
      alive.add(e.id);
      const n = count[e.room] = (count[e.room] ?? -1) + 1, spot = FOE_SPOTS[n % FOE_SPOTS.length], c = this.rooms[e.room - 1].center;
      const fresh = !this.foes.has(e.id), f = this.foes.get(e.id) || this.makeEnemy(e);
      const opened = !fresh && e.open !== f.open; f.data = e; f.open = e.open; f.halo.visible = picked.includes(e.id); this.dressEnemy(f);
      const tier = Math.floor(n / FOE_SPOTS.length), art = !!this.enemySkins.back;
      // tłok: żetony piętrzą się, a obrazki stają w drugim rzędzie z przodu
      const to = art ? V(c.x + spot[0] - Math.min(tier, 1) * 0.51, FLOOR_Y, c.z + spot[1] + tier * 0.55) : V(c.x + spot[0], FLOOR_Y + tier * 0.62, c.z + spot[1]);
      if (fresh) { f.g.position.copy(to); f.to = to; this.tween(`grow${e.id}`, animate ? 380 : 0, (k) => f.g.scale.setScalar(Math.max(0.01, k))); }
      else this.hop(f, `foe${e.id}`, to, animate);
      // odkrycie żetonu: podskok z pełnym obrotem
      if (opened) this.tween(`flip${e.id}`, animate ? 560 : 0, (k) => { f.spin.rotation.x = (1 - k) * Math.PI * 2; f.spin.position.y = Math.sin(k * Math.PI) * 0.9; });
    });
    this.foes.forEach((f, id) => {
      if (alive.has(id)) return;
      this.foes.delete(id); this.pickables = this.pickables.filter((x) => x !== f.g);
      const goal = reached.find((e) => e.id === id);
      if (goal && animate) {            // najpierw wchodzi na pole celu, dopiero potem znika
        const from = f.g.position.clone(), to = this.pads[goal.room].pos;
        this.tween(`foe${id}`, 760, (k) => {
          const a = Math.min(1, k * 2), b = Math.max(0, k * 2 - 1);
          f.g.position.lerpVectors(from, to, a); f.g.position.y += Math.sin(a * Math.PI) * 0.8; f.g.scale.setScalar(Math.max(0.01, 1 - b));
          if (k === 1) { this.scene.remove(f.g); this.turners = this.turners.filter((x) => x !== f.g); }
        });
        return;
      }
      this.tween(`foe${id}`, animate ? 320 : 0, (k) => { f.g.scale.setScalar(Math.max(0.01, 1 - k)); if (k === 1) { this.scene.remove(f.g); this.turners = this.turners.filter((x) => x !== f.g); } });
    });
  }

  buildStations() {
    this.stations = D.slot_profiles.map((p, i) => {
      const g = new THREE.Group(); g.position.set(STATION_X[i], -0.35, STATION_Z); this.scene.add(g);
      const edge = this.mesh(new THREE.BoxGeometry(2.16, 0.3, 2.16), mat(p.accent), { parent: g });
      const top = this.mesh(new THREE.BoxGeometry(1.94, 0.1, 1.94), mat('#28434d'), { parent: g }); top.position.y = 0.16;
      // współśrodkowe kręgi: tyle świeci, ile wynosi poziom siły
      const rings = Array.from({ length: D.RINGS_MAX }, (_, k) => {
        const r = 0.3 + k * 0.1;
        const m = this.mesh(new THREE.RingGeometry(r, r + 0.072, 56), mat('#c3cbc8'), { parent: g, shadow: false });
        m.rotation.x = -Math.PI / 2; m.position.y = 0.217 + k * 0.001; return m;
      });
      const count = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      g.add(count); const tg = new THREE.Group(); tg.position.y = 0.225; count.rotation.x = -Math.PI / 2; tg.add(count); g.add(tg); this.turners.push(tg);
      // 6 gniazd na karty ulepszeń: 2 rzędy po 3
      const sockets = p.upgrade_slots.map((_, k) => {
        const s = this.mesh(new THREE.BoxGeometry(0.64, 0.2, 0.52), mat('#5f7d84'), { parent: g });
        s.position.set((k % 3 - 1) * 0.72, -0.02, 1.4 + Math.floor(k / 3) * 0.6);
        const face = this.mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ transparent: true }), { parent: g, shadow: false }); face.receiveShadow = false;
        const turn = new THREE.Group(); turn.position.set(s.position.x, 0.085, s.position.z); face.rotation.x = -Math.PI / 2; turn.add(face); g.add(turn); this.turners.push(turn);
        return { s, face };
      });
      this.pickable(g, 'station', i);
      this.skin(PATHS.station(i), (t) => { top.material = [2].reduce((a, f) => { a[f] = mat('#ffffff', { map: t }); return a; }, Array(6).fill(mat('#28434d'))); });
      return { g, edge, rings, count, sockets, texts: Array.from({ length: D.RINGS_MAX + 1 }, (_, n) => numberTexture(String(n), '#ffffff')) };
    });
  }

  buildPawns() {
    const heads = {
      cone: () => new THREE.ConeGeometry(0.27, 0.52, 28), sphere: () => new THREE.SphereGeometry(0.25, 28, 18),
      box: () => new THREE.BoxGeometry(0.4, 0.4, 0.4), octa: () => new THREE.OctahedronGeometry(0.32),
    };
    this.pawns = D.slot_profiles.map((p, i) => {
      const g = new THREE.Group(); this.scene.add(g);
      const color = mat(p.accent, { roughness: 0.5 });
      const base = this.mesh(new THREE.BoxGeometry(0.8, 0.12, 0.8), mat('#28434d'), { parent: g }); base.position.y = 0.06;
      const trim = this.mesh(new THREE.BoxGeometry(0.84, 0.05, 0.84), color, { parent: g }); trim.position.y = 0.025;
      const rings = Array.from({ length: D.RINGS_MAX }, (_, k) => {
        const m = this.mesh(new THREE.CylinderGeometry(0.36, 0.38, RING_H * 0.78, 36), color, { parent: g });
        m.position.y = 0.12 + RING_H * (k + 0.5); return m;
      });
      const figure = new THREE.Group(); g.add(figure);
      const gear = new THREE.Group(); figure.add(gear); this.turners.push(gear);
      const body = this.mesh(new THREE.CylinderGeometry(0.14, 0.27, 0.55, 28), color, { parent: figure }); body.position.y = 0.275;
      const head = this.mesh(heads[p.shape](), color, { parent: figure }); head.position.y = 0.74;
      const cursor = this.mesh(new THREE.RingGeometry(0.62, 0.72, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), { parent: g, shadow: false });
      cursor.rotation.x = -Math.PI / 2; cursor.position.y = 0.03;
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.9), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.85; g.add(hit);
      this.pickable(g, 'pawn', i);
      this.skin(PATHS.pawn(i), (t) => {           // grafika zamienia bryłę w stojącą figurkę z kartonu
        body.visible = head.visible = false;
        // własne kolory obrazka (bez cieni sceny) i lekkie odchylenie do tyłu, bo kamera patrzy z góry
        const h = 1.7, w = Math.min(1.1, h * t.image.width / t.image.height), lean = new THREE.Group(); lean.rotation.x = LEAN; figure.add(lean);
        const card = this.mesh(new THREE.PlaneGeometry(w, h), artMat(t), { parent: lean });
        card.receiveShadow = false; card.position.y = h / 2; this.turners.push(figure); lean.add(gear); figure.userData.art = true; hit.scale.y = 0.4; hit.position.y = 0.34;   // resztę łapie sam obrazek
       
        gear.children.forEach((o) => fitGear(o));
        this.turners = this.turners.filter((x) => x !== gear); gear.rotation.y = 0;   // figurka obraca się razem z wyposażeniem
      });
      return { g, rings, figure, cursor, gear, parts: new Map() };
    });
  }

  // ---------- stan -> widok ----------
  sync(state, view, animate = true) {
    this.last = [state, view]; this.setLayout(view.layout);
    const { reachable, callable, picked = [] } = view, accent = D.slot_profiles[state.active].accent;
    this.rooms.forEach((r, i) => {
      const id = D.deck_rooms[i].id, here = state.slots[state.active].room === id, go = reachable.includes(id);
      r.glow.material.color.set(here ? '#ffffff' : accent);
      r.glow.material.opacity = here ? 0.28 : go ? 0.22 : 0;
      r.frame.visible = go; r.frame.material.color.set(accent);
    });
    this.entries.forEach(({ en, face, base }) => {
      const hot = state.hot.includes(en.id);
      face.material.color.set(hot ? '#ffc94a' : '#ffffff'); base.material.color.set(hot ? '#c2392b' : INK);
    });
    this.mastery.forEach((m, i) => {
      if (!m) return;
      const n = state.mastery[D.deck_rooms[i].id] || 0, h = 0.09 * Math.max(1, Math.min(n, 5));
      m.g.visible = n > 0; m.chip.scale.y = h / 0.09; m.chip.position.y = h / 2 + 0.03; m.top.position.y = h + 0.032; m.num.position.y = h + 0.04; m.num.visible = n > 1;
      if (n > 1) { m.num.material.map = cached(`m${n}`, () => numberTexture(String(n), '#ffffff', '#8a5c10')); m.num.material.needsUpdate = true; }
    });
    // pole celu świeci, gdy stoi przed nim wróg
    Object.entries(this.pads).forEach(([id, p]) => { const hot = state.enemies.some((e) => e.room === +id); p.ring.visible = hot; p.pad.material.color.set(hot ? '#e0321a' : '#7c1f2b'); });
    this.syncItem(state.item, animate); this.syncHatches(state.hatches, animate); this.syncFigures(state, picked, animate);
    this.armorOn = !!view.armored;
    this.syncEnemies(state, picked, animate, view.reached || []);
    state.slots.forEach((s, i) => {
      const pw = this.pawns[i], st = this.stations[i], p = D.slot_profiles[i];
      const room = this.rooms[D.deck_rooms.findIndex((r) => r.id === s.room)].center;
      pw.g.visible = s.in_play; st.g.visible = s.in_play && !this.deckOnly;
      this.hop(pw, `pawn${i}`, V(room.x + CORNERS[i][0], FLOOR_Y, room.z + CORNERS[i][1]), animate);
      pw.rings.forEach((m, k) => { m.visible = k < s.rings; });
      pw.figure.position.y = 0.12 + RING_H * s.rings;
      const wear = s.upgrades.filter(Boolean);          // wyposażenie z kart potencjału
      pw.parts.forEach((o, id) => { if (!wear.includes(id)) { pw.gear.remove(o); pw.parts.delete(id); } });
      wear.forEach((id) => { if (!pw.parts.has(id)) { const o = buildGear(id); if (pw.figure.userData.art) fitGear(o); pw.gear.add(o); pw.parts.set(id, o); } });
      pw.cursor.visible = i === state.active || callable.includes(i);
      pw.cursor.material.color.set(callable.includes(i) ? '#ffc94a' : '#ffffff');
      st.rings.forEach((m, k) => m.material.color.set(k < s.rings ? p.accent : '#47636c'));
      st.count.material.map = st.texts[s.rings]; st.count.material.needsUpdate = true;
      st.sockets.forEach(({ s: box, face }, k) => {
        const u = D.upgrade_cards.find((x) => x.id === s.upgrades[k]);
        box.material.color.set(u ? u.color : '#5f7d84'); face.visible = !!u;
        if (u) { face.material.map = this.upgradeSkins[u.id] || cached(u.id, () => canvasTexture(128, (c, z) => drawSymbol(c, u.symbol, z, '#ffffff'))); face.material.needsUpdate = true; }
      });
    });
    this.dirty = true;
  }
  // miejsce nad głową pionka na ekranie (dla dymków)
  above(i) { return this.toScreen(this.pawns[i].g.getWorldPosition(new THREE.Vector3()), 1.9); }
  aboveRoom(id) { return this.toScreen(this.rooms[id - 1].center.clone(), 0.5); }
  toScreen(q, lift) {
    q.y += lift; q.project(this.camera); const top = this.canvas.offsetTop;
    return { x: (q.x + 1) / 2 * this.w, y: top + (1 - q.y) / 2 * this.h, min: top + 6, max: top + this.h - 6 };
  }
  hop(pw, key, to, animate) {
    if (pw.to && pw.to.equals(to)) return;
    const from = pw.g.position.clone(); pw.to = to;
    this.tween(key, animate ? 420 : 0, (k) => { pw.g.position.lerpVectors(from, to, k); pw.g.position.y += Math.sin(k * Math.PI) * 0.9; });
  }
  // Pokój z podpowiedzi „Co teraz?”: podłoga pulsuje na złoto
  point(id) {
    if (!this.hand) {
      this.hand = this.mesh(this.rooms[0].glow.geometry, new THREE.MeshBasicMaterial({ color: '#ffd21f', transparent: true, opacity: 0.6, depthWrite: false }), { shadow: false });
      this.hand.rotation.x = -Math.PI / 2; this.hand.position.y = FLOOR_Y + 0.02; this.hand.receiveShadow = false;
    }
    this.hand.visible = !!id; if (id) this.hand.geometry = this.rooms[id - 1].glow.geometry; this.dirty = true;
  }
  // Ktoś z drużyny wskazuje pokój: podłoga i ramka pulsują przez chwilę w jego kolorze.
  beacon(who, id, color, ms) {
    const b = (this.beacons ||= {})[who] ||= [0.55, 1].map((opacity, k) => {
      const m = this.mesh(this.rooms[0].glow.geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), { shadow: false });
      m.rotation.x = -Math.PI / 2; m.position.y = FLOOR_Y + 0.022 + k * 0.004 + who * 0.001; m.receiveShadow = false; return m;
    });
    b[0].geometry = this.rooms[id - 1].glow.geometry; b[1].geometry = this.rooms[id - 1].frame.geometry; b.forEach((m) => { m.visible = true; });
    this.tween(`beacon${who}`, ms, (k) => { b[0].material.opacity = calmMotion ? 0.5 : 0.42 + Math.sin(performance.now() / 170) * 0.26; if (k === 1) b.forEach((m) => { m.visible = false; }); });
  }
  // Kamera podjeżdża do pionka, części wyposażenia dolatują po kolei, a potem widok wraca.
  // Dotknięcie planszy kończy pokaz od razu.
  showcase(i, cardId) {
    const pw = this.pawns[i], set = pw.parts.get(cardId); if (!set || calmMotion) return Promise.resolve();
    const o = this.controls, cam = this.camera, from = cam.position.clone(), look = o.target.clone(), limits = [o.minDistance, o.maxDistance], moved = this.userMoved;
    const spot = (pw.to || pw.g.position).clone(), az = Math.round(o.getAzimuthalAngle() / (Math.PI / 2)) * (Math.PI / 2);
    const near = spot.clone().add(V(Math.sin(az) * 4.6, 4.2, Math.cos(az) * 4.6)), aim = V(spot.x, 0, spot.z);
    const parts = set.children, n = parts.length, IN = 650, EACH = 260, HOLD = 900, OUT = 600, total = IN + n * EACH + 300 + HOLD + OUT;
    const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
    const place = (k) => { cam.position.lerpVectors(from, near, k); o.target.lerpVectors(look, aim, k); cam.lookAt(o.target); };
    parts.forEach((m) => { m.visible = false; });
    o.enabled = false; o.minDistance = 0.1; o.maxDistance = 500;
    return new Promise((done) => {
      const stop = () => {
        this.canvas.removeEventListener('pointerdown', stop); this.show = null;
        parts.forEach((m) => { m.visible = true; m.position.copy(m.userData.home); }); place(0);
        [o.minDistance, o.maxDistance] = limits; o.enabled = true; o.update(); this.userMoved = moved; this.dirty = true; done();
      };
      this.canvas.addEventListener('pointerdown', stop);
      const t0 = performance.now();
      this.show = () => {
        const t = performance.now() - t0; this.dirty = true;
        place(t < total - OUT ? ease(t / IN) : 1 - ease((t - total + OUT) / OUT));
        parts.forEach((m, k) => {
          const q = ease((t - IN - k * EACH) / (EACH + 200)); m.visible = q > 0;
          m.position.copy(m.userData.home).multiplyScalar(1 + (1 - q) * 1.6); m.position.y += (1 - q) * 0.9;
        });
        if (t >= total) stop();
      };
    });
  }
  // pionki wirują jak bączek po oczyszczeniu pokoju
  whirl(list) { list.forEach((i) => { const g = this.pawns[i].g; this.tween(`whirl${i}`, 900, (k) => { g.rotation.y = k * Math.PI * 6 % (Math.PI * 2); if (k === 1) g.rotation.y = 0; }); }); }
  tween(key, ms, fn) {
    if (!ms || calmMotion) { this.tweens.delete(key); fn(1); this.dirty = true; return; }
    this.tweens.set(key, { t0: performance.now(), ms, fn });
  }

  // ---------- kamera i dotyk ----------
  setupControls() {
    const o = this.controls = new OrbitControls(this.camera, this.canvas);
    o.enableDamping = true; o.dampingFactor = 0.12; o.rotateSpeed = 0.7;
    o.minPolarAngle = 0.05; o.maxPolarAngle = 1.32;
    o.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }; o.screenSpacePanning = false;
    o.addEventListener('change', () => {
      const t = o.target;
      t.set(THREE.MathUtils.clamp(t.x, -6, 6), 0, THREE.MathUtils.clamp(t.z, -10, 13)); this.dirty = true;
    });
    o.addEventListener('start', () => { this.userMoved = true; });
    const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const ray = new THREE.Raycaster(), pt = new THREE.Vector2(), down = new Map(); let tap = null, ok = false, hold = 0;
    const el = this.canvas;
    // co jest pod palcem; drugi element: sekcja podłogi, nawet gdy zasłania ją pionek
    const under = (e) => {
      const b = el.getBoundingClientRect();
      pt.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      ray.setFromCamera(pt, this.camera);
      const hits = ray.intersectObjects(this.pickables.filter(seen), true).filter(drawn).map(({ object: o }) => { while (o && !o.userData.pick) o = o.parent; return o?.userData.pick; }).filter(Boolean);
      return [hits[0], hits.find((h) => h.type === 'room')];
    };
    window.addEventListener('pointermove', (e) => { if (hold && tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) { clearTimeout(hold); hold = 0; } });
    el.addEventListener('pointerdown', (e) => {
      clearTimeout(hold); hold = 0;
      // przytrzymanie palca na pokoju (gra na kilku telefonach); obsłużone przytrzymanie nie jest już kliknięciem
      if (down.size === 0) hold = setTimeout(() => { hold = 0; if (!tap) return; const [hit, floor] = under(e); if (hit && this.onHold?.(hit, floor)) tap = null; }, 500);
      down.set(e.pointerId, 1); ok = false;
      tap = down.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; // dwa palce to nigdy nie kliknięcie
    });
    const end = (e) => {
      down.delete(e.pointerId); clearTimeout(hold); hold = 0;
      if (e.type !== 'pointerup' || !tap) { tap = null; return; }
      const moved = Math.hypot(e.clientX - tap.x, e.clientY - tap.y), dt = performance.now() - tap.t; tap = null;
      ok = moved <= 10 && dt <= 600;
    };
    // Reagujemy dopiero na 'click', nie na podniesienie palca. Inaczej to samo dotknięcie
    // trafiałoby jeszcze w przycisk okna, które właśnie się otworzyło.
    el.addEventListener('click', (e) => {
      if (!ok) return; ok = false;
      const [hit, floor] = under(e); if (hit) this.onPick(hit, floor);
    });
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }

  // Płótno 3D leży dokładnie między górnym a dolnym paskiem.
  resize({ top, bottom }) {
    const w = this.w = innerWidth, h = this.h = Math.max(120, innerHeight - top - bottom);
    Object.assign(this.canvas.style, { top: `${top}px`, width: `${w}px`, height: `${h}px` });
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const wide = innerWidth > innerHeight;
    if (!this.userMoved || wide !== this.wide) this.home();
    this.wide = wide; this.dirty = true;
  }
  // Ustawia kamerę tak, by cały pokład mieścił się w wolnym miejscu.
  // Początek gry: widok z daleka na cały statek ze skrzydłami, potem zbliżenie. Dotknięcie kończy przelot.
  flyIn() {
    if (calmMotion || !this.flying) return;
    this.home(); const o = this.controls, cam = this.camera, end = cam.position.clone(), far = end.clone().sub(o.target).multiplyScalar(1.75).add(o.target), keep = o.maxDistance, t0 = performance.now(), T = 2200;
    o.enabled = false; o.maxDistance = 500;
    const stop = () => { this.canvas.removeEventListener('pointerdown', stop, true); this.show = null; o.maxDistance = keep; o.enabled = true; this.home(); };
    this.canvas.addEventListener('pointerdown', stop, true);
    this.show = () => { const k = Math.min(1, (performance.now() - t0) / T), e = k * k * (3 - 2 * k); cam.position.lerpVectors(far, end, e); cam.lookAt(o.target); this.dirty = true; if (k === 1) stop(); };
  }
  home() {
    const { w, h } = this, wide = innerWidth > innerHeight, cam = this.camera, o = this.controls;
    const tilt = wide ? 0.62 : 0.5, az = wide ? Math.PI / 2 : 0;
    const dir = V(Math.sin(tilt) * Math.sin(az), Math.cos(tilt), Math.sin(tilt) * Math.cos(az));
    const pts = [];
    for (const x of [-6.6, 6.6]) for (const z of [-5, 5]) pts.push(V(x, 0, z));
    if (this.deckOnly) for (const x of [-1, 1]) pts.push(V(x, 0, 8.2));
    else for (const x of [-4.8, 4.8]) for (const z of [12.1, 8.6]) pts.push(V(x, 0, z));
    for (const x of [-1.6, 1.6]) pts.push(V(x, 0, -8.5));
    const maxX = 1 - 12 / w, maxY = 1 - 12 / h;
    const span = (dist, tx, tz) => {
      cam.position.copy(dir).multiplyScalar(dist).add(V(tx, 0, tz)); cam.lookAt(tx, 0, tz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      pts.forEach((p) => { const q = p.clone().project(cam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
      return { x0, x1, y0, y1 };
    };
    let tz = 1.6, tx = 0, lo = 12, hi = 90;
    for (let pass = 0; pass < 6; pass++) {
      lo = 12; hi = 90;
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, s = span(m, tx, tz); if (s.x1 - s.x0 <= 2 * maxX && s.y1 - s.y0 <= 2 * maxY) hi = m; else lo = m; }
      const s = span(hi, tx, tz), half = Math.tan(cam.fov * Math.PI / 360) * hi;
      const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
      if (wide) { tz -= cx * half * cam.aspect; tx -= cy * half / Math.cos(tilt); } else { tx += cx * half * cam.aspect; tz -= cy * half / Math.cos(tilt); }
    }
    o.minDistance = hi * 0.3; o.maxDistance = hi * 1.5;
    o.target.set(tx, 0, tz); span(hi, tx, tz);
    o.update(); this.userMoved = false; this.dirty = true;
  }

  frame() {
    const now = performance.now();
    if (this.hand?.visible && !calmMotion) { this.hand.material.opacity = 0.5 + Math.sin(performance.now() / 260) * 0.25; this.dirty = true; }
    if (this.show) this.show(); else this.controls.update();
    for (const [key, t] of this.tweens) {
      const k = Math.min(1, (now - t.t0) / t.ms);
      t.fn(k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
      if (k === 1) this.tweens.delete(key);
      this.dirty = true;
    }
    // lot: spokojne 25 klatek na sekundę bez przeliczania cieni; po 3 minutach bez dotyku statek czeka, żeby oszczędzać baterię
    const sky = this.flying && now - this.lastTouch < 180000 && now - this.lastSky >= 38;
    if (sky || (this.dirty && this.flying)) { this.sky.update(Math.min(0.1, (now - this.lastSky) / 1000)); this.lastSky = now; }
    this.renderer.shadowMap.autoUpdate = this.dirty;
    if (!this.dirty && !sky) return;   // nic się nie zmieniło: telefon odpoczywa
    this.dirty = false;
    const yaw = Math.round(this.controls.getAzimuthalAngle() / (Math.PI / 2)) * (Math.PI / 2);
    this.turners.forEach((g) => { g.rotation.y = yaw; });
    this.renderer.render(this.scene, this.camera);
  }
}
