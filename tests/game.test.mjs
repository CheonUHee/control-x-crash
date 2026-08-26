import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave } from '../js/storage.js';
import { clipPlayfield, Game } from '../js/game.js';
import * as gameModule from '../js/game.js';
import { Obstacle, Projectile } from '../js/entities.js';
import { TUTORIAL_STEPS } from '../js/tutorial.js';

const fakeCanvas = () => ({
  width: 1280,
  height: 720,
  getContext: () => ({}),
});

test('repeat runs start scoring immediately without a warmup phase', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  assert.equal(game.state, 'running');
  game.step(0.05);
  assert.ok(game.score > 0);
});

test('playfield clip leaves symmetric letterbox bars outside the world', () => {
  const calls = [];
  const context = {
    beginPath: () => calls.push(['beginPath']),
    rect: (...args) => calls.push(['rect', ...args]),
    clip: () => calls.push(['clip']),
  };
  clipPlayfield(context);
  assert.deepEqual(calls, [
    ['beginPath'], ['rect', 0, 86, 1280, 548], ['clip'],
  ]);
});

test('game samples terrain for the player and newly spawned obstacles', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  game.terrain.enqueue([
    { at: 0, floorY: 530, ceilingY: 86 },
    { at: 2000, floorY: 530, ceilingY: 86 },
  ], 0, 1);
  game.updateEntities(0, false);
  assert.equal(game.player.bottom, 530);

  game.currentPattern = {
    id: 'terrain-test', difficulty: 1, duration: 1, safe: true, terrain: [],
    spawns: [{ at: 0, kind: 'obstacle', level: 1, shape: 'O', placement: 'ground' }],
  };
  game.patternElapsed = 0;
  game.spawnIndex = 0;
  game.stepPattern(0);
  assert.equal(game.obstacles[0].y + game.obstacles[0].height, 530);

  game.start({ firstRun: false });
  assert.deepEqual(game.terrain.nodes, []);
  assert.equal(game.player.bottom, 560);
});

test('pattern spawn offsets keep simultaneous obstacles spatially adjacent', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  game.currentPattern = {
    id: 'offset-test', difficulty: 1, duration: 1, safe: true, terrain: [],
    spawns: [
      { at: 0, kind: 'obstacle', level: 2, placement: 'ground', shape: 'I1', xOffset: 0 },
      { at: 0, kind: 'obstacle', level: 1, placement: 'ground', shape: 'I2V', xOffset: 36 },
    ],
  };
  game.patternElapsed = 0;
  game.spawnIndex = 0;

  game.stepPattern(0);

  assert.equal(game.obstacles.length, 2);
  assert.equal(game.obstacles[1].x - game.obstacles[0].right, 0);
});

test('a missed tutorial instruction repeats the same stage', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });

  assert.equal(game.tutorialStageId, 'jump');
  assert.equal(game.obstacles.length, 1);
  const missedObstacle = game.obstacles[0];
  missedObstacle.x = game.player.x - missedObstacle.width - 10;
  game.step(0.05);

  assert.equal(game.state, 'tutorial');
  assert.equal(game.tutorialStageId, 'jump');
  for (let frame = 0; frame < 16; frame += 1) game.step(0.05);
  assert.equal(game.obstacles.length, 1);
  assert.notEqual(game.obstacles[0], missedObstacle);
});

test('a successful instructed action advances to the next tutorial stage', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });

  assert.equal(typeof game.requestJump, 'function');
  game.requestJump();
  const obstacle = game.obstacles[0];
  obstacle.x = game.player.x - obstacle.width - 10;
  game.step(0.05);

  assert.equal(game.tutorialStageId, 'slide');
});

