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
  assert.equal(ground.y + ground.height, 610);
  assert.ok(overhead.y + overhead.height < 560);
  assert.equal(overhead.damage, 35);
});

test('projectile advances and heal pickup reports its collision rectangle', () => {
  const projectile = new Projectile({ x: 300, y: 500, level: 3, speed: 810 });
  projectile.update(0.5);
  assert.equal(projectile.x, 705);
  const heal = new HealPickup({ x: 900, y: 430 });
  assert.deepEqual(heal.rect, { x: 900, y: 430, width: 42, height: 42 });
});
