import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave } from '../js/storage.js';
import { PATTERNS, PatternDirector } from '../js/patterns.js';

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
  assert.equal(batch[0].id, 'd1-a');
});

test('recovery pattern is reachable and tagged for its score milestone', () => {
  const director = new PatternDirector({ save: createDefaultSave(), rng: () => 0.5 });
  const pattern = director.createRecoveryPattern(6000);
  assert.equal(pattern.id, 'recovery-6000');
  assert.ok(pattern.spawns.some((spawn) => spawn.kind === 'heal'));
  assert.equal(pattern.safe, true);
});
