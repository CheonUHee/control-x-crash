import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave } from '../js/storage.js';
import { Game } from '../js/game.js';
import { Obstacle } from '../js/entities.js';

const fakeCanvas = () => ({
  width: 1280,
  height: 720,
  getContext: () => ({}),
});

test('repeat runs leave warmup and enter scoring play after nine seconds', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  assert.equal(game.state, 'warmup');
  for (let frame = 0; frame < 180; frame += 1) game.step(0.05);
  assert.equal(game.state, 'running');
  assert.equal(game.score, 0);
});

test('space cuts the closest valid obstacle then releases a projectile', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  game.state = 'running';
  game.obstacles = [new Obstacle({ x: 430, y: 514, width: 70, height: 96, level: 2 })];

  assert.equal(game.performAction(), 'cut');
  assert.equal(game.player.storedLevel, 2);
  assert.equal(game.obstacles.length, 0);
  assert.equal(game.performAction(), 'release');
  assert.equal(game.player.storedLevel, null);
  assert.equal(game.projectiles.length, 1);
});

test('automatic release happens when the visible hold timer expires', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  game.state = 'running';
  game.player.storedLevel = 1;
  game.player.holdRemaining = 0.01;
  game.step(0.02);
  assert.equal(game.player.storedLevel, null);
  assert.equal(game.projectiles.length, 1);
});
