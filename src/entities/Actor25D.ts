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

export type PoseName = 'idle' | 'run' | 'attack' | 'jump';

export interface PoseTextures {
  idle: string;
  run: string;
  attack: string;
  jump: string;
}

export interface DamagePayload {
  damage: number;
  knockbackX: number;
  launchZ?: number;
  hitstunMs?: number;
  hitstopMs?: number;
  breaksSuperArmor?: boolean;
  isSkill?: boolean;
  isUltimate?: boolean;
  critChance?: number;
  attackerX: number;
}

/**
 * Base class for all 2.5D Z-axis entities using real transparent PNG sprites.
 * Supports multi-pose texture swapping (idle/run/attack/jump), automatic scale normalization,
 * foot-center origin (0.5, 1), ground shadow scaling, and DNF hitstop/juggle physics.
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

  readonly poses: PoseTextures;
  readonly defaultFacing: 1 | -1;
  readonly targetDisplayHeight: number;
  protected currentPose: PoseName = 'idle';
  private runAnimPhase = 0;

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
    poses: PoseTextures,
    opts: {
      label: string;
      maxHp: number;
      displayHeight: number;
      defaultFacing: 1 | -1;
      bodyWidth?: number;
      bodyHeight?: number;
      showOverheadHp?: boolean;
      labelColor?: string;
      shadowScale?: number;
    },
  ) {
    this.scene = scene;
    this.poses = poses;
    this.defaultFacing = opts.defaultFacing;
    this.targetDisplayHeight = opts.displayHeight;

    this.posX = x;
    this.posY = Phaser.Math.Clamp(y, WALKABLE_Y_MIN, WALKABLE_Y_MAX);
    this.maxHp = opts.maxHp;
    this.hp = opts.maxHp;
    this.bodyWidth = opts.bodyWidth ?? 64;
    this.bodyHeight = opts.bodyHeight ?? opts.displayHeight;

    this.shadow = scene.add.image(this.posX, this.posY, ASSET_KEYS.SHADOW);
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setData('baseScale', opts.shadowScale ?? 1);

    this.sprite = scene.add.sprite(this.posX, this.posY, poses.idle);
    this.sprite.setOrigin(0.5, 1); // Foot center aligned precisely to (x, y)
    this.applyPoseScale();

    this.nameTag = scene.add
      .text(this.posX, this.posY - this.targetDisplayHeight - 16, opts.label, {
        fontFamily: 'Noto Sans TC, PingFang TC, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: opts.labelColor ?? '#f8fafc',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1);

    if (opts.showOverheadHp) {
      this.hpBarBg = scene.add
        .rectangle(this.posX, this.posY - this.targetDisplayHeight - 6, 74, 8, 0x090d16, 0.9)
        .setStrokeStyle(1, 0x475569, 0.9)
        .setOrigin(0.5, 0.5);
      this.hpBarFill = scene.add
        .rectangle(this.posX - 36, this.posY - this.targetDisplayHeight - 6, 72, 6, 0xef4444, 1)
        .setOrigin(0, 0.5);
      this.statusTag = scene.add
        .text(this.posX, this.posY - this.targetDisplayHeight - 36, '', {
          fontFamily: 'Noto Sans TC, PingFang TC, sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#fbbf24',
          stroke: '#090d16',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 1);
    }

    this.syncVisuals();
  }

  get isAirborne(): boolean {
    return this.posZ > 0.5;
  }

  setPose(pose: PoseName): void {
    if (this.currentPose === pose) return;
    this.currentPose = pose;
    this.sprite.setTexture(this.poses[pose]);
    this.sprite.setOrigin(0.5, 1);
    this.applyPoseScale();
  }

  protected applyPoseScale(): void {
    const texH = this.sprite.frame?.realHeight || this.sprite.height || 800;
    const scale = this.targetDisplayHeight / texH;
    this.sprite.setScale(scale);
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
      const jitter = this.hitstopMs > 0 ? (Math.random() - 0.5) * 5 : 0;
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

    this.posX += this.vx * dt;
    this.posY += this.vy * dt;

    this.posY = Phaser.Math.Clamp(this.posY, WALKABLE_Y_MIN, WALKABLE_Y_MAX);
    this.posX = Phaser.Math.Clamp(this.posX, this.minBoundX, this.maxBoundX);

    if (this.posZ > 0 || this.vz !== 0) {
      this.posZ += this.vz * dt;
      this.vz -= GRAVITY_Z * dt;

      if (this.posZ <= 0) {
        this.posZ = 0;
        this.vz = 0;
        this.onLand();
      }
    }

    if (this.hitstunMs > 0 && !this.isAirborne) {
      this.vx *= Math.pow(0.08, dt);
    }

    // Subtle kinetic stride bob when running
    if (this.currentPose === 'run' && !this.isAirborne) {
      this.runAnimPhase += dt * 16;
    } else {
      this.runAnimPhase = 0;
    }

    this.syncVisuals();
    return true;
  }

  protected onLand(): void {
    // Subclasses can override
  }

  protected onTintCleared(): void {
    // Subclasses can restore persistent aura tint
  }

  applyDamage(payload: DamagePayload): { dealt: number; isCrit: boolean; brokeArmor: boolean; killed: boolean } {
    if (!this.alive || this.invincibleMs > 0) {
      return { dealt: 0, isCrit: false, brokeArmor: false, killed: false };
    }

    const critChance = payload.critChance ?? (payload.isUltimate ? 0.8 : payload.isSkill ? 0.42 : 0.22);
    const isCrit = this.damageMultiplier > 1 || Math.random() < critChance;
    const critMult = isCrit ? 1.5 : 1.0;

    const finalDamage = Math.max(1, Math.round(payload.damage * this.damageMultiplier * critMult));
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
      this.hitstunMs = Math.max(this.hitstunMs, payload.hitstunMs ?? 320);

      if (payload.launchZ && payload.launchZ > 0) {
        this.vz = payload.launchZ;
        if (this.posZ < 4) this.posZ = 4;
        this.vx = knockDir * Math.max(payload.knockbackX * 2.5, 45);
      } else if (this.isAirborne) {
        this.vz = Math.max(this.vz, JUGGLE_VELOCITY_Z);
        this.vx = knockDir * Math.max(payload.knockbackX * 2, 40);
      } else {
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
    return { dealt: finalDamage, isCrit, brokeArmor, killed };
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
    const runBob = this.currentPose === 'run' && !this.isAirborne ? Math.abs(Math.sin(this.runAnimPhase)) * 6 : 0;
    const screenY = this.posY - this.posZ - runBob;

    this.sprite.setPosition(this.posX, screenY);
    this.sprite.setFlipX(this.facing !== this.defaultFacing);

    // Depth sorting strictly by ground Y
    const depth = Math.round(this.posY);
    this.sprite.setDepth(depth);
    this.shadow.setDepth(depth - 1);

    const baseShadowScale = (this.shadow.getData('baseScale') as number) || 1;
    const altitudeFactor = Phaser.Math.Clamp(1 - this.posZ / 420, 0.35, 1);
    this.shadow.setPosition(this.posX, this.posY);
    this.shadow.setScale(baseShadowScale * altitudeFactor, baseShadowScale * altitudeFactor);
    this.shadow.setAlpha(0.6 * altitudeFactor);

    this.nameTag.setPosition(this.posX, screenY - this.targetDisplayHeight - 14);
    this.nameTag.setDepth(depth + 2);

    if (this.hpBarBg && this.hpBarFill) {
      const barY = screenY - this.targetDisplayHeight - 4;
      this.hpBarBg.setPosition(this.posX, barY).setDepth(depth + 2);
      this.hpBarFill
        .setPosition(this.posX - 36, barY)
        .setDisplaySize(72 * (this.hp / this.maxHp), 6)
        .setDepth(depth + 3);
    }

    if (this.statusTag) {
      this.statusTag.setPosition(this.posX, screenY - this.targetDisplayHeight - 32).setDepth(depth + 3);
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
