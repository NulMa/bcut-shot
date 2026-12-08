// 3. 여자친구 인생샷 — polyfork 캐릭터 + 뼈 포즈 + 프레임 조준 타이밍 셔터
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { POSES, CROUCH, MISSION_POOL, TIER_SCORE } from './poses.js';

const params = new URLSearchParams(location.search);
const LAB = params.has('lab');
const FILM = 5, TIME = 50;
const D2R = Math.PI / 180;
const GF_ID = 'diner-waitress-60f6a1';
const WALKER_IDS = ['slot-tourist-08b37d', 'skate-filmer-b9d393', 'hiker-visitor-d10aa5', 'family-road-tripper-247570'];

// ---------- 렌더러 / 씬 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.domElement.id = 'gl';
document.body.prepend(renderer.domElement);
const ui = document.getElementById('c');
const ctx = ui.getContext('2d');

const scene = new THREE.Scene();
const SKY0 = new THREE.Color(0x1b2140), SKY1 = new THREE.Color(0xf0a070);
scene.background = SKY0.clone();
const camera = new THREE.PerspectiveCamera(LAB ? 55 : 45, innerWidth / innerHeight, 0.1, 300);
camera.position.set(0, 1.6, LAB ? 12 : 8.5);
camera.lookAt(0, LAB ? 1.2 : 1.3, 0);

const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a60, 1.6);
const dir = new THREE.DirectionalLight(0xfff0dd, 2.0);
dir.position.set(4, 8, 6); dir.castShadow = true;
dir.shadow.mapSize.set(1024, 1024);
Object.assign(dir.shadow.camera, { left: -12, right: 12, top: 8, bottom: -4 });
scene.add(hemi, dir);

const sand = new THREE.Mesh(new THREE.PlaneGeometry(80, 16), new THREE.MeshLambertMaterial({ color: 0xd8c49a }));
sand.rotation.x = -Math.PI / 2; sand.position.z = 3; sand.receiveShadow = true; scene.add(sand);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 120), new THREE.MeshBasicMaterial({ color: 0x24507e }));
sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.01, -65); scene.add(sea);
const sun = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd860, fog: false }));
sun.position.set(14, -6, -120); scene.add(sun);
const glint = new THREE.Mesh(new THREE.PlaneGeometry(6, 60), new THREE.MeshBasicMaterial({ color: 0xffd860, transparent: true, opacity: 0.25 }));
glint.rotation.x = -Math.PI / 2; glint.position.set(9, 0.005, -60); scene.add(glint);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  ui.width = innerWidth * devicePixelRatio; ui.height = innerHeight * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  const fw = Math.min(innerWidth * 0.42, innerHeight * 0.5 * 4 / 3);
  frame.w = fw; frame.h = fw * 3 / 4;
}
const frame = { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0 };
addEventListener('resize', resize);
resize();

// ---------- 로딩 ----------
const loader = new GLTFLoader();
const load = id => loader.loadAsync(`assets/${id}.glb`);

function boneMap(root) {
  const m = {};
  root.traverse(o => { if (o.isBone && !m[o.name]) m[o.name] = o; });
  return m;
}

