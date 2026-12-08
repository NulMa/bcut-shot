// 3. 여자친구 인생샷 — 프레임 조준 + 타이밍 셔터 (전부 박스)
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const DPR = Math.min(2, devicePixelRatio);
let W, H, GROUND;

const POSES = [
  { id: 'v', icon: '✌️', name: 'V 포즈' },
  { id: 'heart', icon: '🫶', name: '하트' },
  { id: 'hurray', icon: '🙌', name: '만세' },
  { id: 'phone', icon: '📱', name: '폰 보는 중' },
  { id: 'hair', icon: '😑', name: '머리 넘기는 중' },
];
const GOOD = ['v', 'heart', 'hurray'];
const FILM = 5, TIME = 50;

let gf, walkers, sunY0, sunY1, frame, aim, t, shots, film, mission, state = 'ready', spawnT, pendingShot = false, toastT = 0;

function resize() {
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  GROUND = H * 0.78;
  const fw = Math.min(W * 0.42, H * 0.5 * 4 / 3);
  if (frame) { frame.w = fw; frame.h = fw * 3 / 4; }
}
addEventListener('resize', resize);

function reset() {
  resize();
  const gh = H * 0.24;
  gf = { x: W * 0.42, w: gh * 0.32, h: gh, pose: 'hair', poseT: 1, blinkT: 2, eyes: true, react: '' };
  walkers = [];
  sunY0 = H * 0.66; sunY1 = H * 0.2;
  const fw = Math.min(W * 0.42, H * 0.5 * 4 / 3);
  frame = { x: W / 2, y: H / 2, w: fw, h: fw * 3 / 4 };
  aim = { x: W / 2, y: H / 2 };
  t = 0; shots = []; film = FILM; spawnT = 0.5;
  newMission();
}
function newMission() {
  mission = GOOD[Math.floor(Math.random() * GOOD.length)];
  const p = POSES.find(p => p.id === mission);
  document.getElementById('mission').innerHTML = `미션: <b>${p.icon} ${p.name}</b> + 🌅 해 + 행인 ✕`;
}

// ---------- 입력 ----------
cv.addEventListener('pointermove', e => { aim.x = e.clientX; aim.y = e.clientY; });
cv.addEventListener('pointerdown', e => {
  aim.x = e.clientX; aim.y = e.clientY;
  if (e.pointerType === 'mouse') shoot();
});
document.getElementById('shutter').addEventListener('pointerdown', e => { e.preventDefault(); shoot(); });
addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); shoot(); } });
function shoot() { if (state === 'play' && film > 0 && !pendingShot) pendingShot = true; }

// ---------- 행인 ----------
function spawnWalker() {
  const dir = Math.random() < 0.5 ? 1 : -1;
  const near = Math.random() < 0.55;           // 앞쪽(크고 빠름) / 뒤쪽(작고 느림)
  const s = near ? 1.25 : 0.7;
  const h = H * 0.24 * s;
  const kind = Math.random();
  walkers.push({
    x: dir > 0 ? -60 : W + 60, dir, near, h, w: h * 0.34,
    speed: (near ? 150 : 60) * (0.7 + Math.random() * 0.8) * (W / 1000 + 0.4),
    stopAt: kind < 0.25 ? W * (0.2 + Math.random() * 0.6) : null,  // 셀카족: 멈춰서 버팀
    stopT: 1.5 + Math.random() * 2.5,
    color: ['#5a6b8a', '#8a5a5a', '#5a8a6a', '#7a6a9a', '#9a8a5a'][Math.floor(Math.random() * 5)],
    baseY: near ? GROUND + H * 0.08 : GROUND - H * 0.03,
  });
}

// ---------- 그리기 ----------
function person(x, baseY, w, h, color, opt = {}) {
  const head = w * 0.85;
  ctx.fillStyle = '#222'; ctx.fillRect(x - w * 0.35, baseY - h * 0.42, w * 0.7, h * 0.42);    // 다리
  ctx.fillStyle = color; ctx.fillRect(x - w / 2, baseY - h * 0.8, w, h * 0.4);                // 몸
  ctx.fillStyle = '#e8c4a0'; ctx.fillRect(x - head / 2, baseY - h * 0.8 - head, head, head); // 머리
  return { hx: x, hy: baseY - h * 0.8 - head / 2, head };
}