test('space cannot cut the jump or slide tutorial obstacles', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });
  game.tutorialObstacle.x = game.player.right + game.speed * 0.3;
  assert.equal(game.performAction(), 'ignored');
  assert.equal(game.obstacles.length, 1);

  game.tutorialStepIndex = 1;
  game.startTutorialStep();
  game.tutorialObstacle.x = game.player.right + game.speed * 0.3;
  assert.equal(game.performAction(), 'ignored');
  assert.equal(game.obstacles.length, 1);
});

test('an unexpectedly removed instruction obstacle retries instead of stalling', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });
  const removed = game.tutorialObstacle;
  removed.dead = true;
  game.obstacles = [];
  game.step(0.05);
  assert.equal(game.tutorialStepId, 'jump');
  assert.ok(game.tutorialRetryRemaining > 0);
  for (let frame = 0; frame < 16; frame += 1) game.step(0.05);
  assert.notEqual(game.tutorialObstacle, removed);
});

test('the save explanation freezes the stored timer then demonstrates automatic release', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });
  game.tutorialStepIndex = 2;
  game.startTutorialStep();
  game.tutorialObstacle.x = game.player.right + game.speed * 0.3;
  assert.equal(game.performAction(), 'cut');
  assert.equal(game.tutorialStepId, 'save-explain');
  assert.equal(game.player.holdRemaining, 3);

  for (let frame = 0; frame < 49; frame += 1) game.step(0.05);
  assert.equal(game.player.holdRemaining, 3);
  game.step(0.05);
  assert.equal(game.tutorialStepId, 'save-countdown');

  for (let frame = 0; frame < 59; frame += 1) game.step(0.05);
  assert.equal(game.player.storedLevel, 1);
  game.step(0.05);
  assert.equal(game.player.storedLevel, null);
  assert.equal(game.projectiles.length, 1);
  assert.equal(game.tutorialStepId, 'object-intro');
});

test('the first object practice requires a manual level-one destruction', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });
  game.tutorialStepIndex = 7;
  game.startTutorialStep();
  const target = game.tutorialObstacle;
  assert.equal(game.player.storedLevel, 1);
  assert.equal(game.player.holdRemaining, 3);
  game.step(0.05);
  assert.equal(game.player.holdRemaining, 3);

  assert.equal(game.performAction(), 'release');
  game.projectiles[0].x = target.x;
  game.projectiles[0].y = target.y;
  game.resolveProjectileCollisions(false);
  assert.equal(game.tutorialStepId, 'object-failure-rule');
});

test('missing the first object target retries only that practice', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });
  game.tutorialStepIndex = 7;
  game.startTutorialStep();
  assert.equal(game.performAction(), 'release');
  game.projectiles[0].x = 1460;
  game.step(0.05);
  assert.ok(game.tutorialRetryRemaining > 0);
  for (let frame = 0; frame < 16; frame += 1) game.step(0.05);
  assert.equal(game.tutorialStepId, 'object-success-practice');
  assert.equal(game.player.storedLevel, 1);
  assert.equal(game.tutorialObstacle.level, 1);
});

test('the second object practice freezes the stacked result before requiring a jump', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });
  game.tutorialStepIndex = 10;
  game.startTutorialStep();
  const levelTwo = game.tutorialObstacle;
  assert.equal(game.player.storedLevel, 1);
  assert.equal(game.performAction(), 'release');
  game.projectiles[0].x = levelTwo.x;
  game.projectiles[0].y = levelTwo.y;
  game.resolveProjectileCollisions(false);

  const stacked = game.obstacles.find((entry) => entry.failedRelease);
  assert.ok(stacked);
  assert.equal(game.tutorialStepId, 'object-observe');
  const frozenPositions = game.obstacles.map((entry) => entry.x);
  const frozenElapsed = game.elapsed;
  for (let frame = 0; frame < 20; frame += 1) game.step(0.05);
  assert.deepEqual(game.obstacles.map((entry) => entry.x), frozenPositions);
  assert.equal(game.elapsed, frozenElapsed);
  assert.equal(game.tutorialStepId, 'object-observe');
  for (let frame = 0; frame < 4; frame += 1) game.step(0.05);
  assert.equal(game.tutorialStepId, 'object-jump');

  game.requestJump();
  for (const obstacle of game.obstacles) obstacle.x = game.player.x - obstacle.width - 10;
  game.step(0.05);
  assert.equal(game.tutorialStepId, 'addinfo');
});

