// Lot nad chmurami: niebo, przesuwające się chmury i skrzydła statku.
// Niczego tu nie da się dotknąć, a wszystko leży poniżej pokładu, więc plansza pozostaje czytelna.
import * as THREE from 'three';

const CREAM = '#f1e2bd', WOOD = '#8a5a30', DARK = '#4a2f1c';
const canvas = (w, h, paint) => { const k = document.createElement('canvas'); k.width = w; k.height = h; paint(k.getContext('2d'), w, h); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
// ta sama „losowość” przy każdym uruchomieniu
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// malowana chmura: niebieskawy cień, biały kłąb i jasne światło od lewej góry
const cloudTexture = (seed) => canvas(512, 384, (c) => {
  const r = dice(seed), puffs = Array.from({ length: 13 }, (_, i) => { const a = i / 13 * Math.PI * 2, k = 0.55 + r() * 0.45; return [256 + Math.cos(a) * 140 * k, 196 + Math.sin(a) * 78 * k, 46 + r() * 36]; });
  puffs.push([256, 196, 92], [190, 190, 74], [322, 196, 74]);
  const lay = (color, dx, dy, k) => { c.fillStyle = color; puffs.forEach(([x, y, R]) => { c.beginPath(); c.arc(x + dx, y + dy, R * k, 0, 7); c.fill(); }); };
  c.filter = 'blur(3px)'; lay('#a9c4d8', 5, 9, 1.05); c.filter = 'blur(1.5px)'; lay('#dbe8f1', 1, 2, 1); lay('#f4f9fc', -5, -7, 0.88); c.filter = 'blur(7px)'; lay('#ffffff', -12, -15, 0.56);
});

// płótno skrzydła: jasne pasy, szwy i drewniane żebra rozchodzące się od nasady
const sailTexture = () => canvas(1024, 1024, (c, w, h) => {
  c.fillStyle = CREAM; c.fillRect(0, 0, w, h); const r = dice(77);
  for (let i = 0; i < 90; i++) { c.fillStyle = r() > 0.5 ? 'rgba(255,250,228,.16)' : 'rgba(150,112,62,.08)'; c.beginPath(); c.ellipse(r() * w, r() * h, 40 + r() * 130, 14 + r() * 40, r() * 3, 0, 7); c.fill(); }
  c.setLineDash([9, 8]); c.strokeStyle = 'rgba(120,84,44,.55)'; c.lineWidth = 3;
  for (let x = 128; x < w; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x - 40, h); c.stroke(); }
});

