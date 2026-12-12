// 여자친구 꾸미기: polyfork 캐릭터들에서 떼어 낸 옷 조각(wardrobe/)을 여자친구 뼈대에 다시 입힌다.
// 조각은 원래 주인의 기본 자세 기준이라, 뼈 이름으로 맞춰 여자친구 기본 자세 기준으로 다시 굽는다 (bake).
// 겹쳐 입으면 아래층(몸·셔츠·머리카락)의 덮인 면을 숨겨 뚫고 나오지 않게 한다 (mask).
// 어울리지 않는 조각은 tools/fit-review.html 로 검수해 목록에서 뺐다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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
    bottom: { id: null }, feet: { id: pick('feet') }, acc1: { id: null }, acc2: { id: null }, body: { colors: {}, shape: {} } };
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
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

// 피부색 예시 (몸 탭)
export const SKINS = ['#f6d7c3', '#eac0a0', '#d9a37f', '#b97c57', '#8d5a3b', '#5e3a26', '#ffe0ea', '#c8e6ff'];
// 체형·이목구비 조절 (몸 탭). v 는 배율 또는 오프셋(m)
export const SHAPES = [
  { id: 'height', name: '키', min: 0.9, max: 1.08, def: 1 },
  { id: 'build', name: '체격', min: 0.88, max: 1.15, def: 1 },
  { id: 'head', name: '머리 크기', min: 0.88, max: 1.18, def: 1 },
  { id: 'legs', name: '다리 길이', min: 0.92, max: 1.1, def: 1 },
  { id: 'eye', name: '눈 크기', min: 0.7, max: 1.5, def: 1 },
  { id: 'eyeGap', name: '눈 사이', min: -0.008, max: 0.01, def: 0 },
  { id: 'brow', name: '눈썹 높이', min: -0.008, max: 0.012, def: 0 },
  { id: 'mouth', name: '입 크기', min: 0.7, max: 1.4, def: 1 },
];
// 꾸미기 화면에서 탭을 고르면 그 부위로 다가간다: [기준 뼈, 위로 띄울 높이(m), 보이는 세로 폭(m)]
export const FOCUS = { body: ['Hips', -0.12, 2.0], hat: ['Head', 0.16, 0.62], hair: ['Head', 0.06, 0.78], face: ['Head', 0.08, 0.46],
  top: ['Spine1', 0.02, 0.95], coat: ['Spine', -0.05, 1.3], bottom: ['Hips', -0.32, 1.15], feet: ['LeftFoot', 0.02, 0.62], acc1: ['Spine', 0, 1.5], acc2: ['Hips', 0, 1.9] };
// 겹쳐 입을 때 아래층을 가리는 순서: 아래층 탭 ← 위층 탭들. 덮인 면은 숨겨서 뚫고 나오지 않게 한다
const COVER = { body: ['top', 'coat', 'bottom', 'feet', 'hair', 'hat'], top: ['coat'], bottom: ['coat'], hair: ['hat'] };