test('jumping without first observing a failed release cannot skip the second practice', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: true });
  game.tutorialStepIndex = 10;
  game.startTutorialStep();
  game.requestJump();
  const target = game.tutorialObstacle;
  target.x = game.player.x - target.width - 10;
  game.step(0.05);
  assert.equal(game.tutorialStepId, 'object-failure-practice');
  assert.ok(game.tutorialRetryRemaining > 0);
});

test('long tutorial rule cards remain visible for five seconds', () => {
  const cases = [
    ['object-success-rule', 'object-success-practice'],
    ['object-failure-rule', 'object-recovery-rule'],
    ['object-recovery-rule', 'object-failure-practice'],
    ['addinfo', null],
  ];

  for (const [stepId, nextStepId] of cases) {
    const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
    game.start({ firstRun: true });
    game.tutorialStepIndex = TUTORIAL_STEPS.findIndex((step) => step.id === stepId);
    game.startTutorialStep();

    for (let frame = 0; frame < 99; frame += 1) {
      game.step(0.05);
      assert.equal(game.tutorialStepId, stepId);
    }
    game.step(0.05);

    if (nextStepId) assert.equal(game.tutorialStepId, nextStepId);
    else assert.equal(game.state, 'running');
  }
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

test('cut and release preserve the whole obstacle shape and level', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  game.state = 'running';
  game.obstacles = [Obstacle.fromSpawn(
    { level: 2, shape: 'PLUS', placement: 'ground' },
    game.player.right + game.speed * 0.3,
  )];

  assert.equal(game.performAction(), 'cut');
  assert.equal(game.player.storedLevel, 2);
  assert.equal(game.player.storedShapeId, 'PLUS');
  assert.equal(game.performAction(), 'release');
  assert.equal(game.projectiles[0].shapeId, 'PLUS');
  assert.equal(game.projectiles[0].collisionRects.length, 5);
  assert.equal(game.projectiles[0].y + game.projectiles[0].height / 2, game.player.centerY);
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

test('a weaker failed release preserves the field obstacle and stops beside the collision', () => {
  for (const collisionX of [500, 950]) {
    const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
    game.start({ firstRun: false });
    game.state = 'running';
    const target = new Obstacle({ x: collisionX, y: 472, width: 88, height: 88, level: 3 });
    const projectile = new Projectile({ x: collisionX - 12, y: 472, level: 1, speed: 900 });
    projectile.previousX = collisionX - projectile.width - 20;
    game.obstacles = [target];
    game.projectiles = [projectile];

    game.resolveProjectileCollisions(true);

    assert.equal(target.x, collisionX);
    const failedRelease = game.obstacles.find((entry) => entry.failedRelease);
    assert.ok(failedRelease);
    assert.ok(Math.abs(failedRelease.right - target.x) < 0.01);
    assert.deepEqual([failedRelease.width, failedRelease.height], [88, 88]);
    assert.equal(failedRelease.y + failedRelease.height, 560);
    assert.equal(target.y + target.height, failedRelease.y + failedRelease.height);
  }
});

test('the opening sector moves at the approved fast runner speed', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  assert.equal(game.speed, 480);
});

test('the stored crate indicator stays beside the player with a tenth-second label', () => {
  assert.equal(typeof gameModule.bufferIndicatorModel, 'function');
  assert.deepEqual(gameModule.bufferIndicatorModel({
    x: 260,
    y: 506,
    storedLevel: 2,
    holdRemaining: 0.94,
  }), {
    centerX: 226,
    centerY: 484,
    radius: 31,
    level: 2,
    label: '1.0',
  });
});
