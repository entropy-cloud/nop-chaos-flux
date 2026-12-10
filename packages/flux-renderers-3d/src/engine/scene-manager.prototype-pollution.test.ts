import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SceneManager } from './scene-manager.js';

const TEST_SCENE_CONFIG = { camera: { position: [0, 0, 5] as [number, number, number] }, lights: [] };

describe('SceneManager.updateProperty prototype pollution & setter guard (arm6 P0-MA2.2-001)', () => {
  it('blocks __proto__, constructor, and prototype path segments without polluting Object.prototype', () => {
    const manager = new SceneManager(TEST_SCENE_CONFIG);
    const root = new THREE.Group();
    // Register model directly via internal models map seam for unit-level applyUpdate proof
    (manager as unknown as { models: Map<string, { config: { id: string; url: string }; root: THREE.Object3D; sprites: THREE.Sprite[] }> }).models.set(
      'm1',
      { config: { id: 'm1', url: 'unit://m1' }, root, sprites: [] },
    );

    const pollutedKey = '__arm6_p0_ma22_001_polluted__';
    try {
      manager.updateProperty('m1', `userData.__proto__.${pollutedKey}`, 'pwned');
      manager.updateProperty('m1', `userData.constructor.prototype.${pollutedKey}`, 'pwned');
      manager.updateProperty('m1', `constructor.prototype.${pollutedKey}`, 'pwned');

      expect(({} as Record<string, unknown>)[pollutedKey]).toBeUndefined();
      expect(Object.prototype.hasOwnProperty.call(Object.prototype, pollutedKey)).toBe(false);
    } finally {
      delete (Object.prototype as Record<string, unknown>)[pollutedKey];
    }
  });

  it('still updates valid Three.js vector/scalar properties and does not invoke Map.set', () => {
    const manager = new SceneManager(TEST_SCENE_CONFIG);
    const root = new THREE.Group();
    const mapHolder = new Map<string, unknown>();
    root.userData.secretMap = mapHolder;
    (manager as unknown as { models: Map<string, { config: { id: string; url: string }; root: THREE.Object3D; sprites: THREE.Sprite[] }> }).models.set(
      'm2',
      { config: { id: 'm2', url: 'unit://m2' }, root, sprites: [] },
    );

    manager.updateProperty('m2', 'position', [1, 2, 3]);
    expect(root.position.x).toBe(1);
    expect(root.position.y).toBe(2);
    expect(root.position.z).toBe(3);

    manager.updateProperty('m2', 'userData.secretMap', ['k', 'v']);
    expect(mapHolder.size).toBe(0);
  });
});
