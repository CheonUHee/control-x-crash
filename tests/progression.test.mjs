import test from 'node:test';
import assert from 'node:assert/strict';
import {
  difficultyForScore,
  goldForScore,
  destroyScore,
  maxHpForLevel,
  holdSecondsForLevel,
  displayTenths,
} from '../js/progression.js';

test('gold formula rewards the first point at score 308 without a cap', () => {
  assert.equal(goldForScore(307), 0);
  assert.equal(goldForScore(308), 1);
  assert.equal(goldForScore(500), 25);
  assert.equal(goldForScore(3500), 400);
  assert.equal(goldForScore(19500), 2400);
});

test('difficulty changes at each 3000 point boundary', () => {
  assert.deepEqual(difficultyForScore(2999), {
    level: 1,
    min: 0,
    holdFactor: 1,
    speedFactor: 1,
  });
  assert.equal(difficultyForScore(3000).level, 2);
  assert.equal(difficultyForScore(6000).level, 3);
  assert.equal(difficultyForScore(9000).level, 4);
  assert.equal(difficultyForScore(12000).level, 5);
});

test('destroy scoring respects level matchup and exact-level bonus', () => {
  assert.deepEqual(destroyScore(2, 2), { destroyed: true, score: 300 });
  assert.deepEqual(destroyScore(1, 2), { destroyed: false, score: 0 });
  assert.deepEqual(destroyScore(3, 1), { destroyed: true, score: 100 });
});

test('upgrade levels clamp to their four-stage limits', () => {
  assert.equal(maxHpForLevel(0), 100);
  assert.equal(maxHpForLevel(4), 200);
  assert.equal(maxHpForLevel(99), 200);
  assert.equal(holdSecondsForLevel(0), 3);
  assert.equal(holdSecondsForLevel(4), 5);
  assert.equal(holdSecondsForLevel(99), 5);
});

test('timer display always rounds remaining time upward to a tenth', () => {
  assert.equal(displayTenths(3), 3);
  assert.equal(displayTenths(0.94), 1);
  assert.equal(displayTenths(0.01), 0.1);
  assert.equal(displayTenths(0), 0);
});
