import Phaser from 'phaser';
import {
  ASSET_KEYS,
  DEPTH_HIT_TOLERANCE,
  SCREEN_SHAKE_DURATION,
  SCREEN_SHAKE_INTENSITY,
} from '../config/constants';
import { Actor25D, DamagePayload } from '../entities/Actor25D';

export interface Hitbox3D {
  x: number; // center X
  y: number; // ground depth Y
  zMin: number;
  zMax: number;
  width: number;
  yTolerance?: number;
  color?: number;
  label?: string;
}

export interface Projectile3D {
  id: number;
  owner: 'player' | 'enemy';
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  posX: number;
  posY: number;
  posZ: number;
  vx: number;
  width: number;
  zMin: number;
  zMax: number;
  yTolerance: number;
  damage: number;
  knockbackX: number;
  launchZ: number;
  hitstunMs: number;
  hitstopMs: number;
  ttlMs: number;
  pierce: boolean;
  explodeOnHit?: {
    radiusX: number;
    yTolerance: number;
    color: number;
  };
  rotateSpeed?: number;
  hitIds: Set<number>;
}

export interface CombatCallbacks {
  onPlayerHitEnemy: (enemy: Actor25D, dealt: number, isSkill: boolean, brokeArmor: boolean) => void;
  onEnemyHitPlayer: (dealt: number) => void;
}

let nextProjId = 1;

export class HitboxSystem {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: CombatCallbacks;
  private projectiles: Projectile3D[] = [];

