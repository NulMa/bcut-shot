// p3 장소 3곳 — polyfork 부품을 직접 배치 (크기 조정 없이 실측 그대로). 각 장소는 "배경 하이라이트" 순간을 가진다
import * as THREE from 'three';

export const PLACES = [
  { id: 'market', name: '더 현다이 크리스마스 마켓', short: '현다이 마켓', lv: '★☆☆ 행인 적음', ref: '야외 마켓 · 회전목마 · 대형 트리', tip: '트리 전구가 반짝일 때를 노리자',
    spawn: [1.5, 3.2], speed: 1.0, hlName: '트리 조명 반짝', bg: 0x0d1430 },
  { id: 'library', name: '코엑쑤 별마딩 도서관', short: '별마딩 도서관', lv: '★★☆ 행인 보통', ref: '거대한 책장 · 천장의 별', tip: '천장의 별이 켜질 때를 노리자',
    spawn: [1.0, 2.3], speed: 1.15, hlName: '별이 반짝', bg: 0x24160e },
  { id: 'facade', name: '신셰계 미디어파사드', short: '신셰계 파사드', lv: '★★★ 행인 많음', ref: '건물 전광판 불꽃놀이', tip: '전광판 불꽃이 터질 때를 노리자',
    spawn: [0.65, 1.6], speed: 1.35, hlName: '불꽃 팡!', bg: 0x070a1a },
];

// 반짝이 점 텍스처 (전구·별)
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.25, '#fff8'); r.addColorStop(1, '#fff0');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTex();

// glow: 밝기 배수 (1 넘으면 HDR → 블룸으로 번진다)
function bulbs(points, colors, size, glow = 3) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3));
  const mat = new THREE.PointsMaterial({ size, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  mat.color.setScalar(glow);
  return new THREE.Points(geo, mat);
}
const PALETTE = [[1, 0.85, 0.4], [1, 0.35, 0.35], [0.4, 0.8, 1], [0.6, 1, 0.5], [1, 0.6, 0.9]];
const pick = a => a[Math.floor(Math.random() * a.length)];

function sky(group, n, spread) {
  const p = [], c = [];
  for (let i = 0; i < n; i++) { p.push([(Math.random() - 0.5) * spread, 8 + Math.random() * 30, -40 - Math.random() * 20]); c.push([0.8, 0.85, 1]); }
  group.add(bulbs(p, c, 0.5, 1.6));
}
function snow(group) {
  const p = [], c = [];
  for (let i = 0; i < 400; i++) { p.push([(Math.random() - 0.5) * 30, Math.random() * 12, -12 + Math.random() * 18]); c.push([0.9, 0.95, 1]); }
  const pts = bulbs(p, c, 0.12, 1.1);
  pts.userData.snow = true;
  group.add(pts);
  return pts;
}
function ground(group, color, w = 80, d = 60) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2; m.position.z = -15; m.receiveShadow = true; group.add(m);
}

