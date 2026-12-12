import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';

export class GameHUD {
  private readonly scene: Phaser.Scene;

  // Player status bar (top-left)
  private hpFill: Phaser.GameObjects.Rectangle;
  private hpText: Phaser.GameObjects.Text;
  private chakraFill: Phaser.GameObjects.Rectangle;
  private chakraText: Phaser.GameObjects.Text;

  // Combo counter (right side)
  private comboCount = 0;
  private comboResetMs = 0;
  private comboNumberText: Phaser.GameObjects.Text;
  private comboLabelText: Phaser.GameObjects.Text;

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

    // 1. Top-Left Status Panel
    scene.add
      .rectangle(206, 56, 376, 86, 0x090d16, 0.72)
      .setStrokeStyle(2, 0x334155, 0.9)
      .setScrollFactor(0)
      .setDepth(9999);

    // Player Avatar Circle
    scene.add
      .circle(56, 56, 30, 0x1d4ed8, 1)
      .setStrokeStyle(3, 0xf97316, 1)
      .setScrollFactor(0)
      .setDepth(9999);

    scene.add
      .text(56, 56, '忍', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // Green HP Bar
    scene.add
      .rectangle(236, 40, 268, 22, 0x1e293b, 1)
      .setStrokeStyle(1.5, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(9999);

    this.hpFill = scene.add
      .rectangle(104, 40, 264, 18, 0x22c55e, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    this.hpText = scene.add
      .text(236, 40, 'HP 1000 / 1000', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // Blue Chakra Bar
    scene.add
      .rectangle(236, 70, 268, 18, 0x1e293b, 1)
      .setStrokeStyle(1.5, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(9999);

    this.chakraFill = scene.add
      .rectangle(104, 70, 132, 14, 0x38bdf8, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    this.chakraText = scene.add
      .text(236, 70, '查克拉 50 / 100', {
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
      .text(GAME_WIDTH / 2, 26, '迷霧森林邊境 — 準備戰鬥', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // 3. Golden COMBO Counter (Right side)
    this.comboNumberText = scene.add
      .text(GAME_WIDTH - 56, 128, '', {
        fontFamily: 'Impact, sans-serif',
        fontSize: '58px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 7,
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(9999)
      .setVisible(false);

    this.comboLabelText = scene.add
      .text(GAME_WIDTH - 56, 168, 'COMBO!', {
        fontFamily: 'Impact, sans-serif',
        fontSize: '20px',
        color: '#fef08a',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(9999)
      .setVisible(false);

    // 4. Boss HP Bar (hidden until Boss wave)
    this.bossContainer = scene.add.container(GAME_WIDTH / 2, 82).setScrollFactor(0).setDepth(9999).setVisible(false);

    const bossBg = scene.add.rectangle(0, 0, 480, 44, 0x090d16, 0.85).setStrokeStyle(2, 0x06b6d4, 0.95);
    const bossTitle = scene.add
      .text(-228, -11, 'BOSS 霧隱叛逃上忍．鬼燈', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#67e8f9',
      })
      .setOrigin(0, 0.5);

    const barTrack = scene.add.rectangle(0, 10, 456, 14, 0x1e293b, 1);
    this.bossHpFill = scene.add.rectangle(-228, 10, 456, 12, 0xe11d48, 1).setOrigin(0, 0.5);
    this.bossHpText = scene.add
      .text(228, -11, '2500 / 2500', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#fecdd3',
      })
      .setOrigin(1, 0.5);

    this.bossStaggerText = scene.add
      .text(0, 32, '連擊破防進度: 0 / 15', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.bossContainer.add([bossBg, bossTitle, barTrack, this.bossHpFill, this.bossHpText, this.bossStaggerText]);

    // 5. "GO ➔" Progression Arrow
    this.goIndicator = scene.add
      .text(GAME_WIDTH - 96, 280, 'GO ➔', {
        fontFamily: 'Impact, Noto Sans TC, sans-serif',
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#090d16',
        strokeThickness: 7,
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
    this.comboNumberText.setVisible(true).setText(`${this.comboCount}`);
    this.comboLabelText.setVisible(true);

    this.comboNumberText.setScale(1.38);
    this.scene.tweens.add({
      targets: this.comboNumberText,
      scale: 1,
      duration: 130,
      ease: 'Back.easeOut',
    });
  }

  update(deltaMs: number, player: Player, boss?: Enemy): void {
    // Player bars
    const hpRatio = Phaser.Math.Clamp(player.hp / player.maxHp, 0, 1);
    this.hpFill.setDisplaySize(264 * hpRatio, 18);
    this.hpText.setText(`HP ${player.hp} / ${player.maxHp}`);

    const chakraRatio = Phaser.Math.Clamp(player.chakra / player.maxChakra, 0, 1);
    this.chakraFill.setDisplaySize(264 * chakraRatio, 14);
    this.chakraText.setText(`查克拉 ${Math.floor(player.chakra)} / ${player.maxChakra}`);

    // Combo timer decay
    if (this.comboCount > 0) {
      this.comboResetMs -= deltaMs;
      if (this.comboResetMs <= 0) {
        this.comboCount = 0;
        this.comboNumberText.setVisible(false);
        this.comboLabelText.setVisible(false);
      }
    }

    // Boss HP bar
    if (boss && boss.alive) {
      this.bossContainer.setVisible(true);
      const bRatio = Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1);
      this.bossHpFill.setDisplaySize(456 * bRatio, 12);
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
