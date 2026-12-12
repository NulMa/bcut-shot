// 여자친구 꾸미기: polyfork 캐릭터들에서 떼어 낸 옷 조각(wardrobe/)을 같은 뼈대에 다시 묶어 입힌다.
// polyfork 인물은 모두 같은 Mixamo 이름 뼈대를 쓰므로, 옷 조각의 뼈를 이름으로 여자친구 뼈에 연결하면
// 그대로 따라 움직인다 (체형이 같은 인물만 골라 두었다 — tools/wardrobe-thumbs.html, docs/에셋_라이선스.md).
// 색은 꼭짓점 색이라 "같은 색으로 칠해진 영역" 단위로 부위별 색을 바꿀 수 있다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const TABS = [
  { id: 'hat', name: '머리장식', icon: '🎀' },
  { id: 'hair', name: '헤어', icon: '💇' },
  { id: 'face', name: '얼굴장식', icon: '🕶️' },
  { id: 'top', name: '상의', icon: '👕' },
  { id: 'coat', name: '아우터', icon: '🧥' },
  { id: 'bottom', name: '하의', icon: '👖' },
  { id: 'feet', name: '신발', icon: '👟' },
  { id: 'acc1', name: '액세서리1', icon: '🧣' },
  { id: 'acc2', name: '액세서리2', icon: '👜' },
];

// ---------- 직접 만든 소품 (뼈에 붙이는 단순 도형) ----------
const mat = c => new THREE.MeshLambertMaterial({ color: c });
function antlers(withMuffs) {
  const g = new THREE.Group(), brown = mat(0x7a4a22), red = mat(0xd9304a), white = mat(0xffffff);
  for (const s of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 6), brown); a.position.set(s * 0.06, 0.3, 0); a.rotation.z = -s * 0.35; g.add(a);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.08, 6), brown); b.position.set(s * 0.1, 0.34, 0); b.rotation.z = -s * 1.1; g.add(b);
    if (withMuffs) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), white); m.position.set(s * 0.12, 0.13, 0); m.scale.set(0.6, 1, 1); g.add(m); }
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.01, 6, 20, Math.PI), red); band.position.set(0, 0.13, 0); g.add(band);
  return g;
}
function santaHat() {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 10), mat(0xd9304a)); cone.position.set(0, 0.33, -0.02); cone.rotation.x = -0.35; g.add(cone);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 16), mat(0xffffff)); rim.position.set(0, 0.2, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mat(0xfffffe)); pom.position.set(0, 0.44, -0.1); g.add(pom);
  return g;
}
function bow() {
  const g = new THREE.Group(), m = mat(0xff5fa2);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 4), m); w.position.set(0.06 + s * 0.045, 0.24, 0.02); w.rotation.z = s * Math.PI / 2; g.add(w); }
  const k = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), m); k.position.set(0.06, 0.24, 0.02); g.add(k);
  return g;
}
function glasses(kind) {
  const g = new THREE.Group(), frame = mat(kind === 'heart' ? 0xff3d7f : 0x111111), lens = new THREE.MeshLambertMaterial({ color: kind === 'heart' ? 0xff9ec4 : 0x222233 });
  for (const s of [-1, 1]) {
    let l;
    if (kind === 'heart') {
      const sh = new THREE.Shape(); sh.moveTo(0, -0.03); sh.bezierCurveTo(0.05, 0.0, 0.03, 0.04, 0, 0.02); sh.bezierCurveTo(-0.03, 0.04, -0.05, 0.0, 0, -0.03);
      l = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }), lens);
    } else l = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.01), lens);
    l.position.set(s * 0.045, 0.085, 0.1); g.add(l);
  }
  const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.008), frame); br.position.set(0, 0.09, 0.1); g.add(br);
  return g;
}
function blush() {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xff7fa0, transparent: true, opacity: 0.75 });
  for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), m); d.position.set(s * 0.06, 0.05, 0.106); g.add(d); }
  return g;
}
function scarf() {
  const g = new THREE.Group(), m = mat(0xd9304a);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.03, 6, 14), m); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.02, 0.01); g.add(ring);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.02), m); tail.position.set(0.04, -0.08, 0.07); tail.rotation.z = 0.15; g.add(tail);
  return g;
}
// 탭별로 추가되는 직접 만든 소품. bone = 붙일 뼈 이름
export const EXTRAS = {
  hat: [
    { id: 'x:antlers-muffs', name: '루돌프 머리띠+귀마개', icon: '🦌', bone: 'Head', make: () => antlers(true) },
    { id: 'x:antlers', name: '루돌프 머리띠', icon: '🦌', bone: 'Head', make: () => antlers(false) },
    { id: 'x:santa', name: '산타 모자', icon: '🎅', bone: 'Head', make: santaHat },
    { id: 'x:bow', name: '리본 핀', icon: '🎀', bone: 'Head', make: bow },
  ],
  face: [
    { id: 'x:sunglasses', name: '선글라스', icon: '🕶️', bone: 'Head', make: () => glasses('sun') },
    { id: 'x:heart', name: '하트 안경', icon: '😍', bone: 'Head', make: () => glasses('heart') },
    { id: 'x:blush', name: '볼터치', icon: '☺️', bone: 'Head', make: blush },
  ],
  acc1: [{ id: 'x:scarf', name: '빨간 목도리', icon: '🧣', bone: 'Neck', make: scarf }],
};