/** 한 인물(Girl)에게 옷을 입히는 관리자 */
export class Wardrobe {
  constructor(model, bones) {
    this.model = model; this.bones = bones; this.worn = {};
    this.hs = 1 / (bones.Head?.getWorldScale(new THREE.Vector3()).y || 1);
    model.updateMatrixWorld(true);
    // 원래 모델에 붙어 있던 옷(attach-*)은 숨기고 몸만 남긴다
    model.traverse(o => { if (o.isMesh && /^attach-/.test(o.name)) o.visible = false; if (o.isSkinnedMesh && o.name === 'body') this.body = o; });
    const b = this.body;
    b.geometry = b.geometry.index ? b.geometry.toNonIndexed() : b.geometry.clone();
    this.ibm = {}; b.skeleton.bones.forEach((bn, i) => { this.ibm[bn.name] = b.skeleton.boneInverses[i]; });
    this.boneIdx = Object.fromEntries(b.skeleton.bones.map((bn, i) => [bn.name, i]));
    prepColors(b);
    this.worn.body = { id: 'body', meshes: [b], palette: paletteOf([b]), colors: {} };
    this.base = {}; for (const [n, bn] of Object.entries(bones)) this.base[n] = { p: bn.position.clone(), s: bn.scale.clone() };
    this.shape = Object.fromEntries(SHAPES.map(s => [s.id, s.def]));
  }
  // 다른 사람 몸에 맞춰진 조각을 여자친구의 기본 자세 기준으로 다시 굽는다 (뼈 이름으로 연결)
  bake(m) {
    const sk = m.skeleton, src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const P = src.getAttribute('position'), N = src.getAttribute('normal'), J = src.getAttribute('skinIndex'), W = src.getAttribute('skinWeight');
    const bindInv = new THREE.Matrix4().copy(this.body.bindMatrix).invert(), M = sk.bones.map((bn, i) => {
      const g = this.ibm[bn.name]; return g ? new THREE.Matrix4().copy(g).invert().multiply(sk.boneInverses[i]).multiply(m.bindMatrix).premultiply(bindInv) : m.bindMatrix.clone().premultiply(bindInv);
    });
    const remap = sk.bones.map(bn => this.boneIdx[bn.name] ?? 0);
    const n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ji = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
    const v = new THREE.Vector3(), t = new THREE.Vector3(), acc = new THREE.Vector3(), nv = new THREE.Vector3(), na = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i); if (N) nv.fromBufferAttribute(N, i);
      acc.set(0, 0, 0); na.set(0, 0, 0); let ws = 0;
      for (let k = 0; k < 4; k++) {
        const w = W.getComponent(i, k), j = J.getComponent(i, k); ji[i * 4 + k] = remap[j]; wt[i * 4 + k] = w;
        if (w <= 0) continue; ws += w;
        acc.addScaledVector(t.copy(v).applyMatrix4(M[j]), w);
        if (N) na.addScaledVector(t.copy(nv).applyMatrix3(nm.setFromMatrix4(M[j])), w);
      }
      acc.divideScalar(ws || 1); pos.set([acc.x, acc.y, acc.z], i * 3);
      if (N) { na.normalize(); nor.set([na.x, na.y, na.z], i * 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (N) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); else g.computeVertexNormals();
    const C = src.getAttribute('color'); if (C) { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([C.getX(i), C.getY(i), C.getZ(i)], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
    // 맞추면서 얼마나 늘어났나: 삼각형 변 길이 비율의 95% 지점 (검수용)
    // 원래 주인 기본 자세에서의 위치 (조각 파일은 양자화 배율이 뼈 역행렬에 들어 있어 뼈를 거쳐야 실제 크기가 된다)
    const Dm = sk.bones.map((bn, i) => new THREE.Matrix4().multiplyMatrices(bn.matrixWorld, sk.boneInverses[i]).multiply(m.bindMatrix));
    const rest = i => { const o = new THREE.Vector3(), p = new THREE.Vector3().fromBufferAttribute(P, i), u = new THREE.Vector3(); let ws = 0; for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k); if (w > 0) { o.addScaledVector(u.copy(p).applyMatrix4(Dm[J.getComponent(i, k)]), w); ws += w; } } return o.divideScalar(ws || 1); };
    const r = [], a = new THREE.Vector3(), b = new THREE.Vector3(), a2 = new THREE.Vector3(), b2 = new THREE.Vector3();
    for (let i = 0; i + 2 < n; i += 3) for (let k = 0; k < 3; k++) {
      const i0 = i + k, i1 = i + (k + 1) % 3;
      a.copy(rest(i0)); b.copy(rest(i1));
      const l0 = a.distanceTo(b); if (l0 < 0.004) continue;
      a2.fromArray(pos, i0 * 3); b2.fromArray(pos, i1 * 3); r.push(Math.abs(a2.distanceTo(b2) / l0 - 1));
    }
    r.sort((x, y) => x - y);
    const out = new THREE.SkinnedMesh(g, m.material);
    out.userData.distort = r.length ? r[Math.floor(r.length * 0.95)] : 0;
    out.bind(this.body.skeleton, this.body.bindMatrix);
    out.frustumCulled = false; out.castShadow = true;
    return out;
  }
  async wear(tab, id, colors = {}, { mask = true } = {}) {
    const token = (this.worn[tab]?.token || 0) + 1;
    this.remove(tab); this.worn[tab] = { id, token, colors: {} };
    if (!id) { if (mask) this.mask(); return; }
    let obj, meshes = [];
    if (id.startsWith('x:')) {
      const ex = (EXTRAS[tab] || []).find(e => e.id === id); if (!ex) return;
      obj = ex.make(); obj.scale.setScalar(this.hs);
      (this.bones[ex.bone] || this.bones.Head).add(obj);
      obj.traverse(o => { if (o.isMesh) { o.castShadow = true; meshes.push(o); } });
    } else {
      const g = await loadPart(tab, id);
      if (this.worn[tab]?.token !== token) return;   // 그사이 다른 옷을 골랐다
      const src = []; g.scene.traverse(o => { if (o.isSkinnedMesh) src.push(o); });
      g.scene.updateMatrixWorld(true);
      meshes = src.map(m => this.bake(m));
      obj = new THREE.Group(); for (const m of meshes) { prepColors(m); obj.add(m); }
      this.model.add(obj);
    }
    Object.assign(this.worn[tab], { obj, meshes, palette: paletteOf(meshes) });
    for (const [k, hex] of Object.entries(colors)) this.recolor(tab, k, hex);
    if (mask) this.mask();
  }
  remove(tab) { const w = this.worn[tab]; if (w?.obj) { w.obj.removeFromParent(); w.obj = null; } }
  /** 위에 입은 옷에 덮인 아래층 면을 숨긴다 (기본 자세에서 한 번 계산) */
  mask() {
    // 직접 만든 소품은 뼈에 붙은 일반 도형이라, 지금 자세 → 붙은 뼈 기준 → 기본 자세 좌표로 옮겨 둔다
    this.model.updateMatrixWorld(true);
    const bindInv = new THREE.Matrix4().copy(this.body.bindMatrix).invert(), inv = new THREE.Matrix4();
    for (const w of Object.values(this.worn)) if (w?.id?.startsWith?.('x:')) for (const m of w.meshes || []) {
      let bone = m.parent; while (bone && !bone.isBone) bone = bone.parent;
      const ibm = bone && this.ibm[bone.name]; if (!ibm) continue;
      m.userData.restM = new THREE.Matrix4().copy(ibm).invert().premultiply(bindInv).multiply(inv.copy(bone.matrixWorld).invert()).multiply(m.matrixWorld);
    }
    for (const [low, ups] of Object.entries(COVER)) {
      const lw = this.worn[low]; if (!lw?.meshes) continue;
      const upMeshes = ups.flatMap(u => (this.worn[u]?.id && this.worn[u].meshes) || []);
      const grid = upMeshes.length ? new TriGrid(upMeshes) : null;
      for (const m of lw.meshes) {
        if (!m.isSkinnedMesh) continue;
        const P = m.geometry.getAttribute('position'), N = m.geometry.getAttribute('normal'), keep = [];
        const v = new THREE.Vector3(), n = new THREE.Vector3();
        for (let t = 0; t < P.count; t += 3) {
          let hid = !!grid;
          for (let k = 0; k < 3 && hid; k++) { v.fromBufferAttribute(P, t + k); n.fromBufferAttribute(N, t + k); hid = grid.covered(v, n); }
          if (!hid) keep.push(t, t + 1, t + 2);
        }
        m.geometry.setIndex(keep.length === P.count ? null : keep);
      }
    }
  }
  /** 부위별 색: 비슷한 색끼리 묶은 대표색 (최대 6개, 많이 쓰인 순) */
  palette(tab) { return (this.worn[tab]?.palette || []).map(c => keyOf(c)); }
  recolor(tab, key, hex) {
    const w = this.worn[tab]; if (!w?.meshes || !w.palette) return;
    const k = +key, C = w.palette[k]; if (!C) return;
    w.colors[key] = hex;
    const to = new THREE.Color(hex), lc = lum(C) || 1e-3, c = new THREE.Color();
    for (const m of w.meshes) {
      const a = m.geometry.getAttribute('color');
      if (!a) { if (m.userData.cl === k) { m.material = m.material.clone(); m.material.color.copy(to); } continue; }
      const { tri, triCl } = m.userData;
      for (let t = 0; t < triCl.length; t++) {
        if (triCl[t] !== k) continue;
        // 삼각형 하나는 한 색으로 (꼭짓점마다 다르게 칠하면 삼각형 모양 얼룩이 생긴다). 원래 밝기 차이만 약하게 남긴다
        const f = THREE.MathUtils.clamp(1 + (lum(tri[t]) / lc - 1) * 0.6, 0.7, 1.25);
        c.copy(to).multiplyScalar(f); c.r = Math.min(1, c.r); c.g = Math.min(1, c.g); c.b = Math.min(1, c.b);
        for (let q = 0; q < 3; q++) a.setXYZ(t * 3 + q, c.r, c.g, c.b);
      }
      a.needsUpdate = true;
    }
  }
  async resetColors(tab) {
    const w = this.worn[tab]; if (!w) return;
    if (tab === 'body') { restoreColors(this.body); w.colors = {}; return; }
    await this.wear(tab, w.id, {});
  }
  /** 체형·이목구비: 뼈의 크기·위치로 조절 (옷도 같은 뼈를 따라가므로 함께 맞춰진다) */
  setShape(id, v) {
    this.shape[id] = v; const s = this.shape, B = this.bones, base = n => this.base[n];
    if (!B.Hips) return;
    B.Hips.scale.set(s.height * s.build, s.height, s.height * s.build);
    B.Head?.scale.setScalar(s.head);
    for (const n of ['LeftUpLeg', 'RightUpLeg']) B[n]?.scale.set(1, s.legs, 1);
    for (const [n, sg] of [['Face_EyeL', 1], ['Face_EyeR', -1], ['Face_LidL', 1], ['Face_LidR', -1], ['Face_BrowL', 1], ['Face_BrowR', -1]]) {
      if (!B[n]) continue; B[n].position.copy(base(n).p); B[n].position.x += sg * s.eyeGap;
      if (/Brow/.test(n)) B[n].position.y += s.brow;
      if (/Eye|Lid/.test(n)) B[n].scale.setScalar(s.eye);
    }
    for (const [n, sg] of [['Face_MouthL', 1], ['Face_MouthR', -1]]) if (B[n]) { B[n].position.copy(base(n).p); B[n].position.x *= s.mouth; }
  }
  snapshot() {
    const s = {}; for (const t of TABS) s[t.id] = { id: this.worn[t.id]?.id || null, colors: { ...(this.worn[t.id]?.colors || {}) } };
    s.body = { colors: { ...this.worn.body.colors }, shape: { ...this.shape } };
    return s;
  }
  async apply(outfit) {
    await Promise.all(TABS.map(t => this.wear(t.id, outfit[t.id]?.id || null, outfit[t.id]?.colors || {}, { mask: false })));
    if (outfit.body) {   // 몸 설정이 없는 옷차림(랜덤)은 지금 몸을 그대로 둔다
      restoreColors(this.body); this.worn.body.colors = {};
      for (const [k, hex] of Object.entries(outfit.body.colors || {})) this.recolor('body', k, hex);
      for (const sh of SHAPES) this.setShape(sh.id, outfit.body.shape?.[sh.id] ?? sh.def);
    }
    this.mask();
  }
}

