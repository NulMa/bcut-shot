// 전문가 모드 (시험 기능) — 스마트폰 카메라 "프로 모드" 를 흉내 낸다.
// 타이밍 게임이 아니라 "사진을 잘 찍으려면 무엇을 맞춰야 하나" 를 익히는 가이드.
//   조작: ISO · 셔터 속도 · 색온도(WB) · 초점 거리 · 줌 · 카메라 높이 · 좌우(구도) · 수평
//   상황(매 컷 랜덤): 장소 · 시간대 · 날씨 · 역광 · 인물까지 거리 · 배치(좌우 반전·인물 위치) · 기울기 · 움직임(점프)
// 노출은 실제 공식(EV = log2(N²/t) − log2(ISO/100), 폰 조리개 f/1.8 고정)으로 계산하고,
// 화면 효과(밝기·색 틀어짐·노이즈·초점 흐림·흔들림)는 아래 후처리 셰이더가 그 값대로 그린다.
import * as THREE from 'three';

const N2 = 1.8 * 1.8;   // 폰 메인 카메라 조리개 f/1.8
// 실제 폰 프로 모드처럼 1/3 스톱 간격
export const ISO = [50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400];
export const SHUT = [8000, 6400, 5000, 4000, 3200, 2500, 2000, 1600, 1250, 1000, 800, 640, 500, 400, 320, 250, 200, 160, 125, 100, 80, 60, 50, 40, 30, 25, 20, 15, 13, 10, 8, 6, 5, 4];   // 1/x 초
export const ZOOM = [0.6, 1, 2, 3];
const hName = v => v < 0.7 ? '로우' : v < 1.2 ? '허리' : v < 1.7 ? '눈높이' : '하이';
const HAND = { 0.6: 8, 1: 15, 2: 30, 3: 60 };   // 손떨림 한계 1/x (손떨림 보정 포함, 줌할수록 엄격)
const MOTION = 500;                              // 점프를 멈춰 찍는 셔터 1/x