// ---------- 옷장 목록 ----------
const BASE = new URL('./wardrobe/', import.meta.url);
let catalogP = null;
export const catalog = () => (catalogP ??= fetch(new URL('index.json', BASE)).then(r => r.json()));
const loader = new GLTFLoader();
const parts = new Map();
const loadPart = (tab, f) => { const k = `${tab}/${f}`; if (!parts.has(k)) parts.set(k, loader.loadAsync(new URL(`${k}.glb`, BASE).href)); return parts.get(k); };
export const thumbUrl = tab => new URL(`thumbs-${tab}.jpg`, BASE).href;

/** 기본 옷차림: 원래 여자친구(웨이트리스) 옷 + 루돌프 머리띠 */
export async function defaultOutfit() {
  const idx = await catalog(), pick = tab => idx.tabs[tab].find(i => i.f.startsWith('diner-waitress'))?.f || null;
  return { hat: { id: 'x:antlers-muffs' }, hair: { id: pick('hair') }, face: { id: null }, top: { id: pick('top') }, coat: { id: pick('coat') },
    bottom: { id: null }, feet: { id: pick('feet') }, acc1: { id: null }, acc2: { id: null } };
}
export async function randomOutfit() {
  const idx = await catalog(), o = {};
  for (const t of TABS) {
    const list = [...idx.tabs[t.id].map(i => i.f), ...(EXTRAS[t.id] || []).map(e => e.id)];
    const skip = { hat: 0.35, face: 0.6, coat: 0.3, acc1: 0.5, acc2: 0.6 }[t.id] ?? 0;
    o[t.id] = { id: Math.random() < skip ? null : list[Math.floor(Math.random() * list.length)] };
  }
  return o;
}

const keyOf = c => '#' + c.getHexString();

