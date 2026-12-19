// p3 장소 3곳 — polyfork 부품(실측 크기 그대로) + 큰 배경은 절차 생성(빌딩·거대 트리·책장 벽·LED). 각 장소는 "배경 하이라이트" 순간을 가진다
import * as THREE from 'three';

export const PLACES = [
  { id: 'market', bgm: 'bgm_xmas_street', name: '압구정 현다이 크리스마스', lines: ['압구정', '현다이', '크리스마스'], short: '압구정 현다이', lv: '★☆☆ 행인 적음', ref: '야외 마켓 · 회전목마 · 대형 트리', tip: '트리 전구가 반짝일 때!',
    spawn: [1.5, 3.2], speed: 1.0, hlName: '트리 조명 반짝', bg: 0x0d1430 },
  { id: 'library', bgm: 'bgm_xmas_wishes', name: '코엑쑤 달마당 도서관', lines: ['코엑쑤', '달마당', '도서관'], short: '달마당 도서관', lv: '★★☆ 행인 보통', ref: '거대한 책장 · 천장의 별', tip: '천장의 별이 켜질 때!',
    spawn: [1.0, 2.3], speed: 1.15, hlName: '별이 반짝', bg: 0x222c4c },
  { id: 'facade', bgm: 'bgm_yuki_machi', name: '구세계 미디어 파사드', lines: ['구세계', '미디어', '파사드'], short: '구세계 파사드', lv: '★★★ 행인 많음', ref: '건물 전광판 불꽃놀이', tip: '전광판 불꽃이 터질 때!',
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
  for (let i = 0; i < n; i++) { p.push([(Math.random() - 0.5) * spread, 20 + Math.random() * 60, -80 - Math.random() * 30]); c.push([0.8, 0.85, 1]); }
  group.add(bulbs(p, c, 0.5, 1.6));
}
function snow(group) {
  const p = [], c = [];
  for (let i = 0; i < 700; i++) { p.push([(Math.random() - 0.5) * 40, Math.random() * 12, -22 + Math.random() * 27]); c.push([0.9, 0.95, 1]); }
  const pts = bulbs(p, c, 0.12, 1.1);
  pts.userData.snow = true;
  group.add(pts);
  return pts;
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

// ---- 큰 배경용 절차 소품 (멀리 있어도 크게 보여야 하는 것들) ----
// 밤 빌딩 창문 텍스처: 어두운 벽 + 무작위로 켜진 창
function windowTex(cols, rows, warm = 0.6) {
  const c = document.createElement('canvas'); c.width = cols * 8; c.height = rows * 10;
  const g = c.getContext('2d'); g.fillStyle = '#141826'; g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const r = Math.random();
    g.fillStyle = r < 0.45 ? '#1e2538' : r < 0.45 + warm * 0.55 ? '#ffd890' : '#bcd4ff';
    g.fillRect(x * 8 + 2, y * 10 + 2, 4, 6);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t;
}
// 밤 빌딩 (불 켜진 창문). 조명 영향 없이 스스로 빛난다
function tower(group, x, z, w, h, d, warm) {
  const tex = windowTex(Math.round(w / 1.6), Math.round(h / 3.2), warm);
  const side = new THREE.MeshBasicMaterial({ map: tex }); side.color.setScalar(1.2);
  const top = new THREE.MeshBasicMaterial({ color: 0x0c0f18 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, top, side, side]);
  m.position.set(x, h / 2, z); group.add(m); return m;
}
// 거대 트리 (원뿔 여러 겹 + 나선 전구 + 꼭대기 별). 반환: 전구 Points
function bigTree(group, x, z, h, r, colors = PALETTE, size = 0.9) {
  const mat = new THREE.MeshLambertMaterial({ color: 0x1f5a34 });
  for (let i = 0; i < 5; i++) {
    const u = i / 5, ch = h * 0.34, cr = r * (1 - u * 0.78);
    const c = new THREE.Mesh(new THREE.ConeGeometry(cr, ch, 9), mat); c.position.set(x, h * 0.08 + u * h * 0.72 + ch / 2, z); group.add(c);
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.08, r * 0.1, h * 0.12, 6), new THREE.MeshLambertMaterial({ color: 0x4a3020 })); trunk.position.set(x, h * 0.06, z); group.add(trunk);
  const p = [], c = [], n = Math.round(h * 34);
  for (let i = 0; i < n; i++) { const u = i / n, hh = h * 0.1 + u * h * 0.82, rr = (1 - u) * r * 0.98 + 0.2, a = u * h * 4.2; p.push([x + Math.cos(a) * rr, hh, z + Math.sin(a) * rr]); c.push(pick(colors)); }
  const pts = bulbs(p, c, size); group.add(pts);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(h * 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 1.2) })); star.position.set(x, h * 0.95, z); group.add(star);
  return pts;
}
// 바닥 무늬 (멀어질수록 촘촘해져 거리감이 생긴다)
function floorTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const jitter = (base, k) => { const v = (Math.random() - 0.5) * k; return `rgb(${base.map(b => Math.max(0, Math.min(255, b + v))).join(',')})`; };
  if (kind === 'brick') {   // 회베이지 보도블록 (엇갈려 쌓기). 넓은 바닥은 밝고 흐린 색, 진한 빨강·초록은 장식에만 (실제 마켓 사진 실측)
    g.fillStyle = '#74685a'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { g.fillStyle = jitter([170, 152, 130], 26); g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); }
  } else if (kind === 'wood') {   // 크림색 돌 판 (실제 도서관 바닥도 밝은 석재)
    g.fillStyle = '#9a8468'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = jitter([212, 190, 156], 16); g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62); }
  } else if (kind === 'tile') {   // 인도 사각 타일
    g.fillStyle = '#5c5f68'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = jitter([142, 145, 154], 24); g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
  } else {   // 아스팔트
    g.fillStyle = '#26282f'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) { g.fillStyle = jitter([46, 48, 56], 30); g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// 바닥판: tile = 한 무늬가 덮는 미터
function floor(group, kind, w, d, x, z, tile, y = 0) {
  const t = floorTex(kind); t.repeat.set(w / tile, d / tile);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: t }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m); return m;
}
// 책장 벽 텍스처 (멀리 있는 높은 단은 모델 대신 그림으로 — 삼각형 절약)
function bookTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#4a2c1a'; g.fillRect(0, 0, 128, 128);
  const BK = ['#8a2a2a', '#2a4a7a', '#c8a050', '#3a6a3a', '#e0d0b0', '#6a3a6a', '#b05a2a', '#203040'];
  for (let r = 0; r < 3; r++) {
    let x = 4; const y0 = r * 42 + 6;
    while (x < 122) { const w = 3 + Math.random() * 4, h = 26 + Math.random() * 8; g.fillStyle = pick(BK); g.fillRect(x, y0 + 34 - h, w, h); x += w + 0.5; }
    g.fillStyle = '#2e1a10'; g.fillRect(0, y0 + 34, 128, 6);
  }
  g.fillStyle = '#2e1a10'; g.fillRect(0, 0, 4, 128); g.fillRect(124, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function bookWall(group, w, h, x, y, z, ry = 0) {
  const t = bookTex(); t.repeat.set(w / 2, h / 1.85);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
  m.position.set(x, y + h / 2, z); m.rotation.y = ry; group.add(m); return m;
}

// 배경 없는 큰 글자 (금색 간판 글자처럼, 그림자 한 겹으로 입체감)
function letters(text, w, h, fill, glow = 2.4) {
  const c = document.createElement('canvas'); c.width = 128 * text.length; c.height = 160; const g = c.getContext('2d');
  g.font = 'bold 120px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#5a3a0a'; g.fillText(text, c.width / 2 + 5, 86);
  g.fillStyle = fill; g.fillText(text, c.width / 2, 80);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3 }); m.color.setScalar(glow);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}