// 조작 목록: vals 가 있으면 칸 이동(인덱스), 없으면 연속값
export const CTRL = [
  { id: 'iso', name: 'ISO', vals: ISO, def: ISO.indexOf(100), fmt: v => `${v}` },
  { id: 'sh', name: '셔터', vals: SHUT, def: SHUT.indexOf(125), fmt: v => `1/${v}` },
  { id: 'wb', name: '색온도', min: 2300, max: 8000, step: 100, def: 5500, fmt: v => `${v}K` },
  { id: 'fd', name: '초점', min: 0, max: 2.2, step: 0.01, def: 1 / 3, fmt: v => v < 0.02 ? '∞' : `${(1 / v).toFixed(1)}m` },
  { id: 'zoom', name: '줌', vals: ZOOM, def: 1, fmt: v => `${v}x` },
  { id: 'hgt', name: '높이', min: 0.2, max: 2.0, step: 0.05, def: 1.5, fmt: v => `${v.toFixed(2)}m ${hName(v)}` },
  { id: 'tilt', name: '위아래', min: -20, max: 20, step: 0.5, def: 0, fmt: v => v === 0 ? '0°' : `${v > 0 ? '↑' : '↓'} ${Math.abs(v)}°` },
  { id: 'pan', name: '좌우', min: -1.6, max: 1.6, step: 0.05, def: 0, fmt: v => v === 0 ? '가운데' : `${v > 0 ? '→' : '←'} ${Math.abs(v).toFixed(2)}m` },
  { id: 'lvl', name: '수평', min: -8, max: 8, step: 0.5, def: 0, fmt: v => `${v > 0 ? '+' : ''}${v}°` },
];
export const GUIDE = {
  iso: '빛을 얼마나 키울지. 낮을수록 깨끗하고 높을수록 자글자글한 노이즈가 생긴다. 맑은 낮 50~100 · 실내 400~800 · 밤 800~3200. 셔터를 먼저 정하고 남는 만큼만 올리자.',
  sh: '빛을 받는 시간. 빠를수록 움직임이 멈추지만 어두워진다. 손에 들고 찍으면 1x 기준 1/15보다 빠르게, 줌할수록 더 빠르게(2x 1/30 · 3x 1/60). 점프는 1/500 이상.',
  wb: '조명 색에 맞춰야 흰 옷이 하얗게 나온다. 맑은 낮 5500K · 흐림 6500K · 눈 오는 날 6800K · 노을 3500K · 전구 3000K · LED 전광판 4500K · 창가 4800K. 숫자가 조명보다 낮으면 파랗게, 높으면 노랗게 나온다.',
  fd: '인물 얼굴이 또렷해질 때까지 돌린다. 인물까지 거리와 같게 맞추면 된다. 배경이 조금 흐려지는 건 정상 — 인물 사진 느낌.',
  zoom: '전신이면 인물이 화면 높이의 절반~9할. 멀면 2x·3x, 가까우면 1x·0.6x. 너무 크게 잡아 발끝을 자르지 않기.',
  hgt: '카메라를 드는 높이(5cm 단위). 카메라는 인물 허리 쪽을 향하므로 낮출수록 올려다보는 각도가 된다. 전신은 무릎~허리 높이(0.5~1m)에서 살짝 올려 찍으면 다리가 길어 보이고, 눈높이 이상에서 내려 찍으면 작아 보인다.',
  tilt: '카메라를 위아래로 기울여 화면에 담기는 범위를 옮긴다. 하늘·장식을 더 넣고 싶으면 위로, 바닥을 줄이고 발끝을 화면 아래쪽 끝 가까이 두면 다리가 길어 보인다. 머리 위 여백이 너무 크지 않게.',
  pan: '인물을 화면 가운데보다 세로 삼분할 선(격자 세로줄)에 두면 배경이 살고 안정적이다.',
  lvl: '바닥선·건물이 기울면 어색하다. 화면 가운데 수평계가 초록이 될 때까지 맞추자.',
};
export const val = (c, raw) => c.vals ? c.vals[raw] : raw;
export function defaults() { const s = {}; for (const c of CTRL) s[c.id] = c.def; return s; }
export const get = (s, id) => val(CTRL.find(c => c.id === id), s[id]);

// 색온도 → RGB (Tanner Helland 근사, sRGB 0~1)
export function kelvinRGB(K) {
  const t = K / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
  const c = v => Math.min(255, Math.max(0, v)) / 255;
  return [c(r), c(g), c(b)];
}
const lin = a => a.map(v => Math.pow(v, 2.2));
/** 최종 색 배율 (선형) = 조명 색 ÷ 카메라가 가정한 조명 색. 둘이 같으면 (1,1,1) 이라 흰색이 흰색으로 나온다. 밝기는 유지 */
export function colorCast(lightK, camK) {
  const L = lin(kelvinRGB(lightK)), C = lin(kelvinRGB(camK)), g = L.map((v, i) => v / C[i]);
  const l = 0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2];
  return new THREE.Vector3(g[0] / l, g[1] / l, g[2] / l);
}