/** 장소를 만든다. place(id, x, z, rotY) 로 모델을 놓는다. 반환: { group, update(t, dt), highlight() } */
export function buildPlace(id, put) {
  const group = new THREE.Group();
  const P = (mid, x, z, ry = 0) => { const o = put(mid); o.position.set(x, 0, z); o.rotation.y = ry; group.add(o); return o; };
  let hl = 0, nextHl = 4;   // 하이라이트 강도·다음 시각
  const lights = [];
  let flakes = null, update = () => {};

  if (id === 'market') {
    ground(group, 0xd4dbe6);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(6, 40), new THREE.MeshLambertMaterial({ color: 0xa89a8a }));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.005, -8); group.add(path);
    P('village-christmas-tree-54277a', 3.2, -8);
    P('carousel-39cbc8', -8.5, -15, 0.4);
    P('christmas-market-stall-e0ebe9', 7.5, -3.5, -0.6);
    P('hot-cocoa-stand-884f36', -6.5, -4.5, 0.5);
    P('candy-cane-arch-c17ce3', 0, -3.2);
    for (const x of [-3, 3]) P('garland-lamp-post-af02f0', x, -1.2);
    P('wrapped-present-pile-b2ddd9', 2.2, -2.4, -0.3);
    for (let i = 0; i < 14; i++) P('front-yard-fir-tree-0a278d', -20 + i * 3.1 + Math.random(), -22 - Math.random() * 4, Math.random() * 6);
    // 트리 전구: 원뿔 표면에 나선
    const tp = [], tc = [];
    for (let i = 0; i < 220; i++) {
      const u = i / 220, h = 1.0 + u * 8, r = (1 - u) * 2.3 + 0.15, a = u * 40;
      tp.push([3.2 + Math.cos(a) * r, h, -8 + Math.sin(a) * r]); tc.push(pick(PALETTE));
    }
    const treeLights = bulbs(tp, tc, 0.55); group.add(treeLights); lights.push(treeLights);
    // 아치 사이 전구 줄
    const sp = [], sc = [];
    for (let i = 0; i <= 40; i++) { const u = i / 40; sp.push([-3 + u * 6, 3.3 - Math.sin(u * Math.PI) * 0.6, -1.2]); sc.push(pick(PALETTE)); }
    group.add(bulbs(sp, sc, 0.35));
    sky(group, 200, 120);
    flakes = snow(group);
    const pl = new THREE.PointLight(0xffc070, 30, 16); pl.position.set(3, 4, -5); group.add(pl);
    update = (t, k) => {
      const base = 0.55 + 0.1 * Math.sin(t * 3);
      treeLights.material.size = 0.45 + 0.6 * k;
      treeLights.material.opacity = Math.min(1, base + k);
      pl.intensity = 30 + 60 * k;
    };
  }

  if (id === 'library') {
    ground(group, 0x8a5a36);
    // 책장 벽: 2m 폭 책장을 가로 10칸 × 세로 4단으로 쌓는다
    for (let row = 0; row < 5; row++) for (let i = 0; i < 12; i++) {
      const o = P('library-book-stack-double-ce8d7f', -11 + i * 2, -15);
      o.position.y = row * 1.85;
    }
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) {
      const o = P('library-book-stack-double-ce8d7f', side * 12, -1 - i * 2, Math.PI / 2);
      o.position.y = row * 1.85;
    }
    for (const x of [-6, -4.8, 4.8, 6]) P('alcove-bookcase-83894d', x * 1.3, -6, 0);
    P('village-christmas-tree-54277a', 1.5, -11);
    for (const x of [-3.4, 3.4]) P('front-yard-fir-tree-0a278d', x, -3);
    P('wrapped-present-pile-b2ddd9', -1.6, -3.6, 0.4);
    P('wrapped-present-pile-b2ddd9', 1.7, -3.8, -0.5);
    // 천장 별 장식
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.22 : 0.5, a = i / 10 * Math.PI * 2 + Math.PI / 2; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const sg = new THREE.ExtrudeGeometry(star, { depth: 0.08, bevelEnabled: false });
    const sm = new THREE.MeshBasicMaterial({ color: 0xffd34a });
    const stars = [];
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Mesh(sg, sm.clone());
      s.position.set((Math.random() - 0.5) * 16, 3.2 + Math.random() * 3, -10 + Math.random() * 8);
      s.scale.setScalar(0.6 + Math.random() * 0.8); s.userData.ph = Math.random() * 6;
      group.add(s); stars.push(s);
    }
    const sp = stars.map(s => s.position.toArray()), sc = stars.map(() => [1, 0.85, 0.5]);
    const halo = bulbs(sp, sc, 1.6, 1.4); group.add(halo);
    const pl = new THREE.PointLight(0xffb060, 40, 18); pl.position.set(0, 6, -3); group.add(pl);
    update = (t, k) => {
      for (const s of stars) { s.rotation.y = t * 0.6 + s.userData.ph; s.material.color.setRGB(1, 0.8 + 0.2 * k, 0.3 + 0.7 * k).multiplyScalar(2.2 + 1.5 * k); }
      halo.material.size = 1.2 + 2.2 * k; halo.material.opacity = 0.4 + 0.6 * k;
      pl.intensity = 40 + 50 * k;
    };
  }

  if (id === 'facade') {
    ground(group, 0x2a2d38);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(80, 7), new THREE.MeshLambertMaterial({ color: 0x8c8f99 }));
    walk.rotation.x = -Math.PI / 2; walk.position.set(0, 0.01, 0.5); group.add(walk);
    P('department-store-ffbd58', 0, -17);
    // 전광판: 캔버스에 불꽃을 그린다 (건물 정면 z = -20 + 12.75/2)
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320;
    const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.6), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2, 2, 2) }));   // 전광판은 밝게 → 빛 번짐
    screen.position.set(0, 4.9, -17 + 7.3); group.add(screen);   // 프레임 안에 들어오는 높이
    for (const x of [-7, 7]) for (const z of [-3.2]) P('garland-lamp-post-af02f0', x, z);
    for (const x of [-5, -2.6, 2.6, 5]) P('front-yard-fir-tree-0a278d', x, -4.6);
    for (let i = 0; i < 10; i++) P('front-yard-fir-tree-0a278d', -22 + i * 4.8, -14, i);
    const fp = [], fc = [];
    for (const x of [-5, -2.6, 2.6, 5]) for (let i = 0; i < 30; i++) { const u = i / 30, a = u * 25, r = (1 - u) * 0.6; fp.push([x + Math.cos(a) * r, 0.3 + u * 2.4, -4.6 + Math.sin(a) * r]); fc.push(pick(PALETTE)); }
    group.add(bulbs(fp, fc, 0.3));
    sky(group, 120, 120);
    flakes = snow(group);
    const pl = new THREE.PointLight(0xff6090, 0, 30); pl.position.set(0, 8, -8); group.add(pl);
    let sparks = [];
    const burst = (big) => {
      const x = 80 + Math.random() * 352, y = 60 + Math.random() * 120, col = `hsl(${Math.random() * 360},100%,65%)`, n = big ? 90 : 40;
      for (let i = 0; i < n; i++) { const a = i / n * 7, v = (big ? 3.2 : 2) * (0.6 + Math.random() * 0.4); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col }); }
    };
    let small = 0;
    update = (t, k, dt, hlStart) => {
      if (hlStart) { burst(true); burst(true); }
      if ((small -= dt) <= 0) { burst(false); small = 0.6 + Math.random() * 0.8; }
      cx.fillStyle = 'rgba(5,6,20,0.25)'; cx.fillRect(0, 0, 512, 320);
      for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vy += 0.04; s.life -= dt * 0.8; cx.globalAlpha = Math.max(0, s.life); cx.fillStyle = s.col; cx.fillRect(s.x, s.y, 3, 3); }
      cx.globalAlpha = 1; sparks = sparks.filter(s => s.life > 0);
      tex.needsUpdate = true;
      pl.intensity = 120 * k;
    };
  }

  return {
    group,
    get active() { return hl > 0.5; },
    get soon() { return nextHl < 1.2; },   // 곧 반짝인다 (HUD 예고)
    reset() { hl = 0; nextHl = 3 + Math.random() * 2; },
    update(t, dt) {
      nextHl -= dt;
      let start = false;
      if (nextHl <= 0) { hl = 1.6; nextHl = 5 + Math.random() * 3; start = true; }
      hl = Math.max(0, hl - dt);
      const k = Math.min(1, hl / 0.4) * (hl > 0 ? 1 : 0);
      if (flakes) { const a = flakes.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * 0.8; if (y < 0) y = 12; a.setY(i, y); } a.needsUpdate = true; }
      update(t, k, dt, start);
      return start;
    },
  };
}
