import Phaser from 'phaser';
import {
  ASSET_KEYS,
  GRAVITY_Z,
  HIT_FLASH_MS,
  JUGGLE_VELOCITY_Z,
  WALKABLE_Y_MAX,
  WALKABLE_Y_MIN,
} from '../config/constants';

let nextActorId = 1;

export interface DamagePayload {
  damage: number;
  knockbackX: number;
  launchZ?: number;
  hitstunMs?: number;
  hitstopMs?: number;
  breaksSuperArmor?: boolean;
  isSkill?: boolean;
  isUltimate?: boolean;
  attackerX: number;
}

/**
 * Base class for all 2.5D Z-axis entities (Player, Enemies, Boss).
 * Separates ground coordinates (posX, posY) from altitude (posZ)
 * and renders sprite at (posX, posY - posZ) with ground shadow at (posX, posY).
 */
export class Actor25D {
  readonly id: number = nextActorId++;
  readonly scene: Phaser.Scene;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  readonly nameTag: Phaser.GameObjects.Text;
  readonly hpBarBg?: Phaser.GameObjects.Rectangle;
  readonly hpBarFill?: Phaser.GameObjects.Rectangle;
  readonly statusTag?: Phaser.GameObjects.Text;

  // 2.5D coordinates
  posX: number;
  posY: number;
  posZ = 0;

  vx = 0;
  vy = 0;
  vz = 0;
  facing: 1 | -1 = 1;

  // Combat stats
  maxHp: number;
  hp: number;
  bodyWidth: number;
  bodyHeight: number;
  alive = true;

  // Game-feel & state timers
  hitstopMs = 0;
  hitFlashMs = 0;
  hitstunMs = 0;
  invincibleMs = 0;
  superArmor = false;
  staggeredMs = 0;
  damageMultiplier = 1;

