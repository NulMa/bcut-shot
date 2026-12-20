// 3. 삐끗하면 B컷 (여자친구 인생샷 찍어주기) — 팀원 시안 반영판 (docs/기획_p3_인생샷.md)
// 플레이 중 조작은 셔터 하나뿐 (팀 결정 C-2·C-4: 줌 삭제)
// 장소 3곳 · 카메라 앵글 고정 + 셔터 타이밍 · 카메라 앱 HUD · polyfork 3D
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { POSES, CROUCH, MISSION_POOL, TIER_SCORE } from './poses.js';
import { PLACES, buildPlace } from './stages.js';
import { sfx, mountSoundPanel } from '../shared/audio.js';
import { TABS, EXTRAS, SKINS, SHAPES, FOCUS, Wardrobe, catalog, thumbUrl, defaultOutfit, randomOutfit } from './outfit.js';
import * as PRO from './pro.js';
import { Look } from './look.js';
import { G2D } from './girl2d_meta.js';
import { LOGO } from './logo_meta.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const params = new URLSearchParams(location.search);
const LAB = params.has('lab');
const FILM = 5, TIME = 45;
const D2R = Math.PI / 180;
const GF_ID = 'diner-waitress-60f6a1';
// 행인: 겨울 옷차림 (롱코트·카멜 코트·털깃 패딩·두꺼운 점퍼·파카+캐리어·야상)
const WALKER_IDS = ['commuter-381e7f', 'passenger-ac425a', 'lift-operator-899cf8', 'mountaineer-13df29', 'traveller-92f20c', 'family-traveller-9af47e'];
const PROP_IDS = ['village-christmas-tree-54277a', 'christmas-market-stall-e0ebe9', 'hot-cocoa-stand-884f36', 'candy-cane-arch-c17ce3', 'garland-lamp-post-af02f0',
  'carousel-39cbc8', 'front-yard-fir-tree-0a278d', 'wrapped-present-pile-b2ddd9', 'library-book-stack-double-ce8d7f', 'alcove-bookcase-83894d', 'department-store-ffbd58',
  'christmas-lights-shop-62612d', 'main-street-storefront-4eb8f7', 'corner-shop-5aec8c', 'cafe-storefront-unit-443728', 'skate-shop-bce146', 'street-oil-lamp-d246ea',
  'reading-table-lit-lamps-efeb3e', 'city-taxi-eefa91', 'low-floor-city-bus-c64301', 'bus-stop-shelter-3355c2', 'avenue-street-light-b7000e'];
const $ = id => document.getElementById(id);
// 화면 크기 = #phone 크기 (PC 에서는 가운데 세로 화면, 휴대폰에서는 전체 화면). 전역 innerWidth/innerHeight 를 가린다
const phone = $('phone');
let innerWidth = phone.clientWidth, innerHeight = phone.clientHeight;
/** 요소 위치를 #phone 기준 좌표로 */
function rectIn(el) {
  const r = el.getBoundingClientRect(), o = phone.getBoundingClientRect();
  return { left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, bottom: r.bottom - o.top, width: r.width, height: r.height };
}

// ---------- 렌더러 / 씬 ----------
// 화면 보정: 장면은 HDR 로 그리고 look.js 가 마지막에 톤 매핑·블룸·필터를 입힌다 (계단 방지는 장면 RT 의 MSAA)
const LOW = matchMedia('(pointer:coarse)').matches;   // 휴대폰: 틈새 그늘 끄고 MSAA 2배
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;   // 로우폴리 원색을 덜 바래게 (ACES 는 색이 빠진다)
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// 건물·소품 그림자는 굽는다: 움직이지 않으니 장소·조명이 바뀔 때만 그림자 지도를 한 번 그리고 매 프레임 다시 쓴다.
// 움직이는 것(행인·여자친구)은 그림자 지도에 넣지 않고 바닥에 눕힌 실루엣(SHADOW)으로 따로 그린다
renderer.shadowMap.autoUpdate = false;
const bakeShadow = () => { renderer.shadowMap.needsUpdate = true; };
const look = new Look(renderer, { ao: !LOW, samples: LOW ? 2 : 4 });
look.dof = 0.15;   // 배경 흐림 약하게: 어디서 찍었는지 보여야 한다 (카메라가 인물에 가까워져 같은 값이면 더 흐려진다)
renderer.domElement.id = 'gl';
phone.prepend(renderer.domElement);
const ui = $('c'), ctx = ui.getContext('2d');

const scene = new THREE.Scene();
{ // 환경광: 실내 환경 맵을 한 번만 구워 은은한 반사·그늘 쪽 빛으로
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  scene.environmentIntensity = 0.45;
}
// 하늘: 단색 대신 위는 어둡고 지평선 쪽이 밝은 그라데이션 (지평선 색 = 안개 색)
const skyCache = {};
function setSky(hex) {
  const c = new THREE.Color(hex);
  if (!skyCache[hex]) {
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
    const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    const top = c.clone().lerp(new THREE.Color(0x070a1c), 0.55), hor = c.clone().lerp(new THREE.Color(0xffffff), 0.12);
    gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.62, '#' + c.getHexString()); gr.addColorStop(0.8, '#' + hor.getHexString()); gr.addColorStop(1, '#' + c.getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; skyCache[hex] = t;
  }
  scene.background = skyCache[hex]; scene.fog.color.copy(c).lerp(new THREE.Color(0xffffff), 0.06);
}
scene.fog = new THREE.Fog(0x0d1430, 40, 140);   // 랜드마크가 20~40 m 뒤 → 멀리서부터 옅게
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 300);
const hemi = new THREE.HemisphereLight(0x9fb4ff, 0x4a3a30, 1.4);
const dir = new THREE.DirectionalLight(0xfff0dd, 1.6);
dir.position.set(4, 8, 6); dir.castShadow = true; dir.shadow.mapSize.setScalar(LOW ? 1024 : 2048); dir.shadow.bias = -0.0004; dir.shadow.normalBias = 0.02; dir.shadow.radius = 3;
Object.assign(dir.shadow.camera, { left: -10, right: 10, top: 8, bottom: -4 });
scene.add(hemi, dir);
const SHADOW = {
  color: 0x161c3c, opacity: 0.5,                     // 여자친구·행인 공통. 구운 건물 그림자(하늘빛이 채워 남색)와 같은 결
  dir: { value: new THREE.Vector2() },               // 높이 1 m 당 바닥에서 밀리는 양 (해 반대쪽)
  stencil: { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp },
  angle: 0,
};
function syncShadowDir() {   // 해 방향 그대로면 그림자가 몸 바로 뒤로 떨어져 가려진다 → 왼쪽으로 조금 틀어 보이게
  const a = Math.atan2(dir.position.x, dir.position.z) + 0.5; SHADOW.angle = a;
  SHADOW.dir.value.set(-Math.sin(a), -Math.cos(a)).multiplyScalar(0.75);
  spr?.shadow.rotation.set(-Math.PI / 2, a, 0);
}
const walkerShadowMat = (() => {
  const m = new THREE.MeshBasicMaterial({ color: SHADOW.color, transparent: true, opacity: SHADOW.opacity, depthWrite: false, fog: true, ...SHADOW.stencil });
  m.onBeforeCompile = sh => {
    sh.uniforms.uShDir = SHADOW.dir;
    sh.vertexShader = 'uniform vec2 uShDir;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      wp.xz += uShDir * max(wp.y, 0.0); wp.y = 0.012;   // 바닥(y=0)에 눕힌다
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
})();
function addWalkerShadow(model) {
  const meshes = []; model.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const sm = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, walkerShadowMat) : new THREE.Mesh(o.geometry, walkerShadowMat);
    if (o.isSkinnedMesh) sm.bind(o.skeleton, o.bindMatrix);
    sm.position.copy(o.position); sm.quaternion.copy(o.quaternion); sm.scale.copy(o.scale);
    sm.frustumCulled = false; sm.castShadow = sm.receiveShadow = false; sm.userData.shadowOf = true;
    o.parent.add(sm);
  }
}
const LIGHT0 = { hemiC: hemi.color.clone(), hemiG: hemi.groundColor.clone(), dirI: dir.intensity, dirP: dir.position.clone() };   // 전문가 모드에서 바꾼 조명을 되돌릴 값

// 고정 프레임 (세로 3:4) — HUD 가 실제로 차지한 영역을 재서, 남는 공간에 가장 크게 맞춘다
const frame = { x: 0, y: 0, w: 0, h: 0 };
const region = { x: 0, y: 0, w: 0, h: 0 };   // 프레임이 놓일 수 있는 빈 영역 (모서리 장식 기준)
function freeRegion(W, H) {
  const top = { bottom: rectIn($('mute')).bottom + 2, right: 0, height: $('hud').classList.contains('hidden') ? 0 : 1 }, bot = rectIn($('bottom'));
  if (state === 'dress') {   // 꾸미기: 옷 패널 위(가로면 왼쪽)의 빈 곳
    const p = rectIn($('dPanel'));
    return p.left > 10 ? { x: 8, y: 84, w: p.left - 16, h: H - 92 } : { x: 8, y: 84, w: W - 16, h: p.top - 90 };
  }
  if (proView()) {   // 전문가 모드: 위 상황 카드와 아래(가로면 오른쪽) 조작판 사이
    const a = rectIn($('proTop')), b = rectIn($('proBot'));
    return b.left > W / 2 ? { x: 6, y: a.bottom + 6, w: b.left - 12, h: H - a.bottom - 12 } : { x: 6, y: a.bottom + 6, w: W - 12, h: b.top - a.bottom - 12 };
  }
  if (!top.height) return { x: 8, y: 150, w: W - 16, h: H - 300 };     // HUD 숨김(로딩·썸네일) 시 기본값
  if (W > H && bot.left > W / 2) return { x: top.right + 8, y: 8, w: bot.left - top.right - 16, h: H - 16 };   // 가로: 좌·우 기둥 사이
  return { x: 6, y: top.bottom + 6, w: W - 12, h: bot.top - top.bottom - 10 };
}
const TITLE_BGM = 'bgm_title';   // 타이틀·옷·장소 고르기 화면 곡 (플레이 중엔 장소 곡)
const FRAME_M = 3.3;   // 일반 모드 사진 틀 세로가 인물 위치에서 담는 높이 (m)
function layout() {
  innerWidth = phone.clientWidth; innerHeight = phone.clientHeight;
  const W = innerWidth, H = innerHeight;
  renderer.setSize(W, H);
  ui.width = W * devicePixelRatio; ui.height = H * devicePixelRatio;
  ui.style.width = W + 'px'; ui.style.height = H + 'px';
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  Object.assign(region, freeRegion(W, H));
  frame.h = Math.max(160, Math.min(region.h, region.w * 4 / 3));
  frame.w = frame.h * 3 / 4;
  frame.x = region.x + region.w / 2; frame.y = region.y + region.h / 2;
  if (proView()) { proCam(W, H); return; }
  camera.aspect = W / H;
  if (state === 'dress') {   // 꾸미기: 예전 망원 화각 그대로 (인물만 크게)
    const baseFov = 40, worldH = 3.3 * H / frame.h;
    camera.fov = baseFov; dressCam(1, worldH / 3.3);
  } else {
    // 사진 틀 = 휴대폰 35mm 환산 화각(세로 3:4 → 세로 약 54°). 인물(점프 포함 3.3 m)이 틀에 차도록 가까이 선다.
    // 망원이던 예전(약 80mm)보다 배경이 작고 넓게 담겨 "어디서 찍었는지" 보인다
    const vf = 2 * Math.atan(18 / 35);
    camera.fov = 2 * Math.atan(Math.tan(vf / 2) * H / frame.h) / D2R;
    const dist = FRAME_M / 2 / Math.tan(vf / 2);   // 틀 세로 3.3 m → 인물(1.74 m)이 틀의 약 53% (12/20 팀 요청: 더 크게·가까이)
    camera.position.set(0, 1.1, dist);   // 살짝 낮은 눈높이 → 건물·트리가 우뚝
    camera.lookAt(0, 1.2, 0);
  }
  // 프레임이 화면 정중앙이 아니어도 인물이 프레임 가운데 오도록 투영을 민다
  camera.setViewOffset(W, H, W / 2 - frame.x, H / 2 - frame.y, W, H);
  camera.updateProjectionMatrix();
}
addEventListener('resize', layout);
addEventListener('orientationchange', () => setTimeout(layout, 200));
visualViewport?.addEventListener('resize', layout);

