import Phaser from 'phaser';
import {
  ASSET_KEYS,
  CHAKRA_GAIN_PER_HIT,
  DEPTH_HIT_TOLERANCE,
  HITSTOP_NORMAL_MS,
  HITSTOP_SKILL_MS,
  HITSTOP_ULTIMATE_MS,
  HITSTUN_KNOCKBACK_X,
  JUMP_VELOCITY_Z,
  LAUNCH_VELOCITY_Z,
  PLAYER_MAX_CHAKRA,
  PLAYER_MAX_HP,
  PLAYER_SPEED_X,
  PLAYER_SPEED_Y,
  SKILLS,
  SkillConfig,
} from '../config/constants';
import { Actor25D } from './Actor25D';
import { HitboxSystem } from '../combat/HitboxSystem';

export type PlayerAction =
  | 'IDLE'
  | 'MOVE'
  | 'ATTACK_1'
  | 'ATTACK_2'
  | 'ATTACK_3'
  | 'AIR_SLAM'
  | 'SKILL_1'
  | 'SKILL_2'
  | 'SKILL_3'
  | 'ULTIMATE';

export class Player extends Actor25D {
  chakra = 50; // Start with 50 chakra so player can test skills immediately
  maxChakra = PLAYER_MAX_CHAKRA;

  action: PlayerAction = 'IDLE';
  private actionTimerMs = 0;
  private comboStep = 0;
  private comboResetTimerMs = 0;
  private attackBuffered = false;
  private airSlamPendingImpact = false;

  // Skill cooldown remaining (ms)
  cooldowns: Record<SkillConfig['id'], number> = {
    skill1: 0,
    skill2: 0,
    skill3: 0,
    ultimate: 0,
  };

  // Dash tracking for Skill 1
  private dashHitIds = new Set<number>();
  private dashSpeedX = 0;

  private readonly hitboxSystem: HitboxSystem;

  constructor(scene: Phaser.Scene, x: number, y: number, hitboxSystem: HitboxSystem) {
    super(scene, x, y, ASSET_KEYS.PLAYER_SHEET, {
      label: '疾風忍者',
      maxHp: PLAYER_MAX_HP,
      bodyWidth: 54,
      bodyHeight: 92,
      showOverheadHp: false,
      labelColor: '#7dd3fc',
    });
    this.hitboxSystem = hitboxSystem;
  }

  addChakra(amount: number): void {
    this.chakra = Phaser.Math.Clamp(this.chakra + amount, 0, this.maxChakra);
  }

  canUseSkill(id: SkillConfig['id']): boolean {
    const cfg = SKILLS[id];
    return this.alive && this.cooldowns[id] <= 0 && this.chakra >= cfg.chakraCost && this.hitstunMs <= 0;
  }