function drawGf() {
  const { x, w, h, pose, eyes } = gf;
  const by = GROUND;
  const p = person(x, by, w, h, '#ff7aa8');
  // 머리카락
  ctx.fillStyle = '#3a2218';
  ctx.fillRect(p.hx - p.head / 2 - 2, p.hy - p.head / 2 - 3, p.head + 4, p.head * 0.35);
  ctx.fillRect(p.hx - p.head / 2 - 4, p.hy - p.head / 2, 6, p.head * 1.1);
  ctx.fillRect(p.hx + p.head / 2 - 2, p.hy - p.head / 2, 6, p.head * 1.1);
  // 눈
  ctx.fillStyle = '#111';
  const ey = p.hy + 1, ex = p.head * 0.2;
  if (eyes) { ctx.fillRect(p.hx - ex - 2, ey - 3, 4, 5); ctx.fillRect(p.hx + ex - 2, ey - 3, 4, 5); }
  else { ctx.fillRect(p.hx - ex - 4, ey, 8, 2); ctx.fillRect(p.hx + ex - 4, ey, 8, 2); }
  // 팔
  ctx.strokeStyle = '#ff7aa8'; ctx.lineWidth = w * 0.22; ctx.lineCap = 'round';
  const sy = by - h * 0.76, sl = x - w / 2, sr = x + w / 2, L = h * 0.3;
  const arm = (sx, a) => { ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * L, sy + Math.sin(a) * L); ctx.stroke(); };
  const D = Math.PI / 180;
  if (pose === 'v') { arm(sl, 100 * D); arm(sr, -60 * D); }
  else if (pose === 'heart') { arm(sl, -100 * D); arm(sr, -80 * D); }
  else if (pose === 'hurray') { arm(sl, -125 * D); arm(sr, -55 * D); }
  else if (pose === 'phone') { arm(sl, 100 * D); arm(sr, -150 * D); }
  else { arm(sl, 90 * D); arm(sr, -110 * D); }
  // 포즈 아이콘
  const icon = POSES.find(q => q.id === pose).icon;
  ctx.font = `${Math.round(h * 0.16)}px sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(icon, x + w * 1.1, by - h * 0.95);
  if (gf.react) {
    ctx.font = `bold ${Math.round(h * 0.09)}px sans-serif`;
    ctx.fillStyle = '#fff'; ctx.fillText(gf.react, x, by - h * 1.12);
  }
}

function gfRect() { const head = gf.w * 0.85; return { x: gf.x - gf.w * 0.5, y: GROUND - gf.h * 0.8 - head, w: gf.w, h: gf.h * 0.8 + head }; }
function wRect(p) { const head = p.w * 0.85; return { x: p.x - p.w / 2, y: p.baseY - p.h * 0.8 - head, w: p.w, h: p.h * 0.8 + head }; }
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

function drawWorld() {
  const k = Math.min(1, t / TIME);
  // 하늘
  const g = ctx.createLinearGradient(0, 0, 0, GROUND);
  g.addColorStop(0, `hsl(${230 - k * 20},45%,${12 + k * 25}%)`);
  g.addColorStop(1, `hsl(${25 + k * 10},80%,${35 + k * 25}%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND);
  // 해
  const sunX = W * 0.72, sunY = sunY0 + (sunY1 - sunY0) * k, sunR = H * 0.07;
  ctx.fillStyle = '#ffdf6a'; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();
  // 바다 / 수평선
  ctx.fillStyle = '#1d3e66'; ctx.fillRect(0, H * 0.62, W, GROUND - H * 0.62);
  ctx.fillStyle = '#ffdf6a55'; ctx.fillRect(sunX - sunR, H * 0.62, sunR * 2, GROUND - H * 0.62);
  // 땅
  ctx.fillStyle = '#c9b48a'; ctx.fillRect(0, GROUND, W, H - GROUND);
  // 뒤쪽 행인
  for (const p of walkers) if (!p.near) person(p.x, p.baseY, p.w, p.h, p.color);
  drawGf();
  for (const p of walkers) if (p.near) person(p.x, p.baseY, p.w, p.h, p.color);
  return { x: sunX, y: sunY, r: sunR };
}

function drawFrameUi() {
  const { x, y, w, h } = frame;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, W, y - h / 2); ctx.fillRect(0, y + h / 2, W, H);
  ctx.fillRect(0, y - h / 2, x - w / 2, h); ctx.fillRect(x + w / 2, y - h / 2, W, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, y - h / 2, w, h);
  ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(x - w / 2 + w * i / 3, y - h / 2); ctx.lineTo(x - w / 2 + w * i / 3, y + h / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2 + h * i / 3); ctx.lineTo(x + w / 2, y - h / 2 + h * i / 3); ctx.stroke();
  }
}