// 꾸미기 카메라: 탭마다 정한 부위를 프레임 가운데로, 그 부위 크기에 맞춰 확대 (k: 따라붙는 정도)
const dCam = { y: 1.0, h: 2.0, ready: false };
let dZoom = true;
function dressCam(k, scale = dCam.scale) {
  dCam.scale = scale;
  let y, h;
  if (use2d()) { y = FIG_H * 0.52; h = FIG_H * 1.16; }   // 2D: 전신을 틀에 꽉 차게
  else {
    const [bone, up, hh] = dZoom ? FOCUS[dTab] || FOCUS.body : FOCUS.body;
    const b = girl?.bones[bone]; if (!b) return;
    y = b.getWorldPosition(new THREE.Vector3()).y + up; h = hh;
  }
  if (!dCam.ready || k >= 1) { dCam.y = y; dCam.h = h; dCam.ready = true; } else { dCam.y += (y - dCam.y) * k; dCam.h += (h - dCam.h) * k; }
  const dist = dCam.h * scale / 2 / Math.tan(camera.fov * D2R / 2);
  camera.position.set(0, dCam.y + dCam.h * 0.05, dist); camera.lookAt(0, dCam.y, 0);
}

// ---------- 로딩 ----------
const loader = new GLTFLoader();
const gltfs = {};
const load = async id => (gltfs[id] ??= await loader.loadAsync(`assets/${id}.glb`));
const put = id => { const o = gltfs[id].scene.clone(true); o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); return o; };

// 행인 옷 색은 저채도(50%)·저대비(중간 회색 쪽으로 18% 당김). 피부는 채도 80% 로 남겨 흑백 인형처럼 안 보이게.
// 피부 판정: 살색(붉은기 > 초록 > 파랑, 밝음) + 머리·목·손 뼈에 붙은 꼭짓점 (카멜 코트처럼 색만 비슷한 옷은 제외)
const SKIN_BONE = /head|neck|hand|thumb|index|middle|ring|pinky|finger/i;
function muteColors(root, sat = 0.5, con = 0.82, mid = 0.42, skinSat = 0.8) {
  const c = new THREE.Color(), hsl = {};
  root.traverse(o => {
    const a = o.isMesh && o.geometry.attributes.color; if (!a || a.userData?.muted) return;
    const names = o.isSkinnedMesh ? o.skeleton.bones.map(b => b.name) : null, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    const skinBone = i => { if (!names || !si) return false; let best = 0, bi = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } } return SKIN_BONE.test(names[bi] || ''); };
    let nSkin = 0;
    for (let i = 0; i < a.count; i++) {
      c.setRGB(a.getX(i), a.getY(i), a.getZ(i), THREE.LinearSRGBColorSpace);
      const s = c.clone().convertLinearToSRGB(), l = 0.299 * s.r + 0.587 * s.g + 0.114 * s.b;
      s.getHSL(hsl);
      const skin = s.r > s.g && s.g > s.b && s.r > 0.45 && hsl.h > 0.02 && hsl.h < 0.13 && hsl.s > 0.15 && hsl.l > 0.45 && skinBone(i);
      const k = skin ? skinSat : sat, cn = skin ? 0.92 : con; if (skin) nSkin++;
      for (const ch of ['r', 'g', 'b']) s[ch] = mid + ((l + (s[ch] - l) * k) - mid) * cn;
      s.convertSRGBToLinear(); a.setXYZ(i, s.r, s.g, s.b);
    }
    a.needsUpdate = true; a.userData = { muted: true, skin: nSkin };
  });
}
function boneMap(root) { const m = {}; root.traverse(o => { if (o.isBone && !m[o.name]) m[o.name] = o; }); return m; }

// ---------- 여자친구 ----------
class Girl {
  constructor(gltf) {
    this.model = SkeletonUtils.clone(gltf.scene);
    this.model.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
    });
    this.bones = boneMap(this.model);
    this.hipH = this.bones.Hips.position.y;
    this.root = new THREE.Group(); this.pivot = new THREE.Group();
    this.pivot.position.y = this.hipH; this.model.position.y = -this.hipH;
    this.pivot.add(this.model); this.root.add(this.pivot);
    this.model.updateMatrixWorld(true);
    this.footY = this.bones.LeftFoot.getWorldPosition(new THREE.Vector3()).y;
    this.targets = {}; this.flip = 0; this.flipT = 0; this.yaw = 0; this.yawT = 0; this.lift = 0; this.ground = 0;
    this.blinkT = 2; this.eyes = true;
    this.x = 0; this.xT = 0;
    this.ward = new Wardrobe(this.model, this.bones);   // 옷은 outfit.js 가 입힌다
    this.setPose(POSES.stand.bones);
  }
  setPose(bones, extra = {}) {
    this.targets = {};
    for (const [name, [x, y, z]] of Object.entries(bones)) if (this.bones[name]) this.targets[name] = new THREE.Quaternion().setFromEuler(new THREE.Euler(x * D2R, y * D2R, z * D2R));
    this.flipT = (extra.flip || 0) * D2R; this.yawT = (extra.rootYaw || 0) * D2R;
  }
  update(dt, rate = 12) {
    const k = 1 - Math.exp(-rate * dt), I = new THREE.Quaternion();
    for (const [name, b] of Object.entries(this.bones)) {
      if (name.startsWith('Face_') || name === 'Hips' && !this.targets.Hips) { if (name === 'Hips') b.quaternion.slerp(I, k); continue; }
      b.quaternion.slerp(this.targets[name] || I, k);
    }
    this.flip += (this.flipT - this.flip) * k; this.yaw += (this.yawT - this.yaw) * k;
    this.x += (this.xT - this.x) * (1 - Math.exp(-2.2 * dt));
    this.root.position.x = this.x;
    this.pivot.rotation.z = this.flip; this.root.rotation.y = this.yaw;
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.eyes = !this.eyes; this.blinkT = this.eyes ? 1.2 + Math.random() * 2.5 : 0.2; }
    for (const n of ['Face_EyeL', 'Face_EyeR']) if (this.bones[n]) this.bones[n].scale.y = (this.eyes ? 1 : 0.1) * (this.ward?.shape.eye || 1);
    this.pivot.position.y = this.hipH + this.ground + this.lift;
    this.root.updateMatrixWorld(true);
    let minY = Infinity; const v = new THREE.Vector3();
    for (const n of ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'Head', 'LeftLeg', 'RightLeg']) if (this.bones[n]) minY = Math.min(minY, this.bones[n].getWorldPosition(v).y - this.root.position.y);
    const want = this.ground + (this.footY - (minY - this.lift));
    this.ground += (want - this.ground) * (1 - Math.exp(-20 * dt));
    this.pivot.position.y = this.hipH + this.ground + this.lift;
  }
  screenRect() { return rectOf(this.root, this.bones, 0.18); }
  headPoint() { const v = this.bones.Head.getWorldPosition(new THREE.Vector3()); v.y += 0.1; v.project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
}

function rectOf(root, bones, padM) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z = 0, n = 0;
  for (const b of Object.values(bones)) {
    if (b.name.startsWith('Face_')) continue;
    b.getWorldPosition(v); z += v.distanceTo(camera.position); n++;
    v.project(camera);
    const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  const pad = padM / (2 * (z / n) * Math.tan(camera.fov * D2R / 2)) * innerHeight;
  return { x: x0 - pad, y: y0 - pad * 1.6, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2.2 };
}

// ---------- 2D 스프라이트 여친 (임시 그림: 팀원 포징 예시) ----------
// 일반 모드는 3D 모델 대신 2D 그림을 세운다. 꾸미기·전문가 모드는 아직 3D.  ?sprite=0 이면 끈다.
// 팀원 그림(docs/Teammate_/B컷 모음): 의상 5벌 × 포즈 6개. 의상 안에서 키·발끝·몸 가운데를 맞춰 뽑았다 (girl2d_meta.js).
// 포즈·의상이 바뀌면 카드 뒤집듯 접혔다 펴지며 통 튀어 오른다(FLIP 초, 가운데서 그림 교체).
// 한쪽 다리를 든 그림이 많아 바뀔 때마다 반반 확률로 좌우 반전한다 (팀원 요청).
const SPRITE_ON = params.get('sprite') !== '0';
const PRESETS = [   // 산타걸은 이벤트 느낌으로 맨 끝 (팀원 기획)
  { id: 'mustang', name: '무스탕' }, { id: 'coat', name: '롱코트' }, { id: 'mori', name: '모리룩' },
  { id: 'reindeer', name: '루돌프' }, { id: 'santa', name: '산타걸' },
];
// 2D 포즈: think 는 미션이 아닌 쉬는 포즈. 나머지 5개가 미션
const SPR_P = {
  think: { name: '고민 중', icon: '🤔', tier: 0 },
  v: { name: '윙크 브이', icon: '😉', tier: 1 }, fheart: { name: '손하트', icon: '🫰', tier: 1 },
  flower: { name: '꽃받침', icon: '🌸', tier: 1 }, cheek: { name: '볼하트', icon: '🥰', tier: 1 },
  smile: { name: '손 흔들며 미소', icon: '👋', tier: 1 },
};
const SPR_MISSIONS = Object.keys(SPR_P).filter(k => SPR_P[k].tier > 0);
const PRESET_KEY = 'p3-preset';
let preset = PRESETS.some(p => p.id === localStorage.getItem(PRESET_KEY)) ? localStorage.getItem(PRESET_KEY) : PRESETS[0].id;
const FIG_H = 1.74;                          // 머리 꼭대기~발끝 (예전 그림과 같은 키)
const SPR_H = FIG_H / G2D.figH, SPR_AR = G2D.w / G2D.h, SPR_FOOT = (1 - G2D.base) * SPR_H, FLIP = 0.32;
class Sprite2D {
  constructor() {
    const L = new THREE.TextureLoader();
    this.tex = {};
    const load = k => L.loadAsync(`assets/girl2d/${k}.webp`).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.tex[k] = t; });
    const keys = o => Object.keys(SPR_P).map(p => `${o}_${p}`);
    this.ready = Promise.all(keys(preset).map(load));   // 지금 의상만 기다리고 나머지는 뒤에서 받는다
    this.all = this.ready.then(() => Promise.all(PRESETS.filter(p => p.id !== preset).flatMap(p => keys(p.id)).map(load)));
    const g = new THREE.PlaneGeometry(SPR_H * SPR_AR, SPR_H); g.translate(0, SPR_H / 2 - SPR_FOOT, 0);
    // 조명을 받는 재질: 자체 발광(emissive=그림)으로 밝기 바닥을 깔고, 그 위에 장면 조명(하늘빛·해·반짝일 때 점광)이 더해진다
    this.mat = new THREE.MeshLambertMaterial({ transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0xffffff });
    this.mesh = new THREE.Mesh(g, this.mat);
    // 그림자: 원 대신 그림 실루엣을 바닥에 눕혀 해 반대쪽(해는 오른쪽 앞 위)으로 늘인다
    const sg = new THREE.PlaneGeometry(SPR_H * SPR_AR, SPR_H); sg.translate(0, SPR_H / 2 - SPR_FOOT, 0);
    this.shMat = new THREE.MeshBasicMaterial({ color: SHADOW.color, transparent: true, opacity: SHADOW.opacity, alphaTest: 0.35, depthWrite: false, fog: true, ...SHADOW.stencil });
    this.shMat.onBeforeCompile = sh => {   // 그림은 모양(투명도)만 쓰고 색은 공용 그림자색 그대로 → 행인 그림자와 같은 색
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D( map, vMapUv ).a;');
    };
    this.shadow = new THREE.Mesh(sg, this.shMat);
    this.shadow.rotation.order = 'YXZ'; this.shadow.rotation.set(-Math.PI / 2, SHADOW.angle, 0);
    this.shLen = 0.75; this.shadow.position.y = 0.012;
    this.setTint('market');
    this.root = new THREE.Group(); this.root.add(this.mesh, this.shadow); this.root.visible = false;
    this.key = null; this.next = null; this.u = 1; this.mir = 1; this.nextMir = 1; this.outfit = preset; this.pose = 'think';
  }
  // 장소별 틴트: 시장=따뜻한 전구빛, 도서관=금빛, 파사드=전광판의 차가운 보랏빛
  setTint(id) {
    const T = { market: [1.0, 0.95, 0.88], library: [1.0, 0.94, 0.84], facade: [0.9, 0.9, 1.0] }[id] || [1, 1, 1];
    this.mat.color.setRGB(T[0] * 0.42, T[1] * 0.42, T[2] * 0.42);       // 조명에 반응하는 몫
    this.mat.emissive.setRGB(T[0] * 0.66, T[1] * 0.66, T[2] * 0.66);    // 늘 보이는 몫
  }
  setMap(t) { this.mat.map = t; this.mat.emissiveMap = t; this.shMat.map = t; this.mat.needsUpdate = true; this.shMat.needsUpdate = true; }
  // 의상·포즈 바꾸기. 그림이 아직 안 왔으면 지금 그림을 유지한다
  show(outfit = this.outfit, pose = this.pose, now = false, mirror = null) {
    const k = `${outfit}_${pose}`; if (!this.tex[k]) return false;
    this.outfit = outfit; this.pose = pose;
    const mir = mirror ?? (pose === (this.next || this.key)?.split('_')[1] ? this.mir : (Math.random() < 0.5 ? -1 : 1));
    if (now || !this.key) { this.key = k; this.next = null; this.mir = mir; this.setMap(this.tex[k]); this.u = 1; return true; }
    if (k === (this.next || this.key)) return true;
    this.next = k; this.nextMir = mir; this.u = 0; return true;
  }
  get meta() { return G2D.img[this.key] || { bb: [0, 0, 1, 1], head: [0.5, 0.12] }; }
  update(dt, x, lift = 0) {
    this.root.position.x = x;
    if (this.u < 1) {
      const u0 = this.u; this.u = Math.min(1, this.u + dt / FLIP);
      if (u0 < 0.5 && this.u >= 0.5 && this.next) { this.key = this.next; this.mir = this.nextMir; this.next = null; this.setMap(this.tex[this.key]); }
    }
    const u = this.u, hop = u < 1 ? Math.sin(Math.PI * u) : 0;
    const land = u >= 1 ? 0 : 0;   // 착지 찌그러짐은 sq 로
    this.sqT = u < 1 ? 0.14 : Math.max(0, (this.sqT ?? 0) - dt);
    const sq = u >= 1 && this.sqT > 0 ? Math.sin(Math.PI * (1 - this.sqT / 0.14)) * 0.07 : 0;
    this.mesh.scale.set(Math.max(0.04, Math.abs(Math.cos(Math.PI * u))) * (1 + sq * 0.6) * this.mir, 1 - sq, 1);
    this.mesh.position.y = 0.16 * hop + land + lift;
    this.shadow.scale.set(this.mesh.scale.x, this.shLen * (1 + hop * 0.15), 1); this.shMat.opacity = SHADOW.opacity * (1 - 0.45 * hop);
  }
  // 판정용 사각형: 그림의 실제 불투명 경계(반전·뒤집기 폭 반영)
  worldRect() {
    const [bx0, by0, bx1, by1] = this.meta.bb, W = SPR_H * SPR_AR * this.mesh.scale.x, H = SPR_H * this.mesh.scale.y, x = this.root.position.x, y = this.mesh.position.y - SPR_FOOT * this.mesh.scale.y;
    const xa = x + (bx0 - 0.5) * W, xb = x + (bx1 - 0.5) * W;
    return [[Math.min(xa, xb), y + (1 - by1) * H], [Math.max(xa, xb), y + (1 - by0) * H]];
  }
  screenRect() {
    const [[x0, y0], [x1, y1]] = this.worldRect(), a = new THREE.Vector3(x0, y0, 0).project(camera), b = new THREE.Vector3(x1, y1, 0).project(camera);
    const sx = v => (v.x + 1) / 2 * innerWidth, sy = v => (1 - v.y) / 2 * innerHeight;
    return { x: sx(a), y: sy(b), w: sx(b) - sx(a), h: sy(a) - sy(b) };
  }
  headWorld() { const [hx, hy] = this.meta.head; return new THREE.Vector3(this.root.position.x + (hx - 0.5) * SPR_H * SPR_AR * this.mesh.scale.x, this.mesh.position.y - SPR_FOOT + SPR_H * (1 - hy), 0); }
  headPoint() { const v = this.headWorld().project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
}
let spr = null;
const use2d = () => SPRITE_ON && spr;   // 모든 모드가 2D 그림 (3D 모델은 보이지 않는 위치 기준점으로만 남음. ?sprite=0 이면 예전 3D)
const gRect = () => use2d() ? spr.screenRect() : girl.screenRect();
const gHead = () => use2d() ? spr.headPoint() : girl.headPoint();
const PZ = id => (use2d() ? SPR_P[id] : POSES[id]);
const shownPose = () => (use2d() && spr.key ? spr.key.slice(spr.key.indexOf('_') + 1) : director.pose);   // 판정은 화면에 보이는 그림 기준
const posed = () => shownPose() === mission && (!use2d() || spr.u >= 1);   // 미션 포즈 완성 (뒤집기 끝)   // 지금 화면의 포즈 정의 (2D 그림 / 3D 뼈)
const gEyes = () => use2d() || girl.eyes;   // 그림은 눈을 감지 않는다 (윙크는 포즈)

