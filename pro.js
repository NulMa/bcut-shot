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
export const HEIGHT = [[0.45, '로우'], [0.95, '허리'], [1.5, '눈높이']];
const HAND = { 0.6: 8, 1: 15, 2: 30, 3: 60 };   // 손떨림 한계 1/x (손떨림 보정 포함, 줌할수록 엄격)
const MOTION = 500;                              // 점프를 멈춰 찍는 셔터 1/x

// 조작 목록: vals 가 있으면 칸 이동(인덱스), 없으면 연속값
export const CTRL = [
  { id: 'iso', name: 'ISO', vals: ISO, def: ISO.indexOf(100), fmt: v => `${v}` },
  { id: 'sh', name: '셔터', vals: SHUT, def: SHUT.indexOf(125), fmt: v => `1/${v}` },
  { id: 'wb', name: '색온도', min: 2300, max: 8000, step: 100, def: 5500, fmt: v => `${v}K` },
  { id: 'fd', name: '초점', min: 0, max: 2.2, step: 0.01, def: 1 / 3, fmt: v => v < 0.02 ? '∞' : `${(1 / v).toFixed(1)}m` },
  { id: 'zoom', name: '줌', vals: ZOOM, def: 1, fmt: v => `${v}x` },
  { id: 'hgt', name: '높이', vals: HEIGHT, def: 2, fmt: v => v[1] },
  { id: 'pan', name: '좌우', min: -1.6, max: 1.6, step: 0.05, def: 0, fmt: v => v === 0 ? '가운데' : `${v > 0 ? '→' : '←'} ${Math.abs(v).toFixed(2)}m` },
  { id: 'lvl', name: '수평', min: -8, max: 8, step: 0.5, def: 0, fmt: v => `${v > 0 ? '+' : ''}${v}°` },
];
export const GUIDE = {
  iso: '빛을 얼마나 키울지. 낮을수록 깨끗하고 높을수록 자글자글한 노이즈가 생긴다. 맑은 낮 50~100 · 실내 400~800 · 밤 800~3200. 셔터를 먼저 정하고 남는 만큼만 올리자.',
  sh: '빛을 받는 시간. 빠를수록 움직임이 멈추지만 어두워진다. 손에 들고 찍으면 1x 기준 1/15보다 빠르게, 줌할수록 더 빠르게(2x 1/30 · 3x 1/60). 점프는 1/500 이상.',
  wb: '조명 색에 맞춰야 흰 옷이 하얗게 나온다. 맑은 낮 5500K · 흐림 6500K · 눈 오는 날 6800K · 노을 3500K · 전구 3000K · LED 전광판 4500K · 창가 4800K. 숫자가 조명보다 낮으면 파랗게, 높으면 노랗게 나온다.',
  fd: '인물 얼굴이 또렷해질 때까지 돌린다. 인물까지 거리와 같게 맞추면 된다. 배경이 조금 흐려지는 건 정상 — 인물 사진 느낌.',
  zoom: '전신이면 인물이 화면 높이의 절반~9할. 멀면 2x·3x, 가까우면 1x·0.6x. 너무 크게 잡아 발끝을 자르지 않기.',
  hgt: '전신은 허리 아래 높이에서 살짝 올려 찍으면 다리가 길어 보인다. 눈높이에서 내려 찍으면 키가 작아 보인다.',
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
const STILL_POSES = ['v', 'fheart', 'flower', 'bigheart', 'hip'];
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

/** 채점 (100점): 노출 25 · ISO 10 · 셔터 15 · 색온도 15 · 초점 15 · 구도 20 */
export function judgePro(sc, s, geo) {
  const items = [];
  const add = (name, sc_, max, ok, tip) => items.push({ name, s: Math.round(sc_), max, ok, tip });
  // 노출
  const d = meter(sc, s) - (sc.backlit ? 1 : 0), ad = Math.abs(d);
  add('노출', ad <= 0.35 ? 25 : ad <= 0.7 ? 18 : ad <= 1.2 ? 8 : 0, 25, ad <= 0.35,
    ad <= 0.35 ? '딱 맞음' + (sc.backlit ? ' (역광이라 노출계보다 +1 밝게 — 잘했어요)' : '')
      : `${d > 0 ? '+' : ''}${d.toFixed(1)}스톱 ${d > 0 ? '밝음 → 셔터를 빠르게 하거나 ISO를 낮추기' : '어두움 → 셔터를 느리게 하거나 ISO를 올리기'}${sc.backlit ? ' · 역광이면 노출계가 +1 쯤일 때 인물이 맞아요' : ''}`);
  // ISO
  const iso = get(s, 'iso'), mi = minIso(sc, s), r = iso / mi;
  add('ISO', r <= 1.01 ? 10 : r <= 2.01 ? 7 : r <= 4.01 ? 4 : 1, 10, r <= 1.01,
    r <= 1.01 ? '노이즈 최소' : `ISO ${iso}는 높아요 → 셔터를 한계까지 느리게 하고 ISO ${mi} 쯤으로`);
  // 셔터
  const sh = get(s, 'sh'), hl = handLimit(s);
  let ss = 15, tip = '흔들림 없음';
  if (sh < hl) { const k = hl / sh; ss = k <= 2.01 ? 8 : 0; tip = `손떨림! 줌 ${get(s, 'zoom')}x 에서는 1/${hl} 보다 빠르게`; }
  if (sc.motion && sh < MOTION) { const k = MOTION / sh; ss = Math.min(ss, k <= 2.01 ? 6 : 0); tip = `점프가 흐려짐 → 1/${MOTION} 이상으로`; }
  add('셔터', ss, 15, ss === 15, tip);
  // 색온도
  const dk = get(s, 'wb') - sc.K, ak = Math.abs(dk);
  add('색온도', ak <= 300 ? 15 : ak <= 700 ? 9 : ak <= 1200 ? 4 : 0, 15, ak <= 300,
    ak <= 300 ? `${sc.light}에 맞음` : `${sc.light}은 약 ${sc.K}K — 지금은 ${dk < 0 ? '파랗게(색온도 올리기)' : '노랗게(색온도 내리기)'} 나와요`);
  // 초점
  const fe = get(s, 'fd') - 1 / sc.dist, af = Math.abs(fe);
  add('초점', af <= 0.04 ? 15 : af <= 0.1 ? 9 : af <= 0.2 ? 4 : 0, 15, af <= 0.04,
    af <= 0.04 ? '얼굴이 또렷' : `초점이 인물보다 ${fe > 0 ? '앞' : '뒤'}에 있어요 → 약 ${sc.dist.toFixed(1)}m 로`);
  // 구도: 삼분할 8 · 크기/잘림 5 · 수평 5 · 앵글 2
  const { G, Fr, roll } = geo, cx = (G.x + G.w / 2 - Fr.x) / Fr.w, hr = G.h / Fr.h;
  const inside = G.x >= Fr.x && G.y >= Fr.y && G.x + G.w <= Fr.x + Fr.w && G.y + G.h <= Fr.y + Fr.h;
  const third = Math.min(Math.abs(cx - 1 / 3), Math.abs(cx - 2 / 3)) < 0.07, center = Math.abs(cx - 0.5) < 0.08;
  const cs = (third ? 8 : center ? 4 : 1), size = !inside || hr > 0.95 ? 0 : hr < 0.45 ? 2 : 5;
  const lv = Math.abs(roll) <= 1 ? 5 : Math.abs(roll) <= 3 ? 2 : 0, low = get(s, 'hgt')[0] < 1 ? 2 : 0;
  const ctips = [];
  if (!third) ctips.push(center ? '가운데보다 삼분할 선에' : '인물을 삼분할 선으로');
  if (size === 0) ctips.push('잘렸어요 — 발끝까지 들어오게');
  else if (size === 2) ctips.push('인물이 작아요 — 줌 올리기');
  if (lv < 5) ctips.push(`수평 ${roll > 0 ? '+' : ''}${roll.toFixed(1)}° 기울어짐`);
  if (!low) ctips.push('허리 아래에서 찍으면 다리가 길어 보여요');
  add('구도', cs + size + lv + low, 20, !ctips.length, ctips.length ? ctips.join(' · ') : '삼분할 · 전신 · 수평 완벽');
  const score = items.reduce((a, i) => a + i.s, 0);
  return { score, items, notes: items.map(i => `${i.name} ${i.s}/${i.max}`),
    react: score >= 85 ? '와 작가님이다!!' : score >= 60 ? '오 사진 좀 찍는데?' : score >= 30 ? '음… 설정 다시' : '이게 뭐야!' };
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
          gl_FragColor = linearToOutputTexel(vec4(max(c, 0.0), 1.0));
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
    this.rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(s.x, s.y) });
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
