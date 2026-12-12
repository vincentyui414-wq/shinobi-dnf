import Phaser from 'phaser';
import { ASSET_KEYS, GAME_HEIGHT, GAME_WIDTH, WALKABLE_Y_MIN } from '../config/constants';

/**
 * Generates clean anime-styled geometric placeholder textures for MVP runtime
 * without external image dependencies, while reserving the exact PRD asset keys.
 */
export class AssetGenerator {
  static generateAll(scene: Phaser.Scene): void {
    this.generateBackgroundFar(scene);
    this.generateBackgroundMid(scene);
    this.generateBackgroundGround(scene);

    this.generateShadow(scene);
    this.generateCharacterTexture(scene, ASSET_KEYS.PLAYER_SHEET, {
      width: 64,
      height: 96,
      bodyColor: 0x1d4ed8,
      accentColor: 0xf97316,
      headbandColor: 0xe2e8f0,
      weaponColor: 0x38bdf8,
      hasBlade: true,
    });

    this.generateCharacterTexture(scene, ASSET_KEYS.ENEMY_GENIN_SHEET, {
      width: 58,
      height: 88,
      bodyColor: 0x475569,
      accentColor: 0xef4444,
      headbandColor: 0x94a3b8,
      weaponColor: 0xe2e8f0,
      hasBlade: true,
    });

    this.generateCharacterTexture(scene, ASSET_KEYS.ENEMY_ARCHER_SHEET, {
      width: 56,
      height: 88,
      bodyColor: 0x312e81,
      accentColor: 0xa855f7,
      headbandColor: 0xf8fafc,
      weaponColor: 0xc084fc,
      hasBlade: false,
    });

    this.generateCharacterTexture(scene, ASSET_KEYS.ENEMY_SAMURAI_SHEET, {
      width: 78,
      height: 110,
      bodyColor: 0x7c2d12,
      accentColor: 0xf59e0b,
      headbandColor: 0xfbbf24,
      weaponColor: 0xfde68a,
      hasBlade: true,
      bulky: true,
    });

    this.generateCharacterTexture(scene, ASSET_KEYS.BOSS_JONIN_SHEET, {
      width: 88,
      height: 124,
      bodyColor: 0x0f172a,
      accentColor: 0x06b6d4,
      headbandColor: 0x22d3ee,
      weaponColor: 0x67e8f9,
      hasBlade: true,
      bulky: true,
      isBoss: true,
    });

    this.generateProjectilesAndFX(scene);
  }

  private static generateBackgroundFar(scene: Phaser.Scene): void {
    const w = GAME_WIDTH;
    const h = GAME_HEIGHT;
    const g = scene.add.graphics();

    // Twilight misty sky gradient bands
    g.fillGradientStyle(0x0b1628, 0x0b1628, 0x1e3a5f, 0x1e3a5f, 1);
    g.fillRect(0, 0, w, h);

    // Pale moon in misty sky
    g.fillStyle(0xe0f2fe, 0.22);
    g.fillCircle(980, 125, 86);
    g.fillStyle(0xf0f9ff, 0.78);
    g.fillCircle(980, 125, 48);

    // Distant mountain silhouettes
    g.fillStyle(0x12263f, 0.95);
    g.beginPath();
    g.moveTo(0, 440);
    g.lineTo(160, 220);
    g.lineTo(340, 340);
    g.lineTo(540, 175);
    g.lineTo(760, 320);
    g.lineTo(980, 190);
    g.lineTo(1160, 300);
    g.lineTo(w, 230);
    g.lineTo(w, 440);
    g.closePath();
    g.fillPath();

    // Far giant tree silhouettes
    g.fillStyle(0x0d1f33, 0.85);
    for (let x = 40; x < w; x += 140) {
      const treeH = 180 + ((x * 37) % 100);
      g.fillRect(x, 440 - treeH, 24, treeH);
      g.fillTriangle(x - 36, 440 - treeH + 40, x + 12, 440 - treeH - 55, x + 60, 440 - treeH + 40);
    }

    // Soft mist layer
    g.fillStyle(0x93c5fd, 0.12);
    g.fillRect(0, 300, w, 140);

    g.generateTexture(ASSET_KEYS.BG_FOREST_FAR, w, h);
    g.destroy();
  }

