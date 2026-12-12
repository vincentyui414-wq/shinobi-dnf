import Phaser from 'phaser';
import { ASSET_KEYS, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { AssetGenerator } from '../utils/AssetGenerator';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // Sleek loading progress bar
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    this.add
      .text(cx, cy - 42, '《忍界靈脈傳》載入美術素材中...', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.add.rectangle(cx, cy + 8, 420, 22, 0x1e293b).setStrokeStyle(2, 0x38bdf8);
    const barFill = this.add.rectangle(cx - 206, cy + 8, 0, 16, 0x38bdf8).setOrigin(0, 0.5);

    this.load.on('progress', (value: number) => {
      barFill.setDisplaySize(412 * value, 16);
    });

    // Load real transparent sprites & forest background from ./assets/
    const base = './assets';
    this.load.image(ASSET_KEYS.BG_FOREST, `${base}/bg_forest.png`);

    this.load.image(ASSET_KEYS.PLAYER_IDLE, `${base}/player_idle.png`);
    this.load.image(ASSET_KEYS.PLAYER_RUN, `${base}/player_run.png`);
    this.load.image(ASSET_KEYS.PLAYER_ATTACK, `${base}/player_attack.png`);
    this.load.image(ASSET_KEYS.PLAYER_JUMP, `${base}/player_jump.png`);

    this.load.image(ASSET_KEYS.ENEMY_IDLE, `${base}/enemy_idle.png`);
    this.load.image(ASSET_KEYS.ENEMY_RUN, `${base}/enemy_run.png`);
    this.load.image(ASSET_KEYS.ENEMY_ATTACK, `${base}/enemy_attack.png`);
    this.load.image(ASSET_KEYS.ENEMY_JUMP, `${base}/enemy_jump.png`);

    this.load.image(ASSET_KEYS.BOSS_IDLE, `${base}/boss_idle.png`);
    this.load.image(ASSET_KEYS.BOSS_RUN, `${base}/boss_run.png`);
    this.load.image(ASSET_KEYS.BOSS_ATTACK, `${base}/boss_attack.png`);
    this.load.image(ASSET_KEYS.BOSS_JUMP, `${base}/boss_jump.png`);
  }

  create(): void {
    // Generate procedural DNF VFX textures (slashes, spiral orb, shadows, sparks)
    AssetGenerator.generateVFX(this);
    this.scene.start('Stage1Scene');
  }
}