// ---------- 포즈 시퀀서 (가끔 옆으로 자리를 옮겨 구도가 바뀐다) ----------
class Director {
  constructor(girl) { this.g = girl; this.queue = []; this.pose = 'stand'; this.t = 0; }
  next(missionId) {
    if (use2d() && this.force) {   // 전문가 모드: 상황이 정한 포즈를 유지. 점프 상황은 손 흔드는 그림을 통통 띄운다
      this.queue = this.force === 'jump' ? [{ pose: 'smile', dur: 0.45 }, { pose: 'smile', dur: 0.85, jump: 0.55 }] : [{ pose: this.force, dur: 4 }];
      return;
    }
    if (use2d()) {   // 2D: 그림 포즈를 돌린다. 가끔 고민하며 옆으로 자리를 옮기고, 미션 포즈는 자주 나온다
      const others = SPR_MISSIONS.filter(k => k !== this.pose);
      const id = missionId && missionId !== this.pose && Math.random() < 0.4 ? missionId : others[Math.floor(Math.random() * others.length)];
      const steps = [];
      if (Math.random() < 0.3) steps.push({ pose: 'think', dur: 0.9 + Math.random() * 0.5, moveTo: [-0.42, -0.2, 0, 0.2, 0.42][Math.floor(Math.random() * 5)] });
      steps.push({ pose: id, dur: 1.5 + Math.random() * 1.2 });
      this.queue = steps; return;
    }
    const all = Object.keys(POSES).filter(k => k !== this.pose);
    const id = this.force || (missionId && missionId !== this.pose && Math.random() < 0.35 ? missionId : all[Math.floor(Math.random() * all.length)]);   // force: 전문가 모드에서 포즈 고정
    const P = POSES[id], steps = [];
    if (!this.force && Math.random() < 0.3) steps.push({ pose: 'stand', dur: 0.9, moveTo: [-0.42, -0.2, 0, 0.2, 0.42][Math.floor(Math.random() * 5)] });
    if (P.air) steps.push({ pose: 'crouch', dur: 0.4 }, { pose: id, dur: 0.85, jump: 0.9 }, { pose: 'crouch', dur: 0.22 }, { pose: 'stand', dur: 0.5 });
    else if (P.flip) steps.push({ pose: id, dur: 1.4 + Math.random() * 0.6 }, { pose: 'stand', dur: 0.6 });
    else if (P.hold) steps.push({ pose: id, dur: P.hold[0] + Math.random() * (P.hold[1] - P.hold[0]) }, { pose: 'stand', dur: 0.5 });   // 잠깐 지나가는 포즈: 짧게 하고 바로 풀린다
    else steps.push({ pose: id, dur: 1.3 + Math.random() * 1.2 });
    this.queue = steps;
  }
  update(dt, missionId) {
    if (!this.cur || this.t >= this.cur.dur) {
      if (!this.queue.length) this.next(missionId);
      this.cur = this.queue.shift(); this.t = 0;
      if (use2d()) spr.show(spr.outfit, this.cur.pose);
      else if (this.cur.pose === 'crouch') this.g.setPose(CROUCH.bones); else this.g.setPose(POSES[this.cur.pose].bones, POSES[this.cur.pose]);
      if (this.cur.moveTo !== undefined) this.g.xT = this.cur.moveTo;
      this.pose = this.cur.pose;
    }
    this.t += dt;
    if (this.cur.jump) { const u = this.t / this.cur.dur; this.g.lift = Math.max(0, 4 * this.cur.jump * u * (1 - u)); } else this.g.lift = 0;
    this.g.update(dt, this.cur.jump ? 22 : 12);
    if (spr) spr.update(dt, this.g.x, use2d() ? this.g.lift : 0);
  }
}

// ---------- 행인 (얼굴 없어도 됨 — 시안) ----------
let walkerTemplates = [], walkers = [], bgT = 0;
const BG_N = LOW ? 6 : 9;   // 배경 사람 수 (휴대폰은 적게)
function halfWidthAt(z) { return Math.tan(camera.fov * D2R / 2) * (camera.position.z - z) * camera.aspect; }
// bg: 인물 뒤 5~20 m 를 오가는 배경 사람들 (점수와 무관, 장소의 붐비는 느낌·거리감용). x0: 처음부터 화면 안에 깔 때
function spawnWalker(bg = false, x0 = null) {
  const t = walkerTemplates[Math.floor(Math.random() * walkerTemplates.length)];
  const model = SkeletonUtils.clone(t.scene);
  model.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });   // 그림자 지도엔 안 넣고 실루엣으로
  addWalkerShadow(model);
  const near = !bg && Math.random() < 0.28;   // 앞 행인은 카메라 바로 앞이라 크게 가린다 → 빈도는 조금 낮춤
  const z = bg ? -5 - Math.random() * 15 : near ? 1.0 + Math.random() * 0.8 : -1.6 - Math.random() * 1.6;
  const dirX = Math.random() < 0.5 ? 1 : -1;
  const hw = halfWidthAt(z) + 1.2 + Math.abs(frame.x - innerWidth / 2) / innerWidth * 6;
  model.position.set(x0 ?? -dirX * hw, 0, z); model.rotation.y = dirX * Math.PI / 2;
  const mixer = new THREE.AnimationMixer(model);
  const walk = mixer.clipAction(t.animations.find(a => a.name === 'Walk'));
  const idle = mixer.clipAction(t.animations.find(a => a.name === 'Idle'));
  const speed = (1.0 + Math.random() * 0.6) * place.speed;
  walk.timeScale = speed / 1.01; walk.play();
  scene.add(model);
  walk.time = Math.random() * walk.getClip().duration;
  walkers.push({ model, mixer, walk, idle, dirX, speed, hw, near, bg, bones: boneMap(model),
    stopAt: Math.random() < 0.25 ? (Math.random() - 0.5) * hw : null, stopT: 1.5 + Math.random() * 2, stopped: false });
}
function updateWalkers(dt) {
  for (const w of walkers) {
    if (w.stopAt !== null && !w.stopped && Math.abs(w.model.position.x - w.stopAt) < 0.1) {
      w.stopped = true; w.walk.fadeOut(0.25); w.idle.reset().fadeIn(0.25).play(); w.model.rotation.y = Math.PI;   // 멈춰서 구경
    }
    if (w.stopped && w.stopT > 0) {
      w.stopT -= dt;
      if (w.stopT <= 0) { w.idle.fadeOut(0.25); w.walk.reset().fadeIn(0.25).play(); w.model.rotation.y = w.dirX * Math.PI / 2; }
    } else w.model.position.x += w.dirX * w.speed * dt;
    w.mixer.update(dt);
    if (w.lineT > 0) w.lineT -= dt;
    else if (w.near && !w.said && state === 'play' && Math.abs(w.model.position.x - girl.x) < 1.2) { w.said = true; if (Math.random() < 0.6) { w.line = pickL(WALKER_LINES); w.lineT = 1.4; } }
  }
  walkers = walkers.filter(w => { if (Math.abs(w.model.position.x) > w.hw + 0.5) { scene.remove(w.model); return false; } return true; });
}

// ---------- 게임 상태 ----------
let girl, director, mission, t = 0, film = FILM, shots = [], state = 'loading', spawnT = 1, pendingShot = false, react = '', reactT = 0, flash = 0;
let place = PLACES[0], placeIdx = 0, stage = null;
let mode = 'normal';   // 'normal' | 'pro' (전문가 모드, 시험 기능)
const built = {};
let live = { comp: '-', crowd: '-', block: false, bombs: 0 };

const F = () => ({ x: frame.x - frame.w / 2, y: frame.y - frame.h / 2, w: frame.w, h: frame.h });
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