export class Sky {
  constructor(scene) {
    this.time = 0; this.group = new THREE.Group(); scene.add(this.group);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ map: canvas(512, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5fa3d0'); g.addColorStop(1, '#8cc4e2'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    }) }));
    far.rotation.x = -Math.PI / 2; far.position.y = -30; this.group.add(far);
    this.buildClouds(); this.buildWings(); this.update(0);
  }

  buildClouds() {
    const looks = [11, 29, 53, 97].map(cloudTexture), r = dice(4242);
    // dwie warstwy: dalsza płynie wolniej, bliższa szybciej, stąd wrażenie wysokości
    const layers = [{ n: 13, y: -17, size: [9, 14], speed: 0.75, span: 62, wide: 27, tint: '#d3e6f3', a: 0.8 }, { n: 9, y: -6.5, size: [7, 11], speed: 1.7, span: 46, wide: 17, tint: '#ffffff', a: 0.95 }];
    this.clouds = layers.flatMap((l, k) => Array.from({ length: l.n }, (_, i) => {
      const s = l.size[0] + r() * (l.size[1] - l.size[0]);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.75), new THREE.MeshBasicMaterial({ map: looks[(i + k) % 4], color: l.tint, transparent: true, opacity: l.a, depthWrite: false }));
      m.rotation.set(-Math.PI / 2, 0, (r() - 0.5) * 0.7); m.renderOrder = -10 + k; this.group.add(m);
      // na przemian lewa i prawa strona: środek i tak zasłania kadłub
      const x = (i % 2 ? 1 : -1) * (l.wide * (0.18 + r() * 0.5));
      return { m, x, y: l.y - r(), z: (i / l.n) * l.span + r() * 3, l };
    }));
  }

  buildWings() {
    const tex = sailTexture(), cloth = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide }), wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.9 });
    const add = (parent, geo, mat) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
    // płat z płótna: przednia krawędź prosta, tylna w łuki między żebrami
    const sail = (parent, lead, trail) => {
      const s = new THREE.Shape(); s.moveTo(lead[0][0], -lead[0][1]); lead.slice(1).forEach(([x, z]) => s.lineTo(x, -z));
      const back = [...trail].reverse(); s.lineTo(back[0][0], -back[0][1]);
      for (let i = 1; i < back.length; i++) { const [ax, az] = back[i - 1], [bx, bz] = back[i]; s.quadraticCurveTo((ax + bx) / 2, -((az + bz) / 2 - 0.75), bx, -bz); }
      const geo = new THREE.ShapeGeometry(s, 10), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 9 + 0.1, p.getY(i) / 11 + 0.5);
      const m = add(parent, geo, cloth); m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
    };
    const rod = (parent, [ax, az], [bx, bz], R, mat = wood) => { const L = Math.hypot(bx - ax, bz - az), m = add(parent, new THREE.CylinderGeometry(R * 0.75, R, L, 10), mat); m.position.set((ax + bx) / 2, 0.05, (az + bz) / 2); m.rotation.set(Math.PI / 2, 0, -Math.atan2(bx - ax, bz - az)); };
    this.wings = [-1, 1].map((side) => {
      const root = new THREE.Group(); root.position.set(side * 4.7, -0.62, -0.6); root.scale.x = side; this.group.add(root);
      const inner = new THREE.Group(); root.add(inner);
      const A = [0, -3.4], B = [4.2, -4.6], tr = [[0, 4.6], [1.5, 4.3], [2.9, 3.7], [4.2, 2.9]];
      sail(inner, [A, B], tr); tr.slice(1).forEach((t) => rod(inner, [0.1, -2.6], t, 0.075)); rod(inner, A, B, 0.15); rod(inner, A, tr[0], 0.11, dark);
      const tip = new THREE.Group(); tip.position.set(4.2, 0, 0); inner.add(tip);
      const out = [[0, 2.9], [1.5, 2.6], [3, 1.9], [4.6, 0.5]];
      sail(tip, [[0, -4.6], [2.6, -3.5], [4.6, 0.5]], out.slice(0, 3)); out.slice(1, 3).forEach((t) => rod(tip, [0, -4.4], t, 0.06)); rod(tip, [0, -4.6], [2.6, -3.5], 0.12); rod(tip, [2.6, -3.5], [4.6, 0.5], 0.09);
      const joint = add(inner, new THREE.SphereGeometry(0.24, 16, 12), new THREE.MeshStandardMaterial({ color: '#d9a53c', roughness: 0.4, metalness: 0.2 })); joint.position.set(4.2, 0.05, -4.6);
      // stateczniki przy rufie
      const fin = new THREE.Group(); fin.position.set(side * 3.5, -0.66, 6.3); fin.scale.x = side; this.group.add(fin);
      sail(fin, [[-0.9, 0], [1.2, -0.3], [2.5, 1.9]], [[-0.9, 1.2], [0.3, 2], [1.5, 2.3], [2.5, 1.9]].slice(0, 3)); rod(fin, [-0.9, 0], [1.2, -0.3], 0.1); rod(fin, [1.2, -0.3], [2.5, 1.9], 0.08); rod(fin, [0, 0], [0.3, 2], 0.05); rod(fin, [0.6, -0.1], [1.5, 2.3], 0.05);
      return { inner, tip, fin };
    });
  }

  // dt w sekundach; dziób patrzy w górę planszy, więc chmury płyną w dół
  update(dt) {
    const t = this.time += dt;
    this.clouds.forEach((c) => { const { span, speed } = c.l; c.m.position.set(c.x, c.y, ((c.z + t * speed) % span) - span * 0.55); });
    const beat = Math.sin(t * 1.15), late = Math.sin(t * 1.15 - 0.7);
    this.wings.forEach((w) => { w.inner.rotation.z = -0.045 + beat * 0.045; w.tip.rotation.z = 0.05 + late * 0.13; w.fin.rotation.z = late * 0.06; });
  }
}
