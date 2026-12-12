import Phaser from 'phaser';
import {
  ASSET_KEYS,
  DEPTH_HIT_TOLERANCE,
  SCREEN_SHAKE_DURATION,
  SCREEN_SHAKE_INTENSITY,
} from '../config/constants';
import { Actor25D, DamagePayload } from '../entities/Actor25D';

export interface Hitbox3D {
  x: number;
  y: number;
  zMin: number;
  zMax: number;
  width: number;
  yTolerance?: number;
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

  resolveHitbox(
    attacker: Actor25D,
    targets: Actor25D[],
    box: Hitbox3D,
    payload: Omit<DamagePayload, 'attackerX'>,
    isPlayerAttack: boolean,
    alreadyHit?: Set<number>,
  ): number {
    const yTol = box.yTolerance ?? DEPTH_HIT_TOLERANCE;
    const halfW = box.width / 2;
    let hits = 0;

    for (const target of targets) {
      if (!target.alive) continue;
      if (alreadyHit && alreadyHit.has(target.id)) continue;

      if (Math.abs(box.y - target.posY) > yTol) continue;

      const targetHalfW = target.bodyWidth / 2;
      if (Math.abs(box.x - target.posX) > halfW + targetHalfW) continue;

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
        } else if (payload.isSkill || res.isCrit || (payload.launchZ && payload.launchZ > 0)) {
          this.scene.cameras.main.shake(SCREEN_SHAKE_DURATION, SCREEN_SHAKE_INTENSITY);
        }

        this.spawnHitEffects(
          target.posX,
          target.posY - target.posZ - target.targetDisplayHeight * 0.72,
          res.dealt,
          isPlayerAttack,
          res.isCrit,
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
      .setDepth(Math.round(config.y) + 2)
      .setFlipX(!!config.flipX);

    if (config.textureKey === ASSET_KEYS.WIND_ORB) {
      sprite.setBlendMode(Phaser.BlendModes.ADD);
    }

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
      zMin: config.zMin ?? Math.max(0, config.z - 35),
      zMax: config.zMax ?? config.z + 65,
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
      p.sprite.setDepth(Math.round(p.posY) + 2);
      p.shadow.setPosition(p.posX, p.posY);
      p.shadow.setDepth(Math.round(p.posY) - 1);

      if (p.rotateSpeed) {
        p.sprite.rotation += p.rotateSpeed * dt;
      }

      // Chakra spiral trail for Wind Orb
      if (p.sprite.texture.key === ASSET_KEYS.WIND_ORB && Math.random() < 0.55) {
        const trail = this.scene.add
          .circle(
            p.posX - Math.sign(p.vx) * 20,
            p.posY - p.posZ + (Math.random() - 0.5) * 24,
            8 + Math.random() * 6,
            0x38bdf8,
            0.55,
          )
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(Math.round(p.posY) + 1);
        this.scene.tweens.add({
          targets: trail,
          alpha: 0,
          scale: 0.2,
          duration: 180,
          onComplete: () => trail.destroy(),
        });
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
            target.posY - target.posZ - target.targetDisplayHeight * 0.72,
            res.dealt,
            p.owner === 'player',
            res.isCrit,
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
      .circle(p.posX, p.posY - p.posZ, 22, exp.color, 0.65)
      .setStrokeStyle(5, 0xffffff, 0.95)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(Math.round(p.posY) + 6);

    this.scene.tweens.add({
      targets: ring,
      scale: exp.radiusX / 22,
      alpha: 0,
      duration: 260,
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
        critChance: 0.48,
        attackerX: p.posX,
      });

      if (res.dealt > 0) {
        this.spawnHitEffects(
          target.posX,
          target.posY - target.posZ - target.targetDisplayHeight * 0.72,
          res.dealt,
          true,
          res.isCrit,
          res.brokeArmor,
        );
        if (p.owner === 'player') {
          this.callbacks.onPlayerHitEnemy(target, res.dealt, true, res.brokeArmor);
        }
      }
    }
  }

  /**
   * DNF-style dynamic floating damage numbers:
   * - Yellow bold stroked text for normal player hits
   * - Enlarged fiery red text + "CRITICAL!" badge for critical hits
   * - Bright red-pink for damage received by player
   */
  spawnHitEffects(
    x: number,
    y: number,
    damage: number,
    isPlayerAttack: boolean,
    isCrit = false,
    brokeArmor = false,
  ): void {
    const jitterX = (Math.random() - 0.5) * 28;
    const tx = x + jitterX;

    if (isPlayerAttack && isCrit) {
      const critBadge = this.scene.add
        .text(tx, y - 34, 'CRITICAL!', {
          fontFamily: 'Impact, Noto Sans TC, sans-serif',
          fontSize: '18px',
          fontStyle: 'bold italic',
          color: '#fef08a',
          stroke: '#991b1b',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(9002);

      this.scene.tweens.add({
        targets: critBadge,
        y: y - 92,
        alpha: 0,
        scale: 1.25,
        duration: 620,
        ease: 'Cubic.easeOut',
        onComplete: () => critBadge.destroy(),
      });
    }

    const dmgColor = !isPlayerAttack ? '#f87171' : isCrit ? '#ef4444' : '#fde047';
    const fontSize = isPlayerAttack && isCrit ? '40px' : '28px';

    const dmgText = this.scene.add
      .text(tx, y - 6, `${damage}`, {
        fontFamily: 'Impact, Noto Sans TC, sans-serif',
        fontSize,
        fontStyle: 'bold italic',
        color: dmgColor,
        stroke: '#090d16',
        strokeThickness: isCrit ? 7 : 5,
      })
      .setOrigin(0.5)
      .setScale(isCrit ? 1.55 : 1.2)
      .setDepth(9001);

    this.scene.tweens.add({
      targets: dmgText,
      y: y - (isCrit ? 74 : 56),
      scale: isCrit ? 1.05 : 0.95,
      alpha: 0,
      duration: isCrit ? 640 : 520,
      ease: 'Cubic.easeOut',
      onComplete: () => dmgText.destroy(),
    });

    if (brokeArmor) {
      const breakTxt = this.scene.add
        .text(x, y - 64, '💥 霸體破除！', {
          fontFamily: 'Noto Sans TC, sans-serif',
          fontSize: '22px',
          fontStyle: 'bold',
          color: '#facc15',
          stroke: '#7c2d12',
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setDepth(9003);

      this.scene.tweens.add({
        targets: breakTxt,
        y: y - 118,
        alpha: 0,
        duration: 780,
        ease: 'Cubic.easeOut',
        onComplete: () => breakTxt.destroy(),
      });
    }

    // Impact sparks burst
    const sparkCount = isCrit ? 8 : 5;
    for (let i = 0; i < sparkCount; i++) {
      const spark = this.scene.add
        .image(x, y + 18, ASSET_KEYS.SPARK)
        .setScale((isCrit ? 0.95 : 0.7) + Math.random() * 0.5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(8999);
      const angle = Math.random() * Math.PI * 2;
      const dist = (isCrit ? 40 : 26) + Math.random() * 44;
      this.scene.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * dist,
        y: y + 18 + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.1,
        duration: 210,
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