/** 한 인물(Girl)에게 옷을 입히는 관리자 */
export class Wardrobe {
  constructor(model, bones) {
    this.model = model; this.bones = bones; this.worn = {};
    this.hs = 1 / (bones.Head?.getWorldScale(new THREE.Vector3()).y || 1);
    // 원래 모델에 붙어 있던 옷(attach-*)은 숨기고 몸만 남긴다
    model.traverse(o => { if (o.isMesh && /^attach-/.test(o.name)) o.visible = false; });
  }
  async wear(tab, id, colors = {}) {
    const token = (this.worn[tab]?.token || 0) + 1;
    this.remove(tab); this.worn[tab] = { id, token, colors: { ...colors } };
    if (!id) return;
    let obj, meshes = [];
    if (id.startsWith('x:')) {
      const ex = (EXTRAS[tab] || []).find(e => e.id === id); if (!ex) return;
      obj = ex.make(); obj.scale.setScalar(this.hs);
      (this.bones[ex.bone] || this.bones.Head).add(obj);
      obj.traverse(o => { if (o.isMesh) { o.castShadow = true; meshes.push(o); } });
    } else {
      const g = await loadPart(tab, id);
      if (this.worn[tab]?.token !== token) return;   // 그사이 다른 옷을 골랐다
      const root = SkeletonUtils.clone(g.scene);
      root.updateMatrixWorld(true);
      root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
      for (const m of meshes) {
        const sk = m.skeleton;
        m.geometry = m.geometry.clone();   // 색을 따로 바꾸려고 형상은 복제
        m.bind(new THREE.Skeleton(sk.bones.map(b => this.bones[b.name] || b), sk.boneInverses), m.bindMatrix);
        m.frustumCulled = false; m.castShadow = true;
        m.userData.orig = m.geometry.getAttribute('color')?.array.slice();
      }
      obj = new THREE.Group(); for (const m of meshes) obj.add(m);
      this.model.add(obj);
    }
    Object.assign(this.worn[tab], { obj, meshes, palette: paletteOf(meshes) });
    for (const [k, hex] of Object.entries(colors)) this.recolor(tab, k, hex);
  }
  remove(tab) { const w = this.worn[tab]; if (w?.obj) { w.obj.removeFromParent(); w.obj = null; } }
  /** 부위별 색: 비슷한 색끼리 묶은 대표색 (최대 6개, 많이 쓰인 순) */
  palette(tab) { return (this.worn[tab]?.palette || []).map(c => keyOf(c)); }
  recolor(tab, key, hex) {
    const w = this.worn[tab]; if (!w?.meshes || !w.palette) return;
    const k = +key, C = w.palette[k]; if (!C) return;
    w.colors[key] = hex;
    const to = new THREE.Color(hex), lumC = lum(C.r, C.g, C.b) || 1e-3;
    for (const m of w.meshes) {
      const a = m.geometry.getAttribute('color');
      if (!a) { if (m.userData.cl === k) { m.material = m.material.clone(); m.material.color.copy(to); } continue; }
      const o = m.userData.orig, cl = m.userData.cl, n = a.itemSize, max = a.normalized ? 255 : 1;
      for (let i = 0; i < a.count; i++) {
        if (cl[i] !== k) continue;
        // 원래 명암(같은 색 안의 밝기 차이)은 살리고 색만 바꾼다
        const l = Math.min(1.6, lum(o[i * n] / max, o[i * n + 1] / max, o[i * n + 2] / max) / lumC);
        a.setXYZ(i, Math.min(1, to.r * l), Math.min(1, to.g * l), Math.min(1, to.b * l));
      }
      a.needsUpdate = true;
    }
  }
  resetColors(tab) { const w = this.worn[tab]; if (w) this.wear(tab, w.id, {}); }
  snapshot() { const s = {}; for (const t of TABS) s[t.id] = { id: this.worn[t.id]?.id || null, colors: { ...(this.worn[t.id]?.colors || {}) } }; return s; }
  async apply(outfit) { await Promise.all(TABS.map(t => this.wear(t.id, outfit[t.id]?.id || null, outfit[t.id]?.colors || {}))); }
}

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// 꼭짓점 색을 비슷한 색끼리 묶는다: 거친 칸으로 세고 → 많은 칸부터 대표색으로 뽑고 → 각 꼭짓점을 가장 가까운 대표색에 배정
function paletteOf(meshes) {
  const B = 10, bins = new Map(), c = new THREE.Color(), dist = (x, y) => (x.r - y.r) ** 2 + (x.g - y.g) ** 2 + (x.b - y.b) ** 2;
  const each = (m, fn) => { const a = m.geometry.getAttribute('color'); for (let i = 0; i < a.count; i++) fn(c.setRGB(a.getX(i), a.getY(i), a.getZ(i)), i); };
  for (const m of meshes) {
    if (!m.geometry.getAttribute('color')) { const k = 'm' + keyOf(m.userData.base ??= m.material.color.clone()); const e = bins.get(k) || { n: 0, c: m.userData.base.clone() }; e.n += 400; bins.set(k, e); continue; }
    each(m, col => { const k = [col.r, col.g, col.b].map(v => Math.round(Math.sqrt(v) * B)).join(); const e = bins.get(k) || { n: 0, c: new THREE.Color(0, 0, 0), s: 0 }; e.n++; e.c.r += col.r; e.c.g += col.g; e.c.b += col.b; bins.set(k, e); });
  }
  const sorted = [...bins.values()].map(e => (e.s === 0 ? e.c.multiplyScalar(1 / e.n) : e.c, e)).sort((x, y) => y.n - x.n);
  const centers = [];
  for (const e of sorted) { if (centers.length >= 6) break; if (centers.every(q => dist(q, e.c) > 0.004)) centers.push(e.c.clone()); }
  const near = col => { let bi = 0, bd = Infinity; centers.forEach((q, i) => { const d = dist(q, col); if (d < bd) { bd = d; bi = i; } }); return bi; };
  for (const m of meshes) {
    if (!m.geometry.getAttribute('color')) { m.userData.cl = near(m.userData.base); continue; }
    const cl = m.userData.cl = new Uint8Array(m.geometry.getAttribute('color').count);
    each(m, (col, i) => { cl[i] = near(col); });
  }
  return centers;
}