  private static generateBackgroundMid(scene: Phaser.Scene): void {
    const w = GAME_WIDTH;
    const h = GAME_HEIGHT;
    const g = scene.add.graphics();

    // Midground giant forest trunks & mist bands
    for (let i = 0; i < 8; i++) {
      const x = i * 170 + 30;
      const trunkW = 46 + (i % 3) * 14;
      g.fillStyle(0x162b2d, 0.9);
      g.fillRect(x, 60, trunkW, 385);
      // Bark highlight
      g.fillStyle(0x284b4d, 0.45);
      g.fillRect(x + 6, 60, 10, 385);
      // Foliage canopy
      g.fillStyle(0x112a2c, 0.95);
      g.fillCircle(x + trunkW / 2, 70, 95);
      g.fillCircle(x + trunkW / 2 - 50, 110, 65);
      g.fillCircle(x + trunkW / 2 + 50, 105, 65);
    }

    // Torii / Shinobi shrine silhouette accent
    g.fillStyle(0x7f1d1d, 0.6);
    g.fillRect(610, 290, 14, 145);
    g.fillRect(710, 290, 14, 145);
    g.fillRect(585, 282, 165, 16);
    g.fillRect(600, 314, 135, 10);

    // Rolling mist band above the path
    g.fillStyle(0xcffafe, 0.14);
    for (let x = 0; x < w; x += 220) {
      g.fillEllipse(x + 110, 415, 290, 65);
    }

    g.generateTexture(ASSET_KEYS.BG_FOREST_MID, w, h);
    g.destroy();
  }

  private static generateBackgroundGround(scene: Phaser.Scene): void {
    const w = GAME_WIDTH;
    const h = GAME_HEIGHT;
    const g = scene.add.graphics();

    // Upper grass border just above WALKABLE_Y_MIN (440)
    g.fillStyle(0x1b3b2b, 1);
    g.fillRect(0, WALKABLE_Y_MIN - 26, w, 34);

    // Main dirt forest path (440 -> 660)
    g.fillGradientStyle(0x3a2f26, 0x3a2f26, 0x2a211b, 0x2a211b, 1);
    g.fillRect(0, WALKABLE_Y_MIN, w, 224);

    // Subtle horizontal lane guide lines for 2.5D depth readability
    g.lineStyle(1, 0xffffff, 0.06);
    for (let y = WALKABLE_Y_MIN + 44; y < 660; y += 44) {
      g.lineBetween(0, y, w, y);
    }

    // Path stones & fallen leaves texture
    for (let x = 20; x < w; x += 72) {
      const y = WALKABLE_Y_MIN + 24 + ((x * 29) % 175);
      g.fillStyle(0x4c3f34, 0.7);
      g.fillEllipse(x, y, 28, 10);
      g.fillStyle(0x22543d, 0.55);
      g.fillEllipse(x + 34, WALKABLE_Y_MIN + 8, 22, 10);
    }

    // Lower foreground grass & dark frame (660 -> 720)
    g.fillStyle(0x142b20, 1);
    g.fillRect(0, 662, w, h - 662);
    g.fillStyle(0x1e402f, 0.9);
    for (let x = 0; x < w; x += 48) {
      g.fillTriangle(x, 675, x + 22, 652, x + 44, 675);
    }

    g.generateTexture(ASSET_KEYS.BG_FOREST_GROUND, w, h);
    g.destroy();
  }