// ---------- 상황 ----------
// 장소별 가능한 시간대·날씨와 그때의 장면 밝기(EV, ISO100 기준)·조명 색온도
const LIGHT = {
  market: [
    { time: 'day', weather: 'clear', ev: 14, K: 5500, light: '맑은 햇빛' },
    { time: 'day', weather: 'cloudy', ev: 12, K: 6500, light: '흐린 하늘' },
    { time: 'day', weather: 'snow', ev: 12.5, K: 6800, light: '눈 오는 하늘' },
    { time: 'sunset', weather: 'clear', ev: 10, K: 3500, light: '노을빛' },
    { time: 'night', weather: 'clear', ev: 6, K: 3000, light: '전구 장식·가로등' },
    { time: 'night', weather: 'snow', ev: 5.5, K: 3000, light: '전구 장식·가로등' },
  ],
  library: [
    { time: 'day', weather: 'in', ev: 9, K: 4800, light: '창가 빛 + 실내등' },
    { time: 'night', weather: 'in', ev: 7, K: 3000, light: '노란 전구 조명' },
  ],
  facade: [
    { time: 'sunset', weather: 'clear', ev: 10, K: 3800, light: '노을빛' },
    { time: 'night', weather: 'clear', ev: 7, K: 4500, light: 'LED 전광판' },
    { time: 'night', weather: 'snow', ev: 6.5, K: 4500, light: 'LED 전광판' },
  ],
};
export const TIME_NAME = { day: '☀️ 낮', sunset: '🌇 노을', night: '🌙 밤' };
export const WEATHER_NAME = { clear: '맑음', cloudy: '☁️ 흐림', snow: '❄️ 눈', in: '🏠 실내' };
const STILL_POSES = ['v', 'fheart', 'flower', 'cheek', 'smile', 'think'];   // 2D 그림 포즈 (main.js SPR_P)
const rnd = (a, b) => a + Math.random() * (b - a);

export function makeScenario(places) {
  const placeIdx = Math.floor(Math.random() * places.length), place = places[placeIdx];
  const L = LIGHT[place.id][Math.floor(Math.random() * LIGHT[place.id].length)];
  const backlit = L.weather === 'clear' && L.time !== 'night' && Math.random() < 0.45;
  const motion = Math.random() < 0.25;
  return {
    placeIdx, ...L, backlit, motion,
    target: L.ev - (backlit ? 1 : 0),              // 인물 기준으로 맞춰야 하는 노출
    dist: +rnd(1.3, 7).toFixed(2),                  // 카메라 ~ 인물 (m)
    girlX: +rnd(-1.1, 1.1).toFixed(2),              // 인물 좌우 위치
    mirror: Math.random() < 0.5,                    // 건물 배치 좌우 반전
    roll0: +(rnd(2, 6) * (Math.random() < 0.5 ? -1 : 1)).toFixed(1),   // 손이 기울어진 각도
    shakeDir: Math.random() * Math.PI,
    pose: motion ? 'jump' : STILL_POSES[Math.floor(Math.random() * STILL_POSES.length)],
  };
}

// ---------- 계산 ----------
export function settingsEV(s) { return Math.log2(N2 * get(s, 'sh')) - Math.log2(get(s, 'iso') / 100); }
/** 노출계 눈금: 장면 평균 기준 (+면 밝게 찍힘). 역광이면 인물은 이보다 1스톱 어둡다 */
export const meter = (sc, s) => sc.ev - settingsEV(s);
export const handLimit = s => HAND[get(s, 'zoom')];
/** 이 상황에서 노출을 맞추면서 쓸 수 있는 가장 낮은 ISO */
export function minIso(sc, s) {
  const tl = sc.motion ? Math.max(MOTION, handLimit(s)) : handLimit(s);
  const need = 100 * Math.pow(2, Math.log2(N2 * tl) - sc.target);
  return ISO.find(i => i >= need * 0.84) ?? 6400;
}
/** 화면 효과 값 (후처리 셰이더용). pxPerM: 인물 거리에서 1m 가 몇 px 인지 */
export function effects(sc, s, pxPerM, frameH) {
  const t = 1 / get(s, 'sh'), hand = 1 / handLimit(s), z = get(s, 'zoom');
  const shakeLen = t > hand * 0.7 ? Math.min(30, (t / hand - 0.7) * 5) : 0;
  return {
    gain: Math.min(16, Math.max(1 / 16, Math.pow(2, meter(sc, s)))),
    wb: colorCast(sc.K, get(s, 'wb')),
    noise: 0.018 * Math.pow(Math.max(0, Math.log2(get(s, 'iso') / 100)), 1.2),
    focusD: get(s, 'fd'),
    coc: 9 * Math.pow(z, 1.5) * frameH / 700,
    shake: new THREE.Vector2(Math.cos(sc.shakeDir), Math.sin(sc.shakeDir)).multiplyScalar(shakeLen),
    smotion: new THREE.Vector2(0, sc.motion ? Math.min(60, 2.5 * t * pxPerM) : 0),
  };
}

