import Phaser from 'phaser';
import { GAME_WIDTH, SKILLS, SkillConfig } from '../config/constants';
import { Player } from '../entities/Player';

export interface TouchActionHandlers {
  onAttack: () => void;
  onJump: () => void;
  onSkill1: () => void;
  onSkill2: () => void;
  onSkill3: () => void;
  onUltimate: () => void;
}

interface SkillButtonUI {
  id: SkillConfig['id'];
  x: number;
  y: number;
  radius: number;
  bg: Phaser.GameObjects.Arc;
  cdMask: Phaser.GameObjects.Arc;
  cdText: Phaser.GameObjects.Text;
  costText: Phaser.GameObjects.Text;
  labelText: Phaser.GameObjects.Text;
}

const JOYSTICK_HOME_X = 160;
const JOYSTICK_HOME_Y = 560;
const JOYSTICK_RADIUS = 72;
const THUMB_RADIUS = 32;

export class TouchControls {
  private readonly scene: Phaser.Scene;
  private readonly handlers: TouchActionHandlers;

  // Normalized joystick output (-1..1)
  dirX = 0;
  dirY = 0;

  // Virtual joystick state
  private joystickPointerId: number | null = null;
  private joyOriginX = JOYSTICK_HOME_X;
  private joyOriginY = JOYSTICK_HOME_Y;
  private joyBase: Phaser.GameObjects.Arc;
  private joyThumb: Phaser.GameObjects.Arc;

  // Skill buttons
  private skillButtons: SkillButtonUI[] = [];

  constructor(scene: Phaser.Scene, handlers: TouchActionHandlers) {
    this.scene = scene;
    this.handlers = handlers;

    // Enable multi-touch (3+ simultaneous pointers)
    scene.input.addPointer(2);

    // 1. Virtual Joystick (Bottom-Left)
    this.joyBase = scene.add
      .circle(JOYSTICK_HOME_X, JOYSTICK_HOME_Y, JOYSTICK_RADIUS, 0x0f172a, 0.42)
      .setStrokeStyle(3, 0x38bdf8, 0.72)
      .setScrollFactor(0)
      .setDepth(9999);

    this.joyThumb = scene.add
      .circle(JOYSTICK_HOME_X, JOYSTICK_HOME_Y, THUMB_RADIUS, 0x38bdf8, 0.72)
      .setStrokeStyle(2, 0xe0f2fe, 0.95)
      .setScrollFactor(0)
      .setDepth(9999);

    this.bindJoystickEvents();

    // 2. DNF Skill Wheel (Bottom-Right)
    // Main Attack button
    this.createActionButton(1140, 588, 56, '普攻', 'J', 0xef4444, () => this.handlers.onAttack());

    // Jump button (bottom-left of Attack)
    this.createActionButton(1004, 636, 40, '跳躍', 'K', 0x10b981, () => this.handlers.onJump());

    // 4 Active Skill buttons fanned in an arc around Attack
    this.createSkillButton('skill1', 998, 526, 38, () => this.handlers.onSkill1());
    this.createSkillButton('skill2', 1054, 444, 38, () => this.handlers.onSkill2());
    this.createSkillButton('skill3', 1148, 422, 38, () => this.handlers.onSkill3());
    this.createSkillButton('ultimate', 1222, 488, 44, () => this.handlers.onUltimate());

    // Fullscreen button (top-right)
    this.createFullscreenButton();
  }

