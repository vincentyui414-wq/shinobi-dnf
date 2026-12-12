import Phaser from 'phaser';
import {
  ASSET_KEYS,
  DEPTH_HIT_TOLERANCE,
  EnemyType,
  HITSTOP_NORMAL_MS,
  HITSTOP_SKILL_MS,
} from '../config/constants';
import { Actor25D, DamagePayload } from './Actor25D';
import { HitboxSystem } from '../combat/HitboxSystem';

type EnemyState =
  | 'IDLE'
  | 'APPROACH'
  | 'TELEGRAPH'
  | 'ATTACK'
  | 'RECOVER'
  | 'BOSS_PATROL'
  | 'BOSS_DASH_CHARGE'
  | 'BOSS_DASH_EXECUTE'
  | 'BOSS_WATER_CAST'
  | 'BOSS_STAGGERED';

export class Enemy extends Actor25D {
  readonly enemyType: EnemyType;
  readonly displayName: string;
  private readonly hitboxSystem: HitboxSystem;

  state: EnemyState = 'APPROACH';
  private stateTimerMs = 0;
  private attackCooldownMs = 800;

  // Telegraph visual (for Boss Dash Slash warning strip)
  private telegraphRect?: Phaser.GameObjects.Rectangle;
  private bossDashDir: 1 | -1 = -1;
  private bossDashHit = false;
  private bossPatrolYDir = 1;

