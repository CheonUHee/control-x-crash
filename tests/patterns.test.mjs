import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave } from '../js/storage.js';
import {
  breachSequence,
  equalizer,
  PATTERNS,
  PatternDirector,
  terrainFlow,
} from '../js/patterns.js';

const cycleRng = () => {
  let index = 0;
  const values = [0.03, 0.71, 0.22, 0.91, 0.44, 0.58];
  return () => values[index++ % values.length];
};

test('pattern catalog contains four templates for every difficulty', () => {
  for (let difficulty = 1; difficulty <= 5; difficulty += 1) {
    assert.equal(PATTERNS.filter((pattern) => pattern.difficulty === difficulty).length, 4);
  }
});

test('terrain flow returns to its base height without gaps', () => {
  const nodes = terrainFlow([
    { duration: 0.8, floorOffset: -72, ceilingOffset: 36 },
    { duration: 0.8, floorOffset: 0, ceilingOffset: 0 },
  ]);
  assert.deepEqual(nodes[0], { at: 0, floorY: 560, ceilingY: 86 });
  assert.deepEqual(nodes.at(-1), { at: 1.6, floorY: 560, ceilingY: 86 });
  assert.ok(nodes.every((node) => node.floorY - node.ceilingY >= 120));
});

test('equalizer creates a dense visible wave', () => {
  const spawns = equalizer({ at: 0.5, heights: [1, 2, 3, 2, 1], interval: 0.34, level: 1 });
  assert.deepEqual(spawns.map((spawn) => spawn.shape), ['I1', 'I2V', 'I3V', 'I2V', 'I1']);
  assert.ok(spawns.every((spawn, index) => index === 0 || spawn.at - spawns[index - 1].at <= 0.35));
});

test('breach sequence always presents ammunition before its target', () => {
  const spawns = breachSequence({
    at: 0.6,
    pairs: [{ ammo: { shape: 'PLUS', level: 2 }, target: { shape: 'L', level: 1 } }],
  });
  assert.equal(spawns[0].role, 'ammo');
  assert.equal(spawns[1].role, 'target');
  assert.ok(spawns[1].at > spawns[0].at);
  assert.ok(spawns[1].at - spawns[0].at < 3);
});

test('catalog includes equalizer and repeated breach setpieces', () => {
  assert.ok(PATTERNS.some((entry) => entry.id.includes('equalizer') && entry.spawns.length >= 5));
  assert.ok(PATTERNS.some((entry) => (
    entry.id.includes('breach')
    && entry.spawns.filter((spawn) => spawn.role === 'target').length >= 2
  )));
  assert.ok(PATTERNS.every((entry) => entry.terrain.at(-1).floorY === 560));
});

test('batch inherits eight seen patterns and introduces two unseen patterns', () => {
  const save = createDefaultSave();
  const eligible = PATTERNS.filter((pattern) => pattern.difficulty <= 5);
  const previouslySeen = new Set(eligible.slice(0, 10).map((pattern) => pattern.id));
  save.seenPatternIds = [...previouslySeen];
  const director = new PatternDirector({ save, rng: cycleRng() });
  const batch = director.nextBatch(5);

  assert.equal(batch.length, 10);
  assert.equal(batch.filter((pattern) => previouslySeen.has(pattern.id)).length, 8);
  assert.equal(batch.filter((pattern) => !previouslySeen.has(pattern.id)).length, 2);
  assert.ok(batch.every((pattern, index) => index === 0 || pattern.id !== batch[index - 1].id));
  assert.ok(batch.every((pattern) => save.seenPatternIds.includes(pattern.id)));
});

test('exhausted novelty falls back without immediate repeats', () => {
  const save = createDefaultSave();
  save.seenPatternIds = PATTERNS.map((pattern) => pattern.id);
  save.recentPatternIds = PATTERNS.slice().reverse().map((pattern) => pattern.id);
  const director = new PatternDirector({ save, rng: () => 0 });
  const batch = director.nextBatch(3);

  assert.equal(batch.length, 10);
  assert.ok(batch.every((pattern, index) => index === 0 || pattern.id !== batch[index - 1].id));
  assert.equal(batch[0].id, 'd1-blocks');
});

test('recovery pattern is reachable and tagged for its score milestone', () => {
  const director = new PatternDirector({ save: createDefaultSave(), rng: () => 0.5 });
  const pattern = director.createRecoveryPattern(6000);
  assert.equal(pattern.id, 'recovery-6000');
  assert.ok(pattern.spawns.some((spawn) => spawn.kind === 'heal'));
  assert.equal(pattern.safe, true);
});
