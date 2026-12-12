import Phaser from 'phaser';
import { AssetGenerator } from '../utils/AssetGenerator';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    // Generate all procedural placeholder textures with reserved PRD asset keys
    AssetGenerator.generateAll(this);
    this.scene.start('Stage1Scene');
  }
}
