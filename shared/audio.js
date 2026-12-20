// 공용 사운드: WebAudio 로 효과음(겹쳐 재생·피치 변화), BGM 루프, 친척 목소리(옹알이), 음량 슬라이더(기기에 저장)
// 브라우저 자동재생 정책 때문에 첫 터치/클릭 전에는 소리가 나지 않는다 → unlock() 을 시작 버튼에서 부른다
const BASE = new URL('./sfx/', import.meta.url);
let ctx = null, sfxGain = null, bgmGain = null, bgmSrc = null, bgmName = null;
const buffers = new Map();
const BGM_MAX = 0.5;   // BGM 은 효과음보다 작게 깔린다
const stored = (k, d) => { const v = parseFloat(localStorage.getItem(k)); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d; };
const vol = { bgm: stored('ny-vol-bgm', 0.7), sfx: stored('ny-vol-sfx', 0.9) };
if (localStorage.getItem('ny-muted') === '1') { vol.bgm = 0; vol.sfx = 0; localStorage.removeItem('ny-muted'); }   // 예전 음소거 설정 이전

function ensure() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  sfxGain = ctx.createGain(); sfxGain.gain.value = vol.sfx; sfxGain.connect(ctx.destination);
  bgmGain = ctx.createGain(); bgmGain.gain.value = vol.bgm * BGM_MAX; bgmGain.connect(ctx.destination);
  return ctx;
}

async function load(name) {
  if (buffers.has(name)) return buffers.get(name);
  const p = fetch(new URL(name + '.mp3', BASE)).then(r => r.arrayBuffer()).then(b => ensure().decodeAudioData(b)).catch(() => null);
  buffers.set(name, p);
  return p;
}

// 친척 목소리: 같은 목소리 샘플 4개를 짧게 이어 붙여 알아들을 수 없는 말(심리시·옹알이)처럼 들리게 한다
export const VOICES = ['female_light', 'female_standard', 'male_deep', 'male_standard'];

export const sfx = {
  preload(names) { ensure(); return Promise.all(names.map(load)); },
  preloadVoices() { return this.preload(VOICES.flatMap(v => [1, 2, 3, 4].map(i => `v_${v}_${i}`))); },
  unlock() { ensure(); if (ctx.state === 'suspended') ctx.resume(); },
  async play(name, { vol: v = 1, rate = 1, delay = 0 } = {}) {
    if (!vol.sfx) return;
    const buf = await load(name); if (!buf) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = v;
    s.connect(g).connect(sfxGain); s.start(ctx.currentTime + delay);
  },
  /** 옹알이 한 마디. mood: 'talk' 보통 / 'urge' 급하게(음 올라감) / 'sad' 처짐 / 'happy' 들뜸 */
  voice(set, { pitch = 1, n = 4, mood = 'talk', vol: v = 0.8 } = {}) {
    const gap = { talk: 0.11, urge: 0.085, sad: 0.16, happy: 0.09 }[mood] ?? 0.11;
    let last = 0;
    for (let k = 0; k < n; k++) {
      let i; do { i = 1 + Math.floor(Math.random() * 4); } while (i === last && n > 1); last = i;
      const bend = mood === 'urge' ? 1 + k * 0.05 : mood === 'sad' ? 1 - k * 0.05 : mood === 'happy' ? 1.12 + (k % 2) * 0.08 : 1 + (Math.random() - 0.5) * 0.12;
      this.play(`v_${set}_${i}`, { rate: pitch * bend, delay: k * gap, vol: v });
    }
  },
  async bgm(name) {
    ensure();
    if (bgmName === name) return;
    bgmName = name;
    if (bgmSrc) { try { bgmSrc.stop(); } catch (e) {} bgmSrc = null; }
    if (!name) return;
    const buf = await load(name); if (!buf || bgmName !== name) return;
    bgmSrc = ctx.createBufferSource(); bgmSrc.buffer = buf; bgmSrc.loop = true;
    bgmSrc.connect(bgmGain); bgmSrc.start();
  },
  getVolume(kind) { return vol[kind]; },
  setVolume(kind, v) {
    vol[kind] = Math.min(1, Math.max(0, v));
    localStorage.setItem(`ny-vol-${kind}`, vol[kind]);
    if (ctx) (kind === 'bgm' ? bgmGain.gain.value = vol.bgm * BGM_MAX : sfxGain.gain.value = vol.sfx);
  },
  get muted() { return !vol.bgm && !vol.sfx; },
};

/** 🔊 버튼을 누르면 배경음악·효과음 슬라이더가 펼쳐지는 작은 패널 */
export function mountSoundPanel(btn) {
  const css = document.createElement('style');
  css.textContent = `.snd-pop{position:fixed;z-index:200;background:#111a;backdrop-filter:blur(6px);color:#fff;border-radius:12px;padding:10px 14px;display:grid;gap:8px;font:13px system-ui,sans-serif;box-shadow:0 4px 16px #0006;min-width:200px}
.snd-pop[hidden]{display:none}
.snd-pop label{display:grid;grid-template-columns:62px 1fr 34px;align-items:center;gap:6px}
.snd-pop input[type=range]{width:100%;accent-color:#ffd34a;height:22px}
.snd-pop .pct{text-align:right;opacity:.8;font-variant-numeric:tabular-nums}`;
  document.head.appendChild(css);
  const pop = document.createElement('div'); pop.className = 'snd-pop'; pop.hidden = true;
  const row = (kind, label) => {
    const l = document.createElement('label');
    l.innerHTML = `<span>${label}</span><input type="range" min="0" max="100" step="5"><span class="pct"></span>`;
    const r = l.querySelector('input'), pct = l.querySelector('.pct');
    const sync = () => { pct.textContent = r.value + '%'; icon(); };
    r.value = Math.round(sfx.getVolume(kind) * 100); sync();
    r.addEventListener('input', () => { sfx.unlock(); sfx.setVolume(kind, r.value / 100); sync(); });
    r.addEventListener('change', () => { if (kind === 'sfx') sfx.play('click'); });
    pop.appendChild(l);
  };
  const icon = () => { btn.textContent = sfx.muted ? '🔇' : sfx.getVolume('bgm') + sfx.getVolume('sfx') < 0.8 ? '🔉' : '🔊'; };
  row('bgm', '🎵 배경음'); row('sfx', '🔔 효과음');
  document.body.appendChild(pop);
  const place = () => { const r = btn.getBoundingClientRect(); pop.style.top = (r.bottom + 6) + 'px'; pop.style.left = Math.max(8, Math.min(innerWidth - 220, r.left)) + 'px'; };
  btn.onclick = e => { e.stopPropagation(); pop.hidden = !pop.hidden; if (!pop.hidden) place(); };
  pop.addEventListener('pointerdown', e => e.stopPropagation());
  document.addEventListener('pointerdown', () => { pop.hidden = true; });
  icon();
}
