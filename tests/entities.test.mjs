import test from 'node:test';
import assert from 'node:assert/strict';
import { Obstacle, Projectile, HealPickup, rectsOverlap } from '../js/entities.js';

test('rectangle overlap excludes touching edges and includes real intersections', () => {
  assert.equal(rectsOverlap(
    { x: 0, y: 0, width: 10, height: 10 },
    { x: 10, y: 0, width: 10, height: 10 },
  ), false);
  assert.equal(rectsOverlap(
    { x: 0, y: 0, width: 10, height: 10 },
    { x: 9, y: 0, width: 10, height: 10 },
  ), true);
});

test('ground and overhead obstacles use distinct vertical placement', () => {
  const ground = Obstacle.fromSpawn({ level: 1, placement: 'ground', width: 70, height: 90 }, 1300);
  const overhead = Obstacle.fromSpawn({ level: 2, placement: 'overhead', width: 100, height: 72 }, 1300);
  assert.deepEqual([ground.width, ground.height], [72, 72]);
  assert.deepEqual([overhead.width, overhead.height], [72, 72]);
  assert.equal(ground.y + ground.height, 560);
  assert.equal(overhead.y + overhead.height, 494);
  assert.equal(rectsOverlap({ x: 1300, y: 456, width: 64, height: 104 }, overhead.rect), true);
  assert.equal(rectsOverlap({ x: 1300, y: 504, width: 94, height: 56 }, overhead.rect), false);
  assert.equal(overhead.damage, 35);
});

test('projectile advances and heal pickup reports its collision rectangle', () => {
  const projectile = new Projectile({ x: 300, y: 500, level: 3, speed: 810 });
  assert.equal(projectile.width, projectile.height);
  projectile.update(0.5);
  assert.equal(projectile.x, 705);
  const heal = new HealPickup({ x: 900, y: 430 });
  assert.deepEqual(heal.rect, { x: 900, y: 430, width: 42, height: 42 });
});

test('released crates preserve the field obstacle size', () => {
  const projectile = new Projectile({ x: 300, y: 500, level: 3, speed: 810 });
  assert.deepEqual([projectile.width, projectile.height], [88, 88]);
});

test('spawned obstacles use their occupied-cell geometry', () => {
  const square = Obstacle.fromSpawn({ level: 1, shape: 'O', placement: 'ground' }, 1300);
  const cross = Obstacle.fromSpawn({ level: 2, shape: 'PLUS', placement: 'ground' }, 1300);
  assert.deepEqual([square.width, square.height], [72, 72]);
  assert.deepEqual([cross.width, cross.height], [108, 108]);
  assert.equal(square.y + square.height, 560);
  assert.equal(cross.collisionRects.length, 5);
});