  private bindJoystickEvents(): void {
    this.scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // Only claim touches on the left half of the screen
      if (pointer.x < GAME_WIDTH * 0.48 && this.joystickPointerId === null) {
        this.joystickPointerId = pointer.id;
        this.joyOriginX = Phaser.Math.Clamp(pointer.x, 90, GAME_WIDTH * 0.42);
        this.joyOriginY = Phaser.Math.Clamp(pointer.y, 260, 640);
        this.joyBase.setPosition(this.joyOriginX, this.joyOriginY).setAlpha(0.75);
        this.joyThumb.setPosition(this.joyOriginX, this.joyOriginY).setAlpha(0.95);
        this.dirX = 0;
        this.dirY = 0;
      }
    });

    this.scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joystickPointerId) return;
      const dx = pointer.x - this.joyOriginX;
      const dy = pointer.y - this.joyOriginY;
      const dist = Math.hypot(dx, dy);

      if (dist > 0) {
        const clamped = Math.min(dist, JOYSTICK_RADIUS);
        const nx = dx / dist;
        const ny = dy / dist;
        this.joyThumb.setPosition(this.joyOriginX + nx * clamped, this.joyOriginY + ny * clamped);
        const power = clamped / JOYSTICK_RADIUS;
        this.dirX = nx * power;
        this.dirY = ny * power;
      }
    });

    const releaseJoystick = (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joystickPointerId) return;
      this.joystickPointerId = null;
      this.dirX = 0;
      this.dirY = 0;
      this.joyOriginX = JOYSTICK_HOME_X;
      this.joyOriginY = JOYSTICK_HOME_Y;
      this.joyBase.setPosition(JOYSTICK_HOME_X, JOYSTICK_HOME_Y).setAlpha(0.42);
      this.joyThumb.setPosition(JOYSTICK_HOME_X, JOYSTICK_HOME_Y).setAlpha(0.72);
    };

    this.scene.input.on('pointerup', releaseJoystick);
    this.scene.input.on('pointerupoutside', releaseJoystick);
  }

  private createActionButton(
    x: number,
    y: number,
    radius: number,
    label: string,
    keyHint: string,
    color: number,
    onPress: () => void,
  ): void {
    const circle = this.scene.add
      .circle(x, y, radius, color, 0.72)
      .setStrokeStyle(3, 0xffffff, 0.9)
      .setScrollFactor(0)
      .setDepth(9999)
      .setInteractive({ useHandCursor: true });

    const text = this.scene.add
      .text(x, y - 4, label, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: radius >= 50 ? '22px' : '16px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    this.scene.add
      .text(x, y + radius * 0.45, `[${keyHint}]`, {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#e2e8f0',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    circle.on('pointerdown', () => {
      circle.setScale(0.9);
      text.setScale(0.9);
      onPress();
    });
    circle.on('pointerup', () => {
      circle.setScale(1);
      text.setScale(1);
    });
    circle.on('pointerout', () => {
      circle.setScale(1);
      text.setScale(1);
    });
  }

  private createSkillButton(
    id: SkillConfig['id'],
    x: number,
    y: number,
    radius: number,
    onPress: () => void,
  ): void {
    const cfg = SKILLS[id];

    const bg = this.scene.add
      .circle(x, y, radius, cfg.color, 0.78)
      .setStrokeStyle(3, id === 'ultimate' ? 0xfef08a : 0xffffff, 0.92)
      .setScrollFactor(0)
      .setDepth(9999)
      .setInteractive({ useHandCursor: true });

    const labelText = this.scene.add
      .text(x, y - 6, cfg.shortName, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: id === 'ultimate' ? '14px' : '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    const costText = this.scene.add
      .text(x, y + 14, `${cfg.chakraCost}查`, {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#bae6fd',
        stroke: '#090d16',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    // Cooldown dim overlay
    const cdMask = this.scene.add
      .circle(x, y, radius, 0x090d16, 0.74)
      .setScrollFactor(0)
      .setDepth(9999)
      .setVisible(false);

    const cdText = this.scene.add
      .text(x, y, '', {
        fontFamily: 'Impact, sans-serif',
        fontSize: '20px',
        color: '#f8fafc',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999)
      .setVisible(false);

    bg.on('pointerdown', () => {
      bg.setScale(0.9);
      onPress();
    });
    bg.on('pointerup', () => bg.setScale(1));
    bg.on('pointerout', () => bg.setScale(1));

    this.skillButtons.push({ id, x, y, radius, bg, cdMask, cdText, costText, labelText });
  }

  private createFullscreenButton(): void {
    const btn = this.scene.add
      .rectangle(1224, 34, 82, 32, 0x0f172a, 0.7)
      .setStrokeStyle(1.5, 0x38bdf8, 0.85)
      .setScrollFactor(0)
      .setDepth(9999)
      .setInteractive({ useHandCursor: true });

    const label = this.scene.add
      .text(1224, 34, '⛶ 全螢幕', {
        fontFamily: 'Noto Sans TC, sans-serif',
        fontSize: '12px',
        color: '#e0f2fe',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9999);

    btn.on('pointerdown', () => {
      if (this.scene.scale.isFullscreen) {
        this.scene.scale.stopFullscreen();
        label.setText('⛶ 全螢幕');
      } else {
        this.scene.scale.startFullscreen();
        label.setText('⛶ 退出');
      }
    });
  }

  updateFromPlayer(player: Player): void {
    for (const btn of this.skillButtons) {
      const cdMs = player.cooldowns[btn.id];
      const cfg = SKILLS[btn.id];
      const enoughChakra = player.chakra >= cfg.chakraCost;

      if (cdMs > 0) {
        btn.cdMask.setVisible(true);
        btn.cdText.setVisible(true).setText((cdMs / 1000).toFixed(1));
        btn.bg.setAlpha(0.45);
      } else if (!enoughChakra) {
        btn.cdMask.setVisible(true).setAlpha(0.5);
        btn.cdText.setVisible(false);
        btn.bg.setAlpha(0.45);
      } else {
        btn.cdMask.setVisible(false);
        btn.cdText.setVisible(false);
        btn.bg.setAlpha(0.85);
      }
    }
  }
}