  // Boss 15-hit stagger counter
  bossComboCounter = 0;
  private bossComboDecayMs = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, type: EnemyType, hitboxSystem: HitboxSystem) {
    const config = Enemy.getConfig(type);
    super(scene, x, y, config.textureKey, {
      label: config.label,
      maxHp: config.maxHp,
      bodyWidth: config.bodyWidth,
      bodyHeight: config.bodyHeight,
      showOverheadHp: type !== 'boss', // Boss uses dedicated top HUD bar
      labelColor: config.labelColor,
    });

    this.enemyType = type;
    this.displayName = config.label;
    this.hitboxSystem = hitboxSystem;
    this.facing = -1;

    if (type === 'samurai') {
      this.superArmor = true;
      this.sprite.setTint(0xfde68a);
      this.statusTag?.setText('[霸體]');
    } else if (type === 'boss') {
      this.state = 'BOSS_PATROL';
      this.stateTimerMs = 1300;
      this.superArmor = true; // Boss has poise until 15-hit stagger or Skill 2 break
    }
  }

  private static getConfig(type: EnemyType) {
    switch (type) {
      case 'genin':
        return {
          textureKey: ASSET_KEYS.ENEMY_GENIN_SHEET,
          label: '叛忍下忍',
          maxHp: 260,
          bodyWidth: 52,
          bodyHeight: 86,
          labelColor: '#fca5a5',
        };
      case 'archer':
        return {
          textureKey: ASSET_KEYS.ENEMY_ARCHER_SHEET,
          label: '暗部弓手',
          maxHp: 210,
          bodyWidth: 50,
          bodyHeight: 86,
          labelColor: '#d8b4fe',
        };
      case 'samurai':
        return {
          textureKey: ASSET_KEYS.ENEMY_SAMURAI_SHEET,
          label: '重裝武士',
          maxHp: 620,
          bodyWidth: 68,
          bodyHeight: 108,
          labelColor: '#fcd34d',
        };
      case 'boss':
        return {
          textureKey: ASSET_KEYS.BOSS_JONIN_SHEET,
          label: '霧隱叛逃上忍．鬼燈',
          maxHp: 2500,
          bodyWidth: 74,
          bodyHeight: 120,
          labelColor: '#67e8f9',
        };
    }
  }

  protected override onTintCleared(): void {
    if (this.superArmor && this.enemyType === 'samurai') {
      this.sprite.setTint(0xfde68a);
    } else if (this.state === 'TELEGRAPH') {
      this.sprite.setTint(0xef4444);
    } else if (this.state === 'BOSS_STAGGERED') {
      this.sprite.setTint(0x94a3b8);
    }
  }

  protected override onInterrupted(): void {
    this.clearTelegraph();
    if (this.enemyType !== 'boss') {
      this.state = 'APPROACH';
      this.stateTimerMs = 0;
    }
  }

  override applyDamage(payload: DamagePayload): { dealt: number; brokeArmor: boolean; killed: boolean } {
    const res = super.applyDamage(payload);

    if (res.dealt > 0 && this.enemyType === 'samurai' && !this.superArmor) {
      this.statusTag?.setText('破防!');
    }

    if (res.dealt > 0 && this.enemyType === 'boss' && this.alive) {
      if (this.state !== 'BOSS_STAGGERED') {
        this.bossComboCounter++;
        this.bossComboDecayMs = 2600;
        if (this.bossComboCounter >= 15) {
          this.enterBossStaggered();
        }
      }
    }

    return res;
  }

  private enterBossStaggered(): void {
    this.clearTelegraph();
    this.bossComboCounter = 0;
    this.state = 'BOSS_STAGGERED';
    this.staggeredMs = 3000;
    this.stateTimerMs = 3000;
    this.damageMultiplier = 1.5;
    this.superArmor = false;
    this.vx = 0;
    this.vy = 0;
    this.sprite.setTint(0x94a3b8);

    const banner = this.scene.add
      .text(this.posX, this.posY - this.posZ - 145, '⚡ 破防虛弱！傷害 1.5x (3s) ⚡', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#090d16',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(9200);

    this.scene.tweens.add({
      targets: banner,
      y: banner.y - 36,
      alpha: 0,
      duration: 1200,
      onComplete: () => banner.destroy(),
    });
  }

  updateAI(deltaMs: number, player: Actor25D): void {
    const stepped = this.updatePhysics(deltaMs);
    if (!stepped || !this.alive) return;

    if (this.attackCooldownMs > 0) {
      this.attackCooldownMs -= deltaMs;
    }

    if (this.enemyType === 'boss') {
      this.updateBossAI(deltaMs, player);
      return;
    }

    // Standard enemies cannot act while hitstunned or juggled
    if (this.hitstunMs > 0 || this.isAirborne) {
      this.clearTelegraph();
      return;
    }

    const dx = player.posX - this.posX;
    const dy = player.posY - this.posY;
    this.facing = dx >= 0 ? 1 : -1;

    if (this.enemyType === 'archer') {
      this.updateArcherAI(deltaMs, player, dx, dy);
    } else {
      this.updateMeleeAI(deltaMs, player, dx, dy);
    }
  }

  private updateMeleeAI(deltaMs: number, player: Actor25D, dx: number, dy: number): void {
    const isSamurai = this.enemyType === 'samurai';
    const moveSpeedX = isSamurai ? 95 : 115;
    const moveSpeedY = isSamurai ? 75 : 90;
    const attackRangeX = isSamurai ? 95 : 78;

    if (this.state === 'TELEGRAPH') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimerMs -= deltaMs;
      // Red flash telegraph
      this.sprite.setTint(Math.floor(this.stateTimerMs / 80) % 2 === 0 ? 0xef4444 : 0xfca5a5);
      if (this.stateTimerMs <= 0) {
        this.sprite.clearTint();
        this.onTintCleared();
        this.state = 'ATTACK';
        this.stateTimerMs = 220;
        this.hitboxSystem.resolveHitbox(
          this,
          [player],
          {
            x: this.posX + this.facing * (isSamurai ? 68 : 54),
            y: this.posY,
            zMin: 0,
            zMax: 105,
            width: isSamurai ? 96 : 74,
            yTolerance: DEPTH_HIT_TOLERANCE,
            color: 0xef4444,
          },
          {
            damage: isSamurai ? 115 : 65,
            knockbackX: isSamurai ? 32 : 18,
            hitstunMs: 280,
            hitstopMs: HITSTOP_NORMAL_MS,
          },
          false,
        );
      }
      return;
    }

    if (this.state === 'ATTACK') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimerMs -= deltaMs;
      if (this.stateTimerMs <= 0) {
        this.state = 'APPROACH';
        this.attackCooldownMs = isSamurai ? 1450 : 1200;
      }
      return;
    }

    // Approach player
    if (Math.abs(dx) <= attackRangeX && Math.abs(dy) <= 22 && this.attackCooldownMs <= 0) {
      this.state = 'TELEGRAPH';
      this.stateTimerMs = 500; // 0.5s red flash telegraph per PRD
      this.vx = 0;
      this.vy = 0;
      return;
    }

    this.vx = Math.abs(dx) > attackRangeX - 10 ? Math.sign(dx) * moveSpeedX : 0;
    this.vy = Math.abs(dy) > 12 ? Math.sign(dy) * moveSpeedY : 0;
  }

  private updateArcherAI(deltaMs: number, player: Actor25D, dx: number, dy: number): void {
    const desiredDist = 400;

    if (this.state === 'TELEGRAPH') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimerMs -= deltaMs;
      this.sprite.setTint(Math.floor(this.stateTimerMs / 80) % 2 === 0 ? 0xc084fc : 0xffffff);
      if (this.stateTimerMs <= 0) {
        this.sprite.clearTint();
        this.state = 'ATTACK';
        this.stateTimerMs = 240;
        this.hitboxSystem.spawnProjectile({
          owner: 'enemy',
          textureKey: ASSET_KEYS.SHURIKEN,
          x: this.posX + this.facing * 36,
          y: this.posY,
          z: 46,
          vx: this.facing * 480,
          width: 34,
          yTolerance: DEPTH_HIT_TOLERANCE,
          damage: 60,
          knockbackX: 16,
          hitstunMs: 240,
          hitstopMs: HITSTOP_NORMAL_MS,
          ttlMs: 1800,
          rotateSpeed: 16,
        });
      }
      return;
    }

    if (this.state === 'ATTACK') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimerMs -= deltaMs;
      if (this.stateTimerMs <= 0) {
        this.state = 'APPROACH';
        this.attackCooldownMs = 1900;
      }
      return;
    }

    const absDx = Math.abs(dx);
    if (absDx < desiredDist - 85) {
      // Back away to maintain ~400px range
      this.vx = -Math.sign(dx) * 130;
    } else if (absDx > desiredDist + 75) {
      this.vx = Math.sign(dx) * 130;
    } else {
      this.vx = 0;
    }

    this.vy = Math.abs(dy) > 14 ? Math.sign(dy) * 105 : 0;

    if (absDx >= 220 && absDx <= 540 && Math.abs(dy) <= 26 && this.attackCooldownMs <= 0) {
      this.state = 'TELEGRAPH';
      this.stateTimerMs = 480;
      this.vx = 0;
      this.vy = 0;
    }
  }

  private updateBossAI(deltaMs: number, player: Actor25D): void {
    if (this.bossComboDecayMs > 0) {
      this.bossComboDecayMs -= deltaMs;
      if (this.bossComboDecayMs <= 0) {
        this.bossComboCounter = 0;
      }
    }

    // 4. STAGGERED (破防虛弱 3s)
    if (this.state === 'BOSS_STAGGERED') {
      this.stateTimerMs -= deltaMs;
      if (!this.isAirborne && this.hitstunMs <= 0) {
        this.vx = 0;
        this.vy = 0;
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'BOSS_PATROL';
        this.stateTimerMs = 1100;
        this.damageMultiplier = 1;
        this.superArmor = true;
        this.sprite.clearTint();
      }
      return;
    }

    const dx = player.posX - this.posX;
    const dy = player.posY - this.posY;

    // 2A. DASH_SLASH Charge (0.7s red warning strip)
    if (this.state === 'BOSS_DASH_CHARGE') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimerMs -= deltaMs;
      if (this.telegraphRect) {
        this.telegraphRect.setAlpha(0.28 + Math.abs(Math.sin(this.stateTimerMs * 0.02)) * 0.32);
      }
      if (this.stateTimerMs <= 0) {
        this.clearTelegraph();
        this.state = 'BOSS_DASH_EXECUTE';
        this.stateTimerMs = 280;
        this.bossDashHit = false;
        this.vx = this.bossDashDir * 1150;
      }
      return;
    }

    // 2B. DASH_SLASH Execute
    if (this.state === 'BOSS_DASH_EXECUTE') {
      this.stateTimerMs -= deltaMs;
      if (!this.bossDashHit) {
        const hit = this.hitboxSystem.resolveHitbox(
          this,
          [player],
          {
            x: this.posX + this.bossDashDir * 44,
            y: this.posY,
            zMin: 0,
            zMax: 115,
            width: 110,
            yTolerance: 34,
            color: 0xef4444,
          },
          {
            damage: 145,
            knockbackX: 48,
            launchZ: 240,
            hitstunMs: 420,
            hitstopMs: HITSTOP_SKILL_MS,
            isSkill: true,
          },
          false,
        );
        if (hit > 0) this.bossDashHit = true;
      }
      if (this.stateTimerMs <= 0) {
        this.vx = 0;
        this.state = 'BOSS_PATROL';
        this.stateTimerMs = 1350;
      }
      return;
    }

    // 3. WATER_DRAGON (水遁．大瀑布波 — HP < 50%)
    if (this.state === 'BOSS_WATER_CAST') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimerMs -= deltaMs;
      this.sprite.setTint(Math.floor(this.stateTimerMs / 75) % 2 === 0 ? 0x06b6d4 : 0xe0f2fe);
      if (this.stateTimerMs <= 0) {
        this.sprite.clearTint();
        const dir: 1 | -1 = dx >= 0 ? 1 : -1;
        this.facing = dir;
        // Water wave zMax = 76 so player jumping (z > 80) or dodging on Y-axis avoids it!
        this.hitboxSystem.spawnProjectile({
          owner: 'enemy',
          textureKey: ASSET_KEYS.WATER_WAVE,
          x: this.posX + dir * 72,
          y: this.posY,
          z: 0,
          vx: dir * 520,
          width: 136,
          zMin: 0,
          zMax: 76,
          yTolerance: 42,
          damage: 165,
          knockbackX: 55,
          launchZ: 280,
          hitstunMs: 460,
          hitstopMs: HITSTOP_SKILL_MS,
          ttlMs: 2200,
          pierce: true,
          flipX: dir === -1,
        });
        this.state = 'BOSS_PATROL';
        this.stateTimerMs = 1600;
      }
      return;
    }

    // 1. IDLE / PATROL
    this.facing = dx >= 0 ? 1 : -1;
    this.stateTimerMs -= deltaMs;

    const preferredDist = 270;
    if (Math.abs(dx) > preferredDist + 40) {
      this.vx = Math.sign(dx) * 145;
    } else if (Math.abs(dx) < preferredDist - 60) {
      this.vx = -Math.sign(dx) * 115;
    } else {
      this.vx = 0;
    }

    if (Math.abs(dy) > 20) {
      this.vy = Math.sign(dy) * 110;
    } else {
      this.vy = this.bossPatrolYDir * 55;
      if (this.posY <= 460) this.bossPatrolYDir = 1;
      if (this.posY >= 640) this.bossPatrolYDir = -1;
    }

    if (this.stateTimerMs <= 0) {
      const belowHalfHp = this.hp <= this.maxHp * 0.5;
      const chooseWater = belowHalfHp && Math.random() < 0.52;

      if (chooseWater) {
        this.state = 'BOSS_WATER_CAST';
        this.stateTimerMs = 680;
        this.showBossShout('水遁．大瀑布波！(跳躍或上下走位閃避)');
      } else {
        this.state = 'BOSS_DASH_CHARGE';
        this.stateTimerMs = 700; // 0.7s charge per PRD
        this.bossDashDir = dx >= 0 ? 1 : -1;
        this.facing = this.bossDashDir;
        this.showBossShout('居合突進！');
        this.telegraphRect = this.scene.add
          .rectangle(
            this.posX + this.bossDashDir * 190,
            this.posY,
            380,
            42,
            0xef4444,
            0.35,
          )
          .setStrokeStyle(2, 0xfca5a5, 0.9)
          .setDepth(Math.round(this.posY) - 2);
      }
    }
  }

  private showBossShout(text: string): void {
    const shout = this.scene.add
      .text(this.posX, this.posY - this.posZ - 142, text, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#67e8f9',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(9200);

    this.scene.tweens.add({
      targets: shout,
      y: shout.y - 26,
      alpha: 0,
      duration: 950,
      onComplete: () => shout.destroy(),
    });
  }

  private clearTelegraph(): void {
    if (this.telegraphRect) {
      this.telegraphRect.destroy();
      this.telegraphRect = undefined;
    }
  }

  override destroy(): void {
    this.clearTelegraph();
    super.destroy();
  }
}