// ---------- 여자친구 리그 ----------
class Girl {
  constructor(gltf) {
    this.model = SkeletonUtils.clone(gltf.scene);
    this.model.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
      if (/hat|righthand/i.test(o.name)) o.visible = false;   // 웨이트리스 모자·커피포트 숨김
    });
    this.bones = boneMap(this.model);
    this.hipH = this.bones.Hips.position.y;
    this.root = new THREE.Group();
    this.pivot = new THREE.Group();
    this.pivot.position.y = this.hipH;
    this.model.position.y = -this.hipH;
    this.pivot.add(this.model); this.root.add(this.pivot);
    // 발목 높이 (접지 기준)
    this.model.updateMatrixWorld(true);
    this.footY = this.bones.LeftFoot.getWorldPosition(new THREE.Vector3()).y;
    this.targets = {};          // boneName -> Quaternion
    this.flip = 0; this.flipT = 0;
    this.yaw = 0; this.yawT = 0;
    this.lift = 0;              // 점프 높이
    this.ground = 0;            // 접지 보정
    this.blinkT = 2; this.eyes = true;
    this.setPose(POSES.stand.bones);
  }
  setPose(bones, extra = {}) {
    this.targets = {};
    for (const [name, [x, y, z]] of Object.entries(bones)) {
      if (this.bones[name]) this.targets[name] = new THREE.Quaternion().setFromEuler(new THREE.Euler(x * D2R, y * D2R, z * D2R));
    }
    this.flipT = (extra.flip || 0) * D2R;
    this.yawT = (extra.rootYaw || 0) * D2R;
  }
  update(dt, rate = 12) {
    const k = 1 - Math.exp(-rate * dt);
    const I = new THREE.Quaternion();
    for (const [name, b] of Object.entries(this.bones)) {
      if (name.startsWith('Face_') || name === 'Hips' && !this.targets.Hips) { if (name === 'Hips') b.quaternion.slerp(I, k); continue; }
      b.quaternion.slerp(this.targets[name] || I, k);
    }
    this.flip += (this.flipT - this.flip) * k;
    this.yaw += (this.yawT - this.yaw) * k;
    this.pivot.rotation.z = this.flip;
    this.root.rotation.y = this.yaw;
    // 눈 깜빡임
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.eyes = !this.eyes; this.blinkT = this.eyes ? 1.2 + Math.random() * 2.5 : 0.2; }
    for (const n of ['Face_EyeL', 'Face_EyeR']) if (this.bones[n]) this.bones[n].scale.y = this.eyes ? 1 : 0.1;
    // 접지: 가장 낮은 발/손이 발목 높이에 오도록
    this.pivot.position.y = this.hipH + this.ground + this.lift;
    this.root.updateMatrixWorld(true);
    let minY = Infinity;
    const v = new THREE.Vector3();
    for (const n of ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'Head', 'LeftLeg', 'RightLeg']) {
      if (!this.bones[n]) continue;
      minY = Math.min(minY, this.bones[n].getWorldPosition(v).y - this.root.position.y);
    }
    const want = this.ground + (this.footY - (minY - this.lift));
    this.ground += (want - this.ground) * (1 - Math.exp(-20 * dt));
    this.pivot.position.y = this.hipH + this.ground + this.lift;
  }
  // 화면상 박스 (뼈 위치 기반 + 여유)
  screenRect() { return rectOf(this.root, this.bones, 0.18); }
}

function rectOf(root, bones, padM) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z = 0, n = 0;
  for (const b of Object.values(bones)) {
    if (b.name.startsWith('Face_')) continue;
    b.getWorldPosition(v);
    z += v.distanceTo(camera.position); n++;
    v.project(camera);
    const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  const pad = padM / (2 * (z / n) * Math.tan(camera.fov * D2R / 2)) * innerHeight;
  return { x: x0 - pad, y: y0 - pad * 1.6, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2.2 };
}

// ---------- 포즈 시퀀서 ----------
class Director {
  constructor(girl) { this.g = girl; this.queue = []; this.pose = 'stand'; this.t = 0; }
  get airborne() { return this.g.lift > 0.05; }
  next(missionId) {
    const all = Object.keys(POSES).filter(k => k !== this.pose);
    const id = missionId && missionId !== this.pose && Math.random() < 0.35 ? missionId : all[Math.floor(Math.random() * all.length)];
    const P = POSES[id];
    const steps = [];
    if (P.air) {
      steps.push({ pose: 'crouch', dur: 0.4 });
      steps.push({ pose: id, dur: 0.85, jump: 0.9 });
      steps.push({ pose: 'crouch', dur: 0.22 });
      steps.push({ pose: 'stand', dur: 0.5 });
    } else if (P.flip) {
      steps.push({ pose: id, dur: 1.4 + Math.random() * 0.6 });
      steps.push({ pose: 'stand', dur: 0.6 });
    } else {
      steps.push({ pose: id, dur: 1.3 + Math.random() * 1.2 });
    }
    this.queue = steps;
  }
  update(dt, missionId) {
    if (!this.cur || this.t >= this.cur.dur) {
      if (!this.queue.length) this.next(missionId);
      this.cur = this.queue.shift(); this.t = 0;
      if (this.cur.pose === 'crouch') this.g.setPose(CROUCH.bones);
      else { this.g.setPose(POSES[this.cur.pose].bones, POSES[this.cur.pose]); }
      this.pose = this.cur.pose;
    }
    this.t += dt;
    if (this.cur.jump) { const u = this.t / this.cur.dur; this.g.lift = Math.max(0, 4 * this.cur.jump * u * (1 - u)); }
    else this.g.lift = 0;
    this.g.update(dt, this.cur.jump ? 22 : 12);
  }
}

