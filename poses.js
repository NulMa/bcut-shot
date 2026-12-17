// 여자친구 포즈 데이터. 뼈는 T-포즈 바인드(모든 로컬 회전 0)라서 각도는 T-포즈 기준 오프셋(도).
// 축: 캐릭터는 +Z를 본다. 왼팔은 +X로 뻗어 있다.
//   팔 내리기: LeftArm z-, RightArm z+   /  팔 앞으로: LeftArm y-, RightArm y+
//   팔꿈치 접기(앞으로): LeftForeArm y-, RightForeArm y+  /  (아래·안쪽으로): LeftForeArm z-, RightForeArm z+
//   다리 앞으로(굴곡): UpLeg x-  /  무릎 굽힘: Leg x+  /  다리 옆으로 벌리기: LeftUpLeg z+, RightUpLeg z-
//   상체 숙이기: Spine x+  /  고개 숙이기: Head x+  /  고개 갸웃: Head z
//
// 포즈 고르는 기준 (2026-12 조사): 한국 SNS 에서 일반인·인플루언서가 실제로 많이 쓰는 포즈.
//   - 손 포즈: 브이, 손하트, 꽃받침, 머리 위 큰 하트, 입 가리고 웃기 (MZ 셀카 기사들)
//   - 전신: 짝다리(무게중심 한쪽 + 상체·고개 반대로), 허리 손, 몸 45도 틀고 얼굴만 카메라,
//           뒤돌아보기, 걸어가는 캔디드, 쪼그려 앉기, 점프샷 (포즈 가이드·크리스마스 트리 촬영 팁)
//   출처 목록은 docs/기획_p3_인생샷.md 「포즈 조사」 절.
//
// tier: 0 = 미션 불가(딴짓), 1 = 오래 유지하는 기본 포즈, 2 = 잠깐 지나가는 포즈, 3 = 순간 포착(점프 등)
// hold: 유지 시간 [최소, 최대] 초 (없으면 tier 기본값)

// 기본 자세: 팔을 내리고 팔꿈치를 살짝 굽힌 짝다리 (오른발에 무게, 왼무릎 살짝)
const DOWN = { LeftArm: [0, 0, -74], RightArm: [0, 0, 74], LeftForeArm: [0, -12, 0], RightForeArm: [0, 12, 0] };
const CONTRA = { Hips: [0, 0, -4], Spine1: [0, 0, 4], LeftUpLeg: [-8, 0, 2], LeftLeg: [16, 0, 0], RightUpLeg: [0, 0, 2] };
// 발끝 세워 한쪽 다리 뒤로 살짝 접기 (귀여운 포즈에 자주 붙는 다리)
const KICK = { LeftUpLeg: [4, 0, 2], LeftLeg: [55, 0, 0], LeftFoot: [30, 0, 0] };