// 삼각형 단위 원래 색 (재색칠과 원래 색 복원에 쓴다)
function prepColors(m) {
  const a = m.geometry.getAttribute('color'); if (!a) return;
  if (!(a.array instanceof Float32Array)) { const c = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) c.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const A = m.geometry.getAttribute('color'); m.userData.orig = A.array.slice();
  const tri = []; for (let t = 0; t < A.count; t += 3) { const c = new THREE.Color(0, 0, 0); for (let q = 0; q < 3; q++) { c.r += A.getX(t + q) / 3; c.g += A.getY(t + q) / 3; c.b += A.getZ(t + q) / 3; } tri.push(c); }
  m.userData.tri = tri;
}
function restoreColors(m) { const a = m.geometry.getAttribute('color'); if (a && m.userData.orig) { a.array.set(m.userData.orig); a.needsUpdate = true; } }

// 삼각형 평균색을 비슷한 색끼리 묶는다: 거친 칸으로 세고 → 많은 칸부터 대표색 → 각 삼각형을 가장 가까운 대표색에 배정
function paletteOf(meshes) {
  const B = 10, bins = new Map(), dist = (x, y) => (x.r - y.r) ** 2 + (x.g - y.g) ** 2 + (x.b - y.b) ** 2;
  for (const m of meshes) {
    if (!m.userData.tri) { const base = m.userData.base ??= m.material.color.clone(); const k = 'm' + keyOf(base); const e = bins.get(k) || { n: 0, c: base.clone() }; e.n += 400; bins.set(k, e); continue; }
    for (const col of m.userData.tri) { const k = [col.r, col.g, col.b].map(v => Math.round(Math.sqrt(v) * B)).join(); const e = bins.get(k) || { n: 0, c: new THREE.Color(0, 0, 0), avg: true }; e.n++; e.c.r += col.r; e.c.g += col.g; e.c.b += col.b; bins.set(k, e); }
  }
  const sorted = [...bins.values()].map(e => { if (e.avg) e.c.multiplyScalar(1 / e.n); return e; }).sort((x, y) => y.n - x.n);
  const centers = [];
  for (const e of sorted) { if (centers.length >= 6) break; if (centers.every(q => dist(q, e.c) > 0.004)) centers.push(e.c.clone()); }
  const near = col => { let bi = 0, bd = Infinity; centers.forEach((q, i) => { const d = dist(q, col); if (d < bd) { bd = d; bi = i; } }); return bi; };
  for (const m of meshes) {
    if (!m.userData.tri) { m.userData.cl = near(m.userData.base); continue; }
    m.userData.triCl = Uint8Array.from(m.userData.tri, near);
  }
  return centers;
}

