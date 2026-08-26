import test from 'node:test';
import assert from 'node:assert/strict';
import { TerrainField } from '../js/terrain.js';

test('terrain interpolates floor and ceiling without gaps', () => {
  const terrain = new TerrainField();
  terrain.enqueue([
    { at: 0, floorY: 560, ceilingY: 86 },
    { at: 1, floorY: 476, ceilingY: 126 },
    { at: 2, floorY: 560, ceilingY: 86 },
  ], 1280, 480);
  assert.deepEqual(terrain.sample(1520), { floorY: 518, ceilingY: 106 });
  assert.equal(terrain.sample(1760).floorY, 476);
  assert.equal(terrain.sample(2240).floorY, 560);
});

test('terrain nodes scroll with the world and reset cleanly', () => {
  const terrain = new TerrainField();
  terrain.enqueue([{ at: 0, floorY: 560, ceilingY: 86 }], 1280, 480);
  terrain.update(0.5, 480);
  assert.equal(terrain.nodes[0].x, 1040);
  terrain.reset();
  assert.deepEqual(terrain.nodes, []);
  assert.deepEqual(terrain.sample(260), { floorY: 560, ceilingY: 86 });
});

test('terrain keeps an offscreen predecessor until its interpolation segment passes the player', () => {
  const terrain = new TerrainField();
  terrain.enqueue([
    { at: 0, floorY: 496, ceilingY: 86 },
    { at: 1.125, floorY: 496, ceilingY: 86 },
  ], -202, 480);
  assert.equal(terrain.sample(292).floorY, 496);

  terrain.update(0.016, 480);

  assert.equal(terrain.sample(292).floorY, 496);
});
