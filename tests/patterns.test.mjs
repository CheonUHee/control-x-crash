import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave } from '../js/storage.js';
import * as patternModule from '../js/patterns.js';
import {
  breachSequence,
  createPatternCatalog,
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

test('pattern catalog adds a fifth tier-two template without shrinking other tiers', () => {
  assert.deepEqual(
    Array.from({ length: 5 }, (_, index) => (
      PATTERNS.filter((pattern) => pattern.difficulty === index + 1).length
    )),
    [4, 5, 4, 4, 4],
  );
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

test('opening catalog makes roughly one third of obstacles level two', () => {
  const openingObstacles = PATTERNS
    .filter((entry) => entry.difficulty === 1)
    .flatMap((entry) => entry.spawns)
    .filter((spawn) => spawn.kind === 'obstacle');
  const levelTwoRatio = openingObstacles.filter((spawn) => spawn.level === 2).length
    / openingObstacles.length;

  assert.ok(levelTwoRatio >= 0.25 && levelTwoRatio <= 0.35);
});

test('score introduces advanced geometry between 1000 and 2200 points', () => {
  const patternsForScore = patternModule.patternsForScore ?? (() => []);
  const at999 = patternsForScore(999);
  const at1000 = patternsForScore(1000);
  const at1799 = patternsForScore(1799);
  const at1800 = patternsForScore(1800);
  const at2199 = patternsForScore(2199);
  const at2200 = patternsForScore(2200);

  assert.equal(at999.some((entry) => entry.id === 'd3-equalizer-a'), false);
  assert.equal(at999.some((entry) => entry.id === 'd2-staircase-breach'), false);
  assert.ok(at1000.some((entry) => entry.id === 'd3-equalizer-a'));
  assert.ok(at1000.some((entry) => entry.id === 'd2-staircase-breach'));
  assert.equal(at1799.some((entry) => entry.id === 'd3-equalizer-b'), false);
  assert.ok(at1800.some((entry) => entry.id === 'd3-equalizer-b'));
  assert.equal(at2199.some((entry) => entry.id === 'd4-breach-a'), false);
  assert.ok(at2200.some((entry) => entry.id === 'd4-breach-a'));
  assert.ok(patternsForScore(2400).length >= 8);
});

test('custom pattern factory can register a score-gated JavaScript level', () => {
  const catalog = createPatternCatalog(({ pattern, polyominoRun, terrainFlow }) => [
    pattern(
      'custom-stair-gallery',
      3,
      4.5,
      polyominoRun({
        at: 0.5,
        interval: 0.4,
        shapes: ['I1', 'I2V', 'I3V'],
        levels: [1, 2, 2],
      }),
      terrainFlow([{ duration: 1, floorOffset: -36 }]),
      { unlockScore: 1200, family: 'custom' },
    ),
  ]);

  const custom = catalog.find((entry) => entry.id === 'custom-stair-gallery');
  assert.equal(custom.unlockScore, 1200);
  assert.equal(custom.family, 'custom');
  assert.deepEqual(custom.spawns.map((spawn) => spawn.shape), ['I1', 'I2V', 'I3V']);
  assert.ok(Object.isFrozen(custom));
  assert.ok(Object.isFrozen(custom.spawns));
});

test('score unlocks level-three obstacles at 4500 points', () => {
  const patternsForScore = patternModule.patternsForScore ?? (() => []);
  const at4499 = patternsForScore(4499);
  const at4500 = patternsForScore(4500);

  assert.equal(at4499.some((entry) => entry.spawns.some((spawn) => spawn.level === 3)), false);
  assert.ok(at4500.some((entry) => entry.spawns.some((spawn) => spawn.level === 3)));
});

test('level three occupies about a tenth of the catalog when first unlocked', () => {
  const patternsForScore = patternModule.patternsForScore ?? (() => []);
  const obstacles = patternsForScore(4500)
    .flatMap((entry) => entry.spawns)
    .filter((spawn) => spawn.kind === 'obstacle');
  const levelThreeRatio = obstacles.filter((spawn) => spawn.level === 3).length / obstacles.length;

  assert.ok(levelThreeRatio >= 0.1 && levelThreeRatio <= 0.15);
});

test('dense staircase is a gapless cut-release chain with a walkable tail', () => {
  const staircase = PATTERNS.find((entry) => entry.id === 'd2-staircase-breach');
  assert.ok(staircase);
  assert.equal(staircase.family, 'staircase');
  assert.deepEqual(staircase.spawns.map((spawn) => spawn.shape), [
    'I1', 'I2V', 'I3V', 'I3V', 'I2V', 'I1',
  ]);
  assert.deepEqual(staircase.spawns.map((spawn) => spawn.level), [2, 1, 2, 1, 2, 1]);
  assert.deepEqual(staircase.spawns.map((spawn) => spawn.xOffset), [0, 36, 72, 108, 144, 180]);
  assert.ok(staircase.spawns.every((spawn) => spawn.at === staircase.spawns[0].at));
});

test('batch inherits eight seen patterns and introduces two unseen patterns', () => {
  const save = createDefaultSave();
  const eligible = PATTERNS.filter((pattern) => pattern.difficulty <= 5);
  const previouslySeen = new Set(eligible.slice(0, 10).map((pattern) => pattern.id));
  save.seenPatternIds = [...previouslySeen];
  const director = new PatternDirector({ save, rng: cycleRng() });
  const batch = director.nextBatch(12000);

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
  const batch = director.nextBatch(6000);

  assert.equal(batch.length, 10);
  assert.ok(batch.every((pattern, index) => index === 0 || pattern.id !== batch[index - 1].id));
  assert.equal(batch[0].id, 'd1-blocks');
});

test('batch avoids either of the previous two motif families when alternatives exist', () => {
  const save = createDefaultSave();
  save.seenPatternIds = PATTERNS.map((pattern) => pattern.id);
  const director = new PatternDirector({ save, rng: cycleRng() });
  const batch = director.nextBatch(12000);

  for (let index = 2; index < batch.length; index += 1) {
    assert.notEqual(batch[index].family, batch[index - 1].family);
    assert.notEqual(batch[index].family, batch[index - 2].family);
  }
});

test('recovery pattern is reachable and tagged for its score milestone', () => {
  const director = new PatternDirector({ save: createDefaultSave(), rng: () => 0.5 });
  const pattern = director.createRecoveryPattern(6000);
  assert.equal(pattern.id, 'recovery-6000');
  assert.ok(pattern.spawns.some((spawn) => spawn.kind === 'heal'));
  assert.equal(pattern.safe, true);
});
