// 여자친구 포즈 데이터. 뼈는 T-포즈 바인드(모든 로컬 회전 0)라서 각도는 T-포즈 기준 오프셋(도).
// 축: 캐릭터는 +Z를 본다. 왼팔은 +X로 뻗어 있다.
//   팔 내리기: LeftArm z-, RightArm z+   /  팔 앞으로: LeftArm y-, RightArm y+
//   다리 앞으로(굴곡): UpLeg x-  /  무릎 굽힘: Leg x+  /  다리 옆으로 벌리기: LeftUpLeg z+, RightUpLeg z-
//   상체 숙이기: Spine x+
// tier: 0 = 미션 불가(딴짓), 1 = 기본, 2 = 점프, 3 = 아크로바틱
const DOWN = { LeftArm: [0, 0, -72], RightArm: [0, 0, 72] };

export const POSES = {
  stand: { name: '서 있음', icon: '🙂', tier: 0, bones: { ...DOWN, LeftForeArm: [0, -10, 0], RightForeArm: [0, 10, 0] } },
  phone: { name: '폰 보는 중', icon: '📱', tier: 0, bones: { ...DOWN, RightArm: [0, 40, 60], RightForeArm: [0, 110, 0], Head: [25, 0, 0], Neck: [10, 0, 0] } },
  hair: { name: '머리 넘기는 중', icon: '😑', tier: 0, bones: { ...DOWN, RightArm: [0, 0, -50], RightForeArm: [0, 130, 0], Head: [0, 0, -12] } },

  v: { name: '브이', icon: '✌️', tier: 1, bones: { ...DOWN, RightArm: [0, 35, 45], RightForeArm: [0, 0, -130], RightHand: [0, 0, -20], Head: [0, 0, 10], Spine1: [0, 0, 5] } },
  heart: { name: '머리 위 하트', icon: '🫶', tier: 1, bones: { LeftArm: [0, 0, 60], RightArm: [0, 0, -60], LeftForeArm: [0, 0, 85], RightForeArm: [0, 0, -85] } },
  hurray: { name: '만세', icon: '🙌', tier: 1, bones: { LeftArm: [0, 0, 55], RightArm: [0, 0, -55], Spine1: [-8, 0, 0] } },
  arabesque: { name: '아라베스크', icon: '🩰', tier: 1, rootYaw: 70, bones: { RightUpLeg: [75, 0, 0], Spine: [25, 0, 0], LeftArm: [0, -70, 10], RightArm: [0, 0, 10] } },
  tree: { name: '나무 자세', icon: '🌳', tier: 1, bones: { RightUpLeg: [-35, 0, -60], RightLeg: [140, 0, 0], LeftArm: [0, 0, 80], RightArm: [0, 0, -80], LeftForeArm: [0, 0, 10], RightForeArm: [0, 0, -10] } },

  star: { name: '스타 점프', icon: '⭐', tier: 2, air: true, bones: { LeftArm: [0, 0, 40], RightArm: [0, 0, -40], LeftUpLeg: [0, 0, 35], RightUpLeg: [0, 0, -35] } },
  toetouch: { name: '토터치', icon: '🤸', tier: 2, air: true, bones: { LeftUpLeg: [-35, 0, 80], RightUpLeg: [-35, 0, -80], LeftArm: [0, -15, 5], RightArm: [0, 15, -5], Spine: [12, 0, 0] } },
  herkie: { name: '허키', icon: '📣', tier: 2, air: true, bones: { LeftUpLeg: [-25, 0, 80], RightUpLeg: [15, 0, 0], RightLeg: [100, 0, 0], LeftArm: [0, 0, 50], RightArm: [0, 0, -15], RightForeArm: [0, 0, -100] } },
  pike: { name: '파이크', icon: '📐', tier: 2, air: true, rootYaw: 75, bones: { LeftUpLeg: [-95, 0, 0], RightUpLeg: [-95, 0, 0], Spine: [25, 0, 0], Spine1: [20, 0, 0], LeftArm: [0, -75, -20], RightArm: [0, 75, 20] } },
  tuck: { name: '턱 점프', icon: '🏐', tier: 2, air: true, bones: { LeftUpLeg: [-115, 0, 8], RightUpLeg: [-115, 0, -8], LeftLeg: [140, 0, 0], RightLeg: [140, 0, 0], Spine: [20, 0, 0], LeftArm: [0, -60, -40], RightArm: [0, 60, 40], LeftForeArm: [0, -60, 0], RightForeArm: [0, 60, 0] } },
  split: { name: '스플릿 점프', icon: '🦵', tier: 2, air: true, rootYaw: 80, bones: { LeftUpLeg: [-90, 0, 0], RightUpLeg: [75, 0, 0], LeftArm: [0, 0, 35], RightArm: [0, 0, -35], Spine: [-8, 0, 0] } },

  handstand: { name: '물구나무', icon: '🙃', tier: 3, flip: 180, bones: { LeftArm: [0, 0, 85], RightArm: [0, 0, -85], LeftUpLeg: [-25, 0, 15], RightUpLeg: [25, 0, -15] } },
  cartwheel: { name: '옆돌기', icon: '🌀', tier: 3, flip: 90, bones: { LeftArm: [0, 0, 40], RightArm: [0, 0, -40], LeftUpLeg: [0, 0, 45], RightUpLeg: [0, 0, -45] } },
};

export const CROUCH = { bones: { ...DOWN, LeftUpLeg: [-45, 0, 0], RightUpLeg: [-45, 0, 0], LeftLeg: [80, 0, 0], RightLeg: [80, 0, 0], Spine: [20, 0, 0], LeftArm: [0, 30, -60], RightArm: [0, -30, 60] }, drop: 0.22 };

export const MISSION_POOL = Object.keys(POSES).filter(k => POSES[k].tier > 0);
export const TIER_SCORE = { 1: 25, 2: 35, 3: 45 };
