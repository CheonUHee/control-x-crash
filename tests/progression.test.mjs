import test from 'node:test';
import assert from 'node:assert/strict';
import {
  difficultyForScore,
  goldForScore,
  destroyScore,
  maxHpForLevel,
  holdSecondsForLevel,
  displayTenths,
  purchaseUpgrade,
} from '../js/progression.js';
import { Player, isCuttable, resolveContact, canTakeDamage } from '../js/player.js';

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

test('cut targeting includes only approaching obstacles inside the time window', () => {
  assert.equal(isCuttable(0.6, 0.6), true);
  assert.equal(isCuttable(0.61, 0.6), false);
  assert.equal(isCuttable(-0.01, 0.6), false);
});

test('descending contact from above is a safe landing but side contact damages', () => {
  assert.equal(resolveContact({ descending: true, previousBottom: 500, top: 504, normalY: -1 }), 'top');
  assert.equal(resolveContact({ descending: false, previousBottom: 520, top: 504, normalY: 0 }), 'damage');
  assert.equal(resolveContact({ descending: true, previousBottom: 540, top: 504, normalY: 0 }), 'damage');
});

test('damage is accepted only after invulnerability expires', () => {
  assert.equal(canTakeDamage(0), true);
  assert.equal(canTakeDamage(-0.1), true);
  assert.equal(canTakeDamage(0.001), false);
});

test('player performs one fixed jump from the ground', () => {
  const player = new Player({ hpLevel: 0 });
  const startingY = player.y;
  player.requestJump();
  player.update(0.016);
  assert.ok(player.y < startingY);
  assert.equal(player.grounded, false);
});

test('jump clears one standard block but not a three-cell wall and lands quickly', () => {
  const player = new Player({ hpLevel: 0 });
  const startingY = player.y;
  let minimumY = startingY;
  let elapsed = 0;
  player.requestJump();

  while (elapsed < 1 && (elapsed === 0 || !player.grounded)) {
    player.update(0.01);
    elapsed += 0.01;
    minimumY = Math.min(minimumY, player.y);
  }

  const rise = startingY - minimumY;
  assert.ok(rise >= 98 && rise <= 102, `expected ~100px rise, got ${rise}`);
  assert.ok(rise > 72, `expected to clear 72px, got ${rise}`);
  assert.ok(rise < 108, `expected to stay below 108px, got ${rise}`);
  assert.ok(elapsed >= 0.56 && elapsed <= 0.61, `expected ~0.58s, got ${elapsed}`);
});

test('player follows a rising floor and stops at a ceiling without damage', () => {
  const player = new Player({ hpLevel: 0 });
  player.update(0.016, { floorY: 530, ceilingY: 86 });
  assert.equal(player.bottom, 530);

  player.requestJump();
  for (let index = 0; index < 20; index += 1) {
    player.update(0.01, { floorY: 530, ceilingY: 390 });
  }
  assert.ok(player.y >= 390);
  assert.equal(player.hp, player.maxHp);
});

test('player damage starts invulnerability and cannot exceed max healing', () => {
  const player = new Player({ hpLevel: 0 });
  assert.equal(player.takeDamage(35), true);
  assert.equal(player.hp, 65);
  assert.equal(player.takeDamage(50), false);
  player.heal(200);
  assert.equal(player.hp, 100);
});

test('upgrade purchase spends exact cost and rejects insufficient or maxed tracks', () => {
  const save = { gold: 100, hpLevel: 0, holdLevel: 4 };
  assert.deepEqual(purchaseUpgrade(save, 'hp'), { purchased: true, cost: 100 });
  assert.equal(save.gold, 0);
  assert.equal(save.hpLevel, 1);
  assert.deepEqual(purchaseUpgrade(save, 'hp'), { purchased: false, reason: 'insufficient' });
  assert.deepEqual(purchaseUpgrade(save, 'hold'), { purchased: false, reason: 'max' });
});