  constructor(scene: Phaser.Scene, callbacks: CombatCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  /**
   * Evaluates a 3D melee/AoE hitbox against a list of target actors.
   * Enforces X overlap, Z overlap, and |box.y - target.posY| <= yTolerance (default 28px).
   */
  resolveHitbox(
    attacker: Actor25D,
    targets: Actor25D[],
    box: Hitbox3D,
    payload: Omit<DamagePayload, 'attackerX'>,
    isPlayerAttack: boolean,
    alreadyHit?: Set<number>,
  ): number {
    this.flashHitboxVisual(box);

    const yTol = box.yTolerance ?? DEPTH_HIT_TOLERANCE;
    const halfW = box.width / 2;
    let hits = 0;

    for (const target of targets) {
      if (!target.alive) continue;
      if (alreadyHit && alreadyHit.has(target.id)) continue;

      // 1. Ground depth Y check (critical for 2.5D beat 'em up)
      if (Math.abs(box.y - target.posY) > yTol) continue;

      // 2. X-axis overlap
      const targetHalfW = target.bodyWidth / 2;
      if (Math.abs(box.x - target.posX) > halfW + targetHalfW) continue;

      // 3. Z-axis overlap
      const targetZMin = target.posZ;
      const targetZMax = target.posZ + target.bodyHeight;
      if (box.zMax < targetZMin || box.zMin > targetZMax) continue;

      const res = target.applyDamage({ ...payload, attackerX: attacker.posX });
      if (res.dealt > 0) {
        hits++;
        alreadyHit?.add(target.id);

        if (payload.hitstopMs) {
          attacker.triggerHitstop(payload.hitstopMs);
        }

        if (payload.isUltimate) {
          this.scene.cameras.main.shake(220, 0.015);
        } else if (payload.isSkill || (payload.launchZ && payload.launchZ > 0)) {
          this.scene.cameras.main.shake(SCREEN_SHAKE_DURATION, SCREEN_SHAKE_INTENSITY);
        }

        this.spawnHitEffects(
          target.posX,
          target.posY - target.posZ - target.bodyHeight * 0.55,
          res.dealt,
          payload.isUltimate ? '#facc15' : payload.isSkill ? '#38bdf8' : '#ffffff',
          res.brokeArmor,
        );

        if (isPlayerAttack) {
          this.callbacks.onPlayerHitEnemy(target, res.dealt, !!payload.isSkill, res.brokeArmor);
        } else {
          this.callbacks.onEnemyHitPlayer(res.dealt);
        }
      }
    }

    return hits;
  }

  spawnProjectile(config: {
    owner: 'player' | 'enemy';
    textureKey: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    width: number;
    zMin?: number;
    zMax?: number;
    yTolerance?: number;
    damage: number;
    knockbackX: number;
    launchZ?: number;
    hitstunMs?: number;
    hitstopMs?: number;
    ttlMs?: number;
    pierce?: boolean;
    explodeOnHit?: { radiusX: number; yTolerance: number; color: number };
    rotateSpeed?: number;
    flipX?: boolean;
  }): void {
    const shadow = this.scene.add
      .image(config.x, config.y, ASSET_KEYS.SHADOW)
      .setScale(0.55)
      .setAlpha(0.35)
      .setDepth(Math.round(config.y) - 1);

    const sprite = this.scene.add
      .sprite(config.x, config.y - config.z, config.textureKey)
      .setDepth(Math.round(config.y) + 1)
      .setFlipX(!!config.flipX);

    this.projectiles.push({
      id: nextProjId++,
      owner: config.owner,
      sprite,
      shadow,
      posX: config.x,
      posY: config.y,
      posZ: config.z,
      vx: config.vx,
      width: config.width,
      zMin: config.zMin ?? Math.max(0, config.z - 25),
      zMax: config.zMax ?? config.z + 55,
      yTolerance: config.yTolerance ?? DEPTH_HIT_TOLERANCE,
      damage: config.damage,
      knockbackX: config.knockbackX,
      launchZ: config.launchZ ?? 0,
      hitstunMs: config.hitstunMs ?? 300,
      hitstopMs: config.hitstopMs ?? 60,
      ttlMs: config.ttlMs ?? 1800,
      pierce: !!config.pierce,
      explodeOnHit: config.explodeOnHit,
      rotateSpeed: config.rotateSpeed,
      hitIds: new Set<number>(),
    });
  }

  updateProjectiles(deltaMs: number, player: Actor25D, enemies: Actor25D[]): void {
    const dt = deltaMs / 1000;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.ttlMs -= deltaMs;
      p.posX += p.vx * dt;

      p.sprite.setPosition(p.posX, p.posY - p.posZ);
      p.sprite.setDepth(Math.round(p.posY) + 1);
      p.shadow.setPosition(p.posX, p.posY);
      p.shadow.setDepth(Math.round(p.posY) - 1);

      if (p.rotateSpeed) {
        p.sprite.rotation += p.rotateSpeed * dt;
      }

      const targets = p.owner === 'player' ? enemies : [player];
      let shouldRemove = p.ttlMs <= 0;

      for (const target of targets) {
        if (!target.alive || p.hitIds.has(target.id)) continue;

        if (Math.abs(p.posY - target.posY) > p.yTolerance) continue;
        if (Math.abs(p.posX - target.posX) > p.width / 2 + target.bodyWidth / 2) continue;

        const targetZMin = target.posZ;
        const targetZMax = target.posZ + target.bodyHeight;
        if (p.zMax < targetZMin || p.zMin > targetZMax) continue;

        // Impact!
        if (p.explodeOnHit) {
          this.triggerExplosion(p, targets);
          shouldRemove = true;
          break;
        }

        p.hitIds.add(target.id);
        const res = target.applyDamage({
          damage: p.damage,
          knockbackX: p.knockbackX,
          launchZ: p.launchZ,
          hitstunMs: p.hitstunMs,
          hitstopMs: p.hitstopMs,
          isSkill: p.owner === 'player',
          attackerX: p.posX - Math.sign(p.vx) * 20,
        });

        if (res.dealt > 0) {
          this.spawnHitEffects(
            target.posX,
            target.posY - target.posZ - target.bodyHeight * 0.5,
            res.dealt,
            p.owner === 'player' ? '#38bdf8' : '#f87171',
            res.brokeArmor,
          );
          if (p.owner === 'player') {
            this.callbacks.onPlayerHitEnemy(target, res.dealt, true, res.brokeArmor);
          } else {
            this.scene.cameras.main.shake(SCREEN_SHAKE_DURATION, SCREEN_SHAKE_INTENSITY);
            this.callbacks.onEnemyHitPlayer(res.dealt);
          }
        }

        if (!p.pierce) {
          shouldRemove = true;
          break;
        }
      }

      if (shouldRemove) {
        p.sprite.destroy();
        p.shadow.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private triggerExplosion(p: Projectile3D, targets: Actor25D[]): void {
    const exp = p.explodeOnHit!;
    const ring = this.scene.add
      .circle(p.posX, p.posY - p.posZ, 18, exp.color, 0.55)
      .setStrokeStyle(4, 0xffffff, 0.9)
      .setDepth(Math.round(p.posY) + 5);

    this.scene.tweens.add({
      targets: ring,
      scale: exp.radiusX / 18,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });

    this.scene.cameras.main.shake(SCREEN_SHAKE_DURATION, SCREEN_SHAKE_INTENSITY);

    for (const target of targets) {
      if (!target.alive) continue;
      if (Math.abs(p.posY - target.posY) > exp.yTolerance) continue;
      if (Math.abs(p.posX - target.posX) > exp.radiusX + target.bodyWidth / 2) continue;

      const res = target.applyDamage({
        damage: p.damage,
        knockbackX: p.knockbackX,
        launchZ: p.launchZ,
        hitstunMs: p.hitstunMs,
        hitstopMs: p.hitstopMs,
        isSkill: true,
        attackerX: p.posX,
      });

      if (res.dealt > 0) {
        this.spawnHitEffects(
          target.posX,
          target.posY - target.posZ - target.bodyHeight * 0.5,
          res.dealt,
          '#22d3ee',
          res.brokeArmor,
        );
        if (p.owner === 'player') {
          this.callbacks.onPlayerHitEnemy(target, res.dealt, true, res.brokeArmor);
        }
      }
    }
  }

  private flashHitboxVisual(box: Hitbox3D): void {
    const height = Math.max(24, box.zMax - box.zMin);
    const screenY = box.y - (box.zMin + box.zMax) / 2;
    const rect = this.scene.add
      .rectangle(box.x, screenY, box.width, height, box.color ?? 0x38bdf8, 0.24)
      .setStrokeStyle(2, box.color ?? 0x7dd3fc, 0.8)
      .setDepth(Math.round(box.y) + 4);

    this.scene.tweens.add({
      targets: rect,
      alpha: 0,
      duration: 120,
      onComplete: () => rect.destroy(),
    });
  }

  spawnHitEffects(x: number, y: number, damage: number, color: string, brokeArmor = false): void {
    // Floating manga damage text
    const dmgText = this.scene.add
      .text(x + (Math.random() - 0.5) * 20, y - 10, `${damage}`, {
        fontFamily: 'Impact, Noto Sans TC, sans-serif',
        fontSize: damage >= 120 ? '30px' : '22px',
        fontStyle: 'bold',
        color,
        stroke: '#090d16',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(9000);

    this.scene.tweens.add({
      targets: dmgText,
      y: y - 58,
      alpha: 0,
      scale: 1.25,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => dmgText.destroy(),
    });

    if (brokeArmor) {
      const breakTxt = this.scene.add
        .text(x, y - 48, '霸體破除！', {
          fontFamily: 'Noto Sans TC, sans-serif',
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#fbbf24',
          stroke: '#7c2d12',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(9001);

      this.scene.tweens.add({
        targets: breakTxt,
        y: y - 96,
        alpha: 0,
        duration: 750,
        ease: 'Cubic.easeOut',
        onComplete: () => breakTxt.destroy(),
      });
    }

    // Impact sparks
    for (let i = 0; i < 4; i++) {
      const spark = this.scene.add
        .image(x, y, ASSET_KEYS.SPARK)
        .setScale(0.7 + Math.random() * 0.5)
        .setDepth(8999);
      const angle = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * 34;
      this.scene.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.1,
        duration: 190,
        onComplete: () => spark.destroy(),
      });
    }
  }

  clearAll(): void {
    for (const p of this.projectiles) {
      p.sprite.destroy();
      p.shadow.destroy();
    }
    this.projectiles = [];
  }
}
