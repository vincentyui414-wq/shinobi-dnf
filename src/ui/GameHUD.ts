import Phaser from 'phaser';
import { ASSET_KEYS, GAME_WIDTH } from '../config/constants';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';

export class GameHUD {
  private readonly scene: Phaser.Scene;

  // Player status bar (top-left arcade metallic bevel frame)
  private hpFill: Phaser.GameObjects.Rectangle;
  private hpText: Phaser.GameObjects.Text;
  private chakraFill: Phaser.GameObjects.Rectangle;
  private chakraText: Phaser.GameObjects.Text;

  // Large italic golden COMBO counter (top-right)
  private comboCount = 0;
  private comboResetMs = 0;
  private comboContainer: Phaser.GameObjects.Container;
  private comboNumberText: Phaser.GameObjects.Text;

  // Stage / Wave banner (top-center)
  private waveBanner: Phaser.GameObjects.Text;

  // Boss HP bar
  private bossContainer: Phaser.GameObjects.Container;
  private bossHpFill: Phaser.GameObjects.Rectangle;
  private bossHpText: Phaser.GameObjects.Text;
  private bossStaggerText: Phaser.GameObjects.Text;

  // "GO ->" progression indicator
  private goIndicator: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    // 1. Arcade Metallic Beveled Top-Left Status Panel
    const frame = scene.add.graphics().setScrollFactor(0).setDepth(9998);
    // Outer metallic chamfered polygon
    frame.fillStyle(0x0b1220, 0.86);
    frame.lineStyle(3, 0x94a3b8, 0.95);
    frame.beginPath();
    frame.moveTo(16, 14);
    frame.lineTo(418, 14);
    frame.lineTo(400, 102);
    frame.lineTo(16, 102);
    frame.closePath();
    frame.fillPath();
    frame.strokePath();

    // Inner bright metallic trim line
    frame.lineStyle(1.5, 0x38bdf8, 0.75);
    frame.beginPath();
    frame.moveTo(22, 20);
    frame.lineTo(410, 20);
    frame.lineTo(395, 96);
    frame.lineTo(22, 96);
    frame.closePath();
    frame.strokePath();

    // Beveled Portrait Box with real player sprite crop
    frame.fillStyle(0x1e3a5f, 1);
    frame.lineStyle(2.5, 0xf59e0b, 1);
    frame.beginPath();
    frame.moveTo(26, 24);
    frame.lineTo(94, 24);
    frame.lineTo(88, 92);
    frame.lineTo(26, 92);
    frame.closePath();
    frame.fillPath();
    frame.strokePath();

    const portrait = scene.add
      .image(60, 74, ASSET_KEYS.PLAYER_IDLE)
      .setOrigin(0.5, 0.35)
      .setScale(0.145)
      .setScrollFactor(0)
      .setDepth(9999);
    const maskG = scene.make.graphics({ x: 0, y: 0 });
    maskG.fillStyle(0xffffff);
    maskG.fillRect(28, 26, 62, 64);
    portrait.setMask(maskG.createGeometryMask());

    // Metallic HP Bar Track
    scene.add
      .rectangle(244, 42, 276, 24, 0x0f172a, 1)
      .setStrokeStyle(2, 0xcbd5e1, 0.85)
      .setScrollFactor(0)
      .setDepth(9999);