function newMission() {
  const pool = use2d() ? SPR_MISSIONS.filter(k => k !== mission) : MISSION_POOL;
  mission = pool[Math.floor(Math.random() * pool.length)];
  const p = PZ(mission);
  $('mIcon').textContent = p.icon;
  $('mName').textContent = p.name;
  if (state === 'play') layout();   // 카드 줄 수가 바뀌면 프레임 재계산
}

function composition() {
  const Fr = F(), G = gRect();
  if (!overlap(Fr, G)) return { grade: 'MISS', label: '없음', cls: 'bad', s: 0 };
  if (!inside(G, Fr)) return { grade: 'CUT', label: '잘림', cls: 'bad', s: 5 };
  const cx = G.x + G.w / 2;
  const third = Math.abs(cx - (Fr.x + Fr.w / 3)) < Fr.w * 0.06 || Math.abs(cx - (Fr.x + Fr.w * 2 / 3)) < Fr.w * 0.06;
  const center = Math.abs(cx - (Fr.x + Fr.w / 2)) < Fr.w * 0.08;
  return third ? { grade: 'PERFECT', label: '최고', cls: 'good', s: 30, third: true } : center ? { grade: 'GOOD', label: '좋음', cls: 'mid', s: 24 } : { grade: 'OK', label: '보통', cls: 'mid', s: 20 };
}
// 행인 점수 (15점 만점): 바로 앞 사람이 여친을 가리면 크게, 여친과 겹치면 중간, 틀 가장자리만 스치면 조금 깎는다
const CROWD_MAX = 15;
function crowd() {
  const Fr = F(), G = gRect();
  let edge = 0, onGirl = 0, block = false;
  for (const w of walkers) {
    if (w.bg) continue;
    const R = rectOf(w.model, w.bones, 0.15);
    if (!overlap(R, Fr)) continue;
    if (overlap(R, G)) { if (w.near) block = true; else onGirl++; } else edge++;
  }
  const pts = block ? -20 : Math.max(-10, CROWD_MAX - 8 * onGirl - 4 * edge);
  return { edge, onGirl, block, bombs: edge + onGirl, pts };
}

const PTS = { comp: 30, pose: 30, bg: 25 };   // + 행인 15 = 100
function judge() {
  const c = composition(), notes = []; let s = 0;
  // 항목별 점수: 결과 화면에 "구도 30/30" 처럼 보여 어디서 놓쳤는지 알 수 있게
  const N = (t, pts, max, ok = pts >= max) => { notes.push({ t, ok, pts, max, k: t.slice(0, 2).replace('미션', '포즈') }); s += pts; };
  if (c.grade === 'MISS') return { score: 0, notes: [{ t: '여친이 프레임 밖', ok: false, pts: 0, max: 100 }], react: '어디 찍어?' };
  N(c.third ? '구도 최고 (삼분할)' : c.grade === 'CUT' ? '구도 · 몸이 잘림' : c.grade === 'GOOD' ? '구도 좋음 (가운데)' : '구도 보통', c.s, PTS.comp, c.third);
  const pose = shownPose(), hit = pose === mission, P = PZ(pose) || {};
  if (hit && P.air) {
    const peak = 1 - Math.min(1, Math.abs(director.t / director.cur.dur - 0.5) * 2.5);
    N(`포즈 ${P.name}${peak > 0.8 ? ' (최고점)' : ''}`, Math.round(PTS.pose * (0.5 + 0.5 * peak)), PTS.pose);
  } else N(hit ? `포즈 ${P.name}` : `미션 포즈 아님 (${PZ(mission)?.name})`, hit ? PTS.pose : 0, PTS.pose);
  N(stage.active ? `배경 ${place.hlName}` : '배경 평범 (반짝일 때 찍기)', stage.active ? PTS.bg : 0, PTS.bg);
  const cr = crowd();
  N(cr.block ? '행인이 가림' : cr.onGirl ? `행인이 여친과 겹침` : cr.edge ? `행인 ${cr.edge}명 걸침` : '행인 없음', cr.pts, CROWD_MAX);
  if (!gEyes()) { N('눈 감음', -25, 0); notes[notes.length - 1].k = '눈 감음'; notes[notes.length - 1].max = 0; }
  s = Math.max(0, Math.min(100, s));
  // 반응: 점수가 낮으면 가장 큰 실수를 콕 집어 말한다
  const r = s >= 95 ? pickL(['완벽해!! 인생샷!', '이건 액자감이다!']) : s >= 80 ? pickL(['와 인생샷이다!!', '이거 프사 할래!', '이거 인별 올려야겠다!'])
    : !gEyes() ? '나 방금 눈 감았잖아!' : cr.block ? '아 저 사람 뭐야!' : !hit ? '포즈 조금 아쉽다..'
    : !stage.active ? pickL(['반짝일 때 찍어 줘~', '배경 반짝일 때!']) : c.grade === 'CUT' ? '나 잘렸잖아!' : cr.onGirl ? '사람 지나가고 찍지~'
    : s >= 60 ? pickL(['오 괜찮은데?', '나쁘지 않네~']) : pickL(['음… 다시', '한 번만 더!']);
  return { score: s, notes, react: r };
}

const pickL = a => a[Math.floor(Math.random() * a.length)];
// 여자친구 재촉 대사 (한동안 셔터를 안 누를 때)
const IDLE_LINES = ['지금 별로야?', '나 팔 아파~', '다리 아파…', '빨리 찍어!', '아직이야?', '웃는 거 힘들어…'];
// 행인 한마디 (여자친구 앞을 지나갈 때)
const WALKER_LINES = ['지나갈게요~', '죄송 ㅎㅎ', '잠깐만요~', '어 사진 찍어요?', '실례합니다~', '앗 미안해요!', 'Excuse me~'];
let idleT = 0;
function say(text, sec = 1.6) { react = text; reactT = sec; }

function capture() {
  const pr = renderer.getPixelRatio(), c = document.createElement('canvas');
  c.width = Math.round(frame.w * pr); c.height = Math.round(frame.h * pr);
  c.getContext('2d').drawImage(renderer.domElement, (frame.x - frame.w / 2) * pr, (frame.y - frame.h / 2) * pr, c.width, c.height, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// ---------- 카메라 앱 오버레이 (캔버스) ----------
function bubble(text, cx, by, bg) {
  ctx.font = '14px Galmuri11, sans-serif'; ctx.textAlign = 'center';
  const tw = ctx.measureText(text).width + 14, th = 22, x0 = cx - tw / 2, y0 = by - th;
  ctx.fillStyle = bg; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x0, y0, tw, th, 8); ctx.moveTo(cx - 5, by); ctx.lineTo(cx, by + 6); ctx.lineTo(cx + 5, by); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111'; ctx.fillText(text, cx, by - 6);
}
function corner(x, y, sx, sy, L) { ctx.beginPath(); ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y); ctx.stroke(); }
function drawUi() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  const playing = state === 'play' && mode === 'normal'; if (hudCache.playing !== playing) { hudCache.playing = playing; document.body.classList.toggle('playing', playing); }
  if (state !== 'play') return;
  const { x, y, w, h } = F();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, innerWidth, y); ctx.fillRect(0, y + h, innerWidth, innerHeight);
  ctx.fillRect(0, y, x, h); ctx.fillRect(x + w, y, innerWidth, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = '#ffffff40'; ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(x + w * i / 3, y); ctx.lineTo(x + w * i / 3, y + h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + h * i / 3); ctx.lineTo(x + w, y + h * i / 3); ctx.stroke();
  }
  if (mode === 'pro') { drawLevel(); if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash})`; ctx.fillRect(0, 0, innerWidth, innerHeight); } return; }
  // 뷰파인더 장식(REC·배터리·FOCAL·장소)은 사진 틀 안쪽 모서리에 둔다: 화면 비율이 달라도 틀 밖으로 안 나간다.
  // 크기는 틀 너비에 비례(390 폭 폰 기준 1), 작은 폰에서도 글씨 12px 아래로 안 내려가게
  const k = Math.max(0.92, Math.min(1.25, w / 360)), P = Math.round(7 * k), fs = n => `${Math.round(n * k)}px Galmuri11, sans-serif`;
  const chip = (cx, cy, tw, th) => { ctx.fillStyle = '#0009'; ctx.beginPath(); ctx.roundRect(cx, cy, tw, th, th / 2); ctx.fill(); };
  const top = y + P, bot = y + h - P, lx = x + P, rx = x + w - P, ch = Math.round(22 * k);
  // 위 왼쪽: 구도·행인 (틀 안에서 가장 자주 보는 정보라 크게, 나쁠 때만 색)
  { ctx.font = fs(14); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; const pad = 9 * k, gap = 12 * k;
    const tw = ['구도 ', osd.comp[0], '행인 ', osd.crowd[0]].reduce((a, q) => a + ctx.measureText(q).width, 0) + gap + pad * 2;
    chip(lx, top, tw, ch); let ox = lx + pad; const oy = top + ch / 2 + 1;
    for (const [kk, [v, cls]] of [['구도', osd.comp], ['행인', osd.crowd]]) {
      const t1 = kk + ' '; ctx.globalAlpha = 0.7; ctx.fillStyle = '#fff'; ctx.fillText(t1, ox, oy); ox += ctx.measureText(t1).width;
      ctx.globalAlpha = 1; ctx.fillStyle = OSD_COL[cls] || '#fff'; ctx.fillText(v, ox, oy); ox += ctx.measureText(v).width + gap; }
    ctx.globalAlpha = 1; }
  // 위 오른쪽: ● REC + 배터리(남은 시간)
  { ctx.font = fs(12); ctx.textAlign = 'left'; const bw = 24 * k, bh = 11 * k, rw = ctx.measureText('REC').width, tw = 10 * k + 5 * k + rw + 8 * k + bw + 4 * k + 16 * k;
    const x0 = rx - tw, cy = top + ch / 2; chip(x0, top, tw, ch);
    let ox = x0 + 8 * k;
    if (Math.floor(performance.now() / 600) % 2) { ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(ox + 4 * k, cy, 4 * k, 0, 7); ctx.fill(); }
    ox += 12 * k; ctx.fillStyle = '#fff'; ctx.fillText('REC', ox, cy + 1); ox += rw + 8 * k;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(ox, cy - bh / 2, bw, bh); ctx.fillRect(ox + bw, cy - bh / 4, 2.5 * k, bh / 2);
    ctx.fillRect(ox + 2, cy - bh / 2 + 2, (bw - 4) * (1 - t / TIME), bh - 4); }
  // 아래 양쪽: FOCAL · 장소 (참고 정보라 작게)
  { ctx.font = fs(12); const cy = bot - ch / 2, lab = place.short || place.name, a = ctx.measureText('FOCAL 1225mm').width, b = ctx.measureText(lab).width, pad = 8 * k;
    chip(lx, bot - ch, a + pad * 2, ch); chip(rx - b - pad * 2, bot - ch, b + pad * 2, ch);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText('FOCAL 1225mm', lx + pad, cy + 1); ctx.textAlign = 'right'; ctx.fillText(lab, rx - pad, cy + 1); }
  ctx.textBaseline = 'alphabetic';
  // 여친 얼굴 초점 브래킷: 지금 찍으면 좋으면 초록
  if (girl) {
    const hp = gHead(), s = 26 * (frame.h / 600);
    const good = posed() && gEyes() && !live.block;
    ctx.strokeStyle = good ? '#5dff6a' : '#ffffffaa'; ctx.lineWidth = 2;
    corner(hp.x - s, hp.y - s, 1, 1, 9); corner(hp.x + s, hp.y - s, -1, 1, 9); corner(hp.x - s, hp.y + s, 1, -1, 9); corner(hp.x + s, hp.y + s, -1, -1, 9);
    // 머리 위 미션 배지 (지금 포즈는 인물 자체로 보인다) + 반응 말풍선은 그 위
    const G = gRect(), by = Math.max(y + 44, G.y - 30);   // 머리 장식(토끼 귀·뿔) 위로
    missionBadge(hp.x, by, posed(), posed() && director.cur ? 1 - director.t / director.cur.dur : 0);   // 뒤집기가 끝나야 켜지고, 둘레 링이 남은 시간
    if (reactT > 0) bubble(react, hp.x, Math.max(y + 42, by - 30), '#fff');
  }
  for (const w of walkers) if (w.lineT > 0) { const R = rectOf(w.model, w.bones, 0.05); bubble(w.line, R.x + R.w / 2, Math.max(y + 42, R.y - 6), '#dfe6ff'); }
  // 배경이 반짝이는 순간: 프레임 테두리가 금색으로 빛난다 (시선을 프레임 안에 둔 채로 알 수 있게)
  if (!stage.active && stage.soon) {
    const a = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(performance.now() / 160));
    ctx.save(); ctx.strokeStyle = `rgba(255,211,74,${a})`; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4); ctx.restore();
  }
  if (stage.active) {
    const a = 0.6 + 0.4 * Math.sin(performance.now() / 90);
    ctx.save(); ctx.shadowColor = '#ffd34a'; ctx.shadowBlur = 18; ctx.strokeStyle = `rgba(255,211,74,${a})`; ctx.lineWidth = 6; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6); ctx.restore();
    const k = Math.max(0.92, Math.min(1.25, w / 360)), hy = y + h - 7 * k - 22 * k - 14 * k;
    ctx.textAlign = 'center'; ctx.font = `${Math.round(20 * k)}px Galmuri11, sans-serif`; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ffe07a';
    ctx.strokeText(`${place.hlName}! 지금!`, frame.x, hy); ctx.fillText(`${place.hlName}! 지금!`, frame.x, hy);
  }
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash})`; ctx.fillRect(0, 0, innerWidth, innerHeight); }
}