  updatePlayer(deltaMs: number, moveX: number, moveY: number, enemies: Actor25D[]): void {
    // Always tick skill cooldowns even during hitstop
    (Object.keys(this.cooldowns) as SkillConfig['id'][]).forEach((key) => {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - deltaMs);
      }
    });

    const stepped = this.updatePhysics(deltaMs);
    if (!stepped || !this.alive) return;

    if (this.comboResetTimerMs > 0) {
      this.comboResetTimerMs -= deltaMs;
      if (this.comboResetTimerMs <= 0) {
        this.comboStep = 0;
      }
    }

    if (this.hitstunMs > 0) {
      this.action = 'IDLE';
      this.actionTimerMs = 0;
      this.attackBuffered = false;
      return;
    }

    // Active skill / attack timers
    if (this.actionTimerMs > 0) {
      this.actionTimerMs -= deltaMs;

      if (this.action === 'SKILL_1') {
        // Dash forward and slice through enemies
        this.vx = this.dashSpeedX;
        this.vy = 0;
        this.spawnAfterimage(0x38bdf8);
        this.hitboxSystem.resolveHitbox(
          this,
          enemies,
          {
            x: this.posX + this.facing * 36,
            y: this.posY,
            zMin: 0,
            zMax: 110,
            width: 82,
            color: 0x38bdf8,
          },
          {
            damage: 135,
            knockbackX: 24,
            hitstunMs: 420,
            hitstopMs: HITSTOP_SKILL_MS,
            isSkill: true,
          },
          true,
          this.dashHitIds,
        );
      }

      if (this.actionTimerMs <= 0) {
        this.vx = 0;
        this.vy = 0;
        if (this.attackBuffered && (this.action === 'ATTACK_1' || this.action === 'ATTACK_2')) {
          this.attackBuffered = false;
          this.performNormalAttack(enemies);
          return;
        }
        this.action = 'IDLE';
      }
      return;
    }

    // Air slam landing impact check
    if (this.airSlamPendingImpact && !this.isAirborne) {
      this.airSlamPendingImpact = false;
      this.triggerAirSlamShockwave(enemies);
      return;
    }

    // Free movement (ground or air control)
    const mag = Math.hypot(moveX, moveY);
    if (mag > 0.08) {
      const nx = moveX / Math.max(1, mag);
      const ny = moveY / Math.max(1, mag);
      this.vx = nx * PLAYER_SPEED_X;
      this.vy = ny * PLAYER_SPEED_Y;
      if (Math.abs(nx) > 0.1) {
        this.facing = nx >= 0 ? 1 : -1;
      }
      this.action = 'MOVE';
    } else {
      this.vx = 0;
      this.vy = 0;
      this.action = 'IDLE';
    }
  }

  requestJump(): void {
    if (!this.alive || this.hitstunMs > 0 || this.isAirborne) return;
    if (this.action === 'SKILL_1' || this.action === 'ULTIMATE') return;

    this.vz = JUMP_VELOCITY_Z;
    this.posZ = 2;
    this.action = 'IDLE';
    this.actionTimerMs = 0;
  }

  requestAttack(enemies: Actor25D[]): void {
    if (!this.alive || this.hitstunMs > 0) return;

    // Midair -> Air Slam (空中下劈)
    if (this.isAirborne && this.action !== 'AIR_SLAM') {
      this.performAirSlam(enemies);
      return;
    }

    // Buffer next combo step if currently swinging
    if (this.action === 'ATTACK_1' || this.action === 'ATTACK_2') {
      this.attackBuffered = true;
      return;
    }

    if (this.actionTimerMs > 0) return;

    this.performNormalAttack(enemies);
  }

  private performNormalAttack(enemies: Actor25D[]): void {
    this.comboStep = (this.comboStep % 3) + 1;
    this.comboResetTimerMs = 680;
    this.vx = this.facing * 55;
    this.vy = 0;

    if (this.comboStep === 1) {
      this.action = 'ATTACK_1';
      this.actionTimerMs = 200;
      this.hitboxSystem.resolveHitbox(
        this,
        enemies,
        {
          x: this.posX + this.facing * 58,
          y: this.posY,
          zMin: 0,
          zMax: 110,
          width: 82,
          color: 0xe2e8f0,
        },
        {
          damage: 55,
          knockbackX: HITSTUN_KNOCKBACK_X,
          hitstunMs: 320,
          hitstopMs: HITSTOP_NORMAL_MS,
        },
        true,
      );
    } else if (this.comboStep === 2) {
      this.action = 'ATTACK_2';
      this.actionTimerMs = 220;
      this.hitboxSystem.resolveHitbox(
        this,
        enemies,
        {
          x: this.posX + this.facing * 64,
          y: this.posY,
          zMin: 0,
          zMax: 120,
          width: 92,
          color: 0xbae6fd,
        },
        {
          damage: 68,
          knockbackX: HITSTUN_KNOCKBACK_X,
          hitstunMs: 350,
          hitstopMs: HITSTOP_NORMAL_MS,
        },
        true,
      );
    } else {
      // 3rd hit: finisher with slight knockup
      this.action = 'ATTACK_3';
      this.actionTimerMs = 300;
      this.vx = this.facing * 110;
      this.hitboxSystem.resolveHitbox(
        this,
        enemies,
        {
          x: this.posX + this.facing * 72,
          y: this.posY,
          zMin: 0,
          zMax: 130,
          width: 108,
          color: 0xfbbf24,
        },
        {
          damage: 95,
          knockbackX: 28,
          launchZ: 310,
          hitstunMs: 440,
          hitstopMs: HITSTOP_NORMAL_MS + 15,
        },
        true,
      );
    }
  }

  private performAirSlam(enemies: Actor25D[]): void {
    this.action = 'AIR_SLAM';
    this.vz = -720;
    this.vx = this.facing * 120;
    this.airSlamPendingImpact = true;

    // Immediate midair slash hitbox
    this.hitboxSystem.resolveHitbox(
      this,
      enemies,
      {
        x: this.posX + this.facing * 45,
        y: this.posY,
        zMin: Math.max(0, this.posZ - 40),
        zMax: this.posZ + 90,
        width: 96,
        color: 0x38bdf8,
      },
      {
        damage: 85,
        knockbackX: 20,
        hitstunMs: 360,
        hitstopMs: HITSTOP_NORMAL_MS,
      },
      true,
    );
  }

  private triggerAirSlamShockwave(enemies: Actor25D[]): void {
    this.action = 'IDLE';
    this.vx = 0;
    this.actionTimerMs = 140;
    this.hitboxSystem.resolveHitbox(
      this,
      enemies,
      {
        x: this.posX + this.facing * 35,
        y: this.posY,
        zMin: 0,
        zMax: 90,
        width: 150,
        yTolerance: 42,
        color: 0x38bdf8,
      },
      {
        damage: 105,
        knockbackX: 25,
        launchZ: 240,
        hitstunMs: 420,
        hitstopMs: HITSTOP_SKILL_MS,
        isSkill: true,
      },
      true,
    );
  }

  /**
   * Skill 1: 瞬身雷光斬 — Dash 250px forward, hitting enemies along the path.
   */
  requestSkill1(): boolean {
    if (!this.canUseSkill('skill1')) return false;
    const cfg = SKILLS.skill1;
    this.chakra -= cfg.chakraCost;
    this.cooldowns.skill1 = cfg.cooldownMs;

    this.action = 'SKILL_1';
    const dashDurationMs = 200; // 250px / 0.2s = 1250 px/s
    this.actionTimerMs = dashDurationMs;
    this.dashSpeedX = this.facing * (250 / (dashDurationMs / 1000));
    this.dashHitIds.clear();
    this.invincibleMs = Math.max(this.invincibleMs, 220);

    this.showSkillCallout(cfg.name, '#38bdf8');
    return true;
  }

  /**
   * Skill 2: 昇龍裂空腳 — Upward kick launching enemies to z = 220 and breaking Super Armor.
   */
  requestSkill2(enemies: Actor25D[]): boolean {
    if (!this.canUseSkill('skill2')) return false;
    const cfg = SKILLS.skill2;
    this.chakra -= cfg.chakraCost;
    this.cooldowns.skill2 = cfg.cooldownMs;

    this.action = 'SKILL_2';
    this.actionTimerMs = 300;
    this.vx = this.facing * 60;
    this.vy = 0;
    // Small rising hop for anime style
    if (!this.isAirborne) {
      this.vz = 320;
      this.posZ = 4;
    }

    this.showSkillCallout(cfg.name, '#fb923c');

    this.hitboxSystem.resolveHitbox(
      this,
      enemies,
      {
        x: this.posX + this.facing * 56,
        y: this.posY,
        zMin: 0,
        zMax: 160,
        width: 118,
        yTolerance: 36,
        color: 0xf97316,
      },
      {
        damage: 145,
        knockbackX: 20,
        launchZ: LAUNCH_VELOCITY_Z, // Reaches z = 220!
        hitstunMs: 550,
        hitstopMs: HITSTOP_SKILL_MS,
        breaksSuperArmor: true,
        isSkill: true,
      },
      true,
    );
    return true;
  }

  /**
   * Skill 3: 螺旋風壓彈 — High-speed chakra wind sphere with AoE explosion knockback.
   */
  requestSkill3(): boolean {
    if (!this.canUseSkill('skill3')) return false;
    const cfg = SKILLS.skill3;
    this.chakra -= cfg.chakraCost;
    this.cooldowns.skill3 = cfg.cooldownMs;

    this.action = 'SKILL_3';
    this.actionTimerMs = 260;
    this.vx = 0;
    this.vy = 0;

    this.showSkillCallout(cfg.name, '#22d3ee');

    this.hitboxSystem.spawnProjectile({
      owner: 'player',
      textureKey: ASSET_KEYS.WIND_ORB,
      x: this.posX + this.facing * 54,
      y: this.posY,
      z: this.posZ + 44,
      vx: this.facing * 680,
      width: 56,
      yTolerance: DEPTH_HIT_TOLERANCE + 8,
      damage: 165,
      knockbackX: 55,
      launchZ: 220,
      hitstunMs: 460,
      hitstopMs: HITSTOP_SKILL_MS,
      ttlMs: 1400,
      rotateSpeed: 12,
      explodeOnHit: {
        radiusX: 115,
        yTolerance: 56,
        color: 0x22d3ee,
      },
    });
    return true;
  }

  /**
   * Ultimate: 靈脈奧義．千鳥雷鳴破 — Costs 100 Chakra, brief invincibility,
   * massive lightning array ahead with 150ms big hitstop and screen shake.
   */
  requestUltimate(enemies: Actor25D[]): boolean {
    if (!this.canUseSkill('ultimate')) return false;
    const cfg = SKILLS.ultimate;
    this.chakra -= cfg.chakraCost;
    this.cooldowns.ultimate = cfg.cooldownMs;

    this.action = 'ULTIMATE';
    this.actionTimerMs = 680;
    this.vx = 0;
    this.vy = 0;
    this.invincibleMs = 1150;

    this.showUltimateCutIn(cfg.name);

    // Spawn 5 lightning pillars across the battlefield ahead
    const pillarOffsets = [90, 180, 270, 360, 450];
    pillarOffsets.forEach((offset, idx) => {
      const bx = this.posX + this.facing * offset;
      const by = this.posY + (idx % 2 === 0 ? -25 : 25);

      this.scene.time.delayedCall(idx * 75, () => {
        if (!this.alive) return;
        const bolt = this.scene.add
          .image(bx, by, ASSET_KEYS.LIGHTNING_BOLT)
          .setOrigin(0.5, 1)
          .setDepth(Math.round(by) + 10);

        this.scene.tweens.add({
          targets: bolt,
          alpha: 0,
          scaleX: 1.5,
          duration: 320,
          onComplete: () => bolt.destroy(),
        });

        this.hitboxSystem.resolveHitbox(
          this,
          enemies,
          {
            x: bx,
            y: this.posY,
            zMin: 0,
            zMax: 340,
            width: 115,
            yTolerance: 95,
            color: 0xfacc15,
          },
          {
            damage: 140,
            knockbackX: 35,
            launchZ: 340,
            hitstunMs: 650,
            hitstopMs: HITSTOP_ULTIMATE_MS,
            breaksSuperArmor: true,
            isSkill: true,
            isUltimate: true,
          },
          true,
        );
      });
    });

    return true;
  }

  onHitEnemyReward(isSkill: boolean): void {
    if (!isSkill) {
      this.addChakra(CHAKRA_GAIN_PER_HIT);
    }
  }

  private spawnAfterimage(tint: number): void {
    const ghost = this.scene.add
      .sprite(this.posX, this.posY - this.posZ, ASSET_KEYS.PLAYER_SHEET)
      .setOrigin(0.5, 1)
      .setFlipX(this.facing === -1)
      .setTintFill(tint)
      .setAlpha(0.45)
      .setDepth(Math.round(this.posY) - 2);

    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 180,
      onComplete: () => ghost.destroy(),
    });
  }

  private showSkillCallout(text: string, color: string): void {
    const label = this.scene.add
      .text(this.posX, this.posY - this.posZ - 118, text, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(9200);

    this.scene.tweens.add({
      targets: label,
      y: label.y - 34,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private showUltimateCutIn(title: string): void {
    const cam = this.scene.cameras.main;
    const banner = this.scene.add
      .rectangle(cam.width / 2, cam.height * 0.32, cam.width, 86, 0x090d16, 0.82)
      .setScrollFactor(0)
      .setDepth(9800);
    const borderTop = this.scene.add
      .rectangle(cam.width / 2, cam.height * 0.32 - 43, cam.width, 4, 0xfacc15, 1)
      .setScrollFactor(0)
      .setDepth(9801);
    const borderBot = this.scene.add
      .rectangle(cam.width / 2, cam.height * 0.32 + 43, cam.width, 4, 0x38bdf8, 1)
      .setScrollFactor(0)
      .setDepth(9801);

    const txt = this.scene.add
      .text(cam.width / 2, cam.height * 0.32, `⚡ ${title} ⚡`, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#1d4ed8',
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9802);

    this.scene.tweens.add({
      targets: [banner, borderTop, borderBot, txt],
      alpha: 0,
      delay: 480,
      duration: 280,
      onComplete: () => {
        banner.destroy();
        borderTop.destroy();
        borderBot.destroy();
        txt.destroy();
      },
    });
  }
}