// ---------- 촬영 판정 ----------
function judge(sun) {
  const F = { x: frame.x - frame.w / 2, y: frame.y - frame.h / 2, w: frame.w, h: frame.h };
  const G = gfRect();
  const notes = []; let s = 0;
  if (!overlap(F, G)) return { score: 0, notes: ['여친이 없어요…'], react: '어디 찍어?' };
  if (inside(G, F)) {
    s += 30;
    const cx = Math.abs((G.x + G.w / 2) - (F.x + F.w / 3)) < F.w * 0.12 || Math.abs((G.x + G.w / 2) - (F.x + F.w * 2 / 3)) < F.w * 0.12;
    if (cx) { s += 10; notes.push('삼분할 구도 +10'); }
  } else { s += 5; notes.push('잘림'); }
  if (!gf.eyes) { notes.push('눈 감음!'); s -= 25; }
  if (gf.pose === mission) { s += 30; notes.push('포즈 OK +30'); } else notes.push('포즈 아님');
  const sunIn = sun.x > F.x && sun.x < F.x + F.w && sun.y > F.y && sun.y < F.y + F.h && sun.y < H * 0.62;
  if (sunIn) { s += 20; notes.push('해 +20'); } else notes.push('해 없음');
  let bombs = 0, block = false;
  for (const p of walkers) {
    const R = wRect(p);
    if (overlap(R, F)) bombs++;
    if (p.near && overlap(R, G)) block = true;
  }
  if (block) { s -= 40; notes.push('행인이 가림!! -40'); }
  else if (bombs) { s -= 15 * bombs; notes.push(`행인 ${bombs}명 -${15 * bombs}`); }
  else { s += 10; notes.push('깨끗 +10'); }
  s = Math.max(0, Math.min(100, s));
  const react = s >= 85 ? '와 인생샷이다!!' : s >= 60 ? '오 괜찮은데?' : s >= 30 ? '음… 다시' : '이게 뭐야!';
  return { score: s, notes, react };
}

function capture() {
  const c = document.createElement('canvas');
  c.width = Math.round(frame.w * DPR); c.height = Math.round(frame.h * DPR);
  c.getContext('2d').drawImage(cv, (frame.x - frame.w / 2) * DPR, (frame.y - frame.h / 2) * DPR, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}

// ---------- 루프 ----------
let last = performance.now(), flash = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'play') {
    t += dt;
    if (t >= TIME || film <= 0) end();
    // 여친: 포즈 순환 + 깜빡임
    gf.poseT -= dt;
    if (gf.poseT <= 0) {
      const opts = POSES.filter(p => p.id !== gf.pose);
      gf.pose = opts[Math.floor(Math.random() * opts.length)].id;
      gf.poseT = gf.pose === mission ? 0.9 + Math.random() * 0.8 : 1.2 + Math.random() * 1.5;
    }
    gf.blinkT -= dt;
    if (gf.blinkT <= 0) { gf.eyes = !gf.eyes; gf.blinkT = gf.eyes ? 1 + Math.random() * 2.5 : 0.22; }
    // 행인
    spawnT -= dt;
    if (spawnT <= 0) { spawnWalker(); spawnT = 0.9 + Math.random() * 2.0; }
    for (const p of walkers) {
      if (p.stopAt !== null && Math.abs(p.x - p.stopAt) < 6 && p.stopT > 0) { p.stopT -= dt; continue; }
      p.x += p.dir * p.speed * dt;
    }
    walkers = walkers.filter(p => p.x > -120 && p.x < W + 120);
    // 프레임: 약간의 손떨림 + 지연
    frame.x += (aim.x - frame.x) * Math.min(1, dt * 9) + Math.sin(now / 170) * 0.4;
    frame.y += (aim.y - frame.y) * Math.min(1, dt * 9) + Math.cos(now / 210) * 0.4;
    document.getElementById('info').textContent = `🎞 ${film}  ⏱ ${Math.ceil(TIME - t)}`;
  }

  const sun = drawWorld();
  if (pendingShot) {
    pendingShot = false; film--;
    const img = capture(), r = judge(sun);
    shots.push({ img, ...r, pose: gf.pose });
    gf.react = r.react; setTimeout(() => { gf.react = ''; }, 1200);
    flash = 1; showToast(img, r);
    if (r.score >= 60) newMission();
  }
  if (state === 'play') drawFrameUi();
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash})`; ctx.fillRect(0, 0, W, H); flash -= dt * 4; }
  requestAnimationFrame(loop);
}

function showToast(img, r) {
  const tc = document.getElementById('toastImg');
  tc.width = img.width; tc.height = img.height; tc.getContext('2d').drawImage(img, 0, 0);
  document.getElementById('toastTxt').innerHTML = `<b style="font-size:20px">${r.score}점</b><br>${r.notes.join(' · ')}`;
  const el = document.getElementById('toast'); el.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2200);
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
  reset(); state = 'play';
  document.getElementById('start').classList.add('hidden');
  document.getElementById('end').classList.add('hidden');
}
document.getElementById('startBtn').onclick = begin;
document.getElementById('retry').onclick = begin;

reset();
requestAnimationFrame(loop);