// ---------- 행인 ----------
let walkerTemplates = [];
let walkers = [];
function halfWidthAt(z) { return Math.tan(camera.fov * D2R / 2) * (camera.position.z - z) * camera.aspect; }
function spawnWalker() {
  const t = walkerTemplates[Math.floor(Math.random() * walkerTemplates.length)];
  const model = SkeletonUtils.clone(t.scene);
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const near = Math.random() < 0.35;
  const z = near ? 3.0 + Math.random() * 0.8 : -2.5 - Math.random() * 1.5;
  const dirX = Math.random() < 0.5 ? 1 : -1;
  const hw = halfWidthAt(z) + 1.2;
  model.position.set(-dirX * hw, 0, z);
  model.rotation.y = dirX * Math.PI / 2;
  const mixer = new THREE.AnimationMixer(model);
  const walk = mixer.clipAction(t.animations.find(a => a.name === 'Walk'));
  const idle = mixer.clipAction(t.animations.find(a => a.name === 'Idle'));
  const speed = 1.0 + Math.random() * 0.6;
  walk.timeScale = speed / 1.01; walk.play();
  scene.add(model);
  walkers.push({ model, mixer, walk, idle, dirX, speed, hw, bones: boneMap(model),
    stopAt: Math.random() < 0.25 ? (Math.random() - 0.5) * hw : null, stopT: 1.5 + Math.random() * 2, stopped: false });
}
function updateWalkers(dt) {
  for (const w of walkers) {
    if (w.stopAt !== null && !w.stopped && Math.abs(w.model.position.x - w.stopAt) < 0.1) {
      w.stopped = true; w.walk.fadeOut(0.25); w.idle.reset().fadeIn(0.25).play();
      w.model.rotation.y = 0;                       // 바다 보며 셀카
    }
    if (w.stopped && w.stopT > 0) {
      w.stopT -= dt;
      if (w.stopT <= 0) { w.idle.fadeOut(0.25); w.walk.reset().fadeIn(0.25).play(); w.model.rotation.y = w.dirX * Math.PI / 2; }
    } else w.model.position.x += w.dirX * w.speed * dt;
    w.mixer.update(dt);
  }
  walkers = walkers.filter(w => {
    if (Math.abs(w.model.position.x) > w.hw + 0.5) { scene.remove(w.model); return false; }
    return true;
  });
}

// ---------- 게임 상태 ----------
let girl, director, mission, t = 0, film = FILM, shots = [], state = 'loading', spawnT = 1, pendingShot = false, react = '', reactT = 0, flash = 0, toastT;
const aim = { x: innerWidth / 2, y: innerHeight / 2 };

function newMission() {
  mission = MISSION_POOL[Math.floor(Math.random() * MISSION_POOL.length)];
  const p = POSES[mission];
  document.getElementById('mission').innerHTML = `미션: <b>${p.icon} ${p.name}</b> <small>(${['', '기본', '점프', '아크로'][p.tier]} +${TIER_SCORE[p.tier]})</small> + 🌅 해 + 행인 ✕`;
}

addEventListener('pointermove', e => { aim.x = e.clientX; aim.y = e.clientY; });
renderer.domElement.addEventListener('pointerdown', e => { aim.x = e.clientX; aim.y = e.clientY; if (e.pointerType === 'mouse') shoot(); });
ui.addEventListener('pointerdown', e => { aim.x = e.clientX; aim.y = e.clientY; if (e.pointerType === 'mouse') shoot(); });
document.getElementById('shutter').addEventListener('pointerdown', e => { e.preventDefault(); shoot(); });
addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); shoot(); } });
function shoot() { if (state === 'play' && film > 0 && !pendingShot) pendingShot = true; }

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

