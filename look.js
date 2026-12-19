// 화면 보정 (일반 모드·꾸미기) — 한 장면을 HDR 로 그린 뒤 아래를 한 번에 입힌다.
//   틈새 그늘(AO, PC 만) · 인물 사진 배경 흐림 · 빛 번짐(블룸) · 톤 매핑 · 색 보정(필터) · 비네팅 · 색 번짐 · 필름 노이즈
// 무거운 계산은 작은 해상도에서 한다: AO 1/2, 배경 흐림 1/4, 블룸 1/4~1/32. 마지막 합성만 전체 해상도.
// 조명 쪽(톤 매핑 방식·환경광·부드러운 그림자·하늘 그라데이션)은 main.js 에서 켠다.
import * as THREE from 'three';

// 필터: 장소 선택 화면에서 고른다 (플레이 중 조작은 셔터 하나 — 팀 결정 C-2)
//   sat 채도 · con 대비 · warm 따뜻함(+)/차가움(-) · fade 검은색 들뜸 · sh/hi 어두운 곳·밝은 곳 색 · vig 비네팅 · grain 노이즈 · bloom 빛 번짐
export const FILTERS = [
  { id: 'basic', name: '기본', icon: '📷', sat: 0.95, con: 1.02, warm: 0.0, fade: 0.01, sh: [0, 0, 0], hi: [0, 0, 0], vig: 0.2, grain: 0.025, bloom: 0.55 },
  { id: 'xmas', name: '따뜻한 연말', icon: '🎄', sat: 1.15, con: 1.06, warm: 0.07, fade: 0.0, sh: [0.03, -0.01, 0.05], hi: [0.04, 0.02, -0.03], vig: 0.38, grain: 0.03, bloom: 0.8 },
  { id: 'film', name: '필름', icon: '🎞️', sat: 0.86, con: 0.94, warm: 0.02, fade: 0.06, sh: [-0.02, 0.03, 0.05], hi: [0.05, 0.03, -0.02], vig: 0.4, grain: 0.07, bloom: 0.5 },
  { id: 'winter', name: '겨울 밤', icon: '❄️', sat: 0.95, con: 1.1, warm: -0.06, fade: 0.0, sh: [-0.02, 0.0, 0.05], hi: [0.0, 0.02, 0.04], vig: 0.34, grain: 0.03, bloom: 0.65 },
  { id: 'mono', name: '흑백', icon: '🖤', sat: 0.0, con: 1.16, warm: 0.0, fade: 0.03, sh: [0, 0, 0], hi: [0, 0, 0], vig: 0.42, grain: 0.06, bloom: 0.4 },
];

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const mat = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });

// 듀얼 필터(Kawase) 축소·확대: 탭 수가 적어 휴대폰에서도 싸다
const DOWN = `uniform sampler2D src; uniform vec2 px; uniform float th; varying vec2 vUv;
  vec3 pick(vec2 uv) { vec3 c = texture2D(src, uv).rgb;
    #ifdef THRESHOLD
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c *= clamp((l - th) / max(l, 1e-4), 0.0, 1.0) ;
    #endif
    return c; }
  void main() {
    vec3 c = pick(vUv) * 4.0 + pick(vUv + px * vec2(-1, -1)) + pick(vUv + px * vec2(1, -1)) + pick(vUv + px * vec2(-1, 1)) + pick(vUv + px);
    gl_FragColor = vec4(c / 8.0, 1.0);
  }`;
const UP = `uniform sampler2D src, add; uniform vec2 px; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(src, vUv + px * vec2(-2, 0)).rgb + texture2D(src, vUv + px * vec2(2, 0)).rgb + texture2D(src, vUv + px * vec2(0, -2)).rgb + texture2D(src, vUv + px * vec2(0, 2)).rgb
      + 2.0 * (texture2D(src, vUv + px * vec2(-1, -1)).rgb + texture2D(src, vUv + px * vec2(1, -1)).rgb + texture2D(src, vUv + px * vec2(-1, 1)).rgb + texture2D(src, vUv + px).rgb);
    gl_FragColor = vec4(c / 12.0 + texture2D(add, vUv).rgb, 1.0);
  }`;