// 바뀐 값만 DOM 에 쓴다 (매 프레임 다시 쓰던 것 줄이기)
const hudCache = {};
function setTxt(id, txt, cls) {
  const k = txt + '|' + (cls ?? ''); if (hudCache[id] === k) return; hudCache[id] = k;
  const e = $(id); e.textContent = txt; if (cls !== undefined) e.className = cls;
}
// 남은 시간은 셔터 둘레 링, 남은 필름은 셔터 아래 점. 구도·행인·배경 상태는 틀 안(drawUi)으로
function hud() {
  const left = Math.max(0, TIME - t), low = left <= 10;
  $('ring').style.setProperty('--p', (left / TIME).toFixed(3));
  setTxt('ring', '', low ? 'bad' : '');
  setTxt('tLeft', low ? `${Math.ceil(left)}초` : '');
  if (hudCache.film !== film) { hudCache.film = film; $('film').innerHTML = Array.from({ length: FILM }, (_, i) => `<span class="${i < FILM - film ? 'used' : ''}"></span>`).join(''); }
  const c = composition();
  const cr = crowd(); live = { ...live, ...cr };
  const lv = cr.block ? ['가림!', 'bad'] : cr.onGirl ? ['겹침', 'bad'] : cr.edge ? [`${cr.edge}명`, 'mid'] : ['없음', 'good'];
  osd = { comp: [c.label, c.cls], crowd: lv };
  // 미션 포즈 완성 순간: 띵 + 아래 미션 줄도 금색으로
  const on = state === 'play' && mode === 'normal' && posed();
  if (on !== hudCache.posed) { hudCache.posed = on; $('mLine').classList.toggle('on', on); if (on) sfx.play('tick', { vol: 0.7, rate: 1.5 }); }
}
let osd = { comp: ['-', ''], crowd: ['-', ''] };
const OSD_COL = { good: '#7dff8a', mid: '#ffd34a', bad: '#ff6a6a' };
// 머리 위 미션 배지: 포즈가 맞으면 금색으로 켜지고 통통 뛴다
function missionBadge(cx, cy, on, left = 0) {
  const P = PZ(mission); if (!P) return;
  const r = 19 * Math.min(1.2, frame.h / 560), pulse = on ? 1 + 0.08 * Math.sin(performance.now() / 80) : 1;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pulse, pulse);
  if (on) { ctx.shadowColor = '#ffd34a'; ctx.shadowBlur = 16; }
  ctx.fillStyle = on ? '#ffd34a' : '#0009'; ctx.strokeStyle = on ? '#fff' : '#ffffff99'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.moveTo(-6, r - 1); ctx.lineTo(0, r + 7); ctx.lineTo(6, r - 1); ctx.fill();
  ctx.globalAlpha = on ? 1 : 0.6; ctx.font = `${Math.round(r * 1.15)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(P.icon, 0, 1);
  // 남은 시간 링: 포즈가 곧 풀린다는 걸 보여 준다 (12시부터 시계 방향으로 줄어듦)
  if (on && left > 0) { ctx.globalAlpha = 1; ctx.strokeStyle = left < 0.3 ? '#ff6a6a' : '#fff'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke(); }
  ctx.restore();
}

// ---------- 흐름 ----------
function shoot() { if (state === 'play' && (mode === 'pro' || film > 0) && !pendingShot) pendingShot = true; }
function setPlace(i) {
  placeIdx = i; place = PLACES[i];
  for (const [id, b] of Object.entries(built)) b.group.visible = id === place.id;
  stage = built[place.id];
  setSky(place.bg);
  hemi.intensity = place.id === 'library' ? 1.4 : 1.05;
  spr?.setTint(place.id);
  bakeShadow();
}
function begin() {
  if (mode === 'pro') return beginPro();
  for (const w of walkers) scene.remove(w.model);
  walkers = []; t = 0; film = FILM; shots = []; spawnT = 1; stage.reset(); idleT = 0; reactT = 0;
  for (let i = 0; i < BG_N - 2; i++) spawnWalker(true, (Math.random() - 0.5) * 16);   // 시작부터 붐비게
  $('strip').innerHTML = '';
  newMission(); state = 'play';
  if (use2d()) { director.queue = []; director.cur = null; director.pose = 'think'; spr.show(preset, 'think', true); }
  for (const id of ['title', 'pick', 'end']) $(id).classList.add('hidden');
  $('hud').classList.remove('hidden');
  layout();
  sfx.bgm(place.bgm);   // 장소마다 다른 곡
}
// 모바일: 셔터에서 손을 뗄 때 0.1~0.3초 뒤 같은 자리에 click 이 한 번 더 온다.
// 마지막 셔터로 결과창이 뜨면 그 click 이 셔터 자리의 "다시 찍기"에 떨어져 결과창이 바로 사라졌다 → 뜬 직후 잠깐 입력을 막는다
function guardTap(el, ms = 600) { el.style.pointerEvents = 'none'; clearTimeout(el._gt); el._gt = setTimeout(() => { el.style.pointerEvents = ''; }, ms); }
function end() {
  state = 'end';
  $('hud').classList.add('hidden');
  const best = shots.reduce((b, s, i) => (s.score > (shots[b]?.score ?? -1) ? i : b), -1);
  const total = shots.reduce((a, s) => a + s.score, 0);
  // 줄은 뜻 단위로만 바뀌게: 제목은 '점수 / 한마디' 두 줄, 부제는 '장소 / 합계·최고' 두 줄
  $('endTitle').innerHTML = best >= 0 ? `<span>베스트 컷 ${shots[best].score}점</span><span class="q">${shots[best].react}</span>` : '<span>한 장도 안 찍었다…</span>';
  $('endSub').innerHTML = `<span class="pl">${place.name}</span><span class="st">합계 ${total}점 · 최고 기록 ${saveBest(shots[best]?.score ?? 0)}점</span>`;
  const gal = $('gallery'); gal.innerHTML = '';
  shots.forEach((s, i) => {
    const d = document.createElement('div'); if (i === best) d.className = 'best';
    d.innerHTML = `<img src="${s.img}"><b>${s.score}점</b>`;
    d.onclick = () => openViewer(i);
    gal.appendChild(d);
  });
  $('galTip').hidden = !shots.length;
  $('end').classList.remove('hidden'); guardTap($('end')); guardTap($('endBar'));
  sfx.play('clear');
  lastResult = { best: shots[best], total, shots: [...shots] };
  $('card').src = ''; makeCard(lastResult).then(url => { $('card').src = url; });
}

// 찍은 사진 크게 보기: 왜 이 점수인지 좋음(초록)/아쉬움(빨강)으로
let vIdx = 0;
function openViewer(i) {
  vIdx = (i + shots.length) % shots.length; const s = shots[vIdx];
  $('vImg').src = s.img; $('vScore').textContent = `${vIdx + 1}번째 사진 · ${s.score}점`;
  $('vTags').innerHTML = s.notes.map(n => `<span class="${n.ok ? 'good' : 'bad'}">${n.t} <b>${n.max ? `${n.pts}/${n.max}` : n.pts}</b></span>`).join('');
  $('vPrev').hidden = $('vNext').hidden = shots.length < 2;
  $('viewer').classList.remove('hidden'); sfx.play('click');
}
$('vClose').onclick = () => $('viewer').classList.add('hidden');
$('vPrev').onclick = () => openViewer(vIdx - 1);
$('vNext').onclick = () => openViewer(vIdx + 1);
// 사진을 누르면 화면 가득 크게 (뷰어 사진·공유 카드 모두)
function zoomPhoto(src) { if (!src) return; $('zImg').src = src; $('zoom').hidden = false; }
$('vImg').onclick = () => zoomPhoto($('vImg').src);
$('card').onclick = () => zoomPhoto($('card').src);
$('zoom').onclick = () => { $('zoom').hidden = true; };

// ---------- 결과 카드 (C-5): 이미지로 저장 + 링크 공유 ----------
let lastResult = null;
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
async function makeCard({ best, total, shots: list }) {
  await document.fonts.ready;
  const W = 720, H = 1180, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b2250'); bg.addColorStop(1, '#0b0e1e'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.fillStyle = '#ff9ec4'; g.font = '44px Galmuri14, Galmuri11, sans-serif'; g.fillText('삐끗하면 B컷', W / 2, 70);
  g.fillStyle = '#fff'; g.font = '22px Galmuri11, sans-serif'; g.fillText(place.name, W / 2, 108);
  // 베스트 컷 (폴라로이드)
  const pw = 480, ph = 640, px = (W - pw) / 2, py = 136;
  g.fillStyle = '#fffaf0'; g.fillRect(px - 16, py - 16, pw + 32, ph + 96);
  const img = best && await loadImg(best.img);
  if (img) g.drawImage(img, px, py, pw, ph); else { g.fillStyle = '#333'; g.fillRect(px, py, pw, ph); g.fillStyle = '#fff'; g.fillText('한 장도 못 찍었다…', W / 2, py + ph / 2); }
  g.fillStyle = '#2a2a3a'; g.font = '30px Galmuri11, sans-serif';
  { const t = best ? `베스트 컷 ${best.score}점 · ${best.react}` : 'B컷만 남았다…', f = Math.min(30, 30 * (pw - 8) / g.measureText(t).width);   // 길면 글씨를 줄여 테두리 안에
    g.font = `${Math.floor(f)}px Galmuri11, sans-serif`; g.fillText(t, W / 2, py + ph + 52); }
  // 나머지 컷
  const others = list.filter(x => x !== best).slice(0, 4), tw = 96, th = 128, gap = 14, ox = (W - (others.length * (tw + gap) - gap)) / 2;
  for (let i = 0; i < others.length; i++) {
    const im = await loadImg(others[i].img); const x = ox + i * (tw + gap), y = py + ph + 104;
    g.fillStyle = '#fffaf0'; g.fillRect(x - 4, y - 4, tw + 8, th + 30);
    if (im) g.drawImage(im, x, y, tw, th);
    g.fillStyle = '#2a2a3a'; g.font = '16px Galmuri11, sans-serif'; g.fillText(others[i].score + '점', x + tw / 2, y + th + 20);
  }
  g.fillStyle = '#ffe07a'; g.font = '26px Galmuri11, sans-serif'; g.fillText(`합계 ${total}점 · ${list.length}/${FILM}장`, W / 2, H - 64);
  g.fillStyle = '#ffffff88'; g.font = '16px Galmuri11, sans-serif'; g.fillText(location.host + location.pathname, W / 2, H - 30);
  return c.toDataURL('image/png');
}
// 포토카드: 사진 한 장을 즉석사진처럼 (흰 테두리, 아래 넓은 여백에 한마디·점수·장소·날짜)
async function makePhotoCard(shot) {
  await document.fonts.ready;
  const W = 720, B = 40, PW = W - B * 2, PH = PW * 4 / 3, H = B + PH + 190, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fffaf2'; g.fillRect(0, 0, W, H);
  const img = await loadImg(shot.img);
  if (img) g.drawImage(img, B, B, PW, PH);
  g.strokeStyle = '#0000001a'; g.lineWidth = 2; g.strokeRect(B, B, PW, PH);
  // 점수 도장 (오른쪽 위, 살짝 기울게)
  g.save(); g.translate(W - B - 78, B + 74); g.rotate(-0.14);
  g.fillStyle = '#ff5f98e6'; g.beginPath(); g.arc(0, 0, 54, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([5, 5]); g.beginPath(); g.arc(0, 0, 46, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '40px Galmuri14, Galmuri11, sans-serif'; g.fillText(shot.score, 0, 10);
  g.font = '16px Galmuri11, sans-serif'; g.fillText('점', 0, 32); g.restore();
  // 아래 여백: 한마디(크게) · 장소와 날짜 · 로고
  const y0 = B + PH; g.textAlign = 'left';
  g.fillStyle = '#2a2433'; g.font = '34px Galmuri11, sans-serif'; g.fillText(`“${shot.react}”`, B, y0 + 66);
  const d = new Date(), date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  g.fillStyle = '#8a8296'; g.font = '20px Galmuri11, sans-serif'; g.fillText(`${place.name} · ${date}`, B, y0 + 108);
  g.textAlign = 'right'; g.fillStyle = '#ff6fa8'; g.font = '30px Galmuri14, Galmuri11, sans-serif'; g.fillText('삐끗하면 B컷', W - B, y0 + 156);
  g.fillStyle = '#b8b0c4'; g.font = '14px Galmuri11, sans-serif'; g.textAlign = 'left'; g.fillText(location.host + location.pathname, B, y0 + 156);
  return c.toDataURL('image/png');
}
function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); }
async function savePhotoCard(shot) {
  if (!shot) { toast('저장할 사진이 없어요'); return; }
  sfx.play('click'); download(await makePhotoCard(shot), `B컷_포토카드_${place.id}_${shot.score}점.png`); toast('포토카드를 저장했어요!');
}
$('savePhoto').onclick = () => savePhotoCard(lastResult?.best);
$('vPhoto').onclick = () => savePhotoCard(shots[vIdx]);
// 결과창(#end)이 열리고 닫힐 때 아래 고정 버튼도 같이
new MutationObserver(() => $('endBar').classList.toggle('hidden', $('end').classList.contains('hidden'))).observe($('end'), { attributes: true, attributeFilter: ['class'] });
function shareUrl() {
  const u = new URL(location.href); u.search = '';
  if (lastResult?.best) { u.searchParams.set('s', lastResult.best.score); u.searchParams.set('p', place.id); }
  return u.href;
}
$('saveCard').onclick = () => {
  if (!$('card').src) return;
  download($('card').src, `B컷_결과_${place.id}_${lastResult?.best?.score ?? 0}점.png`);
  sfx.play('click'); toast('결과 전체를 저장했어요!');
};
$('shareLink').onclick = async () => {
  sfx.play('click');
  const url = shareUrl(), text = lastResult?.best ? `삐끗하면 B컷 — ${place.name}에서 ${lastResult.best.score}점! 너도 찍어 봐 📸` : '삐끗하면 B컷 📸';
  try {
    const blob = await (await fetch($('card').src)).blob(), file = new File([blob], 'B컷.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text, url }); return; }
    if (navigator.share) { await navigator.share({ title: '삐끗하면 B컷', text, url }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('링크를 복사했어요!'); }
  catch { const b = $('linkBox'); b.value = url; b.hidden = false; b.select(); toast('링크를 길게 눌러 복사하세요'); }
};
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800); }
// 공유 링크로 들어오면 친구 기록을 보여 준다
{
  const fs = +params.get('s'), fp = PLACES.find(p => p.id === params.get('p'));
  if (fs > 0 && fs <= 100 && fp) { $('friend').textContent = `친구가 ${fp.short || fp.name}에서 ${fs}점을 찍었어요! 이길 수 있을까?`; $('friend').hidden = false; placeIdx = PLACES.indexOf(fp); }
}
function saveBest(v) { const k = `p3-best-${place.id}`, b = Math.max(v, +(localStorage.getItem(k) || 0)); localStorage.setItem(k, b); return b; }

function showPick() {
  sfx.bgm(TITLE_BGM);
  const st = state; state = 'thumbs'; layout(); makeThumbs(); state = st;
  $('places').innerHTML = '';
  PLACES.forEach((p, i) => {
    const b = document.createElement('button'); b.className = 'place' + (i === placeIdx ? ' sel' : '');
    b.innerHTML = `<img src="${built[p.id].thumb}"><span class="nm">${(p.lines || [p.name]).join('<br>')}</span><span class="lv">${p.lv}</span><span class="tip">${p.tip}</span>`;
    b.onclick = () => { sfx.play('select'); placeIdx = i; [...$('places').children].forEach((c, j) => c.classList.toggle('sel', j === i)); popSay($('pickSay')); };
    $('places').appendChild(b);
  });
  for (const id of ['title', 'end']) $(id).classList.add('hidden');
  $('pick').classList.remove('hidden');
}

// ---------- 여친 꾸미기 ----------
const OUTFIT_KEY = 'p3-outfit';
let dTab = 'body';
const DTABS = [{ id: 'body', name: '몸', icon: '🧍' }, { id: 'pose', name: '포즈', icon: '💃' }, ...TABS];
let dPose = 'stand';
function saveOutfit() { localStorage.setItem(OUTFIT_KEY, JSON.stringify(girl.ward.snapshot())); }
async function showDress() {
  sfx.bgm(TITLE_BGM);
  for (const id of ['title', 'pick', 'end']) $(id).classList.add('hidden');
  state = 'dress'; girl.setPose(POSES.stand.bones); girl.xT = 0;
  $('dDone').textContent = mode === 'pro' ? '촬영 시작 →' : '장소 고르기 →';
  $('dress').classList.remove('hidden');
  const pre = use2d(); $('dress').classList.toggle('preset', pre);
  $('dTitle').textContent = pre ? '옷 고르기' : '여친 꾸미기'; $('dHelp').textContent = pre ? '나 오늘 뭐 입을까?' : '화면을 끌어서 돌려 보기'; $('dSay').hidden = !pre;
  if (pre) { girl.xT = girl.x = 0; spr.show(preset, 'v', true, 1); renderPresets(); } else { $('dGrid').classList.remove('presetGrid'); renderTabs(); await renderGrid(); }
  layout();
}
function renderPresets() {
  $('dGrid').classList.remove('bodyTab'); $('dGrid').classList.add('presetGrid');
  $('dGrid').innerHTML = PRESETS.map(p => `<button class="pr${p.id === preset ? ' sel' : ''}" data-preset="${p.id}"><img src="assets/girl2d/${p.id}_v.webp" alt=""><span>${p.name}</span></button>`).join('');
}
function renderTabs() {
  $('dTabs').innerHTML = DTABS.map(t => `<button data-t="${t.id}" class="${t.id === dTab ? 'on' : ''}">${t.icon}<span>${t.name}</span></button>`).join('');
}
async function renderGrid() {
  if (dTab === 'body') return renderBody();
  if (dTab === 'pose') return renderPoses();
  $('dGrid').classList.remove('bodyTab');
  const idx = await catalog(), list = idx.tabs[dTab], rows = Math.ceil(list.length / idx.cols), cur = girl.ward.worn[dTab]?.id || null;
  const cell = (id, inner, style = '', title = '') => `<button class="it${id === cur ? ' sel' : ''}" data-id="${id ?? ''}" style="${style}" title="${title}">${inner}</button>`;
  const html = [cell(null, '<span class="none">✕<br>없음</span>')];
  for (const e of EXTRAS[dTab] || []) html.push(cell(e.id, `<span class="ex">${e.icon}</span>`, '', e.name));
  list.forEach((it, i) => {
    const x = (i % idx.cols) / (idx.cols - 1) * 100, y = rows > 1 ? Math.floor(i / idx.cols) / (rows - 1) * 100 : 0;
    html.push(cell(it.f, '', `background-image:url(${thumbUrl(dTab)});background-size:${idx.cols * 100}% auto;background-position:${x}% ${y}%`));
  });
  $('dGrid').innerHTML = html.join('');
  $('dCount').textContent = `${list.length + (EXTRAS[dTab] || []).length}종`;
  renderColors();
}
// 포즈 탭: 눌러서 미리 보기 (저장하지 않는다. 게임 중 포즈는 미션이 정한다)
function renderPoses() {
  $('dGrid').classList.remove('bodyTab');
  $('dGrid').innerHTML = Object.entries(POSES).map(([k, P]) => `<button class="it pose${k === dPose ? ' sel' : ''}" data-pose="${k}" title="${P.name}"><span class="ex">${P.icon}</span><span class="pn">${P.name}</span></button>`).join('');
  $('dCount').textContent = `${Object.keys(POSES).length}종`;
  $('dColors').innerHTML = '<span class="lbl">포즈를 눌러 미리 보기 · 화면을 끌어서 돌려 보기</span>';
}
// 몸 탭: 피부색 예시 + 체형·이목구비 막대
function renderBody() {
  const w = girl.ward, sh = w.shape;
  $('dGrid').classList.add('bodyTab');
  $('dGrid').innerHTML = '<div class="skins"><span class="lbl">피부색</span>' + SKINS.map(c => `<button class="skin" data-skin="${c}" style="background:${c}"></button>`).join('') + '</div>' +
    SHAPES.map(s => `<label class="shape"><span>${s.name}</span><input type="range" data-shape="${s.id}" min="${s.min}" max="${s.max}" step="${(s.max - s.min) / 40}" value="${sh[s.id]}"></label>`).join('') +
    '<button id="shapeReset">체형 원래대로</button>';
  $('dCount').textContent = '';
  renderColors();
}
$('dGrid').addEventListener('input', e => {
  const id = e.target.dataset.shape; if (!id) return;
  girl.ward.setShape(id, +e.target.value); saveOutfit();
});
function renderColors() {
  if (dTab === 'pose') return;
  const w = girl.ward.worn[dTab], pal = girl.ward.palette(dTab);
  const names = dTab === 'body' ? ['피부', '부위 2', '부위 3', '부위 4', '부위 5', '부위 6'] : null;
  $('dColors').innerHTML = !w?.id ? '<span class="lbl">입은 게 없어요</span>' : !pal.length ? '<span class="lbl">불러오는 중…</span>' :
    '<span class="lbl">부위별 색</span>' + pal.map((k, i) => `<label class="sw" title="${names ? names[i] : '부위 ' + (i + 1)}"><input type="color" data-k="${i}" value="${w.colors[i] || k}"></label>`).join('') +
    '<button id="dColReset">원래 색</button>';
}
$('dTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sfx.play('click'); dTab = b.dataset.t; if (dTab !== 'pose' && dPose !== 'stand') { dPose = 'stand'; girl.setPose(POSES.stand.bones); girl.yawT = 0; } renderTabs(); renderGrid(); });
$('dGrid').addEventListener('click', async e => {
  const pr = e.target.closest('[data-preset]');
  if (pr) { if (pr.dataset.preset === preset) return; sfx.play('select'); preset = pr.dataset.preset; localStorage.setItem(PRESET_KEY, preset); spr.all.then(() => spr.show(preset, 'v', false, 1)); renderPresets(); popSay($('dSay')); return; }
  if (e.target.dataset.skin) {   // 피부색 = 몸의 가장 넓은 색(0번)
    sfx.play('select'); girl.ward.recolor('body', '0', e.target.dataset.skin); saveOutfit(); renderColors(); return;
  }
  const pb = e.target.closest('[data-pose]');
  if (pb) { sfx.play('select'); dPose = pb.dataset.pose; const P = POSES[dPose]; girl.setPose(P.bones, P); girl.yaw = girl.yawT; [...$('dGrid').children].forEach(c => c.classList.toggle('sel', c === pb)); return; }
  if (e.target.id === 'shapeReset') { sfx.play('click'); for (const s of SHAPES) girl.ward.setShape(s.id, s.def); saveOutfit(); renderBody(); return; }
  const b = e.target.closest('.it'); if (!b) return; sfx.play('select');
  [...$('dGrid').children].forEach(c => c.classList.toggle('sel', c === b));
  const tab = dTab; await girl.ward.wear(tab, b.dataset.id || null); saveOutfit();
  if (tab === dTab) renderColors();
});
$('dColors').addEventListener('input', e => { if (e.target.dataset.k) { girl.ward.recolor(dTab, e.target.dataset.k, e.target.value); saveOutfit(); } });
$('dColors').addEventListener('click', async e => { if (e.target.id === 'dColReset') { await girl.ward.resetColors(dTab); saveOutfit(); renderColors(); } });
$('dRand').onclick = async () => { sfx.play('click'); await girl.ward.apply(await randomOutfit()); saveOutfit(); renderGrid(); };
$('dReset').onclick = async () => { sfx.play('click'); await girl.ward.apply(await defaultOutfit()); saveOutfit(); renderGrid(); };
$('dZoom').onclick = () => { dZoom = !dZoom; $('dZoom').textContent = dZoom ? '부위 확대 켬' : '전신 보기'; sfx.play('click'); };
$('dDone').onclick = () => { sfx.play('click'); $('dress').classList.add('hidden'); girl.yawT = 0; girl.setPose(POSES.stand.bones); if (mode === 'pro') beginPro(); else showPick(); };
// 드래그로 돌려 보기
let dragX = null;
renderer.domElement.addEventListener('pointerdown', e => { if (state === 'dress') dragX = e.clientX; });
addEventListener('pointermove', e => { if (dragX !== null) { girl.yawT += (e.clientX - dragX) * 0.012; girl.yaw = girl.yawT; dragX = e.clientX; } });
addEventListener('pointerup', () => { dragX = null; });

// ---------- 전문가 모드 (시험 기능, pro.js) ----------
// 카메라 프로 모드 튜토리얼. 매 컷 상황(장소·시간대·날씨·역광·거리·배치·기울기·움직임)이 바뀌고,
// 설정을 맞춰 찍으면 설정마다 "이 상황에 맞는 값과 이유" 를 보여 준다. 점수·시간 제한·장 수 제한 없음
const post = new PRO.ProPost(renderer);
let sc = null, ps = PRO.defaults(), pCtl = 'iso', nSit = 0;
// 전문가 모드 한 판 = 상황 3개 × 사진 1장, 점수는 평균. 장마다 다시 찍기 1번
const PRO_N = 3, PRO_BEST = 'p3-pro-best';
let proRound = [], proCur = null, proRetry = 1;
const proView = () => mode === 'pro' && sc && (state === 'play' || state === 'proRes' || state === 'proEnd');
const proRoll = () => sc.roll0 + PRO.get(ps, 'lvl');
const lensV = () => 2 * Math.atan(18 / (26 * PRO.get(ps, 'zoom')));   // 세로 3:4 프레임의 세로 화각 (26mm 환산 = 1x)
function proCam(W, H) {
  const vf = lensV();
  camera.fov = 2 * Math.atan(Math.tan(vf / 2) * H / frame.h) / D2R; camera.aspect = W / H;
  const pan = PRO.get(ps, 'pan'), h = PRO.get(ps, 'hgt');
  camera.position.set(pan, h, sc.dist); camera.lookAt(pan, 0.85, 0); camera.rotateX(PRO.get(ps, 'tilt') * D2R); camera.rotateZ(proRoll() * D2R);
  camera.setViewOffset(W, H, W / 2 - frame.x, H / 2 - frame.y, W, H);
  camera.updateProjectionMatrix();
}
function proFx() { return PRO.effects(sc, ps, frame.h / (2 * sc.dist * Math.tan(lensV() / 2)), frame.h); }
function applyScene() {
  setPlace(sc.placeIdx); sfx.bgm(place.bgm);   // 상황의 장소가 바뀌면 곡도 바뀐다
  const indoor = sc.weather === 'in', T = sc.time;
  const bg = indoor || T === 'night' ? place.bg : T === 'sunset' ? (sc.weather === 'clear' ? 0xe8956a : 0xa08a90) : { clear: 0x8fc0ff, cloudy: 0xaeb8c6, snow: 0xc3ccd8 }[sc.weather];
  setSky(bg);
  hemi.color.set(0xffffff); hemi.groundColor.set(0x6a5a50);   // 조명 색은 후처리(색온도)에서 입힌다
  hemi.intensity = indoor ? (T === 'day' ? 2.0 : 1.5) : T === 'day' ? 2.1 : T === 'sunset' ? 1.3 : 1.0;
  dir.intensity = indoor ? 0.6 : T === 'night' ? 0.35 : sc.weather === 'clear' ? (sc.backlit ? 1.4 : 2.4) : 0.9;
  dir.position.set(sc.backlit ? -2 : 4, T === 'sunset' ? 3 : 8, sc.backlit ? -8 : 6);
  stage.group.scale.x = sc.mirror ? -1 : 1;   // 건물 배치 좌우 반전
  stage.group.traverse(o => { if (o.userData.snow) o.visible = sc.weather === 'snow'; });
  syncShadowDir(); bakeShadow();
  girl.x = girl.xT = sc.girlX; director.force = sc.pose; director.queue = []; director.cur = null;
}
function restoreNormal() {
  mode = 'normal'; sc = null; director.force = null; director.queue = []; director.cur = null; girl.x = girl.xT = 0;
  hemi.color.copy(LIGHT0.hemiC); hemi.groundColor.copy(LIGHT0.hemiG); dir.intensity = LIGHT0.dirI; dir.position.copy(LIGHT0.dirP); syncShadowDir(); bakeShadow();
  for (const b of Object.values(built)) { b.group.scale.x = 1; b.group.traverse(o => { if (o.userData.snow) o.visible = true; }); }
  $('pro').classList.add('hidden'); $('proRes').classList.add('hidden'); $('proEnd').classList.add('hidden');
  setPlace(placeIdx);
}
function beginPro() {
  mode = 'pro'; shots = []; nSit = 0; proRound = []; $('proEnd').classList.add('hidden');
  for (const w of walkers) scene.remove(w.model);
  walkers = [];
  for (const id of ['title', 'pick', 'end', 'hud']) $(id).classList.add('hidden');
  $('pro').classList.remove('hidden');
  proChips(); nextScenario();
}
function nextScenario() {
  sc = PRO.makeScenario(PLACES); applyScene(); nSit++; proRetry = 1; proCur = null;
  $('proRes').classList.add('hidden'); state = 'play';
  $('proSit').innerHTML = `<b>📷 상황 ${nSit}/${PRO_N}</b> ${place.short} · ${PRO.TIME_NAME[sc.time]} · ${PRO.WEATHER_NAME[sc.weather]}${sc.backlit ? ' · 🔆 역광' : ''}${sc.motion ? ' · 🦘 점프 중' : ''}<br>조명: ${sc.light} · 인물까지 약 ${Math.round(sc.dist * 2) / 2}m`;
  proSel(pCtl); layout();
}
function proChips() {
  $('proChips').innerHTML = PRO.CTRL.map(c => `<button data-c="${c.id}"><span>${c.name}</span><b></b></button>`).join('');
}
function proSel(id) {
  pCtl = id; const c = PRO.CTRL.find(x => x.id === id), r = $('proRange');
  if (c.vals) Object.assign(r, { min: 0, max: c.vals.length - 1, step: 1 }); else Object.assign(r, { min: c.min, max: c.max, step: c.step });
  r.value = ps[id];
  $('proGuide').innerHTML = `<b>💡 ${c.name}</b> ${PRO.GUIDE[id]}`;
  proHud(); layout();
}
function proHud() {
  for (const b of $('proChips').children) { const c = PRO.CTRL.find(x => x.id === b.dataset.c); b.querySelector('b').textContent = c.fmt(PRO.val(c, ps[c.id])); b.classList.toggle('on', c.id === pCtl); }
  const c = PRO.CTRL.find(x => x.id === pCtl); $('proVal').textContent = c.fmt(PRO.val(c, ps[pCtl]));
  const m = PRO.meter(sc, ps), mc = Math.max(-3, Math.min(3, m));
  $('proNeedle').style.left = `${(mc + 3) / 6 * 100}%`;
  $('proEv').textContent = `${m > 0 ? '+' : ''}${m.toFixed(1)}`;
  $('proEv').className = Math.abs(m - (sc.backlit ? 1 : 0)) <= 0.35 ? 'good' : Math.abs(m) <= 1.2 ? 'mid' : 'bad';
}
// 화면 가운데 수평계: 카메라 기울기만큼 기운 선, 1° 이내면 초록
function drawLevel() {
  const r = proRoll(), L = frame.w * 0.22, a = r * D2R;
  ctx.save(); ctx.translate(frame.x, frame.y);
  ctx.strokeStyle = Math.abs(r) <= 1 ? '#5dff6a' : '#ffd34a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-L - 14, 0); ctx.lineTo(-L, 0); ctx.moveTo(L, 0); ctx.lineTo(L + 14, 0); ctx.stroke();
  ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(L, 0); ctx.stroke();
  ctx.restore();
}
// 한 장 채점: 밝기·색감·초점·흔들림·구도·수평 (pro.js grade)
function proShot() {
  const img = capture(), Fr = F(), G = gRect();
  const g = PRO.grade(sc, ps, { fx: proFx(), comp: composition(), size: G.h / Fr.h, roll: proRoll(), frameH: frame.h });
  proCur = { img, ...g, set: PRO.CTRL.filter(c => !['pan', 'lvl', 'tilt'].includes(c.id)).map(c => `${c.name} ${c.fmt(PRO.val(c, ps[c.id]))}`).join(' · ') };
  shots.push(1); flash = 1; sfx.play('shutter');
  state = 'proRes'; guardTap($('proRes'));
  $('proResImg').src = img;
  $('proResScore').textContent = `상황 ${nSit}/${PRO_N} · ${g.score}점`;
  $('proResTags').innerHTML = g.items.map(i => `<span class="${i.pts >= i.max ? 'good' : 'bad'}">${i.name} <b>${i.pts}/${i.max}</b></span>`).join('');
  const tips = g.items.filter(i => i.tip).sort((x, y) => (y.max - y.pts) - (x.max - x.pts)).slice(0, 2);
  $('proResTip').innerHTML = tips.length ? tips.map(i => `💡 ${i.tip}`).join('<br>') : '✨ 완벽해요! 장인의 한 장.';
  $('proResSet').textContent = proCur.set;
  $('proAgain').hidden = proRetry <= 0;
  $('proAgain').textContent = `↩ 다시 찍기 (${proRetry}번 남음)`;
  $('proNext').textContent = nSit >= PRO_N ? '이 사진으로 · 결과 보기 ▶' : '이 사진으로 ▶';
  $('proRes').classList.remove('hidden');
}
// 3장 결과: 평균 점수 + 최고 기록
function proFinish() {
  const avg = Math.round(proRound.reduce((a, r) => a + r.score, 0) / proRound.length);
  const best = Math.max(avg, +(localStorage.getItem(PRO_BEST) || 0)); localStorage.setItem(PRO_BEST, best);
  const title = avg >= 95 ? '사진 장인' : avg >= 85 ? '프로 작가' : avg >= 70 ? '꽤 하는 사람' : avg >= 50 ? '수습 작가' : '아직 연습 중';
  $('proEndTitle').textContent = `평균 ${avg}점 · ${title}`;
  $('proEndSub').textContent = `최고 기록 ${best}점${avg >= best && proRound.length ? ' · 새 기록!' : ''}`;
  $('proEndList').innerHTML = proRound.map((r, i) => `<div class="pe"><img src="${r.img}" alt=""><b>${i + 1}. ${r.score}점</b><small>${r.items.filter(x => x.pts < x.max).map(x => `${x.name} ${x.pts}/${x.max}`).join(' · ') || '만점'}</small></div>`).join('');
  state = 'proEnd'; $('proEnd').classList.remove('hidden'); guardTap($('proEnd')); sfx.play('clear');
}
$('proChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sfx.play('click'); proSel(b.dataset.c); } });
$('proRange').addEventListener('input', e => { ps[pCtl] = +e.target.value; proHud(); });
$('proShutter').addEventListener('pointerdown', e => { e.preventDefault(); shoot(); });
$('proNext').onclick = () => { sfx.play('click'); if (proCur) proRound.push(proCur); $('proRes').classList.add('hidden'); if (nSit >= PRO_N) proFinish(); else nextScenario(); };
$('proAgain').onclick = () => { if (proRetry <= 0) return; sfx.play('click'); proRetry--; proCur = null; $('proRes').classList.add('hidden'); state = 'play'; };
$('proEndAgain').onclick = () => { sfx.play('click'); beginPro(); };
$('proEndQuit').onclick = () => { sfx.play('click'); $('proEnd').classList.add('hidden'); restoreNormal(); state = 'ready'; $('title').classList.remove('hidden'); sfx.bgm(TITLE_BGM); };
$('proQuit').onclick = () => { sfx.play('click'); restoreNormal(); state = 'ready'; $('title').classList.remove('hidden'); sfx.bgm(TITLE_BGM); };

// ---------- 입력 ----------
$('shutter').addEventListener('pointerdown', e => { e.preventDefault(); shoot(); });
addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); shoot(); } });
$('startBtn').onclick = () => { sfx.unlock(); sfx.play('click'); if (mode === 'pro') restoreNormal(); showDress(); };
$('proBtn').onclick = () => { sfx.unlock(); sfx.play('click'); mode = 'pro'; showDress(); };
$('dressBtn').onclick = () => { sfx.play('click'); showDress(); };
$('goBtn').onclick = () => { sfx.play('click'); setPlace(placeIdx); begin(); };
$('retry').onclick = () => begin();
$('change').onclick = () => showPick();
mountSoundPanel($('mute'));
const backA = document.querySelector('.back');
function goBack() {
  sfx.play('click');
  if (!$('zoom').hidden) { $('zoom').hidden = true; return; }
  if (!$('viewer').classList.contains('hidden')) { $('viewer').classList.add('hidden'); return; }
  if (!$('pick').classList.contains('hidden')) showDress();
  else if (!$('end').classList.contains('hidden')) { $('end').classList.add('hidden'); showPick(); }
  else if (mode === 'pro' && state !== 'dress') { restoreNormal(); state = 'ready'; $('title').classList.remove('hidden'); sfx.bgm(TITLE_BGM); }
  else if (!$('dress').classList.contains('hidden')) { $('dress').classList.add('hidden'); girl.yawT = 0; girl.setPose(POSES.stand.bones); state = 'ready'; if (mode === 'pro') restoreNormal(); $('title').classList.remove('hidden'); sfx.bgm(TITLE_BGM); }
  else if (state === 'play') { for (const w of walkers) scene.remove(w.model); walkers = []; $('hud').classList.add('hidden'); state = 'ready'; showPick(); }
  layout(); syncBack();
}
function syncBack() { backA.textContent = !$('title').classList.contains('hidden') ? '← 목록' : '← 뒤로'; }
backA.addEventListener('click', e => { if (backA.textContent === '← 목록') return; e.preventDefault(); goBack(); });
setInterval(syncBack, 300);

// 인물 사진 배경 흐림의 초점: 카메라에서 여자친구 머리까지 거리
const _hp = new THREE.Vector3();
function focusDist() { if (use2d()) return spr.headWorld().distanceTo(camera.position); const h = girl?.bones.Head; return h ? h.getWorldPosition(_hp).distanceTo(camera.position) : 6; }

// ---------- 루프 ----------
const clock = new THREE.Clock();
// ?fps: 휴대폰에서 프레임 측정용 (초당 프레임 · 가장 느린 프레임 ms)
const fpsEl = params.has('fps') ? Object.assign(document.createElement('div'), { style: 'position:fixed;left:4px;bottom:4px;z-index:99;font:11px monospace;color:#0f0;background:#000a;padding:2px 4px;pointer-events:none' }) : null;
if (fpsEl) phone.appendChild(fpsEl);
const fpsS = { n: 0, t: performance.now(), last: performance.now(), worst: 0 };
function fpsTick() {
  const now = performance.now(); fpsS.worst = Math.max(fpsS.worst, now - fpsS.last); fpsS.last = now; fpsS.n++;
  if (now - fpsS.t >= 1000) { fpsEl.textContent = `${Math.round(fpsS.n * 1000 / (now - fpsS.t))} fps · 최악 ${fpsS.worst.toFixed(0)}ms · ${LOW ? '폰' : 'PC'} ${renderer.getPixelRatio()}x`; fpsS.n = 0; fpsS.t = now; fpsS.worst = 0; }
}
function loop() {
  if (fpsEl) fpsTick();
  const dt = Math.min(0.05, clock.getDelta()), now = clock.elapsedTime;
  if (state === 'play' && mode === 'pro') proHud();
  else if (state === 'play') {
    t += dt;
    if (t >= TIME || (film <= 0 && !pendingShot)) end();
    spawnT -= dt;
    if (spawnT <= 0) { spawnWalker(); spawnT = place.spawn[0] + Math.random() * (place.spawn[1] - place.spawn[0]); }
    if ((bgT -= dt) <= 0) { bgT = 0.8 + Math.random() * 1.2; if (walkers.filter(w => w.bg).length < BG_N) spawnWalker(true); }
    hud();
    if ((idleT += dt) > 7) { idleT = 2.5; say(pickL(IDLE_LINES), 1.8); }
  }
  if (spr) { const on = use2d(); spr.root.visible = on; girl.root.visible = !on; }   // 타이틀부터 2D (전문가 모드만 3D)
  if (state === 'dress') { if (use2d()) spr.update(dt, 0); girl.update(dt); dressCam(1 - Math.exp(-6 * dt)); camera.updateProjectionMatrix(); }
  else if (director) director.update(dt, state === 'play' ? mission : null);
  updateWalkers(dt);
  if (stage && stage.update(now, dt) && state === 'play' && mode === 'normal') sfx.play('select', { vol: 0.5, rate: 1.4 });
  reactT -= dt;
  if (proView()) { proCam(innerWidth, innerHeight); post.render(scene, camera, proFx(), sc.dist, renderer.getPixelRatio()); }
  else look.render(scene, camera, frame, renderer.getPixelRatio(), focusDist());
  if (pendingShot && mode === 'pro') { pendingShot = false; proShot(); }
  else if (pendingShot) {
    pendingShot = false; film--;
    const img = capture(), r = judge();
    shots.push({ img, ...r });
    say(r.react, 1.6); flash = 1; idleT = 0;
    sfx.play('shutter');
    $('strip').insertAdjacentHTML('afterbegin', `<img src="${img}" title="${r.score}점">`);
    while ($('strip').children.length > 3) $('strip').lastChild.remove();
    $('hint').textContent = `${r.score}점 · ${r.notes.filter(n => !n.ok).map(n => `${n.k} −${n.max - n.pts}`).join(' · ') || '완벽!'}`;
    if (r.score >= 60) newMission();
  }
  flash = Math.max(0, flash - dt * 4);
  drawUi();
  requestAnimationFrame(loop);
}

// ---------- 시작 ----------
(async () => {
  layout();
  $('loading').textContent = '데이트 장소 준비 중…';
  const gfG = await load(GF_ID);
  await Promise.all(PROP_IDS.map(load));
  // 장소 3곳을 만들고 각각 썸네일을 찍어 둔다
  for (const p of PLACES) { const b = buildPlace(p.id, put); scene.add(b.group); built[p.id] = b; }
  girl = new Girl(gfG); scene.add(girl.root);
  syncShadowDir();
  spr = new Sprite2D(); scene.add(spr.root); await spr.ready; spr.show(preset, 'think', true);
  director = new Director(girl);
  if (!SPRITE_ON) {   // 3D 옷 조각은 ?sprite=0 (예전 3D) 일 때만 받는다
    try { await girl.ward.apply(JSON.parse(localStorage.getItem(OUTFIT_KEY)) || await defaultOutfit()); }
    catch { await girl.ward.apply(await defaultOutfit()); }
  }
  makeThumbs();
  setPlace(placeIdx);   // 공유 링크로 들어오면 친구가 찍은 장소부터
  if (params.has("debug")) window.__dbg = { photoCard: s => makePhotoCard(s), shots: () => shots, scene, camera, built, THREE, girl, spr: () => spr, look, renderer, PRO, pro: () => ({ sc, ps }), comp: () => ({ F: F(), G: gRect(), c: composition() }), proHud: () => proHud() };
  walkerTemplates = await Promise.all(WALKER_IDS.map(load));
  for (const t of walkerTemplates) muteColors(t.scene);
  sfx.preload(['shutter', 'click', 'select', 'clear']);
  $('loading').textContent = ''; $('startBtn').disabled = false; $('proBtn').disabled = false;
  state = 'ready';
  sfx.bgm(TITLE_BGM);   // 자동재생 정책: 소리는 첫 터치 때 난다
  addEventListener('pointerdown', () => sfx.unlock(), { once: true });
  loop();
})();

function makeThumbs() {
  const keep = placeIdx;
  for (let i = 0; i < PLACES.length; i++) {
    setPlace(i); built[PLACES[i].id].reset(); built[PLACES[i].id].update(0, 0.016);
    girl.setPose(POSES.v.bones, POSES.v); for (let k = 0; k < 40; k++) girl.update(0.05);
    if (SPRITE_ON) { girl.root.visible = false; spr.root.visible = true; spr.show(preset, 'v', true, 1); spr.update(0, girl.x); }
    look.render(scene, camera, frame, renderer.getPixelRatio(), focusDist());
    const c = document.createElement('canvas'), pr = renderer.getPixelRatio(); c.width = 180; c.height = 240;
    c.getContext('2d').drawImage(renderer.domElement, (frame.x - frame.w / 2) * pr, (frame.y - frame.h / 2) * pr, frame.w * pr, frame.h * pr, 0, 0, 180, 240);
    built[PLACES[i].id].thumb = c.toDataURL('image/jpeg', 0.8);
  }
  setPlace(keep);
  girl.root.visible = true; spr.root.visible = false;
}

// ---------- 타이틀 로고 연출 ----------
// 제목 그대로: 뷰파인더가 잡히고(모서리) → 삐·끗·하·면이 떨어지는데 "끗"이 삐끗 미끄러졌다 일어선다
// → 찰칵(플래시+셔터음) → B·컷이 흔들린 채 비뚤게 튀어나온다(B컷) → 눈송이. REC 점은 계속 깜빡. 그 뒤엔 글자가 살랑살랑
function buildLogo() {
  const box = $('logoArt'); if (!box || box.childElementCount) return;
  const P = (v, t) => `${(v / t * 100).toFixed(3)}%`;
  const A = {   // [애니메이션, 시작(초), 길이(초), 반복 애니메이션]
    corner_tl: ['lgCorner', 0.0, 0.45], corner_tr: ['lgCorner', 0.06, 0.45], corner_bl: ['lgCorner', 0.12, 0.45], corner_br: ['lgCorner', 0.18, 0.45],
    dot: ['lgTwIn', 0.35, 0.3, 'lgBlink 1.1s steps(1) infinite'], rec_txt: ['lgFade', 0.4, 0.3],
    g_bbi: ['lgDrop', 0.5, 0.55, 'lgBob 2.8s ease-in-out infinite'], g_kkeut: ['lgSlip', 0.65, 1.05, 'lgBob 2.6s ease-in-out infinite'],
    g_ha: ['lgDrop', 0.8, 0.55, 'lgBob 3s ease-in-out infinite'], g_myeon: ['lgDrop', 0.95, 0.55, 'lgBob 2.7s ease-in-out infinite'],
    g_B: ['lgPop', 1.6, 0.7, 'lgBob 2.4s ease-in-out infinite'], g_cut: ['lgPop', 1.75, 0.7, 'lgBob 2.9s ease-in-out infinite'],
    snow_1: ['lgTwIn', 2.0, 0.5, 'lgTw 2.6s ease-in-out infinite'], snow_2: ['lgTwIn', 2.1, 0.5, 'lgTw 3s ease-in-out infinite'],
    snow_3: ['lgTwIn', 2.2, 0.5, 'lgTw 2.3s ease-in-out infinite'], snow_4: ['lgTwIn', 2.3, 0.5, 'lgTw 2.8s ease-in-out infinite'],
  };
  const FROM = { corner_tl: [-60, -60], corner_tr: [60, -60], corner_bl: [-60, 60], corner_br: [60, 60] };
  const ROT = { g_bbi: '-1.5deg', g_kkeut: '2deg', g_ha: '-1deg', g_myeon: '1.5deg', g_B: '-2.5deg', g_cut: '2deg' };
  box.innerHTML = LOGO.layers.map(l => {
    const [an, d, du, idle] = A[l.id] || ['lgFade', 0, 0.4], f = FROM[l.id];
    const anim = `${an} ${du}s cubic-bezier(.3,.7,.4,1) ${d}s both${idle ? `, ${idle.replace(/ (ease-in-out|steps\(\d\)) infinite/, ` $1 ${(d + du).toFixed(2)}s infinite`)}` : ''}`;
    const vars = (f ? `--fx:${f[0]}%;--fy:${f[1]}%;` : '') + (ROT[l.id] ? `--r:${ROT[l.id]};` : '');
    return `<img src="assets/logo/${l.id}.webp" alt="" style="left:${P(l.x, LOGO.w)};top:${P(l.y, LOGO.h)};width:${P(l.w, LOGO.w)};height:${P(l.h, LOGO.h)};${vars}animation:${anim}">`;
  }).join('');
  // 찰칵: 플래시(CSS)와 같은 순간 셔터음 (소리가 아직 잠겨 있으면 조용히 넘어간다)
  setTimeout(() => { if (!$('title').classList.contains('hidden')) sfx.play('shutter', { vol: 0.8 }); }, 1550);
}
buildLogo();   // 모델을 받는 동안에도 로고 연출이 바로 시작되게

function popSay(el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