function judge() {
  const F = { x: frame.x - frame.w / 2, y: frame.y - frame.h / 2, w: frame.w, h: frame.h };
  const G = girl.screenRect();
  const notes = []; let s = 0;
  if (!overlap(F, G)) return { score: 0, notes: ['여친이 없어요…'], react: '어디 찍어?' };
  if (inside(G, F)) {
    s += 25;
    const cx = G.x + G.w / 2;
    if (Math.abs(cx - (F.x + F.w / 3)) < F.w * 0.12 || Math.abs(cx - (F.x + F.w * 2 / 3)) < F.w * 0.12) { s += 10; notes.push('삼분할 +10'); }
  } else { s += 5; notes.push('잘림'); }
  if (!girl.eyes) { s -= 25; notes.push('눈 감음!'); }
  const P = POSES[director.pose] || {};
  if (director.pose === mission) {
    const bonus = TIER_SCORE[P.tier];
    if (P.air) {
      // 점프는 최고점 근처일수록 만점
      const peak = 1 - Math.min(1, Math.abs(director.t / director.cur.dur - 0.5) * 2.5);
      const b = Math.round(bonus * (0.5 + 0.5 * peak));
      s += b; notes.push(`${P.name} +${b}${peak > 0.8 ? ' (최고점!)' : ''}`);
    } else { s += bonus; notes.push(`${P.name} +${bonus}`); }
  } else notes.push(`미션 포즈 아님 (${P.name || '준비 중'})`);
  const sp = sun.position.clone().project(camera);
  const sx = (sp.x + 1) / 2 * innerWidth, sy = (1 - sp.y) / 2 * innerHeight;
  if (sun.position.y > -2.5 && sx > F.x && sx < F.x + F.w && sy > F.y && sy < F.y + F.h) { s += 20; notes.push('해 +20'); } else notes.push('해 없음');
  let bombs = 0, block = false;
  for (const w of walkers) {
    const R = rectOf(w.model, w.bones, 0.15);
    if (overlap(R, F)) bombs++;
    if (w.model.position.z > 0 && overlap(R, G)) block = true;
  }
  if (block) { s -= 40; notes.push('행인이 가림!! -40'); }
  else if (bombs) { s -= 15 * bombs; notes.push(`행인 ${bombs}명 -${15 * bombs}`); }
  else { s += 10; notes.push('깨끗 +10'); }
  s = Math.max(0, Math.min(100, s));
  const r = s >= 85 ? '와 인생샷이다!!' : s >= 60 ? '오 괜찮은데?' : s >= 30 ? '음… 다시' : '이게 뭐야!';
  return { score: s, notes, react: r };
}

