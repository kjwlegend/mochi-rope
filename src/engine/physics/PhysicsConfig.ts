export type MidAirAimMode = 'snap45' | 'keepLast';

export interface PhysicsConfig {
  gravity: number;            // px/s^2
  maxRopeLength: number;      // px
  minRopeLength: number;      // px
  ropeShootSpeed: number;     // px/s
  ropeRetractSpeed: number;   // px/s
  swingAccel: number;         // px/s^2 tangential acceleration on rope
  reelInSpeed: number;        // px/s rope shortening speed
  reelOutSpeed: number;       // px/s rope lengthening speed
  reelWhipBoost: number;      // angular momentum amplification when reeling in (0..1)
  wallBounceRope: number;     // restitution when bouncing while swinging/rolling (0..1)
  velocityDamping: number;    // subtle air/rope drag controlling inertia & top speed (0..1.5 /s)
  detachUpBoost: number;      // optional subtle upward kick on rope release (px/s)
  maxSpeed: number;           // terminal/safety velocity cap (px/s)
  walkSpeed: number;          // ground walking speed (px/s)
  forwardJumpVx: number;      // Enter single tap horizontal velocity
  forwardJumpVy: number;      // Enter single tap vertical velocity
  highJumpVx: number;         // Backspace single tap horizontal velocity
  highJumpVy: number;         // Backspace single tap vertical velocity
  backflipVx: number;         // double-tap backward velocity
  backflipVy: number;         // double-tap upward velocity
  airControlAccel: number;    // slight mid-air directional nudge (px/s^2)
  aimSpeedDeg: number;        // crosshair angular speed (deg/s)
  midAirAimMode: MidAirAimMode;
}

export type PresetKey = 'waClassic' | 'speedRunner' | 'beginner';

export const PHYSICS_PRESETS: Record<PresetKey, PhysicsConfig> = {
  waClassic: {
    gravity: 600,
    maxRopeLength: 365,
    minRopeLength: 16,
    ropeShootSpeed: 1380,
    ropeRetractSpeed: 1800,
    swingAccel: 400,
    reelInSpeed: 210,
    reelOutSpeed: 195,
    reelWhipBoost: 0.28,
    wallBounceRope: 0.94,
    velocityDamping: 0.45,
    detachUpBoost: 20,
    maxSpeed: 780,
    walkSpeed: 52,
    forwardJumpVx: 145,
    forwardJumpVy: -260,
    highJumpVx: 40,
    highJumpVy: -345,
    backflipVx: 105,
    backflipVy: -380,
    airControlAccel: 65,
    aimSpeedDeg: 135,
    midAirAimMode: 'snap45',
  },
  speedRunner: {
    gravity: 660,
    maxRopeLength: 410,
    minRopeLength: 16,
    ropeShootSpeed: 1950,
    ropeRetractSpeed: 2500,
    swingAccel: 580,
    reelInSpeed: 295,
    reelOutSpeed: 270,
    reelWhipBoost: 0.48,
    wallBounceRope: 0.96,
    velocityDamping: 0.22,
    detachUpBoost: 24,
    maxSpeed: 1100,
    walkSpeed: 110,
    forwardJumpVx: 180,
    forwardJumpVy: -285,
    highJumpVx: 52,
    highJumpVy: -380,
    backflipVx: 130,
    backflipVy: -420,
    airControlAccel: 115,
    aimSpeedDeg: 165,
    midAirAimMode: 'snap45',
  },
  beginner: {
    gravity: 500,
    maxRopeLength: 420,
    minRopeLength: 18,
    ropeShootSpeed: 1550,
    ropeRetractSpeed: 2100,
    swingAccel: 480,
    reelInSpeed: 250,
    reelOutSpeed: 230,
    reelWhipBoost: 0.28,
    wallBounceRope: 0.78,
    velocityDamping: 0.55,
    detachUpBoost: 36,
    maxSpeed: 760,
    walkSpeed: 108,
    forwardJumpVx: 170,
    forwardJumpVy: -280,
    highJumpVx: 52,
    highJumpVy: -370,
    backflipVx: 118,
    backflipVy: -395,
    airControlAccel: 150,
    aimSpeedDeg: 135,
    midAirAimMode: 'snap45',
  },
};

export interface SliderSpec {
  key: Exclude<keyof PhysicsConfig, 'midAirAimMode'>;
  label: string;
  desc: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export const TUNING_SLIDERS: SliderSpec[] = [
  {
    key: 'gravity',
    label: '重力加速度',
    desc: '越低滞空越长，越高摆荡节奏越急促',
    min: 300,
    max: 1100,
    step: 10,
    unit: 'px/s²',
  },
  {
    key: 'swingAccel',
    label: '左右摆荡推力',
    desc: '按左右键在绳上主动蓄力的加速感',
    min: 200,
    max: 1100,
    step: 10,
    unit: 'px/s²',
  },
  {
    key: 'reelInSpeed',
    label: '上键收绳速度',
    desc: '向上收短绳长拉升的速度',
    min: 100,
    max: 500,
    step: 5,
    unit: 'px/s',
  },
  {
    key: 'reelOutSpeed',
    label: '下键放绳速度',
    desc: '向下放长绳子的速度',
    min: 100,
    max: 500,
    step: 5,
    unit: 'px/s',
  },
  {
    key: 'reelWhipBoost',
    label: '收绳甩鞭加速',
    desc: '最低点收绳时角动量转化为切向爆发的力度',
    min: 0,
    max: 1,
    step: 0.02,
  },
  {
    key: 'maxRopeLength',
    label: '最大绳长',
    desc: '绳索能射出的最远距离',
    min: 200,
    max: 650,
    step: 10,
    unit: 'px',
  },
  {
    key: 'ropeShootSpeed',
    label: '绳子射出速度',
    desc: '越低越有原版抛出节奏感，越高越接近瞬间挂墙',
    min: 600,
    max: 3500,
    step: 40,
    unit: 'px/s',
  },
  {
    key: 'wallBounceRope',
    label: '挂绳撞墙弹力',
    desc: '挂绳撞墙把团子弹上去的反弹力度（脱绳落地保持沉稳不乱弹）',
    min: 0.3,
    max: 1.08,
    step: 0.02,
  },
  {
    key: 'velocityDamping',
    label: '惯性阻尼（控速）',
    desc: '越大惯性越小、收放越听话；越小越飘逸高速',
    min: 0,
    max: 1.4,
    step: 0.04,
  },
  {
    key: 'detachUpBoost',
    label: '松绳微弹跳',
    desc: '0 为原版 100% 纯惯性，调高可获得轻微向上助推',
    min: 0,
    max: 120,
    step: 5,
    unit: 'px/s',
  },
  {
    key: 'walkSpeed',
    label: '地面行走速度',
    desc: '团子地面挪步速度（约 52 px/s，便于精准卡边缘）',
    min: 30,
    max: 140,
    step: 2,
    unit: 'px/s',
  },
  {
    key: 'airControlAccel',
    label: '空中微调能力',
    desc: '松绳飞跃时左右方向键的微弱横向调整',
    min: 0,
    max: 350,
    step: 5,
    unit: 'px/s²',
  },
];

export function cloneConfig(cfg: PhysicsConfig): PhysicsConfig {
  return { ...cfg };
}