  // Arena bounds updated by Stage1Scene
  minBoundX = 40;
  maxBoundX = 1240;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    textureKey: string,
    opts: {
      label: string;
      maxHp: number;
      bodyWidth?: number;
      bodyHeight?: number;
      showOverheadHp?: boolean;
      labelColor?: string;
    },
  ) {
    this.scene = scene;
    this.posX = x;
    this.posY = Phaser.Math.Clamp(y, WALKABLE_Y_MIN, WALKABLE_Y_MAX);
    this.maxHp = opts.maxHp;
    this.hp = opts.maxHp;
    this.bodyWidth = opts.bodyWidth ?? 54;
    this.bodyHeight = opts.bodyHeight ?? 88;

    this.shadow = scene.add.image(this.posX, this.posY, ASSET_KEYS.SHADOW);
    this.shadow.setOrigin(0.5, 0.5);

    this.sprite = scene.add.sprite(this.posX, this.posY, textureKey);
    this.sprite.setOrigin(0.5, 1);

    this.nameTag = scene.add
      .text(this.posX, this.posY - this.bodyHeight - 24, opts.label, {
        fontFamily: 'Noto Sans TC, PingFang TC, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: opts.labelColor ?? '#f8fafc',
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);

    if (opts.showOverheadHp) {
      this.hpBarBg = scene.add
        .rectangle(this.posX, this.posY - this.bodyHeight - 10, 62, 7, 0x0f172a, 0.9)
        .setOrigin(0.5, 0.5);
      this.hpBarFill = scene.add
        .rectangle(this.posX - 30, this.posY - this.bodyHeight - 10, 60, 5, 0xef4444, 1)
        .setOrigin(0, 0.5);
      this.statusTag = scene.add
        .text(this.posX, this.posY - this.bodyHeight - 40, '', {
          fontFamily: 'Noto Sans TC, PingFang TC, sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#fbbf24',
          stroke: '#090d16',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1);
    }

    this.syncVisuals();
  }

  get isAirborne(): boolean {
    return this.posZ > 0.5;
  }

  setArenaBounds(minX: number, maxX: number): void {
    this.minBoundX = minX;
    this.maxBoundX = maxX;
  }

  triggerHitstop(ms: number): void {
    this.hitstopMs = Math.max(this.hitstopMs, ms);
  }

  triggerHitFlash(ms: number = HIT_FLASH_MS): void {
    this.hitFlashMs = Math.max(this.hitFlashMs, ms);
    this.sprite.setTintFill(0xffffff);
  }

  /**
   * Core physics & timer tick. Returns false if currently frozen in hitstop.
   */
  updatePhysics(deltaMs: number): boolean {
    if (!this.alive) return false;

    if (this.hitFlashMs > 0) {
      this.hitFlashMs -= deltaMs;
      if (this.hitFlashMs <= 0) {
        this.sprite.clearTint();
        this.onTintCleared();
      }
    }

    if (this.invincibleMs > 0) {
      this.invincibleMs -= deltaMs;
      this.sprite.setAlpha(Math.floor(this.invincibleMs / 50) % 2 === 0 ? 0.55 : 1);
      if (this.invincibleMs <= 0) {
        this.sprite.setAlpha(1);
      }
    }

    if (this.hitstopMs > 0) {
      this.hitstopMs -= deltaMs;
      // Micro jitter during hitstop for crisp impact feel
      const jitter = this.hitstopMs > 0 ? (Math.random() - 0.5) * 4 : 0;
      this.sprite.setPosition(this.posX + jitter, this.posY - this.posZ);
      return false;
    }

    const dt = deltaMs / 1000;

    if (this.hitstunMs > 0) {
      this.hitstunMs = Math.max(0, this.hitstunMs - deltaMs);
    }

    if (this.staggeredMs > 0) {
      this.staggeredMs = Math.max(0, this.staggeredMs - deltaMs);
      if (this.staggeredMs <= 0) {
        this.damageMultiplier = 1;
      }
    }

    // Horizontal & depth movement
    this.posX += this.vx * dt;
    this.posY += this.vy * dt;

    // Clamp to walkable Y range and active arena X bounds
    this.posY = Phaser.Math.Clamp(this.posY, WALKABLE_Y_MIN, WALKABLE_Y_MAX);
    this.posX = Phaser.Math.Clamp(this.posX, this.minBoundX, this.maxBoundX);

    // Z-axis jump / juggle gravity
    if (this.posZ > 0 || this.vz !== 0) {
      this.posZ += this.vz * dt;
      this.vz -= GRAVITY_Z * dt;

      if (this.posZ <= 0) {
        this.posZ = 0;
        this.vz = 0;
        this.onLand();
      }
    }

    // Ground friction when in hitstun
    if (this.hitstunMs > 0 && !this.isAirborne) {
      this.vx *= Math.pow(0.08, dt);
    }

    this.syncVisuals();
    return true;
  }

  protected onLand(): void {
    // Subclasses can override
  }

  protected onTintCleared(): void {
    // Subclasses can restore persistent aura tint (e.g. super armor or telegraph)
  }

  /**
   * Apply incoming hit with DNF-style hitstun, juggle physics, and super armor check.
   * Returns actual damage dealt (0 if invincible/dead).
   */
  applyDamage(payload: DamagePayload): { dealt: number; brokeArmor: boolean; killed: boolean } {
    if (!this.alive || this.invincibleMs > 0) {
      return { dealt: 0, brokeArmor: false, killed: false };
    }

    const finalDamage = Math.max(1, Math.round(payload.damage * this.damageMultiplier));
    this.hp = Math.max(0, this.hp - finalDamage);
    this.triggerHitFlash(HIT_FLASH_MS);

    if (payload.hitstopMs) {
      this.triggerHitstop(payload.hitstopMs);
    }

    let brokeArmor = false;
    if (this.superArmor && payload.breaksSuperArmor) {
      this.superArmor = false;
      brokeArmor = true;
    }

    const knockDir = this.posX >= payload.attackerX ? 1 : -1;

    if (!this.superArmor || brokeArmor) {
      // Ground hitstun or airborne juggle
      this.hitstunMs = Math.max(this.hitstunMs, payload.hitstunMs ?? 320);

      if (payload.launchZ && payload.launchZ > 0) {
        this.vz = payload.launchZ;
        if (this.posZ < 4) this.posZ = 4;
        this.vx = knockDir * Math.max(payload.knockbackX * 2.5, 45);
      } else if (this.isAirborne) {
        // DNF Juggle: keep airborne target lifted!
        this.vz = Math.max(this.vz, JUGGLE_VELOCITY_Z);
        this.vx = knockDir * Math.max(payload.knockbackX * 2, 40);
      } else {
        // Immediate 15px ground knockback push
        this.posX = Phaser.Math.Clamp(
          this.posX + knockDir * payload.knockbackX,
          this.minBoundX,
          this.maxBoundX,
        );
        this.vx = knockDir * 40;
      }

      this.onInterrupted();
    }

    const killed = this.hp <= 0;
    if (killed) {
      this.die();
    }

    this.syncVisuals();
    return { dealt: finalDamage, brokeArmor, killed };
  }

  protected onInterrupted(): void {
    // Subclasses cancel attack windups here
  }

  protected die(): void {
    this.alive = false;
    this.scene.tweens.add({
      targets: [this.sprite, this.shadow, this.nameTag, this.hpBarBg, this.hpBarFill, this.statusTag].filter(Boolean),
      alpha: 0,
      duration: 280,
      onComplete: () => this.destroy(),
    });
  }

  syncVisuals(): void {
    const screenY = this.posY - this.posZ;
    this.sprite.setPosition(this.posX, screenY);
    this.sprite.setFlipX(this.facing === -1);

    // Depth sorting strictly by ground Y
    const depth = Math.round(this.posY);
    this.sprite.setDepth(depth);
    this.shadow.setDepth(depth - 1);

    // Shadow fixed on ground (posX, posY), scales down & fades with Z altitude
    const altitudeFactor = Phaser.Math.Clamp(1 - this.posZ / 420, 0.35, 1);
    this.shadow.setPosition(this.posX, this.posY);
    this.shadow.setScale(altitudeFactor, altitudeFactor);
    this.shadow.setAlpha(0.55 * altitudeFactor);

    this.nameTag.setPosition(this.posX, screenY - this.bodyHeight - 16);
    this.nameTag.setDepth(depth + 2);

    if (this.hpBarBg && this.hpBarFill) {
      const barY = screenY - this.bodyHeight - 6;
      this.hpBarBg.setPosition(this.posX, barY).setDepth(depth + 2);
      this.hpBarFill
        .setPosition(this.posX - 30, barY)
        .setDisplaySize(60 * (this.hp / this.maxHp), 5)
        .setDepth(depth + 3);
    }

    if (this.statusTag) {
      this.statusTag.setPosition(this.posX, screenY - this.bodyHeight - 32).setDepth(depth + 3);
    }
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.nameTag.destroy();
    this.hpBarBg?.destroy();
    this.hpBarFill?.destroy();
    this.statusTag?.destroy();
  }
}