function capture() {
  const pr = renderer.getPixelRatio();
  const c = document.createElement('canvas');
  c.width = Math.round(frame.w * pr); c.height = Math.round(frame.h * pr);
  c.getContext('2d').drawImage(renderer.domElement, (frame.x - frame.w / 2) * pr, (frame.y - frame.h / 2) * pr, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}

function drawUi() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  if (state === 'play') {
    const { x, y, w, h } = frame;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, innerWidth, y - h / 2); ctx.fillRect(0, y + h / 2, innerWidth, innerHeight);
    ctx.fillRect(0, y - h / 2, x - w / 2, h); ctx.fillRect(x + w / 2, y - h / 2, innerWidth, h);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(x - w / 2 + w * i / 3, y - h / 2); ctx.lineTo(x - w / 2 + w * i / 3, y + h / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2 + h * i / 3); ctx.lineTo(x + w / 2, y - h / 2 + h * i / 3); ctx.stroke();
    }
  }
  if (girl && state !== 'loading') {
    // 머리 위 포즈 아이콘 + 반응
    const G = girl.screenRect();
    const P = POSES[director.pose];
    ctx.textAlign = 'center';
    ctx.font = '26px sans-serif';
    ctx.fillText(director.pose === 'crouch' ? '💨' : P.icon, G.x + G.w + 18, G.y + 20);
    if (reactT > 0) { ctx.font = 'bold 18px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(react, G.x + G.w / 2, G.y - 10); }
  }
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash})`; ctx.fillRect(0, 0, innerWidth, innerHeight); }
}

function showToast(img, r) {
  const tc = document.getElementById('toastImg');
  tc.width = img.width; tc.height = img.height; tc.getContext('2d').drawImage(img, 0, 0);
  document.getElementById('toastTxt').innerHTML = `<b style="font-size:20px">${r.score}점</b><br>${r.notes.join(' · ')}`;
  const el = document.getElementById('toast'); el.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2400);
}

function end() {
  state = 'end';
  const best = shots.reduce((b, s, i) => (s.score > (shots[b]?.score ?? -1) ? i : b), -1);
  document.getElementById('endTitle').textContent = best >= 0 ? `베스트 컷: ${shots[best].score}점 — ${shots[best].react}` : '한 장도 안 찍었다…';
  const gal = document.getElementById('gallery'); gal.innerHTML = '';
  shots.forEach((s, i) => {
    const d = document.createElement('div'); if (i === best) d.className = 'best';
    d.appendChild(s.img); d.insertAdjacentHTML('beforeend', `<b>${s.score}점</b><br>${s.notes.join(' · ')}`);
    gal.appendChild(d);
  });
  document.getElementById('end').classList.remove('hidden');
}

function begin() {
  for (const w of walkers) scene.remove(w.model);
  walkers = []; t = 0; film = FILM; shots = []; spawnT = 1;
  newMission(); state = 'play';
  document.getElementById('start').classList.add('hidden');
  document.getElementById('end').classList.add('hidden');
}

// ---------- 루프 ----------
const clock = new THREE.Clock();
let labGirls = [];
function loop() {
  const dt = Math.min(0.05, clock.getDelta());
  if (LAB) {
    for (const g of labGirls) g.update(dt);
  } else if (girl) {
    if (state === 'play') {
      t += dt;
      if (t >= TIME || film <= 0) end();
      spawnT -= dt;
      if (spawnT <= 0) { spawnWalker(); spawnT = 1.0 + Math.random() * 2.2; }
      frame.x += (aim.x - frame.x) * Math.min(1, dt * 9) + Math.sin(performance.now() / 170) * 0.4;
      frame.y += (aim.y - frame.y) * Math.min(1, dt * 9) + Math.cos(performance.now() / 210) * 0.4;
      document.getElementById('info').textContent = `🎞 ${film}  ⏱ ${Math.ceil(TIME - t)}`;
    }
    director.update(dt, state === 'play' ? mission : null);
    updateWalkers(dt);
    const k = Math.min(1, t / TIME);
    sun.position.y = -6 + k * 30;
    scene.background.copy(SKY0).lerp(SKY1, Math.min(1, k * 1.3));
    reactT -= dt;
  }
  renderer.render(scene, camera);
  if (pendingShot) {
    pendingShot = false; film--;
    const img = capture(), r = judge();
    shots.push({ img, ...r });
    react = r.react; reactT = 1.4; flash = 1;
    showToast(img, r);
    if (r.score >= 60) newMission();
  }
  flash = Math.max(0, flash - dt * 4);
  if (LAB) drawLab(); else drawUi();
  requestAnimationFrame(loop);
}

function drawLab() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '13px sans-serif';
  for (const g of labGirls) {
    const v = g.root.position.clone(); v.y -= 0.25; v.project(camera);
    ctx.fillText(g.label, (v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight);
  }
}

// ---------- 시작 ----------
(async () => {
  document.getElementById('loading').textContent = '캐릭터 불러오는 중…';
  const gfGltf = await load(GF_ID);
  if (LAB) {
    // 포즈 점검용: 모든 포즈를 한 줄로
    document.getElementById('start').classList.add('hidden');
    document.getElementById('top').classList.add('hidden');
    document.getElementById('shutter').classList.add('hidden');
    const ids = [...Object.keys(POSES), 'crouch'];
    const cols = 6;
    ids.forEach((id, i) => {
      const g = new Girl(gfGltf);
      const row = Math.floor(i / cols), col = i % cols;
      g.root.position.set((col - (cols - 1) / 2) * 2.1, 2.6 - row * 2.7, 0);
      if (id === 'crouch') g.setPose(CROUCH.bones); else g.setPose(POSES[id].bones, POSES[id]);
      if (POSES[id]?.air) g.lift = 0.5;
      if (params.get('lab') === 'side') g.yawT += Math.PI / 2;
      g.label = id === 'crouch' ? 'crouch' : POSES[id].name;
      g.blinkT = 999;
      scene.add(g.root); labGirls.push(g);
    });
    camera.position.set(0, 0.9, 10.5); camera.lookAt(0, 0.9, 0); sand.visible = sea.visible = glint.visible = false;
    sun.position.y = 10;
    window.__lab = labGirls; window.__cam = camera;
    loop();
    return;
  }
  girl = new Girl(gfGltf);
  girl.root.position.set(-0.6, 0, 0);
  scene.add(girl.root);
  director = new Director(girl);
  walkerTemplates = await Promise.all(WALKER_IDS.map(load));
  document.getElementById('loading').textContent = '';
  document.getElementById('startBtn').disabled = false;
  state = 'ready';
  loop();
})();

document.getElementById('startBtn').onclick = begin;
document.getElementById('retry').onclick = begin;
