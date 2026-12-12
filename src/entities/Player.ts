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
  chakra = 50;
  maxChakra = PLAYER_MAX_CHAKRA;

  action: PlayerAction = 'IDLE';
  private actionTimerMs = 0;
  private comboStep = 0;
  private comboResetTimerMs = 0;
  private attackBuffered = false;
  private airSlamPendingImpact = false;

  cooldowns: Record<SkillConfig['id'], number> = {
    skill1: 0,
    skill2: 0,
    skill3: 0,
    ultimate: 0,
  };

  private dashHitIds = new Set<number>();
  private dashSpeedX = 0;

  private readonly hitboxSystem: HitboxSystem;

  constructor(scene: Phaser.Scene, x: number, y: number, hitboxSystem: HitboxSystem) {
    super(
      scene,
      x,
      y,
      {
        idle: ASSET_KEYS.PLAYER_IDLE,
        run: ASSET_KEYS.PLAYER_RUN,
        attack: ASSET_KEYS.PLAYER_ATTACK,
        jump: ASSET_KEYS.PLAYER_JUMP,
      },
      {
        label: '疾風忍者',
        maxHp: PLAYER_MAX_HP,
        displayHeight: 150,
        defaultFacing: 1, // player_* sprites face RIGHT by default
        bodyWidth: 64,
        bodyHeight: 145,
        showOverheadHp: false,
        labelColor: '#7dd3fc',
        shadowScale: 1.0,
      },
    );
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
      this.setPose(this.isAirborne ? 'jump' : 'idle');
      return;
    }

    if (this.actionTimerMs > 0) {
      this.actionTimerMs -= deltaMs;

      if (this.action === 'SKILL_1') {
        this.setPose('attack');
        this.vx = this.dashSpeedX;
        this.vy = 0;
        this.spawnAfterimage(0x38bdf8);
        this.hitboxSystem.resolveHitbox(
          this,
          enemies,
          {
            x: this.posX + this.facing * 42,
            y: this.posY,
            zMin: 0,
            zMax: 140,
            width: 96,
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

    if (this.airSlamPendingImpact && !this.isAirborne) {
      this.airSlamPendingImpact = false;
      this.triggerAirSlamShockwave(enemies);
      return;
    }

    // Free movement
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
      this.setPose(this.isAirborne ? 'jump' : 'run');
    } else {
      this.vx = 0;
      this.vy = 0;
      this.action = 'IDLE';
      this.setPose(this.isAirborne ? 'jump' : 'idle');
    }
  }

  requestJump(): void {
    if (!this.alive || this.hitstunMs > 0 || this.isAirborne) return;
    if (this.action === 'SKILL_1' || this.action === 'ULTIMATE') return;

    this.vz = JUMP_VELOCITY_Z;
    this.posZ = 2;
    this.action = 'IDLE';
    this.actionTimerMs = 0;
    this.setPose('jump');
  }

  requestAttack(enemies: Actor25D[]): void {
    if (!this.alive || this.hitstunMs > 0) return;

    if (this.isAirborne && this.action !== 'AIR_SLAM') {
      this.performAirSlam(enemies);
      return;
    }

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
    this.setPose('attack');

    if (this.comboStep === 1) {
      this.action = 'ATTACK_1';
      this.actionTimerMs = 200;
      this.spawnSlashArc('blue', 1.0, -10);
      this.hitboxSystem.resolveHitbox(
        this,
        enemies,
        {
          x: this.posX + this.facing * 68,
          y: this.posY,
          zMin: 0,
          zMax: 140,
          width: 96,
        },
        {
          damage: 58,
          knockbackX: HITSTUN_KNOCKBACK_X,
          hitstunMs: 320,
          hitstopMs: HITSTOP_NORMAL_MS,
        },
        true,
      );
    } else if (this.comboStep === 2) {
      this.action = 'ATTACK_2';
      this.actionTimerMs = 220;
      this.spawnSlashArc('blue', 1.15, 16);
      this.hitboxSystem.resolveHitbox(
        this,
        enemies,
        {
          x: this.posX + this.facing * 74,
          y: this.posY,
          zMin: 0,
          zMax: 150,
          width: 108,
        },
        {
          damage: 72,
          knockbackX: HITSTUN_KNOCKBACK_X,
          hitstunMs: 350,
          hitstopMs: HITSTOP_NORMAL_MS,
        },
        true,
      );
    } else {
      this.action = 'ATTACK_3';
      this.actionTimerMs = 300;
      this.vx = this.facing * 115;
      this.spawnSlashArc('gold', 1.4, -6);
      this.hitboxSystem.resolveHitbox(
        this,
        enemies,
        {
          x: this.posX + this.facing * 84,
          y: this.posY,
          zMin: 0,
          zMax: 160,
          width: 124,
        },
        {
          damage: 105,
          knockbackX: 28,
          launchZ: 310,
          hitstunMs: 440,
          hitstopMs: HITSTOP_NORMAL_MS + 15,
          critChance: 0.45,
        },
        true,
      );
    }
  }

  private performAirSlam(enemies: Actor25D[]): void {
    this.action = 'AIR_SLAM';
    this.setPose('attack');
    this.vz = -720;
    this.vx = this.facing * 120;
    this.airSlamPendingImpact = true;
    this.spawnSlashArc('blue', 1.25, 38);

    this.hitboxSystem.resolveHitbox(
      this,
      enemies,
      {
        x: this.posX + this.facing * 52,
        y: this.posY,
        zMin: Math.max(0, this.posZ - 40),
        zMax: this.posZ + 120,
        width: 110,
      },
      {
        damage: 88,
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
    this.actionTimerMs = 150;
    this.setPose('attack');

    // Ground shockwave ring
    const ring = this.scene.add
      .ellipse(this.posX + this.facing * 24, this.posY, 40, 14, 0x38bdf8, 0.45)
      .setStrokeStyle(3, 0xe0f2fe, 0.95)
      .setDepth(Math.round(this.posY) + 2);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 4.2,
      scaleY: 3.2,
      alpha: 0,
      duration: 240,
      onComplete: () => ring.destroy(),
    });

    this.hitboxSystem.resolveHitbox(
      this,
      enemies,
      {
        x: this.posX + this.facing * 35,
        y: this.posY,
        zMin: 0,
        zMax: 110,
        width: 165,
        yTolerance: 44,
      },
      {
        damage: 110,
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
   * Skill 1: 瞬身雷光斬 — Dash 250px forward with glowing crescent blade arc & blue afterimages.
   */
  requestSkill1(): boolean {
    if (!this.canUseSkill('skill1')) return false;
    const cfg = SKILLS.skill1;
    this.chakra -= cfg.chakraCost;
    this.cooldowns.skill1 = cfg.cooldownMs;

    this.action = 'SKILL_1';
    this.setPose('attack');
    const dashDurationMs = 200;
    this.actionTimerMs = dashDurationMs;
    this.dashSpeedX = this.facing * (250 / (dashDurationMs / 1000));
    this.dashHitIds.clear();
    this.invincibleMs = Math.max(this.invincibleMs, 220);

    this.spawnSlashArc('blue', 1.65, 0);
    this.scene.time.delayedCall(90, () => {
      if (this.alive) this.spawnSlashArc('gold', 1.45, -8);
    });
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
    this.setPose('jump');

    if (!this.isAirborne) {
      this.vz = 340;
      this.posZ = 4;
    }

    this.spawnSlashArc('gold', 1.5, -55);
    this.showSkillCallout(cfg.name, '#fb923c');

    this.hitboxSystem.resolveHitbox(
      this,
      enemies,
      {
        x: this.posX + this.facing * 64,
        y: this.posY,
        zMin: 0,
        zMax: 185,
        width: 130,
        yTolerance: 40,
      },
      {
        damage: 150,
        knockbackX: 20,
        launchZ: LAUNCH_VELOCITY_Z,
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
   * Skill 3: 螺旋風壓彈 — Spinning blue-white Rasengan chakra energy sphere.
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
    this.setPose('attack');

    this.showSkillCallout(cfg.name, '#22d3ee');

    this.hitboxSystem.spawnProjectile({
      owner: 'player',
      textureKey: ASSET_KEYS.WIND_ORB,
      x: this.posX + this.facing * 64,
      y: this.posY,
      z: this.posZ + 68,
      vx: this.facing * 690,
      width: 68,
      yTolerance: DEPTH_HIT_TOLERANCE + 8,
      damage: 175,
      knockbackX: 55,
      launchZ: 220,
      hitstunMs: 460,
      hitstopMs: HITSTOP_SKILL_MS,
      ttlMs: 1400,
      rotateSpeed: 18,
      explodeOnHit: {
        radiusX: 125,
        yTolerance: 60,
        color: 0x38bdf8,
      },
    });
    return true;
  }

  /**
   * Ultimate: 靈脈奧義．千鳥雷鳴破 — Screen flash white + jagged lightning pillars
   * striking enemies & battlefield ahead with 150ms big hitstop!
   */
  requestUltimate(enemies: Actor25D[]): boolean {
    if (!this.canUseSkill('ultimate')) return false;
    const cfg = SKILLS.ultimate;
    this.chakra -= cfg.chakraCost;
    this.cooldowns.ultimate = cfg.cooldownMs;

    this.action = 'ULTIMATE';
    this.actionTimerMs = 720;
    this.vx = 0;
    this.vy = 0;
    this.invincibleMs = 1200;
    this.setPose('attack');

    // Dramatic screen white flash
    this.scene.cameras.main.flash(220, 224, 242, 254, true);
    this.showUltimateCutIn(cfg.name);

    // Strike active enemies first, plus sweeping lightning pillars ahead
    const targetPoints: Array<{ x: number; y: number }> = [];
    const aliveEnemies = enemies.filter((e) => e.alive);
    aliveEnemies.slice(0, 3).forEach((e) => targetPoints.push({ x: e.posX, y: e.posY }));

    const fallbackOffsets = [110, 210, 310, 410, 510];
    for (const offset of fallbackOffsets) {
      if (targetPoints.length >= 6) break;
      targetPoints.push({
        x: this.posX + this.facing * offset,
        y: this.posY + (targetPoints.length % 2 === 0 ? -18 : 18),
      });
    }

    targetPoints.forEach((pt, idx) => {
      this.scene.time.delayedCall(idx * 70, () => {
        if (!this.alive) return;

        // Jagged zigzag lightning pillar + ground flash
        this.spawnJaggedLightning(pt.x, pt.y);
        if (idx % 2 === 0) {
          this.scene.cameras.main.flash(90, 200, 235, 255, false);
        }

        this.hitboxSystem.resolveHitbox(
          this,
          enemies,
          {
            x: pt.x,
            y: pt.y,
            zMin: 0,
            zMax: 360,
            width: 130,
            yTolerance: 95,
          },
          {
            damage: 145,
            knockbackX: 35,
            launchZ: 340,
            hitstunMs: 650,
            hitstopMs: HITSTOP_ULTIMATE_MS,
            breaksSuperArmor: true,
            isSkill: true,
            isUltimate: true,
            critChance: 0.75,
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

  /**
   * Spawns a glowing crescent chakra blade slash arc in front of the player.
   */
  private spawnSlashArc(style: 'blue' | 'gold', scale: number, angleDeg: number): void {
    const key = style === 'gold' ? ASSET_KEYS.SLASH_GOLD : ASSET_KEYS.SLASH_BLUE;
    const slashX = this.posX + this.facing * 52;
    const slashY = this.posY - this.posZ - this.targetDisplayHeight * 0.52;

    const arc = this.scene.add
      .image(slashX, slashY, key)
      .setOrigin(0.35, 0.5)
      .setFlipX(this.facing === -1)
      .setAngle(this.facing === 1 ? angleDeg : -angleDeg)
      .setScale(scale * 0.72)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(Math.round(this.posY) + 8);

    this.scene.tweens.add({
      targets: arc,
      x: slashX + this.facing * 36,
      scaleX: scale * 1.18,
      scaleY: scale * 1.12,
      alpha: 0,
      duration: 185,
      ease: 'Cubic.easeOut',
      onComplete: () => arc.destroy(),
    });
  }

  /**
   * Draws a multi-layer jagged zigzag lightning pillar (千鳥雷鳴破).
   */
  private spawnJaggedLightning(x: number, groundY: number): void {
    const g = this.scene.add.graphics().setDepth(Math.round(groundY) + 12);
    g.setBlendMode(Phaser.BlendModes.ADD);

    const topY = groundY - 560;
    const segments = 12;
    const points: Array<{ x: number; y: number }> = [{ x: x + (Math.random() - 0.5) * 30, y: topY }];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const py = topY + (groundY - topY) * t;
      const px = x + (Math.random() - 0.5) * 52;
      points.push({ x: px, y: py });
    }
    points.push({ x, y: groundY });

    // Outer cyan glow pillar
    g.lineStyle(22, 0x0284c7, 0.45);
    g.strokePoints(points);
    // Mid electric blue bolt
    g.lineStyle(11, 0x38bdf8, 0.85);
    g.strokePoints(points);
    // Core blinding white bolt
    g.lineStyle(4.5, 0xffffff, 1);
    g.strokePoints(points);

    // Secondary crackling branch
    const branchStart = points[Math.floor(segments * 0.45)];
    g.lineStyle(4, 0x7dd3fc, 0.85);
    g.beginPath();
    g.moveTo(branchStart.x, branchStart.y);
    g.lineTo(branchStart.x + (Math.random() > 0.5 ? 48 : -48), branchStart.y + 65);
    g.lineTo(branchStart.x + (Math.random() > 0.5 ? 72 : -72), branchStart.y + 130);
    g.strokePath();

    // Ground impact burst ring
    const burst = this.scene.add
      .ellipse(x, groundY, 120, 36, 0x38bdf8, 0.65)
      .setStrokeStyle(3, 0xffffff, 0.95)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(Math.round(groundY) + 11);

    this.scene.tweens.add({
      targets: [g, burst],
      alpha: 0,
      duration: 320,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        g.destroy();
        burst.destroy();
      },
    });
  }

  private spawnAfterimage(tint: number): void {
    const ghost = this.scene.add
      .sprite(this.posX, this.posY - this.posZ, this.poses[this.currentPose])
      .setOrigin(0.5, 1)
      .setScale(this.sprite.scaleX, this.sprite.scaleY)
      .setFlipX(this.facing !== this.defaultFacing)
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
      .text(this.posX, this.posY - this.posZ - this.targetDisplayHeight - 36, text, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#090d16',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(9200);

    this.scene.tweens.add({
      targets: label,
      y: label.y - 36,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private showUltimateCutIn(title: string): void {
    const cam = this.scene.cameras.main;
    const banner = this.scene.add
      .rectangle(cam.width / 2, cam.height * 0.32, cam.width, 92, 0x090d16, 0.85)
      .setScrollFactor(0)
      .setDepth(9800);
    const borderTop = this.scene.add
      .rectangle(cam.width / 2, cam.height * 0.32 - 46, cam.width, 4, 0xfacc15, 1)
      .setScrollFactor(0)
      .setDepth(9801);
    const borderBot = this.scene.add
      .rectangle(cam.width / 2, cam.height * 0.32 + 46, cam.width, 4, 0x38bdf8, 1)
      .setScrollFactor(0)
      .setDepth(9801);

    const txt = this.scene.add
      .text(cam.width / 2, cam.height * 0.32, `⚡ ${title} ⚡`, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '38px',
        fontStyle: 'bold italic',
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