export const POSES = {
  // ---- 딴짓 (미션 불가) ----
  stand: { name: '서 있음', icon: '🙂', tier: 0, bones: { ...DOWN, ...CONTRA } },
  phone: { name: '폰 보는 중', icon: '📱', tier: 0, bones: { ...DOWN, ...CONTRA, RightArm: [0, 40, 60], RightForeArm: [0, 110, 0], Head: [25, 0, 0], Neck: [10, 0, 0] } },
  hair: { name: '앞머리 정리 중', icon: '😑', tier: 0, bones: { ...DOWN, ...CONTRA, RightArm: [0, 20, -35], RightForeArm: [0, 135, 0], Head: [8, 0, -8] } },

  // ---- 기본 포즈 (오래 유지) ----
  v: { name: '얼굴 옆 브이', icon: '✌️', tier: 1, bones: { ...DOWN, ...CONTRA, RightArm: [0, 35, 45], RightForeArm: [0, 0, -130], RightHand: [0, 0, -20], Head: [0, 0, 12], Spine1: [0, 0, 6] } },
  fheart: { name: '손하트', icon: '🫰', tier: 1, bones: { ...DOWN, ...KICK, RightArm: [0, 108, 40], RightForeArm: [0, 0, -100], RightHand: [0, 0, -10], Head: [4, 0, 12], Spine1: [0, 0, 4] } },
  wink: { name: '윙크 브이', icon: '😉', tier: 1, bones: { ...DOWN, ...CONTRA, RightArm: [0, 40, 55], RightForeArm: [0, 0, -140], RightHand: [0, 0, -20], Head: [0, 0, 14], Spine1: [0, 0, 6] } },
  dv: { name: '토끼 브이', icon: '🐰', tier: 1, bones: { ...CONTRA, LeftArm: [0, -35, -45], RightArm: [0, 35, 45], LeftForeArm: [0, 0, 130], RightForeArm: [0, 0, -130], LeftHand: [0, 0, 20], RightHand: [0, 0, -20] } },
  flower: { name: '꽃받침', icon: '🌸', tier: 1, bones: { ...CONTRA, LeftArm: [0, -118, -40], RightArm: [0, 118, 40], LeftForeArm: [0, 0, 112], RightForeArm: [0, 0, -112], Head: [-6, 0, 10], Spine: [4, 0, 0] } },
  bigheart: { name: '머리 위 큰 하트', icon: '💗', tier: 1, bones: { ...CONTRA, LeftArm: [0, 0, 60], RightArm: [0, 0, -60], LeftForeArm: [0, 0, 85], RightForeArm: [0, 0, -85], Head: [0, 0, 6] } },
  hip: { name: '짝다리 허리 손', icon: '💁', tier: 1, rootYaw: 25, bones: { ...DOWN, ...CONTRA, RightArm: [0, -15, 42], RightForeArm: [0, 20, 105], Neck: [0, -10, 0], Head: [0, -12, -8], Spine1: [0, 0, 7] } },

  // ---- 잠깐 지나가는 포즈 ----
  lookback: { name: '뒤돌아보기', icon: '👀', tier: 2, hold: [0.9, 1.3], rootYaw: 160, bones: { ...DOWN, ...CONTRA, Spine1: [0, -10, 0], Spine2: [0, -10, 0], Neck: [0, -35, 0], Head: [0, -40, -6] } },
  walk: { name: '걸어가는 컷', icon: '🚶‍♀️', tier: 2, hold: [0.9, 1.3], rootYaw: 25, bones: { LeftArm: [0, 22, -74], RightArm: [0, 22, 74], LeftForeArm: [0, -10, 0], RightForeArm: [0, 25, 0], LeftUpLeg: [-28, 0, 0], LeftLeg: [12, 0, 0], RightUpLeg: [18, 0, 0], RightLeg: [30, 0, 0], RightFoot: [25, 0, 0], Neck: [0, -15, 0], Head: [6, -20, 0] } },
  squat: { name: '쪼그려 앉아 브이', icon: '🧎‍♀️', tier: 2, hold: [1.0, 1.5], bones: { LeftUpLeg: [-120, 0, 14], RightUpLeg: [-120, 0, -14], LeftLeg: [145, 0, 0], RightLeg: [145, 0, 0], LeftFoot: [-25, 0, 0], RightFoot: [-25, 0, 0], Spine: [18, 0, 0], LeftArm: [0, -50, -55], LeftForeArm: [0, -30, 0], RightArm: [0, 45, 40], RightForeArm: [0, 0, -125], Head: [-12, 0, 12] } },
  laugh: { name: '입 가리고 웃음', icon: '🤭', tier: 2, hold: [0.8, 1.2], bones: { ...DOWN, ...KICK, RightArm: [0, 118, 36], RightForeArm: [0, 0, -116], LeftArm: [0, -30, -76], LeftForeArm: [0, -85, 0], Spine: [10, 0, 0], Head: [10, 0, -10] } },

  // ---- 순간 포착 ----
  jump: { name: '점프샷', icon: '🦘', tier: 3, air: true, bones: { LeftArm: [0, 0, 45], RightArm: [0, 0, -45], LeftUpLeg: [8, 0, 4], RightUpLeg: [8, 0, -4], LeftLeg: [100, 0, 0], RightLeg: [100, 0, 0], Head: [-10, 0, 0] } },
  kiss: { name: '손키스 날리기', icon: '😘', tier: 3, hold: [0.55, 0.75], bones: { ...DOWN, ...KICK, RightArm: [0, 72, 8], RightForeArm: [0, 15, 0], Head: [0, 0, 14], Spine1: [0, 0, 6] } },
};


export const CROUCH = { bones: { ...DOWN, LeftUpLeg: [-45, 0, 0], RightUpLeg: [-45, 0, 0], LeftLeg: [80, 0, 0], RightLeg: [80, 0, 0], Spine: [20, 0, 0], LeftArm: [0, 30, -60], RightArm: [0, -30, 60] }, drop: 0.22 };

export const MISSION_POOL = Object.keys(POSES).filter(k => POSES[k].tier > 0);
export const TIER_SCORE = { 1: 25, 2: 35, 3: 45 };
