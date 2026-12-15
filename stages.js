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

// 같은 소품을 여러 번 놓을 때: 한 번에 그리는 묶음(InstancedMesh)으로 (그리기 호출 수 절약)
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const TR = (x, y, z, ry = 0) => new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _one);

// 한글 간판: 캔버스 글자 → 밝게(빛 번짐) 그린 판
function sign(text, w, h, bg, fg, glow = 1.6) {
  const vert = h > w, c = document.createElement('canvas');
  c.width = vert ? 96 : 64 * Math.max(2, text.length) ; c.height = vert ? 96 * text.length : 96;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(5, 5, c.width - 10, c.height - 10);
  g.fillStyle = fg; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (vert) [...text].forEach((ch, i) => g.fillText(ch, 48, 48 + i * 96)); else g.fillText(text, c.width / 2, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: t }); m.color.setScalar(glow);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}
// LED 벽: 영상(캔버스)을 LED 점 격자로 보여 준다. 점 사이는 검은 판, 패널(8×8점)마다 이음매와 미세한 밝기 차
function ledMaterial(tex, cols, rows) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, grid: { value: new THREE.Vector2(cols, rows) }, gain: { value: 2.4 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform vec2 grid; uniform float gain; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 g = vUv * grid, cell = floor(g), f = fract(g) - 0.5;
        vec3 c = texture2D(map, (cell + 0.5) / grid).rgb;          // 점 하나 = 영상의 한 칸
        float dot_ = smoothstep(0.42, 0.28, length(f));            // 둥근 LED 점
        vec2 panel = floor(cell / 8.0), pf = fract(cell / 8.0);
        float seam = (pf.x < 0.01 || pf.y < 0.01) ? 0.55 : 1.0;   // 패널 이음매 줄
        float tile = 0.93 + 0.14 * hash(panel);                    // 패널마다 밝기 차
        vec3 base = vec3(0.018, 0.02, 0.026);                      // 꺼져도 완전 검정이 아닌 판
        gl_FragColor = vec4(base + c * gain * tile * seam * (0.35 + 0.65 * dot_), 1.0);
      }`,
  });
}
// 늘어진 전구 줄 (두 점 사이 현수선)
function strand(p, c, a, b, n, sag, col) {
  for (let i = 0; i <= n; i++) { const u = i / n; p.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * sag, a[2] + (b[2] - a[2]) * u]); c.push(col ? col : pick(PALETTE)); }
}

/** 장소를 만든다. put(id) 로 모델 복제본을 얻는다. 반환: { group, update(t, dt), highlight() } */
export function buildPlace(id, put) {
  const group = new THREE.Group();
  const P = (mid, x, z, ry = 0, y = 0) => { const o = put(mid); o.position.set(x, y, z); o.rotation.y = ry; group.add(o); return o; };
  const inst = (mid, mats, shadow = true) => {
    const tpl = put(mid); tpl.updateMatrixWorld(true);
    tpl.traverse(m => {
      if (!m.isMesh) return;
      const im = new THREE.InstancedMesh(m.geometry, m.material, mats.length);
      mats.forEach((M, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(M, m.matrixWorld)));
      im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
    });
  };
  const add = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; group.add(o); return o; };
  let hl = 0, nextHl = 4;   // 하이라이트 강도·다음 시각
  let flakes = null, update = () => {};

  if (id === 'market') {
    // 모티브: 여의도 백화점 실내 정원의 크리스마스 마을 — 붉은 벽돌 거리 + 오두막 부스 + 머리 위 수천 개 전구
    ground(group, 0x8a7a6c);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(7, 40), new THREE.MeshLambertMaterial({ color: 0xb3a28e }));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.005, -8); path.receiveShadow = true; group.add(path);
    // 뒤: 벽돌 상점가가 지평선을 막는다
    P('corner-shop-5aec8c', -15.5, -16.6);
    P('main-street-storefront-4eb8f7', -9, -13.4);
    P('christmas-lights-shop-62612d', -3, -16);
    P('cafe-storefront-unit-443728', 5, -16);
    P('skate-shop-bce146', 12, -16.2);
    P('corner-shop-5aec8c', 18.5, -16.6, -Math.PI / 2);
    P('main-street-storefront-4eb8f7', -21, -13.4);
    // 가운데: 대형 트리 + 회전목마 + 부스
    P('village-christmas-tree-54277a', 3.2, -8);
    P('carousel-39cbc8', -11.5, -9.5, 0.4);
    P('christmas-market-stall-e0ebe9', -6.2, -6.6, 0.35);
    P('christmas-market-stall-e0ebe9', 8.6, -5.6, -0.5);
    P('hot-cocoa-stand-884f36', -4.4, -10, 0.3);
    P('christmas-market-stall-e0ebe9', 12.5, -9.5, -0.2);
    P('candy-cane-arch-c17ce3', 0, -3.2);
    for (const x of [-3, 3]) P('garland-lamp-post-af02f0', x, -1.2);
    P('wrapped-present-pile-b2ddd9', 2.2, -2.4, -0.3);
    P('wrapped-present-pile-b2ddd9', -4.6, -4.2, 0.8);
    for (const [x, z] of [[-5.6, -4.6], [6, -3.8], [-8.5, -3.6], [10.5, -3.9], [5.6, -10.5]]) P('front-yard-fir-tree-0a278d', x, z, x);
    for (const [x, z] of [[-7.4, -3.6], [9.2, -3.8], [-13, -5]]) P('street-oil-lamp-d246ea', x, z);
    // 한글 간판
    add(sign('핫초코', 2.4, 0.7, '#4a1a12', '#ffd9a0'), -4.4, 3.4, -7.9, 0.3);
    add(sign('오너먼트', 2.6, 0.6, '#123a22', '#fff2b0'), -6.2, 3.2, -4.5, 0.35);
    add(sign('쿠키', 1.6, 0.6, '#3a1a3a', '#ffc0e0'), 8.6, 3.2, -3.6, -0.5);
    add(sign('선물가게', 3.2, 0.8, '#5a1010', '#ffe07a'), -3, 5.2, -11.9);
    // 트리 전구: 원뿔 표면에 나선
    const tp = [], tc = [];
    for (let i = 0; i < 240; i++) {
      const u = i / 240, h = 1.0 + u * 8, r = (1 - u) * 2.3 + 0.15, a = u * 40;
      tp.push([3.2 + Math.cos(a) * r, h, -8 + Math.sin(a) * r]); tc.push(pick(PALETTE));
    }
    const treeLights = bulbs(tp, tc, 0.55); group.add(treeLights);
    // 머리 위 전구 줄: 상점가 사이를 지그재그로 가득
    const sp = [], sc = [];
    strand(sp, sc, [-3, 3.3, -1.2], [3, 3.3, -1.2], 30, 0.6);
    for (let k = 0; k < 6; k++) { const z = -4 - k * 1.7; strand(sp, sc, [-14, 5.6, z], [14, 5.6, z - 0.8], 70, 0.9 + 0.2 * (k % 2)); }
    for (let k = 0; k < 5; k++) strand(sp, sc, [-12 + k * 6, 6, -3.5], [-9 + k * 6, 6, -12.5], 30, 0.8, [1, 0.85, 0.5]);
    const overhead = bulbs(sp, sc, 0.3, 2.2); group.add(overhead);
    sky(group, 80, 120);
    flakes = snow(group);
    const pl = new THREE.PointLight(0xffc070, 30, 16); pl.position.set(3, 4, -5); group.add(pl);
    update = (t, k) => {
      treeLights.material.size = 0.35 + 0.75 * k;
      treeLights.material.color.setScalar(1.2 + 3 * k);
      overhead.material.color.setScalar(1.4 + 2.2 * k + 0.15 * Math.sin(t * 2));
      pl.intensity = 25 + 70 * k;
    };
  }

  if (id === 'library') {
    // 모티브: 강남 몰 한가운데 13m 서가 3개가 둘러싼 도서관 — 사방이 책장, 2층 난간, 열람 테이블
    ground(group, 0x9a7656);
    const B = 'library-book-stack-double-ce8d7f', ms = [];
    // 화면에 들어오는 높이(5단 ≈ 9 m)까지만. 책장은 배경이라 그림자를 내지 않는다 (삼각형 수 절약)
    for (let row = 0; row < 5; row++) for (let i = 0; i < 13; i++) ms.push(TR(-12 + i * 2, row * 1.85, -15));
    for (const side of [-1, 1]) for (let row = 0; row < 5; row++) for (let i = 0; i < 6; i++) ms.push(TR(side * 12.5, row * 1.85, -3 - i * 2, Math.PI / 2));
    inst(B, ms, false);
    // 2층 난간(가로 띠) — 높은 책장을 층으로 나눠 보이게
    const rail = new THREE.MeshLambertMaterial({ color: 0x4a2e1c });
    for (const y of [3.7, 7.4]) {   // 난간
      const slab = new THREE.Mesh(new THREE.BoxGeometry(26, 0.25, 1.2), rail); slab.position.set(0, y, -14.2); slab.receiveShadow = true; group.add(slab);
      for (const side of [-1, 1]) { const s2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 14), rail); s2.position.set(side * 11.9, y, -8); group.add(s2); }
    }
    for (const x of [-6, -4.8, 4.8, 6]) P('alcove-bookcase-83894d', x * 1.3, -6, 0);
    for (const [x, z] of [[-5.2, -8.6], [-5.2, -11.2], [6.6, -9], [7, -11.6]]) P('reading-table-lit-lamps-efeb3e', x, z);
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
    for (let i = 0; i < 34; i++) {
      const s = new THREE.Mesh(sg, sm.clone());
      s.position.set((Math.random() - 0.5) * 18, 3.4 + Math.random() * 5, -13 + Math.random() * 7);
      s.scale.setScalar(0.6 + Math.random() * 0.8); s.userData.ph = Math.random() * 6;
      group.add(s); stars.push(s);
    }
    const sp = stars.map(s => s.position.toArray()), sc = stars.map(() => [1, 0.85, 0.5]);
    const halo = bulbs(sp, sc, 1.6, 1.4); group.add(halo);
    // 난간을 따라 작은 전구
    const rp = [], rc = [];
    for (const y of [3.6, 7.3]) strand(rp, rc, [-12.5, y, -13.6], [12.5, y, -13.6], 80, 0, [1, 0.8, 0.45]);
    group.add(bulbs(rp, rc, 0.2, 1.8));
    const pl = new THREE.PointLight(0xffb060, 40, 18); pl.position.set(0, 6, -3); group.add(pl);
    update = (t, k) => {
      for (const s of stars) { s.rotation.y = t * 0.6 + s.userData.ph; s.material.color.setRGB(1, 0.75 + 0.25 * k, 0.3 + 0.7 * k).multiplyScalar(0.7 + 3.3 * k); }
      halo.material.size = 0.6 + 2.8 * k; halo.material.opacity = 0.15 + 0.85 * k;
      pl.intensity = 35 + 60 * k;
    };
  }

  if (id === 'facade') {
    // 모티브: 명동 사거리 백화점 외벽 전광판 — 건너편 인도에서 차도 너머 건물을 찍는다. 양옆은 간판 빽빽한 상가
    ground(group, 0x2a2d38);
    const plane = (w, d, color, x, z, y = 0.01) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m); return m; };
    plane(80, 7.6, 0x8c8f99, 0, 0.2);            // 이쪽 인도
    plane(80, 5, 0x23252d, 0, -6.1);             // 차도
    plane(80, 2.2, 0x7d808a, 0, -9.7);           // 건너편 인도
    for (let i = -12; i <= 12; i++) plane(1.6, 0.14, 0xdddddd, i * 3.2, -6.1, 0.02);   // 차선
    for (let i = 0; i < 7; i++) plane(0.5, 4.6, 0xe8e8e8, -7 + i * 1.0, -6.1, 0.02);   // 횡단보도
    P('department-store-ffbd58', 0, -17);
    // 미디어파사드: 1층 위 정면 전체가 LED 화면 (실제 본점처럼 건물이 곧 화면). 점 하나 ≈ 25 cm
    const LW = 16.4, LH = 18, LC = 64, LR = 70;
    const cv = document.createElement('canvas'); cv.width = LC * 4; cv.height = LR * 4;
    const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(LW, LH), ledMaterial(tex, LC, LR));
    screen.position.set(0, 4.4 + LH / 2, -10.5); group.add(screen);
    const CW = cv.width, CH = cv.height;
    // 양옆 상가 + 세로 간판
    P('main-street-storefront-4eb8f7', -10.2, -12);
    P('corner-shop-5aec8c', -16.5, -15.2);
    P('skate-shop-bce146', 11.2, -14.6);
    P('cafe-storefront-unit-443728', 18.5, -14.6);
    P('main-street-storefront-4eb8f7', -24, -12);
    const SG = [['화장품', -8.6, '#c0105a'], ['환전', -12.2, '#1050c0'], ['카페', 8.9, '#2a7a3a'], ['분식', 13.6, '#d06010'], ['안경', 15.6, '#6020a0'], ['약국', -19, '#0a7a7a']];
    for (const [t, x, bg] of SG) add(sign(t, 0.9, 0.9 * t.length, bg, '#ffffff', 1.8), x, 4.6, -10.3);
    // 건너편 인도: 전구 감은 나무, 가로등
    for (const x of [-6.4, -3.2, 3.2, 6.4]) P('front-yard-fir-tree-0a278d', x, -9.6);
    for (const x of [-9, 9]) P('garland-lamp-post-af02f0', x, -9.4);
    for (const x of [-8, 8]) P('avenue-street-light-b7000e', x, -3.9, Math.PI);
    P('bus-stop-shelter-3355c2', -12.5, -3);
    const fp = [], fc = [];
    for (const x of [-6.4, -3.2, 3.2, 6.4]) for (let i = 0; i < 30; i++) { const u = i / 30, a = u * 25, r = (1 - u) * 0.6; fp.push([x + Math.cos(a) * r, 0.3 + u * 2.4, -9.6 + Math.sin(a) * r]); fc.push(pick(PALETTE)); }
    group.add(bulbs(fp, fc, 0.3));
    // 오가는 차: 택시 셋 + 버스 하나 (지나갈 때 배경이 계속 바뀐다)
    const cars = [];
    const car = (mid, lane, x, v) => { const o = P(mid, x, lane > 0 ? -4.9 : -7.3, lane > 0 ? Math.PI / 2 : -Math.PI / 2); cars.push({ o, v: v * lane }); };
    car('city-taxi-eefa91', 1, -14, 7); car('city-taxi-eefa91', -1, 6, 8); car('low-floor-city-bus-c64301', 1, 10, 5.5); car('city-taxi-eefa91', -1, -18, 6.5);
    sky(group, 60, 120);
    flakes = snow(group);
    const pl = new THREE.PointLight(0xff6090, 0, 30); pl.position.set(0, 8, -8); group.add(pl);
    let sparks = [];
    const burst = (big) => {
      // 사진 틀에 들어오는 건 화면 아래쪽 1/3 이라 그 높이에서 터뜨린다
      const x = 30 + Math.random() * (CW - 60), y = CH * (0.6 + Math.random() * 0.22), col = `hsl(${Math.random() * 360},100%,62%)`, n = big ? 150 : 50;
      for (let i = 0; i < n; i++) { const a = i / n * 7, v = (big ? 3.4 : 1.8) * (0.6 + Math.random() * 0.4); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col }); }
    };
    let frameT = 0, flashA = 0;
    update = (t, k, dt, hlStart) => {
      for (const c of cars) { c.o.position.x += c.v * dt; if (Math.abs(c.o.position.x) > 26) c.o.position.x = -Math.sign(c.v) * 26; }
      if (hlStart) { burst(true); burst(true); burst(true); flashA = 1; }
      flashA = Math.max(0, flashA - dt * 2.5);
      if (k > 0.3 && Math.random() < dt * 4) burst(false);   // 불꽃은 하이라이트 동안에만
      if ((frameT -= dt) > 0) return;   // 전광판은 30fps 로만 다시 그린다
      frameT = 1 / 30;
      cx.fillStyle = 'rgba(4,5,16,0.35)'; cx.fillRect(0, 0, CW, CH);
      if (k < 0.2) {   // 평소: 눈 내리는 밤 마을 영상 (은은하게). 반짝이는 순간과 확실히 구분되게 어둡게
        const g = cx.createLinearGradient(0, 0, 0, CH), h = (t * 10) % 360;
        g.addColorStop(0, `hsla(${h + 220},55%,16%,0.6)`); g.addColorStop(1, `hsla(${h + 280},50%,24%,0.6)`);
        cx.fillStyle = g; cx.fillRect(0, 0, CW, CH);
        cx.fillStyle = 'rgba(30,20,50,0.9)';   // 지붕 실루엣
        for (let i = 0; i < 8; i++) { const x = i * 34, hh = 30 + (i * 37 % 40); cx.fillRect(x, CH - hh, 30, hh); cx.beginPath(); cx.moveTo(x - 2, CH - hh); cx.lineTo(x + 15, CH - hh - 14); cx.lineTo(x + 32, CH - hh); cx.fill(); }
        cx.fillStyle = 'rgba(255,214,120,0.8)';   // 창문 불빛
        for (let i = 0; i < 8; i++) cx.fillRect(i * 34 + 11, CH - 18 - (i * 37 % 40) / 2, 6, 6);
        cx.fillStyle = 'rgba(225,235,255,0.75)';
        for (let i = 0; i < 40; i++) { const x = (i * 61 + Math.sin(t + i) * 6) % CW, y = (i * 47 + t * (12 + i % 5 * 5)) % CH; cx.fillRect(x, y, 3, 3); }
        cx.fillStyle = `rgba(255,200,225,${0.55 + 0.15 * Math.sin(t * 2)})`; cx.font = 'bold 26px sans-serif'; cx.textAlign = 'center';
        cx.fillText('HAPPY', CW / 2, 46); cx.fillText('HOLIDAYS', CW / 2, 76);
        cx.font = 'bold 20px sans-serif'; cx.fillText('MERRY CHRISTMAS', CW / 2, CH * 0.66);   // 사진 틀에 들어오는 높이
      }
      if (k >= 0.2) {   // 하이라이트 동안: 벽 전체가 따뜻하게 켜지고 글자도 밝게
        const g = cx.createRadialGradient(CW / 2, CH * 0.72, 10, CW / 2, CH * 0.72, CW);
        g.addColorStop(0, 'rgba(120,40,90,0.35)'); g.addColorStop(1, 'rgba(20,10,40,0.2)'); cx.fillStyle = g; cx.fillRect(0, 0, CW, CH);
        cx.fillStyle = '#fff0a0'; cx.font = 'bold 22px sans-serif'; cx.textAlign = 'center'; cx.fillText('MERRY CHRISTMAS', CW / 2, CH * 0.95);
      }
      if (flashA > 0) { cx.fillStyle = `rgba(255,190,120,${flashA * 0.45})`; cx.fillRect(0, 0, CW, CH); }   // 터지는 순간 벽 전체가 번쩍
      for (const s of sparks) { s.x += s.vx * 2; s.y += s.vy * 2; s.vy += 0.05; s.life -= 0.03; cx.globalAlpha = Math.max(0, s.life); cx.fillStyle = s.col; cx.fillRect(s.x - 4, s.y - 4, 9, 9); }   // 불꽃 알갱이 = LED 2칸
      cx.globalAlpha = 1; sparks = sparks.filter(s => s.life > 0);
      tex.needsUpdate = true;
      pl.intensity = 20 + 140 * k;   // 화면 빛이 앞 도로·인도를 물들인다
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