// 길(점 목록)을 따라 세운 띠. 점마다 {x, z, s(누적 길이)}. uv.x = s / 전체 길이
function ribbon(path, y0, y1, mat, off = 0) {
  const L = path[path.length - 1].s, pos = [], uv = [], idx = [];
  path.forEach((p, i) => { pos.push(p.x + p.nx * off, y0, p.z + p.nz * off, p.x + p.nx * off, y1, p.z + p.nz * off); uv.push(p.s / L, 0, p.s / L, 1); if (i) { const a = i * 2 - 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
// 모서리가 둥근 건물 외곽: 정면(왼쪽으로 L1) → 반지름 R 곡면 → 옆면(뒤로 L2)
function cornerPath(L1, R, L2) {
  const p = []; let s = 0, prev = null;
  const push = (x, z, nx, nz) => { if (prev) s += Math.hypot(x - prev.x, z - prev.z); prev = { x, z, nx, nz, s }; p.push(prev); };
  for (let i = 0; i <= 8; i++) push(-L1 + L1 * i / 8, 0, 0, 1);
  for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI / 2; push(R * Math.sin(a), -R + R * Math.cos(a), Math.sin(a), Math.cos(a)); }
  for (let i = 1; i <= 6; i++) push(R, -R - L2 * i / 6, 1, 0);
  return p;
}

/** 장소를 만든다. put(id) 로 모델 복제본을 얻는다. 반환: { group, update(t, dt), highlight() }
 *  카메라는 인물 앞 약 4.2 m (35mm 환산). 랜드마크는 20~40 m 뒤에 크게 두고, 사이를 부스·사람·바닥 무늬로 잇는다 (기획서 참고 사진 구도) */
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
  let hl = 0, nextHl = 4;
  let flakes = null, update = () => {};

  if (id === 'market') {
    // 모티브: 여의도 백화점 크리스마스 마을(뉴욕 벽돌 거리) + 잠실 마켓의 거대 트리·회전목마
    floor(group, 'brick', 140, 110, 0, -40, 1.6);
    // 앞: 아치·가로등이 사진 테두리 역할
    P('candy-cane-arch-c17ce3', 0, -3.2);
    for (const x of [-3, 3]) P('garland-lamp-post-af02f0', x, -1.2);
    P('wrapped-present-pile-b2ddd9', 2.2, -2.4, -0.3);
    // 중간: 부스 골목 (양옆으로 줄지어 깊이를 만든다)
    for (const [x, z, r] of [[-6.5, -8, 0.5], [7, -7.5, -0.5], [-8, -13, 0.4], [8.5, -13, -0.4], [-9.5, -18, 0.3], [10, -19, -0.3], [-4.5, -24, 0.2], [12, -25, -0.2]]) P('christmas-market-stall-e0ebe9', x, z, r);
    P('hot-cocoa-stand-884f36', -11.5, -9.5, 0.6); P('hot-cocoa-stand-884f36', 5.2, -27, -0.1);
    P('carousel-39cbc8', -14, -24, 0.4);
    for (const [x, z] of [[-5, -4.6], [5.4, -4], [-4, -12], [4.2, -11], [-3, -19], [16, -16]]) P('front-yard-fir-tree-0a278d', x, z, x);
    for (const [x, z] of [[-4.6, -6], [4.8, -6.5], [-5.4, -16], [5.6, -16]]) P('street-oil-lamp-d246ea', x, z);
    add(sign('핫초코', 2.4, 0.7, '#4a1a12', '#ffd9a0'), -11.5, 3.4, -7.4, 0.6);
    add(sign('오너먼트', 2.6, 0.6, '#123a22', '#fff2b0'), -6.5, 3.2, -6, 0.5);
    add(sign('쿠키', 1.6, 0.6, '#3a1a3a', '#ffc0e0'), 7, 3.2, -5.5, -0.5);
    // 거대 트리 (16 m)
    const treeLights = bigTree(group, 3.5, -22, 16, 5.2);
    // 뒤: 뉴욕풍 벽돌 상점가 + 백화점 본관 + 고층 빌딩
    P('corner-shop-5aec8c', -12, -33, 0); P('main-street-storefront-4eb8f7', -18.5, -30); P('christmas-lights-shop-62612d', 14, -33);
    P('skate-shop-bce146', 20.5, -33); P('main-street-storefront-4eb8f7', -24, -30);
    P('department-store-ffbd58', 0, -42);
    add(sign('더 현다이', 7, 1.4, '#2a0d0d', '#ffe6b0', 2.2), 0, 19.5, -35.5);
    for (const [x, z, w, h] of [[-26, -50, 14, 42], [-12, -58, 12, 52], [16, -54, 14, 46], [30, -48, 12, 34], [-36, -44, 10, 28]]) tower(group, x, z, w, h, 12, 0.7);
    // 머리 위 전구 줄: 골목을 따라 겹겹이
    const sp = [], sc = [];
    strand(sp, sc, [-3, 3.3, -1.2], [3, 3.3, -1.2], 30, 0.6);
    for (let k = 0; k < 9; k++) { const z = -5 - k * 2.6; strand(sp, sc, [-11, 6, z], [11, 6, z - 1.2], 60, 1.0); }
    for (let k = 0; k < 4; k++) strand(sp, sc, [-9 + k * 6, 6.5, -4], [-6 + k * 6, 6.5, -28], 50, 1.2, [1, 0.85, 0.5]);
    sc.forEach((c, i) => { if (i % 2) sc[i] = [1, 0.9, 0.72]; });   // 전구 절반은 따뜻한 흰빛: 색 전구만이면 화면이 탁한 갈색으로 뭉친다
    const overhead = bulbs(sp, sc, 0.32, 2.2); group.add(overhead);
    sky(group, 80, 200);
    flakes = snow(group);
    const pl = new THREE.PointLight(0xffdcb0, 40, 30); pl.position.set(3.5, 6, -16); group.add(pl);
    update = (t, k) => {
      // 반짝임은 도서관 트리와 같은 수준(밝기 1.0→1.8 배): 전구가 많고 커서 더 올리면 하얗게 날린다
      treeLights.material.size = 0.5 + 0.25 * k;
      treeLights.material.color.setScalar(1.0 + 0.8 * k);
      overhead.material.color.setScalar(1.2 + 0.4 * k + 0.15 * Math.sin(t * 2));
      pl.intensity = 30 + 50 * k;
    };
  }

  if (id === 'library') {
    // 모티브: 강남 몰 지하 도서관 — 지하층 바닥 + 둘레 1층 회랑(두꺼운 크림색 바닥 끝·둥근 하부등·유리 난간),
    // 지하에서 솟은 둥근 책장 탑(13 m) 꼭대기 앞에 이름 글자, 탑 옆으로 지하→1층 에스컬레이터, 위로 큰 창과 격자 유리 지붕
    floor(group, 'wood', 60, 60, 0, -20, 2.4);
    const cream = new THREE.MeshLambertMaterial({ color: 0xe6d8bc, emissive: 0x3a3020 }), MZ = 6, BACK = -29, SIDE = 14;
    // 1층 회랑 (ㄷ자): 바닥판 + 앞 끝 두꺼운 띠 + 유리 난간
    const slab = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, d), cream); m.position.set(x, MZ - 0.9, z); m.receiveShadow = true; group.add(m); };
    slab(2 * SIDE + 12, 8, 0, BACK - 4);                              // 뒤
    for (const sd of [-1, 1]) slab(6, 30, sd * (SIDE + 3), BACK + 11);  // 양옆
    const glassM = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
    const railTop = new THREE.MeshLambertMaterial({ color: 0x8a8f98 });
    const dl = [], dc = [];   // 회랑 아래 둥근 하부등
    const edge = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = Math.atan2(-(z1 - z0), x1 - x0);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.1), glassM); g.position.set(cx, MZ + 0.55, cz); g.rotation.y = ry; group.add(g);
      const r = new THREE.Mesh(new THREE.BoxGeometry(L, 0.08, 0.08), railTop); r.position.set(cx, MZ + 1.1, cz); r.rotation.y = ry; group.add(r);
      for (let i = 0; i <= L / 2.2; i++) { const u = i / (L / 2.2); dl.push([x0 + (x1 - x0) * u, MZ - 1.85, z0 + (z1 - z0) * u]); dc.push([1, 0.9, 0.7]); }
      for (let i = 0; i <= L / 0.8; i++) { const u = i / (L / 0.8); dl.push([x0 + (x1 - x0) * u, MZ + 1.12, z0 + (z1 - z0) * u]); dc.push([1, 0.8, 0.5]); }
    };
    edge(-SIDE, BACK, SIDE, BACK); edge(-SIDE, BACK, -SIDE, -2); edge(SIDE, BACK, SIDE, -2);
    group.add(bulbs(dl, dc, 0.3, 2.0));
    // 회랑 위 사람들 (난간에 기대 내려다봄): 실루엣 판
    { const pm = new THREE.MeshLambertMaterial({ color: 0x4a3a36 });
      for (let i = 0; i < 14; i++) { const x = -SIDE + 1 + Math.random() * (2 * SIDE - 2); if (Math.abs(x - 2.75) < 2) continue;
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.3), pm); b.position.set(x, MZ + 0.6, BACK - 0.6 - Math.random() * 2); group.add(b);
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), new THREE.MeshLambertMaterial({ color: 0xd8b090 })); h.position.set(x, MZ + 1.37, b.position.z); group.add(h); } }
    // 지하층 벽(회랑 아래): 책장 + 1층: 낮은 책장·가게 불빛, 그 위 큰 창
    bookWall(group, 2 * SIDE + 12, MZ - 1.4, 0, 0, BACK - 7.9);
    for (const sd of [-1, 1]) bookWall(group, 30, MZ - 1.4, sd * (SIDE + 5.9), 0, BACK + 11, -sd * Math.PI / 2);
    bookWall(group, 2 * SIDE + 12, 2.6, 0, MZ, BACK - 7.9);
    for (const sd of [-1, 1]) bookWall(group, 30, 2.6, sd * (SIDE + 5.9), MZ, BACK + 11, -sd * Math.PI / 2);
    const winTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#16233c'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#c8ccd4'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 0, 3, 64);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const win = (w, h, x, y, z, ry = 0) => { const t = winTex.clone(); t.needsUpdate = true; t.repeat.set(w / 3, h / 3); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); m.position.set(x, y + h / 2, z); m.rotation.y = ry; group.add(m); };
    win(2 * SIDE + 12, 12, 0, MZ + 2.6, BACK - 7.95);
    for (const sd of [-1, 1]) win(30, 12, sd * (SIDE + 5.95), MZ + 2.6, BACK + 11, -sd * Math.PI / 2);
    { const t = winTex.clone(); t.needsUpdate = true; t.repeat.set(16, 12); const roof = new THREE.Mesh(new THREE.PlaneGeometry(48, 44), new THREE.MeshBasicMaterial({ map: t })); roof.rotation.x = Math.PI / 2; roof.position.set(0, 20.6, -20); group.add(roof); }
    // 둥근 책장 탑: 둘레를 책장 그림으로 감싼 원기둥형 (지하에서 13 m)
    const towerOf = (x, z, w, d, h) => {
      const r = Math.min(w, d) / 2 - 0.01, p = []; let s = 0, prev = null;
      const push = (px, pz, nx, nz) => { if (prev) s += Math.hypot(px - prev.x, pz - prev.z); prev = { x: px, z: pz, nx, nz, s }; p.push(prev); };
      const hw = w / 2 - r, hd = d / 2 - r;
      const arc = (cx, cz, a0) => { for (let i = 0; i <= 8; i++) { const a = a0 + i / 8 * Math.PI / 2; push(cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)); } };
      arc(hw, hd, 0); arc(-hw, hd, Math.PI / 2); arc(-hw, -hd, Math.PI); arc(hw, -hd, Math.PI * 1.5); push(hw + r, hd, 1, 0);
      const t = bookTex(); t.repeat.set(s / 2, h / 1.85);
      const m = ribbon(p.map(q => ({ ...q, z: -q.z, nz: -q.nz })), 0, h, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
      m.position.set(x, 0, z); group.add(m);
      const sh = new THREE.Shape(); p.forEach((q, i) => sh[i ? 'lineTo' : 'moveTo'](q.x, q.z));
      const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshLambertMaterial({ color: 0x5a3820 })); cap.rotation.x = -Math.PI / 2; cap.position.set(x, h, z); group.add(cap);
    };
    const TX = 7.2;   // 주 탑 x: 에스컬레이터(x 1.3~4.2)와 0.3 m 띄운다 (예전엔 1 m 겹쳤다). 가까워진 카메라에도 틀 안에 들게 폭을 줄였다
    towerOf(TX, -23.5, 5.4, 5.4, 13);     // 주 탑 (에스컬레이터 옆, 이름 글자)
    towerOf(-12, -21, 4.6, 4.6, 13);      // 왼쪽 탑
    add(letters('달마당 도서관', 5.4, 1.06, '#fff0c4', 1.6), TX - 0.3, 11.7, -23.5 + 2.76);
    // 에스컬레이터 한 쌍: 지하 바닥 → 1층 회랑 끝(높이 6) 약 30°. 위 끝은 회랑 바닥 끝 띠 속으로, 아래 끝은 바닥 승강판으로 마감
    const stepTex = (() => { const c = document.createElement('canvas'); c.width = 16; c.height = 64; const g = c.getContext('2d');
      for (let i = 0; i < 8; i++) { g.fillStyle = '#9aa0a8'; g.fillRect(0, i * 8, 16, 6); g.fillStyle = '#3a3e46'; g.fillRect(0, i * 8 + 6, 16, 2); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const esc = [], rise = MZ, z1 = BACK + 0.4, z0 = z1 + rise / Math.tan(30 * Math.PI / 180), run = z0 - z1, len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
    stepTex.repeat.set(1, len / 0.4 / 8); esc.push(stepTex);
    const steel = new THREE.MeshLambertMaterial({ color: 0xd0d4da }), dark = new THREE.MeshLambertMaterial({ color: 0x2a2d33 });
    const hp = [], hc = [];
    for (const ex of [2.0, 3.5]) {   // 인물(가운데)에 가리지 않게 오른쪽
      const g = new THREE.Group(); g.position.set(ex, rise / 2, (z0 + z1) / 2); g.rotation.x = ang; group.add(g);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, len), steel); body.position.y = -0.5; body.castShadow = true; g.add(body);
      const steps = new THREE.Mesh(new THREE.PlaneGeometry(1.0, len), new THREE.MeshLambertMaterial({ map: stepTex })); steps.rotation.x = -Math.PI / 2; steps.position.y = -0.04; g.add(steps);
      for (const sx of [-0.62, 0.62]) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.9), glassM); gl.rotation.y = Math.PI / 2; gl.position.set(sx, 0.45, 0); g.add(gl);
        const hr = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, len), dark); hr.position.set(sx, 0.92, 0); g.add(hr); }
      // 위 끝 마감: 회랑 바닥 위 승강판 + 손잡이 끝 기둥
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.8), steel); top.position.set(ex, MZ + 0.06, z1 - 0.9); group.add(top);
      for (const sx of [-0.62, 0.62]) { const nw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 1.2), dark); nw.position.set(ex + sx, MZ + 0.5, z1 - 0.7); group.add(nw); }
      // 아래 끝 마감: 바닥 승강판 + 손잡이 둥근 끝
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.6), steel); plate.position.set(ex, 0.06, z0 + 0.8); group.add(plate);
      for (const sx of [-0.62, 0.62]) { const nw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 1.2), dark); nw.position.set(ex + sx, 0.5, z0 + 0.6); group.add(nw); }
      for (const sx of [-0.62, 0.62]) for (let i = 0; i <= 30; i++) { const u = i / 30; hp.push([ex + sx, 1.0 + rise * u, z0 - run * u]); hc.push([0.7, 0.85, 1]); }
    }
    group.add(bulbs(hp, hc, 0.1, 1.6));
    // 중간: 열람 테이블·트리·부스
    for (const [x, z] of [[-7, -7], [-7.5, -10.5], [10.5, -8]]) P('reading-table-lit-lamps-efeb3e', x, z);
    P('christmas-market-stall-e0ebe9', -7, -25, 0.3); P('christmas-market-stall-e0ebe9', 12.5, -12, -0.5);
    for (const x of [-3.4, 3.4]) P('front-yard-fir-tree-0a278d', x, -3.5);
    P('wrapped-present-pile-b2ddd9', -1.6, -4, 0.4); P('wrapped-present-pile-b2ddd9', 1.7, -4.2, -0.5);
    const treeLights = bigTree(group, -5, -18, 12, 3.8, [[1, 0.85, 0.4], [1, 0.95, 0.7], [1, 0.6, 0.3]], 0.4);
    // 천장에 매달린 별 (평소엔 꺼진 금색, 반짝일 때 은은하게)
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.22 : 0.5, a = i / 10 * Math.PI * 2 + Math.PI / 2; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const sg = new THREE.ExtrudeGeometry(star, { depth: 0.08, bevelEnabled: false });
    const sm = new THREE.MeshBasicMaterial({ color: 0xffd34a });
    const stars = [];
    for (let i = 0; i < 34; i++) {
      const s = new THREE.Mesh(sg, sm.clone());
      s.position.set((Math.random() - 0.5) * 26, 8 + Math.random() * 9, -12 - Math.random() * 18);
      s.scale.setScalar(0.8 + Math.random() * 0.9); s.userData.ph = Math.random() * 6;
      group.add(s); stars.push(s);
    }
    const halo = bulbs(stars.map(s => s.position.toArray()), stars.map(() => [1, 0.65, 0.2]), 1.2, 1.0); group.add(halo);
    const pl = new THREE.PointLight(0xffd6a6, 50, 30); pl.position.set(0, 9, -18); group.add(pl);
    const pl2 = new THREE.PointLight(0xffe0b0, 40, 30); pl2.position.set(0, 3, BACK + 4); group.add(pl2);   // 회랑 아래·끝 띠를 비추는 빛
    update = (t, k) => {
      for (const s of stars) { s.rotation.y = t * 0.6 + s.userData.ph; s.material.color.setRGB(1, 0.72 + 0.08 * k, 0.18).multiplyScalar(0.5 + 1.6 * k); }   // 하얗게 날리지 않게 금색 유지
      halo.material.size = 0.4 + 2.2 * k; halo.material.opacity = 0.05 + 0.55 * k;
      for (const st of esc) st.offset.y = (t * 0.6) % 1;
      treeLights.material.color.setScalar(1.0 + 0.8 * k);
      pl.intensity = 45 + 60 * k;
    };
  }

  if (id === 'facade') {
    // 모티브: 명동 백화점 본관 — 건너편 인도에서 넓은 차도·분수 광장 너머 정면 전체 LED 를 찍는다
    floor(group, 'tile', 120, 12, 0, 2, 1.2);              // 이쪽 인도 (z 8 ~ -4)
    floor(group, 'asphalt', 120, 11, 0, -9.5, 3);          // 차도 (z -4 ~ -15)
    floor(group, 'tile', 120, 30, 0, -30, 1.6);            // 건너편 광장
    const plane = (w, d, color, x, z, y = 0.02) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m); return m; };
    for (let i = -15; i <= 15; i++) plane(1.6, 0.14, 0xdddddd, i * 3.2, -9.5);
    for (const z of [-6.8, -12.2]) for (let i = -15; i <= 15; i++) plane(1.6, 0.1, 0xbbbbbb, i * 3.2 + 1.6, z);
    for (let i = 0; i < 9; i++) plane(0.55, 10.4, 0xe8e8e8, -9 + i * 1.1, -9.5);   // 횡단보도
    // 건물: 둥근 모서리를 이쪽으로 향해 비스듬히 선다 (대각선에서 봐야 곡면 LED 와 입체 영상이 산다)
    // 정면 30 m → 반지름 6 m 곡면 → 옆면 20 m, 1층 위 높이 17 m 가 한 장의 LED
    const L1 = 30, R = 6, L2 = 20, BH = 21, path = cornerPath(L1, R, L2), PL = path[path.length - 1].s;
    const bld = new THREE.Group(); bld.position.set(1.5, 0, -33); bld.rotation.y = -0.55; group.add(bld);
    { const sh = new THREE.Shape(); path.forEach((p, i) => sh[i ? 'lineTo' : 'moveTo'](p.x, -p.z)); sh.lineTo(-L1, R + L2 + 4); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: BH, bevelEnabled: false, curveSegments: 4 }); geo.rotateX(-Math.PI / 2);
      const body = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x3a3430 })); body.receiveShadow = true; bld.add(body); }
    const LH = 14, LC = Math.round(PL / 0.27), LR = Math.round(LH / 0.27);
    const cv = document.createElement('canvas'); cv.width = LC * 4; cv.height = LR * 4;
    const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    bld.add(ribbon(path, 5.8, 5.8 + LH, ledMaterial(tex, LC, LR), 0.06));
    { const rp = [], rc = []; for (const p of path) rp.push([p.x + p.nx * 0.1, BH + 0.05, p.z + p.nz * 0.1]); for (const p of rp) rc.push([1, 0.85, 0.6]);   // 지붕선 조명: 밤하늘에 모서리 윤곽
      const rl = bulbs(rp.flatMap((p, i) => i ? [[(p[0] + rp[i - 1][0]) / 2, p[1], (p[2] + rp[i - 1][2]) / 2], p] : [p]), rp.flatMap((p, i) => i ? [rc[0], rc[0]] : [rc[0]]), 0.35, 2); bld.add(rl); }
    const CW = cv.width, CH = cv.height, CU = (L1 + R * Math.PI / 4) / PL * CW;   // 곡면 한가운데의 캔버스 x
    // 1층: 불 켜진 쇼윈도 띠
    { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#2a2420'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffcf8a'; g.fillRect(4, 10, 24, 50); g.fillRect(36, 10, 24, 50);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(PL / 4, 1);
      const m = new THREE.MeshBasicMaterial({ map: t }); m.color.setScalar(1.3); bld.add(ribbon(path, 0.3, 5.5, m, 0.06)); }
    { const sg = sign('구세계', 5, 1.1, '#1a1008', '#ffe0a0', 2); sg.position.set(-7, BH - 1.2, 0.1); bld.add(sg); }
    // 광장: 분수 + 전구 나무
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.3, 0.7, 24), new THREE.MeshLambertMaterial({ color: 0x9a9a9a })); basin.position.set(-8, 0.35, -19); group.add(basin);
    const water = new THREE.Mesh(new THREE.CircleGeometry(3.7, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.6, 1.1) })); water.rotation.x = -Math.PI / 2; water.position.set(-8, 0.66, -19); group.add(water);
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.5, 3, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.9, 1.3), transparent: true, opacity: 0.6 })); jet.position.set(-8, 2, -19); group.add(jet);
    const fp = [], fc = [];
    for (const [tx, tz] of [[-14, -18], [-2, -17.5], [9, -17], [-11, -24], [14, -22], [-17, -28]]) {
      P('front-yard-fir-tree-0a278d', tx, tz);
      for (let i = 0; i < 30; i++) { const u = i / 30, a = u * 25, r = (1 - u) * 0.6; fp.push([tx + Math.cos(a) * r, 0.3 + u * 2.4, tz + Math.sin(a) * r]); fc.push(pick(PALETTE)); }
    }
    group.add(bulbs(fp, fc, 0.3));
    // 양옆 상가 + 간판, 뒤로 고층 빌딩
    P('main-street-storefront-4eb8f7', -21, -17); P('corner-shop-5aec8c', -28, -21); P('skate-shop-bce146', 21, -20); P('cafe-storefront-unit-443728', 28.5, -20);
    for (const [t, x, z, bg] of [['화장품', -19.4, -15.5, '#c0105a'], ['환전', -22.6, -15.5, '#1050c0'], ['카페', 18.6, -15.8, '#2a7a3a'], ['분식', 23.6, -15.8, '#d06010'], ['약국', -26, -16.4, '#0a7a7a']]) add(sign(t, 0.9, 0.9 * t.length, bg, '#ffffff', 1.8), x, 4.6, z);
    for (const [x, z, w, h] of [[-32, -44, 14, 40], [32, -46, 16, 48], [-48, -40, 12, 30], [48, -42, 12, 36], [0, -70, 20, 60]]) tower(group, x, z, w, h, 12, 0.55);
    // 이쪽 인도: 가로등·버스 정류장
    for (const x of [-9, 9]) P('avenue-street-light-b7000e', x, -3.6, Math.PI);
    P('bus-stop-shelter-3355c2', -13.5, -2.6);
    // 오가는 차 (차로 4개)
    const cars = [];
    const car = (mid, z, x, v) => { const o = P(mid, x, z, v > 0 ? Math.PI / 2 : -Math.PI / 2); cars.push({ o, v }); };
    car('city-taxi-eefa91', -5.4, -14, 7); car('low-floor-city-bus-c64301', -8.1, 10, 5.5); car('city-taxi-eefa91', -10.9, 6, -8);
    car('city-taxi-eefa91', -13.6, -18, -6.5); car('city-taxi-eefa91', -5.4, 20, 7.5);
    sky(group, 60, 200);
    flakes = snow(group);
    const pl = new THREE.PointLight(0xff6090, 0, 40); pl.position.set(3, 10, -15); group.add(pl);
    let sparks = [];
    const burst = (big) => {
      // 사진 틀에 들어오는 건 화면 아래쪽 절반 → 그 높이에서 터뜨린다
      const x = CU + (Math.random() - 0.5) * CW * 0.6, y = CH * (0.25 + Math.random() * 0.45), col = `hsl(${Math.random() * 360},100%,62%)`, n = big ? 160 : 55;
      for (let i = 0; i < n; i++) { const a = i / n * 7, v = (big ? 3.6 : 2) * (0.6 + Math.random() * 0.4); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col }); }
    };
    let frameT = 0, flashA = 0;
    update = (t, k, dt, hlStart) => {
      for (const c of cars) { c.o.position.x += c.v * dt; if (Math.abs(c.o.position.x) > 40) c.o.position.x = -Math.sign(c.v) * 40; }
      jet.scale.y = 1 + 0.08 * Math.sin(t * 6);
      if (hlStart) { burst(true); burst(true); burst(true); burst(true); flashA = 1; }
      flashA = Math.max(0, flashA - dt * 2.5);
      if (k > 0.3 && Math.random() < dt * 5) burst(false);   // 불꽃은 하이라이트 동안에만
      if ((frameT -= dt) > 0) return;   // 전광판은 30fps 로만 다시 그린다
      frameT = 1 / 30;
      cx.fillStyle = 'rgba(4,5,16,0.35)'; cx.fillRect(0, 0, CW, CH);
      if (k < 0.2) {   // 평소: 눈 내리는 밤 마을 영상 (은은하게)
        const g = cx.createLinearGradient(0, 0, 0, CH), h = (t * 10) % 360;
        g.addColorStop(0, `hsla(${h + 220},55%,16%,0.6)`); g.addColorStop(1, `hsla(${h + 280},50%,24%,0.6)`);
        cx.fillStyle = g; cx.fillRect(0, 0, CW, CH);
        cx.fillStyle = 'rgba(30,20,50,0.9)';
        for (let i = 0; i < Math.ceil(CW / 34); i++) { const x = i * 34, hh = 24 + (i * 37 % 40); cx.fillRect(x, CH - hh, 30, hh); cx.beginPath(); cx.moveTo(x - 2, CH - hh); cx.lineTo(x + 15, CH - hh - 14); cx.lineTo(x + 32, CH - hh); cx.fill(); }
        cx.fillStyle = 'rgba(255,214,120,0.8)';
        for (let i = 0; i < Math.ceil(CW / 34); i++) cx.fillRect(i * 34 + 11, CH - 16 - (i * 37 % 40) / 2, 6, 6);
        cx.fillStyle = 'rgba(225,235,255,0.75)';
        for (let i = 0; i < 70; i++) { const x = (i * 61 + Math.sin(t + i) * 6) % CW, y = (i * 47 + t * (12 + i % 5 * 5)) % CH; cx.fillRect(x, y, 3, 3); }
        cx.fillStyle = `rgba(255,200,225,${0.55 + 0.15 * Math.sin(t * 2)})`; cx.font = 'bold 40px sans-serif'; cx.textAlign = 'center';
        cx.fillText('MERRY CHRISTMAS', CU - CW * 0.2, CH * 0.6);
        // 아나모픽 선물 상자: 세로 모서리를 곡면 한가운데에 맞춰 왼쪽 면은 정면, 오른쪽 면은 옆면에 그린다 → 비스듬히 보면 튀어나와 보인다
        const bob = Math.sin(t * 1.5) * 6, bw = 70, bh = 76, by = CH * 0.42 + bob, dy = 22;
        cx.fillStyle = '#a0182c'; cx.beginPath(); cx.moveTo(CU - bw, by + dy); cx.lineTo(CU, by + dy * 2); cx.lineTo(CU, by + dy * 2 + bh); cx.lineTo(CU - bw, by + dy + bh); cx.fill();
        cx.fillStyle = '#d82a40'; cx.beginPath(); cx.moveTo(CU, by + dy * 2); cx.lineTo(CU + bw, by + dy); cx.lineTo(CU + bw, by + dy + bh); cx.lineTo(CU, by + dy * 2 + bh); cx.fill();
        cx.fillStyle = '#ff6a7a'; cx.beginPath(); cx.moveTo(CU - bw, by + dy); cx.lineTo(CU, by); cx.lineTo(CU + bw, by + dy); cx.lineTo(CU, by + dy * 2); cx.fill();
        cx.fillStyle = '#ffd34a'; cx.fillRect(CU - 5, by + dy * 2, 10, bh);
        cx.beginPath(); cx.moveTo(CU - bw / 2 - 5, by + dy * 1.5); cx.lineTo(CU + bw / 2 - 5, by + dy * 0.5); cx.lineTo(CU + bw / 2 + 5, by + dy * 0.5); cx.lineTo(CU - bw / 2 + 5, by + dy * 1.5); cx.fill();
        cx.beginPath(); cx.ellipse(CU - 16, by + dy - 10 + bob * 0.3, 18, 10, -0.4, 0, 7); cx.ellipse(CU + 16, by + dy - 10 + bob * 0.3, 18, 10, 0.4, 0, 7); cx.fill();
      } else {   // 하이라이트: 벽 전체가 따뜻하게
        const g = cx.createRadialGradient(CU, CH * 0.6, 10, CU, CH * 0.6, CW * 0.5);
        g.addColorStop(0, 'rgba(120,40,90,0.35)'); g.addColorStop(1, 'rgba(20,10,40,0.2)'); cx.fillStyle = g; cx.fillRect(0, 0, CW, CH);
      }
      if (flashA > 0) { cx.fillStyle = `rgba(255,190,120,${flashA * 0.45})`; cx.fillRect(0, 0, CW, CH); }
      for (const s of sparks) { s.x += s.vx * 2; s.y += s.vy * 2; s.vy += 0.05; s.life -= 0.03; cx.globalAlpha = Math.max(0, s.life); cx.fillStyle = s.col; cx.fillRect(s.x - 4, s.y - 4, 9, 9); }
      cx.globalAlpha = 1; sparks = sparks.filter(s => s.life > 0);
      tex.needsUpdate = true;
      pl.intensity = 30 + 220 * k;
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