// ---------- 후처리: 노출 · 색온도 · 노이즈 · 초점(깊이) · 흔들림 ----------
export class ProPost {
  constructor(renderer) {
    this.r = renderer; this.rt = null;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 300 },
        gain: { value: 1 }, wb: { value: new THREE.Vector3(1, 1, 1) }, noise: { value: 0 }, seed: { value: 0 },
        focusD: { value: 0.3 }, coc: { value: 8 }, shake: { value: new THREE.Vector2() }, subjD: { value: 3 }, smotion: { value: new THREE.Vector2() },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        #include <packing>
        uniform sampler2D tColor, tDepth; uniform vec2 res, shake, smotion; uniform float near, far, gain, noise, seed, focusD, coc, subjD; uniform vec3 wb;
        varying vec2 vUv;
        float viewD(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
        void main() {
          float d = viewD(vUv);
          float r = min(16.0, abs(1.0 / d - focusD) * coc);
          vec2 mv = shake + (abs(d - subjD) < 0.8 ? smotion : vec2(0.0));
          vec3 acc = vec3(0.0);
          for (int i = 0; i < 20; i++) {
            float fi = float(i), a = fi * 2.39996, rr = sqrt((fi + 0.5) / 20.0);
            vec2 o = vec2(cos(a), sin(a)) * rr * r + mv * ((fi + 0.5) / 20.0 - 0.5);
            acc += texture2D(tColor, vUv + o / res).rgb;
          }
          vec3 c = acc / 20.0 * gain * wb;
          c += (rnd(vUv * res) - 0.5) * noise * (0.6 + 0.4 * rnd(vUv * res + 7.0));
          gl_FragColor = linearToOutputTexel(vec4(toneMapping(max(c, 0.0)), 1.0));
        }`,
      depthTest: false, depthWrite: false,
    });
    this.scene = new THREE.Scene(); this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  ensure() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2());
    if (this.rt && this.rt.width === s.x && this.rt.height === s.y) return;
    this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(s.x, s.y) });
    this.mat.uniforms.res.value.copy(s);
  }
  render(scene, camera, fx, subjD, pr) {
    this.ensure();
    this.r.setRenderTarget(this.rt); this.r.render(scene, camera); this.r.setRenderTarget(null);
    const u = this.mat.uniforms;
    u.tColor.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture; u.near.value = camera.near; u.far.value = camera.far;
    u.gain.value = fx.gain; u.wb.value.copy(fx.wb); u.noise.value = fx.noise; u.seed.value = Math.random() * 100;
    u.focusD.value = fx.focusD; u.coc.value = fx.coc * pr; u.shake.value.copy(fx.shake).multiplyScalar(pr); u.smotion.value.copy(fx.smotion).multiplyScalar(pr); u.subjD.value = subjD;
    this.r.render(this.scene, this.cam);
  }
}

// ---------- 채점 (한 장 100점) ----------
// 밝기 25 · 색감 20 · 초점 20 · 흔들림 15 · 구도 10 · 수평 10. 항목마다 만점 구간과 0점 경계 사이를 직선으로 깎는다.
// 아쉬운 항목에는 "다음엔 이렇게" 한 줄을 붙인다 (정답 숫자 대신 방향 위주).
const lerp01 = (x, full, zero) => Math.max(0, Math.min(1, (zero - x) / (zero - full)));
export function grade(sc, s, { fx, comp, size, roll, frameH }) {
  const items = [], add = (name, pts, max, tip) => items.push({ name, pts: Math.round(pts), max, tip: Math.round(pts) >= max ? '' : tip });
  // 밝기: 인물 기준 노출(역광이면 노출계 +1)과의 차이. 필요 이상 높은 ISO 는 노이즈로 감점
  const e = meter(sc, s) - (sc.backlit ? 1 : 0);
  const extra = Math.log2(get(s, 'iso') / minIso(sc, s)), noisePen = Math.min(8, Math.max(0, extra - 1) * 3);
  const expPts = Math.max(0, 25 * lerp01(Math.abs(e), 0.35, 2) - noisePen);
  add('밝기', expPts, 25, Math.abs(e) > 0.35
    ? (e > 0 ? '사진이 밝게 나왔어요. 셔터를 빠르게 하거나 ISO 를 낮춰 보세요.' : '사진이 어둡게 나왔어요. 셔터를 느리게 하거나 ISO 를 올려 보세요.') + (sc.backlit ? ' 역광이면 노출계 +1 근처가 인물에 맞아요.' : '')
    : `ISO 가 필요보다 높아 노이즈가 생겼어요. ISO ${minIso(sc, s)} 정도면 충분해요.`);
  // 색감: 미레드(1e6/K) 차이 — 사람 눈이 느끼는 색 차이에 가깝다
  const camK = get(s, 'wb'), dm = 1e6 / camK - 1e6 / sc.K;
  add('색감', 20 * lerp01(Math.abs(dm), 10, 70), 20, dm < 0 ? `누렇게 나왔어요. 조명이 ${sc.light}이니 색온도를 낮춰 보세요.` : `푸르게 나왔어요. 조명이 ${sc.light}이니 색온도를 올려 보세요.`);
  // 초점: 화면 기준 흐림 크기 (줌할수록 심도가 얕아 엄격)
  const dd = get(s, 'fd') - 1 / sc.dist, blur = fx.coc * Math.abs(dd) * 700 / frameH;
  add('초점', 20 * lerp01(blur, 0.8, 4.5), 20, dd > 0 ? '초점이 인물보다 앞에 맞았어요. 초점을 더 멀리 돌려 보세요.' : '초점이 인물보다 뒤에 맞았어요. 초점을 더 가까이 돌려 보세요.');
  // 흔들림: 손떨림 + 점프 움직임 (프레임 높이 700px 기준 px)
  const shake = fx.shake.length() * 700 / frameH, mot = fx.smotion.length() * 700 / frameH;
  add('흔들림', 15 * lerp01(shake + mot, 1.5, 14), 15, mot > shake ? '점프가 번졌어요. 움직임을 멈추려면 셔터 1/500 보다 빠르게.' : `손떨림이 생겼어요. 줌 ${get(s, 'zoom')}x 에서는 셔터 1/${handLimit(s)} 보다 빠르게.`);
  // 구도: 삼분할 + 전신이 화면 높이의 절반~9할
  let cp = { PERFECT: 10, GOOD: 7, OK: 5, CUT: 2, MISS: 0 }[comp.grade] ?? 0;
  const sizeBad = comp.grade !== 'MISS' && (size < 0.45 || size > 0.93); if (sizeBad) cp = Math.max(0, cp - 3);
  add('구도', cp, 10, comp.grade === 'MISS' ? '인물이 화면 밖이에요.' : comp.grade === 'CUT' ? '몸이 잘렸어요. 줌을 줄이거나 위아래를 조정해 보세요.' : sizeBad ? (size < 0.45 ? '인물이 너무 작아요. 줌을 당겨 보세요.' : '인물이 꽉 차요. 줌을 줄여 보세요.') : '좌우를 옮겨 인물을 세로 삼분할 선에 두면 더 좋아요.');
  // 수평
  add('수평', 10 * lerp01(Math.abs(roll), 1, 5), 10, '화면이 기울었어요. 수평계가 초록이 될 때까지 맞춰 보세요.');
  return { score: Math.min(100, items.reduce((a, i) => a + i.pts, 0)), items };
}
