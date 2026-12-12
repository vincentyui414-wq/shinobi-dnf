export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

// 2.5D Walkable area & physics
export const WALKABLE_Y_MIN = 440;
export const WALKABLE_Y_MAX = 660;
export const WORLD_WIDTH = 4400;

export const JUMP_VELOCITY_Z = 580; // px/s
export const GRAVITY_Z = 1400; // px/s^2
export const JUGGLE_VELOCITY_Z = 260; // px/s
export const LAUNCH_TARGET_Z = 220; // Skill 2 peak height
// v = sqrt(2 * g * h) -> sqrt(2 * 1400 * 220) ≈ 784.85 px/s
export const LAUNCH_VELOCITY_Z = Math.sqrt(2 * GRAVITY_Z * LAUNCH_TARGET_Z);

// Player stats
export const PLAYER_SPEED_X = 260;
export const PLAYER_SPEED_Y = 180;
export const PLAYER_MAX_HP = 1000;
export const PLAYER_MAX_CHAKRA = 100;
export const CHAKRA_GAIN_PER_HIT = 12;

// Combat & Game Feel
export const DEPTH_HIT_TOLERANCE = 28; // |attacker.y - target.y| <= 28px
export const HITSTOP_NORMAL_MS = 45;
export const HITSTOP_SKILL_MS = 90;
export const HITSTOP_ULTIMATE_MS = 150;
export const HIT_FLASH_MS = 60;
export const HITSTUN_KNOCKBACK_X = 15;
export const SCREEN_SHAKE_DURATION = 120;
export const SCREEN_SHAKE_INTENSITY = 0.008;

// Skill definitions
export interface SkillConfig {
  id: 'skill1' | 'skill2' | 'skill3' | 'ultimate';
  name: string;
  shortName: string;
  cooldownMs: number;
  chakraCost: number;
  color: number;
  keyHint: string;
}

export const SKILLS: Record<SkillConfig['id'], SkillConfig> = {
  skill1: {
    id: 'skill1',
    name: '瞬身雷光斬',
    shortName: '雷光斬',
    cooldownMs: 4000,
    chakraCost: 15,
    color: 0x38bdf8,
    keyHint: 'U',
  },
  skill2: {
    id: 'skill2',
    name: '昇龍裂空腳',
    shortName: '昇龍腳',
    cooldownMs: 6000,
    chakraCost: 20,
    color: 0xf97316,
    keyHint: 'I',
  },
  skill3: {
    id: 'skill3',
    name: '螺旋風壓彈',
    shortName: '風壓彈',
    cooldownMs: 7000,
    chakraCost: 25,
    color: 0x22d3ee,
    keyHint: 'O',
  },
  ultimate: {
    id: 'ultimate',
    name: '靈脈奧義．千鳥雷鳴破',
    shortName: '千鳥奧義',
    cooldownMs: 15000,
    chakraCost: 100,
    color: 0xfacc15,
    keyHint: 'P',
  },
};

// Reserved Asset Keys (for future drop-in replacement with generated spritesheets)
export const ASSET_KEYS = {
  BG_FOREST_FAR: 'bg_forest_far',
  BG_FOREST_MID: 'bg_forest_mid',
  BG_FOREST_GROUND: 'bg_forest_ground',
  PLAYER_SHEET: 'player_sheet',
  ENEMY_GENIN_SHEET: 'enemy_genin_sheet',
  ENEMY_ARCHER_SHEET: 'enemy_archer_sheet',
  ENEMY_SAMURAI_SHEET: 'enemy_samurai_sheet',
  BOSS_JONIN_SHEET: 'boss_jonin_sheet',
  SHADOW: 'actor_shadow',
  SHURIKEN: 'proj_shuriken',
  WIND_ORB: 'proj_wind_orb',
  WATER_WAVE: 'proj_water_wave',
  LIGHTNING_BOLT: 'fx_lightning',
  SPARK: 'fx_spark',
} as const;

// Stage 1 Wave definitions
export type EnemyType = 'genin' | 'archer' | 'samurai' | 'boss';

export interface WaveSpawn {
  type: EnemyType;
  xOffset: number; // offset from zoneMinX
  y: number;
}

export interface WaveZone {
  id: number;
  title: string;
  triggerX: number;
  lockMinX: number;
  lockMaxX: number;
  isBoss?: boolean;
  spawns: WaveSpawn[];
}

export const STAGE_1_WAVES: WaveZone[] = [
  {
    id: 1,
    title: '第 1 波：邊境斥候',
    triggerX: 240,
    lockMinX: 0,
    lockMaxX: 1280,
    spawns: [
      { type: 'genin', xOffset: 880, y: 490 },
      { type: 'genin', xOffset: 1020, y: 560 },
      { type: 'genin', xOffset: 1140, y: 620 },
    ],
  },
  {
    id: 2,
    title: '第 2 波：迷霧伏擊',
    triggerX: 1320,
    lockMinX: 1100,
    lockMaxX: 2380,
    spawns: [
      { type: 'genin', xOffset: 820, y: 480 },
      { type: 'genin', xOffset: 940, y: 560 },
      { type: 'genin', xOffset: 860, y: 630 },
      { type: 'archer', xOffset: 1120, y: 495 },
      { type: 'archer', xOffset: 1160, y: 615 },
    ],
  },
  {
    id: 3,
    title: '第 3 波：重甲防線',
    triggerX: 2320,
    lockMinX: 2100,
    lockMaxX: 3380,
    spawns: [
      { type: 'genin', xOffset: 780, y: 470 },
      { type: 'genin', xOffset: 880, y: 530 },
      { type: 'genin', xOffset: 840, y: 625 },
      { type: 'genin', xOffset: 1020, y: 590 },
      { type: 'samurai', xOffset: 1100, y: 550 },
    ],
  },
  {
    id: 4,
    title: 'BOSS 戰：霧隱叛逃上忍．鬼燈',
    triggerX: 3320,
    lockMinX: 3120,
    lockMaxX: 4400,
    isBoss: true,
    spawns: [{ type: 'boss', xOffset: 980, y: 550 }],
  },
];