// 틈새 그늘: 깊이만으로 (로우폴리는 면이 평평해 깊이 미분 법선이 깨끗하다)
const AO = `#include <packing>
  uniform sampler2D tDepth; uniform vec2 res; uniform float near, far, radius, projY; varying vec2 vUv;
  float vz(vec2 uv) { return perspectiveDepthToViewZ(textureLod(tDepth, uv, 0.0).x, near, far); }
  vec3 vpos(vec2 uv) { float z = vz(uv); vec2 ndc = uv * 2.0 - 1.0; return vec3(ndc.x * res.x / res.y / projY * -z, ndc.y / projY * -z, z); }
  void main() {
    vec3 p = vpos(vUv); if (-p.z > 60.0) { gl_FragColor = vec4(1.0); return; }
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    float rpx = radius * projY / -p.z * 0.5;   // 반경(미터) → uv
    float occ = 0.0, a0 = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
    for (int i = 0; i < 10; i++) {
      float fi = float(i), a = a0 + fi * 2.39996, r = (fi + 0.5) / 10.0;
      vec2 o = vec2(cos(a), sin(a) * res.x / res.y) * rpx * r;
      vec3 q = vpos(vUv + o) - p; float d = length(q);
      occ += max(0.0, dot(n, q / d) - 0.15) * smoothstep(radius * 1.6, 0.0, d);
    }
    gl_FragColor = vec4(vec3(clamp(1.0 - occ / 10.0 * 2.6, 0.0, 1.0)), 1.0);
  }`;
const FINAL = `#include <packing>
  uniform sampler2D tColor, tDepth, tBlur, tBloom, tAO; uniform vec2 res, aoPx; uniform vec4 frame; uniform float near, far, seed;
  uniform float focusD, dof, bloom, sat, con, warm, fade, vig, grain, ca, useAO; uniform vec3 sh, hi;
  varying vec2 vUv;
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
  void main() {
    // 프레임(찍히는 사진) 기준 좌표: 비네팅·색 번짐은 사진 안에서 계산
    vec2 fp = (vUv * res - frame.xy) / frame.zw;   // 0~1 이 사진 안
    vec2 fc = fp - 0.5;
    // 색 번짐: 사진 가장자리로 갈수록 빨강·파랑이 살짝 벌어진다
    vec2 caO = fc * frame.zw / res * ca;
    vec3 c = vec3(texture2D(tColor, vUv + caO).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv - caO).b);
    // 배경 흐림: 인물 거리와 차이가 클수록 1/4 해상도 흐린 그림으로
    float d = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).x, near, far);
    float k = clamp(abs(1.0 / d - focusD) * dof, 0.0, 1.0);
    c = mix(c, texture2D(tBlur, vUv).rgb, k);
    if (useAO > 0.5) {   // 1/2 해상도 그늘을 4점 평균으로 부드럽게
      float ao = 0.25 * (texture2D(tAO, vUv + aoPx * vec2(-1.0, -1.0)).r + texture2D(tAO, vUv + aoPx * vec2(1.0, -1.0)).r + texture2D(tAO, vUv + aoPx * vec2(-1.0, 1.0)).r + texture2D(tAO, vUv + aoPx).r);
      c *= mix(1.0, ao, 1.0 - k);
    }
    c += texture2D(tBloom, vUv).rgb * bloom;
    c = toneMapping(c);
    // 색 보정
    c = clamp(c, 0.0, 1.0);
    c *= vec3(1.0 + warm, 1.0, 1.0 - warm);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += sh * (1.0 - smoothstep(0.0, 0.5, l)) + hi * smoothstep(0.5, 1.0, l);
    c = mix(vec3(l), c, sat);
    c = (c - 0.5) * con + 0.5;
    c = fade + c * (1.0 - fade);
    // 비네팅 (사진 모서리)
    c *= 1.0 - vig * smoothstep(0.35, 0.95, length(fc * vec2(0.85, 1.0)) * 1.25);
    c = clamp(c, 0.0, 1.0);
    // 필름 노이즈 (어두운 곳에 더)
    c += (rnd(vUv * res) - 0.5) * grain * (0.5 + 0.5 * l);   // 밝은 곳은 고르게, 어두운 하늘은 약하게
    gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
  }`;