  private static generateShadow(scene: Phaser.Scene): void {
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.52);
    g.fillEllipse(40, 14, 72, 22);
    g.generateTexture(ASSET_KEYS.SHADOW, 80, 28);
    g.destroy();
  }

  private static generateCharacterTexture(
    scene: Phaser.Scene,
    key: string,
    opts: {
      width: number;
      height: number;
      bodyColor: number;
      accentColor: number;
      headbandColor: number;
      weaponColor: number;
      hasBlade: boolean;
      bulky?: boolean;
      isBoss?: boolean;
    },
  ): void {
    const { width: w, height: h, bodyColor, accentColor, headbandColor, weaponColor, hasBlade, bulky, isBoss } = opts;
    const g = scene.add.graphics();
    const cx = w * 0.45;

    // Legs / stance
    g.fillStyle(0x0f172a, 1);
    g.fillRoundedRect(cx - 16, h - 28, 12, 28, 4);
    g.fillRoundedRect(cx + 4, h - 28, 12, 28, 4);

    // Torso / shinobi vest
    const torsoW = bulky ? 44 : 32;
    const torsoH = bulky ? 48 : 40;
    const torsoY = h - 26 - torsoH;
    g.fillStyle(bodyColor, 1);
    g.fillRoundedRect(cx - torsoW / 2, torsoY, torsoW, torsoH, 8);

    // Manga-style bold outline
    g.lineStyle(2.5, 0x090d16, 1);
    g.strokeRoundedRect(cx - torsoW / 2, torsoY, torsoW, torsoH, 8);

    // Sash / Scarf accent
    g.fillStyle(accentColor, 1);
    g.fillRect(cx - torsoW / 2 + 2, torsoY + torsoH - 12, torsoW - 4, 8);
    // Flowing scarf tail behind character
    g.fillTriangle(cx - torsoW / 2, torsoY + 6, cx - torsoW / 2 - 14, torsoY + 18, cx - torsoW / 2 + 2, torsoY + 18);

    // Head
    const headR = bulky ? 16 : 13;
    const headY = torsoY - headR + 2;
    g.fillStyle(0xfde6d2, 1);
    g.fillCircle(cx, headY, headR);
    g.lineStyle(2.5, 0x090d16, 1);
    g.strokeCircle(cx, headY, headR);

    // Spiky anime hair / helmet
    g.fillStyle(isBoss ? 0x38bdf8 : 0x111827, 1);
    g.fillTriangle(cx - headR - 2, headY - 4, cx - 4, headY - headR - 12, cx + 8, headY - 6);
    g.fillTriangle(cx - 6, headY - 6, cx + 6, headY - headR - 10, cx + headR + 4, headY - 4);

    // Forehead protector headband
    g.fillStyle(headbandColor, 1);
    g.fillRect(cx - headR + 1, headY - 6, headR * 2 - 2, 6);
    g.fillStyle(0x94a3b8, 1);
    g.fillRect(cx + 2, headY - 6, 9, 6);

    // Determined eye facing right
    g.fillStyle(0x090d16, 1);
    g.fillRect(cx + 5, headY - 1, 5, 3);

    // Weapon facing right
    if (hasBlade) {
      g.fillStyle(weaponColor, 1);
      g.fillTriangle(cx + torsoW / 2 - 2, torsoY + 14, w - 2, torsoY + 6, cx + torsoW / 2 + 4, torsoY + 22);
      g.lineStyle(2, 0x090d16, 1);
      g.strokeTriangle(cx + torsoW / 2 - 2, torsoY + 14, w - 2, torsoY + 6, cx + torsoW / 2 + 4, torsoY + 22);
    } else {
      // Bow / Shuriken launcher
      g.lineStyle(3, weaponColor, 1);
      g.beginPath();
      g.arc(cx + torsoW / 2 + 2, torsoY + 18, 14, -Math.PI / 2, Math.PI / 2);
      g.strokePath();
    }

    g.generateTexture(key, w, h);
    g.destroy();
  }

  private static generateProjectilesAndFX(scene: Phaser.Scene): void {
    // Shuriken
    const sh = scene.add.graphics();
    sh.fillStyle(0xe2e8f0, 1);
    sh.lineStyle(2, 0x0f172a, 1);
    sh.fillTriangle(16, 2, 20, 14, 12, 14);
    sh.fillTriangle(16, 30, 20, 18, 12, 18);
    sh.fillTriangle(2, 16, 14, 12, 14, 20);
    sh.fillTriangle(30, 16, 18, 12, 18, 20);
    sh.fillStyle(0x0f172a, 1);
    sh.fillCircle(16, 16, 3);
    sh.generateTexture(ASSET_KEYS.SHURIKEN, 32, 32);
    sh.destroy();

    // Spiral Wind Orb (Skill 3)
    const orb = scene.add.graphics();
    orb.fillStyle(0x22d3ee, 0.35);
    orb.fillCircle(32, 32, 30);
    orb.fillStyle(0x67e8f9, 0.85);
    orb.fillCircle(32, 32, 20);
    orb.fillStyle(0xffffff, 1);
    orb.fillCircle(32, 32, 10);
    orb.lineStyle(3, 0xe0f2fe, 0.95);
    orb.strokeCircle(32, 32, 24);
    orb.generateTexture(ASSET_KEYS.WIND_ORB, 64, 64);
    orb.destroy();

    // Water Dragon Wave (Boss Skill)
    const wave = scene.add.graphics();
    wave.fillStyle(0x0284c7, 0.78);
    wave.fillRoundedRect(0, 10, 140, 74, 24);
    wave.fillStyle(0x38bdf8, 0.85);
    wave.fillRoundedRect(12, 18, 118, 50, 18);
    wave.fillStyle(0xe0f2fe, 0.9);
    wave.fillCircle(116, 34, 14);
    wave.fillCircle(94, 24, 10);
    wave.fillCircle(66, 28, 12);
    wave.generateTexture(ASSET_KEYS.WATER_WAVE, 140, 88);
    wave.destroy();

    // Lightning Pillar (Ultimate)
    const bolt = scene.add.graphics();
    bolt.fillStyle(0x38bdf8, 0.35);
    bolt.fillRect(0, 0, 76, 460);
    bolt.fillStyle(0x7dd3fc, 0.75);
    bolt.fillRect(18, 0, 40, 460);
    bolt.fillStyle(0xffffff, 1);
    bolt.fillRect(30, 0, 16, 460);
    bolt.generateTexture(ASSET_KEYS.LIGHTNING_BOLT, 76, 460);
    bolt.destroy();

    // Hit Spark
    const sp = scene.add.graphics();
    sp.fillStyle(0xfef08a, 1);
    sp.fillCircle(8, 8, 7);
    sp.generateTexture(ASSET_KEYS.SPARK, 16, 16);
    sp.destroy();
  }
}
