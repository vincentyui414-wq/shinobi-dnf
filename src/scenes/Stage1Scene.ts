import Phaser from 'phaser';
import {
  ASSET_KEYS,
  GAME_HEIGHT,
  GAME_WIDTH,
  STAGE_1_WAVES,
  WORLD_WIDTH,
} from '../config/constants';
import { HitboxSystem } from '../combat/HitboxSystem';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';
import { TouchControls } from '../ui/TouchControls';
import { GameHUD } from '../ui/GameHUD';

export class Stage1Scene extends Phaser.Scene {
  private bgFar!: Phaser.GameObjects.TileSprite;
  private bgMid!: Phaser.GameObjects.TileSprite;
  private bgGround!: Phaser.GameObjects.TileSprite;

  private hitboxSystem!: HitboxSystem;
  private player!: Player;
  private enemies: Enemy[] = [];
  private activeBoss?: Enemy;

  private touchControls!: TouchControls;
  private hud!: GameHUD;

  // Wave & Camera Room-Lock progression
  private currentWaveIndex = -1;
  private waveCleared = true;
  private arenaMinX = 40;
  private arenaMaxX = WORLD_WIDTH - 40;
  private gameEnded = false;

  // Desktop keyboard fallback controls
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    j: Phaser.Input.Keyboard.Key;
    k: Phaser.Input.Keyboard.Key;
    u: Phaser.Input.Keyboard.Key;
    i: Phaser.Input.Keyboard.Key;
    o: Phaser.Input.Keyboard.Key;
    p: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super({ key: 'Stage1Scene' });
  }

  create(): void {
    this.currentWaveIndex = -1;
    this.waveCleared = true;
    this.enemies = [];
    this.activeBoss = undefined;
    this.gameEnded = false;
    this.arenaMinX = 40;
    this.arenaMaxX = WORLD_WIDTH - 40;

    // 1. Parallax Background Layers (reserved PRD keys)
    this.bgFar = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, ASSET_KEYS.BG_FOREST_FAR)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-300);

    this.bgMid = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, ASSET_KEYS.BG_FOREST_MID)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-200);

    this.bgGround = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, ASSET_KEYS.BG_FOREST_GROUND)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-100);

    // 2. Camera bounds
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);

    // 3. Combat & Hitbox System
    this.hitboxSystem = new HitboxSystem(this, {
      onPlayerHitEnemy: (_enemy, _dealt, isSkill) => {
        this.player.onHitEnemyReward(isSkill);
        this.hud.registerHit();
      },
      onEnemyHitPlayer: () => {
        if (!this.player.alive && !this.gameEnded) {
          this.showEndOverlay(false);
        }
      },
    });

    // 4. Spawn Player
    this.player = new Player(this, 220, 550, this.hitboxSystem);
    this.player.setArenaBounds(this.arenaMinX, this.arenaMaxX);

    // 5. HUD & Multi-Touch Controls
    this.hud = new GameHUD(this);
    this.touchControls = new TouchControls(this, {
      onAttack: () => this.player.requestAttack(this.enemies),
      onJump: () => this.player.requestJump(),
      onSkill1: () => this.player.requestSkill1(),
      onSkill2: () => this.player.requestSkill2(this.enemies),
      onSkill3: () => this.player.requestSkill3(),
      onUltimate: () => this.player.requestUltimate(this.enemies),
    });

    // 6. Keyboard controls for convenient desktop testing
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.keys = {
        w: this.input.keyboard.addKey('W'),
        a: this.input.keyboard.addKey('A'),
        s: this.input.keyboard.addKey('S'),
        d: this.input.keyboard.addKey('D'),
        j: this.input.keyboard.addKey('J'),
        k: this.input.keyboard.addKey('K'),
        u: this.input.keyboard.addKey('U'),
        i: this.input.keyboard.addKey('I'),
        o: this.input.keyboard.addKey('O'),
        p: this.input.keyboard.addKey('P'),
        space: this.input.keyboard.addKey('SPACE'),
      };
    }

    // Trigger Wave 1 immediately so action starts right away
    this.startNextWave();
  }

  update(_time: number, delta: number): void {
    // Clamp delta to avoid huge physics jumps after tab switches
    const dtMs = Math.min(delta, 50);

    if (this.gameEnded) return;

    // Gather movement input (Touch Virtual Joystick + Keyboard fallback)
    let moveX = this.touchControls.dirX;
    let moveY = this.touchControls.dirY;

    if (this.keys && this.cursors) {
      if (this.keys.a.isDown || this.cursors.left.isDown) moveX -= 1;
      if (this.keys.d.isDown || this.cursors.right.isDown) moveX += 1;
      if (this.keys.w.isDown || this.cursors.up.isDown) moveY -= 1;
      if (this.keys.s.isDown || this.cursors.down.isDown) moveY += 1;

      if (Phaser.Input.Keyboard.JustDown(this.keys.j)) this.player.requestAttack(this.enemies);
      if (Phaser.Input.Keyboard.JustDown(this.keys.k) || Phaser.Input.Keyboard.JustDown(this.keys.space)) {
        this.player.requestJump();
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.u)) this.player.requestSkill1();
      if (Phaser.Input.Keyboard.JustDown(this.keys.i)) this.player.requestSkill2(this.enemies);
      if (Phaser.Input.Keyboard.JustDown(this.keys.o)) this.player.requestSkill3();
      if (Phaser.Input.Keyboard.JustDown(this.keys.p)) this.player.requestUltimate(this.enemies);
    }

    // Update Player
    this.player.updatePlayer(dtMs, moveX, moveY, this.enemies);

    // Update Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      e.updateAI(dtMs, this.player);
    }

    // Update Projectiles
    this.hitboxSystem.updateProjectiles(dtMs, this.player, this.enemies);

    // Wave Progression & Camera Room-Lock
    this.updateWaveProgression();
    this.updateCameraAndParallax();

    // Update UI
    this.touchControls.updateFromPlayer(this.player);
    this.hud.update(dtMs, this.player, this.activeBoss);
  }

  private updateWaveProgression(): void {
    if (!this.waveCleared && this.enemies.length === 0) {
      this.waveCleared = true;

      if (this.currentWaveIndex >= STAGE_1_WAVES.length - 1) {
        // Boss defeated — Stage 1 Complete!
        this.showEndOverlay(true);
        return;
      }

      // Unlock camera to advance right & show "GO ➔"
      const nextWave = STAGE_1_WAVES[this.currentWaveIndex + 1];
      this.arenaMaxX = nextWave.lockMaxX - 40;
      this.player.setArenaBounds(this.arenaMinX, this.arenaMaxX);
      this.hud.setGoArrowVisible(true);
      this.hud.setWaveTitle('波次清除！向右前進 ➔');
    }

    // Check if player walked into the next wave's trigger X
    if (this.waveCleared && this.currentWaveIndex < STAGE_1_WAVES.length - 1) {
      const nextWave = STAGE_1_WAVES[this.currentWaveIndex + 1];
      if (this.player.posX >= nextWave.triggerX) {
        this.startNextWave();
      }
    }
  }

  private startNextWave(): void {
    this.currentWaveIndex++;
    const wave = STAGE_1_WAVES[this.currentWaveIndex];
    this.waveCleared = false;
    this.hud.setGoArrowVisible(false);
    this.hud.setWaveTitle(wave.title);

    // Lock room arena bounds
    this.arenaMinX = wave.lockMinX + 40;
    this.arenaMaxX = wave.lockMaxX - 40;
    this.player.setArenaBounds(this.arenaMinX, this.arenaMaxX);

    // Spawn enemies for this wave
    for (const sp of wave.spawns) {
      const spawnX = Phaser.Math.Clamp(wave.lockMinX + sp.xOffset, this.arenaMinX + 40, this.arenaMaxX - 40);
      const enemy = new Enemy(this, spawnX, sp.y, sp.type, this.hitboxSystem);
      enemy.setArenaBounds(this.arenaMinX, this.arenaMaxX);
      this.enemies.push(enemy);
      if (sp.type === 'boss') {
        this.activeBoss = enemy;
      }
    }

    // Wave announcement toast
    const toast = this.add
      .text(GAME_WIDTH / 2, 200, wave.title, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: wave.isBoss ? '38px' : '30px',
        fontStyle: 'bold',
        color: wave.isBoss ? '#f43f5e' : '#fbbf24',
        stroke: '#090d16',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9900);

    this.tweens.add({
      targets: toast,
      y: 170,
      alpha: 0,
      delay: 1100,
      duration: 450,
      onComplete: () => toast.destroy(),
    });
  }

  private updateCameraAndParallax(): void {
    const cam = this.cameras.main;
    const wave = STAGE_1_WAVES[Math.max(0, this.currentWaveIndex)];

    let targetScrollX = this.player.posX - GAME_WIDTH * 0.38;
    if (!this.waveCleared) {
      // Lock camera strictly to current wave arena
      targetScrollX = Phaser.Math.Clamp(targetScrollX, wave.lockMinX, Math.max(wave.lockMinX, wave.lockMaxX - GAME_WIDTH));
    } else {
      targetScrollX = Phaser.Math.Clamp(targetScrollX, wave.lockMinX, WORLD_WIDTH - GAME_WIDTH);
    }

    cam.scrollX = Phaser.Math.Linear(cam.scrollX, targetScrollX, 0.12);

    // Update 3-layer parallax scrolling
    this.bgFar.tilePositionX = cam.scrollX * 0.2;
    this.bgMid.tilePositionX = cam.scrollX * 0.52;
    this.bgGround.tilePositionX = cam.scrollX * 1.0;
  }

  private showEndOverlay(victory: boolean): void {
    this.gameEnded = true;
    this.hud.setGoArrowVisible(false);
    this.hitboxSystem.clearAll();

    this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x090d16, 0.78)
      .setScrollFactor(0)
      .setDepth(10000);

    this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2 - 70,
        victory ? '🏆 第一關「迷霧森林」通關！' : '💀 任務失敗 — 查克拉耗盡',
        {
          fontFamily: 'Noto Sans TC, sans-serif',
          fontSize: '46px',
          fontStyle: 'bold',
          color: victory ? '#facc15' : '#f87171',
          stroke: '#090d16',
          strokeThickness: 7,
        },
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10001);

    this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2 - 6,
        victory ? '已擊敗「霧隱叛逃上忍．鬼燈」！' : '善用跳躍與技能 2「昇龍裂空腳」破除霸體並連擊！',
        {
          fontFamily: 'Noto Sans TC, sans-serif',
          fontSize: '20px',
          color: '#e2e8f0',
        },
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10001);

    const btn = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 86, 240, 58, 0x2563eb, 1)
      .setStrokeStyle(3, 0x93c5fd, 1)
      .setScrollFactor(0)
      .setDepth(10001)
      .setInteractive({ useHandCursor: true });

    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 86, '重新挑戰第一關', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10002);

    btn.on('pointerdown', () => {
      this.scene.restart();
    });
  }
}