// 덮임 판정용 삼각형 격자 (기본 자세 좌표). 아래층 점에서 바깥쪽 7cm·안쪽 5cm 선분이 위층 면을 지나면 덮인 것
export class TriGrid {
  constructor(meshes, cell = 0.04) {
    this.cell = cell; this.map = new Map(); this.tris = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const m of meshes) {
      const P = m.geometry.getAttribute('position'), I = m.geometry.index, R = m.userData.restM, n = I ? I.count : P.count;
      const at = (v, i) => { v.fromBufferAttribute(P, I ? I.getX(i) : i); if (R) v.applyMatrix4(R); };
      for (let t = 0; t + 2 < n; t += 3) {
        at(a, t); at(b, t + 1); at(c, t + 2);
        const id = this.tris.length; this.tris.push([a.clone(), b.clone(), c.clone()]);
        const lo = [0, 1, 2].map(i => Math.floor(Math.min(a.getComponent(i), b.getComponent(i), c.getComponent(i)) / cell));
        const hi = [0, 1, 2].map(i => Math.floor(Math.max(a.getComponent(i), b.getComponent(i), c.getComponent(i)) / cell));
        for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
          const k = `${x},${y},${z}`; let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(id);
        }
      }
    }
    this.ray = new THREE.Ray(); this.hit = new THREE.Vector3();
  }
  covered(p, n, out = 0.07, inn = 0.05) {
    const seen = new Set(), o = p.clone().addScaledVector(n, -inn), len = out + inn, q = new THREE.Vector3();
    this.ray.set(o, n);
    for (let s = 0; s <= len + 1e-6; s += this.cell / 2) {
      q.copy(o).addScaledVector(n, s);
      const l = this.map.get(`${Math.floor(q.x / this.cell)},${Math.floor(q.y / this.cell)},${Math.floor(q.z / this.cell)}`); if (!l) continue;
      for (const id of l) {
        if (seen.has(id)) continue; seen.add(id);
        const [A, B, C] = this.tris[id];
        if (this.ray.intersectTriangle(A, B, C, false, this.hit) && this.hit.distanceTo(o) <= len) return true;
      }
    }
    return false;
  }
}
