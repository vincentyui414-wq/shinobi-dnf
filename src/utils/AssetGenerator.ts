import Phaser from 'phaser';
import { ASSET_KEYS } from '../config/constants';

/**
 * Generates procedural VFX textures only (ground shadow, crescent chakra slash arcs,
 * spinning Rasengan wind orb, shuriken, water wave, sparks).
 * All character and forest background textures are now loaded as real PNG sprites in BootScene.
 */
export class AssetGenerator {
  static generateVFX(scene: Phaser.Scene): void {
    this.generateShadow(scene);
    this.generateSlashArc(scene, ASSET_KEYS.SLASH_BLUE, 0x0284c7, 0x38bdf8, 0xe0f2fe);
    this.generateSlashArc(scene, ASSET_KEYS.SLASH_GOLD, 0xd97706, 0xfacc15, 0xfef9c3);
    this.generateShuriken(scene);
    this.generateSpiralWindOrb(scene);
    this.generateWaterWave(scene);
    this.generateSpark(scene);
  }

  private static generateShadow(scene: Phaser.Scene): void {
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(56, 18, 108, 30);
    g.fillStyle(0x000000, 0.45);
    g.fillEllipse(56, 18, 78, 20);
    g.generateTexture(ASSET_KEYS.SHADOW, 112, 36);
    g.destroy();
  }

  /**
   * Glowing crescent chakra blade slash arc (半月形查克拉刀光)
   */
  private static generateSlashArc(
    scene: Phaser.Scene,
    key: string,
    outerColor: number,
    midColor: number,
    coreColor: number,
  ): void {
    const w = 180;
    const h = 180;
    const g = scene.add.graphics();
    const cx = 42;
    const cy = 90;

    const drawCrescent = (color: number, alpha: number, rOuter: number, rInner: number, offsetX: number) => {
      g.fillStyle(color, alpha);
      g.beginPath();
      const steps = 28;
      const startAngle = -Math.PI * 0.44;
      const endAngle = Math.PI * 0.44;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = startAngle + (endAngle - startAngle) * t;
        const x = cx + Math.cos(a) * rOuter;
        const y = cy + Math.sin(a) * rOuter;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const a = startAngle + (endAngle - startAngle) * t;
        const x = cx - offsetX + Math.cos(a) * rInner;
        const y = cy + Math.sin(a) * rInner;
        g.lineTo(x, y);
      }
      g.closePath();
      g.fillPath();
    };

    // 3-layer glowing gradient crescent
    drawCrescent(outerColor, 0.45, 118, 72, 16);
    drawCrescent(midColor, 0.82, 112, 82, 12);
    drawCrescent(coreColor, 0.98, 106, 92, 6);

    g.generateTexture(key, w, h);
    g.destroy();
  }

  private static generateShuriken(scene: Phaser.Scene): void {
    const g = scene.add.graphics();
    g.fillStyle(0xe2e8f0, 1);
    g.lineStyle(2, 0x0f172a, 1);
    g.fillTriangle(18, 2, 22, 15, 14, 15);
    g.fillTriangle(18, 34, 22, 21, 14, 21);
    g.fillTriangle(2, 18, 15, 14, 15, 22);
    g.fillTriangle(34, 18, 21, 14, 21, 22);
    g.fillStyle(0x0f172a, 1);
    g.fillCircle(18, 18, 3.5);
    g.generateTexture(ASSET_KEYS.SHURIKEN, 36, 36);
    g.destroy();
  }

  /**
   * Spinning blue-white chakra Rasengan spiral sphere (螺旋風壓彈)
   */
  private static generateSpiralWindOrb(scene: Phaser.Scene): void {
    const size = 96;
    const c = size / 2;
    const g = scene.add.graphics();

    // Outer aura glow
    g.fillStyle(0x0284c7, 0.25);
    g.fillCircle(c, c, 45);
    g.fillStyle(0x38bdf8, 0.48);
    g.fillCircle(c, c, 34);
    g.fillStyle(0xbae6fd, 0.8);
    g.fillCircle(c, c, 22);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(c, c, 12);

    // Spiral chakra wind streams
    for (let arm = 0; arm < 3; arm++) {
      const baseAngle = (arm * Math.PI * 2) / 3;
      g.lineStyle(3.5, 0xe0f2fe, 0.92);
      g.beginPath();
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const r = 8 + t * 34;
        const a = baseAngle + t * Math.PI * 1.45;
        const x = c + Math.cos(a) * r;
        const y = c + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokePath();
    }

    g.generateTexture(ASSET_KEYS.WIND_ORB, size, size);
    g.destroy();
  }

  private static generateWaterWave(scene: Phaser.Scene): void {
    const g = scene.add.graphics();
    g.fillStyle(0x0369a1, 0.72);
    g.fillRoundedRect(0, 14, 156, 78, 28);
    g.fillStyle(0x0ea5e9, 0.85);
    g.fillRoundedRect(10, 22, 134, 56, 20);
    g.fillStyle(0xbae6fd, 0.95);
    g.fillCircle(128, 36, 16);
    g.fillCircle(104, 24, 12);
    g.fillCircle(74, 28, 13);
    g.fillCircle(44, 34, 10);
    g.generateTexture(ASSET_KEYS.WATER_WAVE, 156, 96);
    g.destroy();
  }

  private static generateSpark(scene: Phaser.Scene): void {
    const g = scene.add.graphics();
    g.fillStyle(0xfef08a, 1);
    g.fillTriangle(10, 0, 13, 10, 7, 10);
    g.fillTriangle(10, 20, 13, 10, 7, 10);
    g.fillTriangle(0, 10, 10, 7, 10, 13);
    g.fillTriangle(20, 10, 10, 7, 10, 13);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(10, 10, 3);
    g.generateTexture(ASSET_KEYS.SPARK, 20, 20);
    g.destroy();
  }
}