    this.hpFill = scene.add
      .rectangle(108, 42, 272, 20, 0x22c55e, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // Gloss highlight on HP bar
    scene.add
      .rectangle(244, 36, 270, 5, 0xffffff, 0.25)
      .setScrollFactor(0)
      .setDepth(9999);

    this.hpText = scene.add
      .text(244, 42, 'HP  1000 / 1000', {
        fontFamily: 'Impact, monospace',
        fontSize: '14px',
        color: '#ffffff',
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // Metallic Chakra Bar Track
    scene.add
      .rectangle(240, 74, 268, 20, 0x0f172a, 1)
      .setStrokeStyle(2, 0x7dd3fc, 0.85)
      .setScrollFactor(0)
      .setDepth(9999);

    this.chakraFill = scene.add
      .rectangle(108, 74, 132, 16, 0x0ea5e9, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    scene.add
      .rectangle(240, 69, 262, 4, 0xe0f2fe, 0.3)
      .setScrollFactor(0)
      .setDepth(9999);

    this.chakraText = scene.add
      .text(240, 74, '查克拉 50 / 100', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#e0f2fe',
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // 2. Stage / Wave Title (Top-Center)
    this.waveBanner = scene.add
      .text(GAME_WIDTH / 2 + 30, 26, '迷霧森林邊境 — 準備戰鬥', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#090d16',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // 3. Large Italic Golden Arcade COMBO Counter (Top-Right)
    this.comboContainer = scene.add
      .container(GAME_WIDTH - 48, 128)
      .setScrollFactor(0)
      .setDepth(9999)
      .setVisible(false);

    this.comboNumberText = scene.add
      .text(0, -8, '0', {
        fontFamily: 'Impact, Arial Black, sans-serif',
        fontSize: '72px',
        fontStyle: 'bold italic',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 9,
      })
      .setOrigin(1, 0.5);

    const comboLabel = scene.add
      .text(0, 38, 'COMBO!', {
        fontFamily: 'Impact, Arial Black, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold italic',
        color: '#fef08a',
        stroke: '#9a3412',
        strokeThickness: 6,
      })
      .setOrigin(1, 0.5);

    this.comboContainer.add([this.comboNumberText, comboLabel]);

    // 4. Boss Metallic HP Bar (hidden until Boss wave)
    this.bossContainer = scene.add
      .container(GAME_WIDTH / 2 + 20, 88)
      .setScrollFactor(0)
      .setDepth(9999)
      .setVisible(false);

    const bossBg = scene.add.rectangle(0, 0, 500, 48, 0x090d16, 0.88).setStrokeStyle(2.5, 0x38bdf8, 0.95);
    const bossTitle = scene.add
      .text(-236, -12, 'BOSS 霧隱叛逃上忍．鬼燈', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#67e8f9',
      })
      .setOrigin(0, 0.5);

    const barTrack = scene.add.rectangle(0, 11, 472, 16, 0x1e293b, 1).setStrokeStyle(1.5, 0x94a3b8, 0.8);
    this.bossHpFill = scene.add.rectangle(-236, 11, 472, 14, 0xe11d48, 1).setOrigin(0, 0.5);
    this.bossHpText = scene.add
      .text(236, -12, '2500 / 2500', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fecdd3',
      })
      .setOrigin(1, 0.5);

    this.bossStaggerText = scene.add
      .text(0, 34, '連擊破防進度: 0 / 15', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.bossContainer.add([bossBg, bossTitle, barTrack, this.bossHpFill, this.bossHpText, this.bossStaggerText]);

    // 5. "GO ➔" Progression Arrow
    this.goIndicator = scene.add
      .text(GAME_WIDTH - 96, 280, 'GO ➔', {
        fontFamily: 'Impact, Noto Sans TC, sans-serif',
        fontSize: '50px',
        fontStyle: 'bold italic',
        color: '#facc15',
        stroke: '#090d16',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999)
      .setVisible(false);

    scene.tweens.add({
      targets: this.goIndicator,
      x: GAME_WIDTH - 76,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  setWaveTitle(title: string): void {
    this.waveBanner.setText(`迷霧森林邊境 — ${title}`);
  }

  setGoArrowVisible(visible: boolean): void {
    this.goIndicator.setVisible(visible);
  }

  registerHit(): void {
    this.comboCount++;
    this.comboResetMs = 2800;
    this.comboContainer.setVisible(true);
    this.comboNumberText.setText(`${this.comboCount}`);

    this.scene.tweens.killTweensOf(this.comboContainer);
    this.comboContainer.setScale(1.42);
    this.scene.tweens.add({
      targets: this.comboContainer,
      scale: 1,
      duration: 150,
      ease: 'Back.easeOut',
    });
  }

  update(deltaMs: number, player: Player, boss?: Enemy): void {
    const hpRatio = Phaser.Math.Clamp(player.hp / player.maxHp, 0, 1);
    this.hpFill.setDisplaySize(272 * hpRatio, 20);
    this.hpText.setText(`HP  ${player.hp} / ${player.maxHp}`);

    const chakraRatio = Phaser.Math.Clamp(player.chakra / player.maxChakra, 0, 1);
    this.chakraFill.setDisplaySize(264 * chakraRatio, 16);
    this.chakraText.setText(`查克拉 ${Math.floor(player.chakra)} / ${player.maxChakra}`);

    if (this.comboCount > 0) {
      this.comboResetMs -= deltaMs;
      if (this.comboResetMs <= 0) {
        this.comboCount = 0;
        this.comboContainer.setVisible(false);
      }
    }

    if (boss && boss.alive) {
      this.bossContainer.setVisible(true);
      const bRatio = Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1);
      this.bossHpFill.setDisplaySize(472 * bRatio, 14);
      this.bossHpText.setText(`${boss.hp} / ${boss.maxHp}`);

      if (boss.state === 'BOSS_STAGGERED') {
        this.bossStaggerText.setText('⚡ 破防虛弱中 (承受傷害 1.5x) ⚡').setColor('#facc15');
      } else {
        this.bossStaggerText.setText(`連擊破防進度: ${boss.bossComboCounter} / 15`).setColor('#fbbf24');
      }
    } else {
      this.bossContainer.setVisible(false);
    }
  }
}