export class Look {
  constructor(renderer, { ao = false, samples = 4 } = {}) {
    this.r = renderer; this.aoOn = ao; this.samples = samples; this.size = new THREE.Vector2(-1, -1);
    this.filter = FILTERS[0]; this.dof = 0.6; this.focusD = 0.25; this.frame = new THREE.Vector4(0, 0, 1, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.qs = new THREE.Scene(); this.qs.add(this.quad);
    this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const px = () => ({ value: new THREE.Vector2() });
    this.mDown = mat(DOWN, { src: { value: null }, px: px(), th: { value: 0 } });
    this.mBright = mat(DOWN, { src: { value: null }, px: px(), th: { value: 1.1 } }, { THRESHOLD: 1 });
    this.mUp = mat(UP, { src: { value: null }, add: { value: null }, px: px() });
    this.mAO = mat(AO, { tDepth: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 300 }, radius: { value: 0.55 }, projY: { value: 1 } });
    this.mFinal = mat(FINAL, {
      tColor: { value: null }, tDepth: { value: null }, tBlur: { value: null }, tBloom: { value: null }, tAO: { value: null },
      res: { value: new THREE.Vector2() }, aoPx: { value: new THREE.Vector2() }, frame: { value: this.frame }, near: { value: 0.1 }, far: { value: 300 }, seed: { value: 0 },
      focusD: { value: 0.25 }, dof: { value: 0 }, bloom: { value: 0.6 }, sat: { value: 1 }, con: { value: 1 }, warm: { value: 0 }, fade: { value: 0 },
      vig: { value: 0.3 }, grain: { value: 0.03 }, ca: { value: 0.004 }, useAO: { value: 0 }, sh: { value: new THREE.Vector3() }, hi: { value: new THREE.Vector3() },
    });
    this.mFinal.toneMapped = true;   // 마지막 합성에서만 톤 매핑 (장면 RT 는 HDR 그대로)
  }
  ensure() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2());
    if (s.equals(this.size)) return;
    this.size.copy(s);
    for (const t of this.rts || []) t.dispose();
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.scene = rt(s.x, s.y, { depthBuffer: true, stencilBuffer: true, samples: this.samples, depthTexture: (() => { const d = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedInt248Type); d.format = THREE.DepthStencilFormat; return d; })() });
    this.half = rt(s.x / 2, s.y / 2); this.quarter = rt(s.x / 4, s.y / 4);
    this.ao = this.aoOn ? rt(s.x / 2, s.y / 2, { type: THREE.UnsignedByteType }) : null;
    this.bd = [4, 8, 16, 32].map(k => rt(s.x / k, s.y / k));      // 블룸 축소 단계
    this.bu = [4, 8, 16].map(k => rt(s.x / k, s.y / k));          // 블룸 확대 단계
    this.rts = [this.scene, this.half, this.quarter, this.ao, ...this.bd, ...this.bu].filter(Boolean);
    this.mFinal.uniforms.res.value.copy(s);
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  down(src, target, m = this.mDown) { m.uniforms.src.value = src.texture; m.uniforms.px.value.set(0.5 / src.width, 0.5 / src.height); this.pass(m, target); }
  /** frame: 화면(CSS px) 의 사진 영역 {x,y,w,h} — 중심 기준. pr: 픽셀 비율. subjD: 초점 거리(m) */
  render(scene, camera, frame, pr, subjD) {
    this.ensure();
    const r = this.r, F = this.filter, u = this.mFinal.uniforms, H = this.size.y;
    r.setRenderTarget(this.scene); r.render(scene, camera);
    // 배경 흐림용: 1/2 → 1/4
    this.down(this.scene, this.half); this.down(this.half, this.quarter);
    // 블룸: 1/2 그림에서 밝은 곳만 뽑아 1/4 → 1/32 로 줄였다가 다시 1/4 로
    this.down(this.half, this.bd[0], this.mBright);
    for (let i = 1; i < 4; i++) this.down(this.bd[i - 1], this.bd[i]);
    let src = this.bd[3];
    for (let i = 2; i >= 0; i--) { const m = this.mUp; m.uniforms.src.value = src.texture; m.uniforms.add.value = this.bd[i].texture; m.uniforms.px.value.set(0.5 / src.width, 0.5 / src.height); this.pass(m, this.bu[i]); src = this.bu[i]; }
    if (this.ao) {
      const a = this.mAO.uniforms; a.tDepth.value = this.scene.depthTexture; a.res.value.set(this.ao.width, this.ao.height);
      a.near.value = camera.near; a.far.value = camera.far; a.projY.value = camera.projectionMatrix.elements[5];
      this.pass(this.mAO, this.ao);
    }
    Object.assign(u.tColor, { value: this.scene.texture }); u.tDepth.value = this.scene.depthTexture; u.tBlur.value = this.quarter.texture; u.tBloom.value = this.bu[0].texture;
    u.tAO.value = this.ao?.texture ?? null; u.useAO.value = this.ao ? 1 : 0;
    if (this.ao) u.aoPx.value.set(0.75 / this.ao.width, 0.75 / this.ao.height);
    u.near.value = camera.near; u.far.value = camera.far; u.seed.value = Math.random() * 100;
    this.frame.set((frame.x - frame.w / 2) * pr, H - (frame.y + frame.h / 2) * pr, frame.w * pr, frame.h * pr);
    u.focusD.value = 1 / Math.max(0.3, subjD); u.dof.value = this.dof * 1.0;
    u.bloom.value = F.bloom; u.sat.value = F.sat; u.con.value = F.con; u.warm.value = F.warm; u.fade.value = F.fade;
    u.vig.value = F.vig; u.grain.value = F.grain; u.sh.value.fromArray(F.sh); u.hi.value.fromArray(F.hi);
    this.pass(this.mFinal, null);
  }
}
