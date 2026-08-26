import { CONFIG } from './config.js';
import { createCustomPatterns } from './custom-patterns.js';

const freezeEntries = (entries) => Object.freeze(entries.map((entry) => Object.freeze(entry)));

const obstacle = (at, level, placement = 'ground', shape = 'O', role = null) => ({
  at,
  kind: 'obstacle',
  level,
  placement,
  shape,
  ...(role ? { role } : {}),
});

export function terrainFlow(commands = []) {
  const nodes = [{ at: 0, floorY: CONFIG.groundY, ceilingY: CONFIG.playTop }];
  let elapsed = 0;
  let floorY = CONFIG.groundY;
  let ceilingY = CONFIG.playTop;
  for (const command of commands) {
    const duration = Math.max(0.2, Number(command.duration) || 0.6);
    elapsed += duration;
    const requestedFloor = CONFIG.groundY + (Number(command.floorOffset) || 0);
    const maxFloorDelta = duration * CONFIG.baseSpeed * 0.35;
    floorY += Math.max(-maxFloorDelta, Math.min(maxFloorDelta, requestedFloor - floorY));
    floorY = Math.max(CONFIG.playTop + 120, Math.min(CONFIG.playBottom, floorY));
    ceilingY = CONFIG.playTop + (Number(command.ceilingOffset) || 0);
    ceilingY = Math.max(CONFIG.playTop, Math.min(floorY - 120, ceilingY));
    nodes.push({ at: elapsed, floorY, ceilingY });
  }
  if (floorY !== CONFIG.groundY || ceilingY !== CONFIG.playTop) {
    elapsed += 0.6;
    nodes.push({ at: elapsed, floorY: CONFIG.groundY, ceilingY: CONFIG.playTop });
  }
  return freezeEntries(nodes);
}

export function polyominoRun({
  at = 0.7,
  interval = 0.8,
  shapes = ['O'],
  levels = [1],
  placements = ['ground'],
} = {}) {
  const count = Math.max(shapes.length, levels.length, placements.length);
  return freezeEntries(Array.from({ length: count }, (_, index) => obstacle(
    at + index * interval,
    levels[index % levels.length],
    placements[index % placements.length],
    shapes[index % shapes.length],
  )));
}

export function equalizer({ at = 0.6, heights = [1, 2, 3, 2, 1], interval = 0.34, level = 1 } = {}) {
  const shapes = { 1: 'I1', 2: 'I2V', 3: 'I3V' };
  return freezeEntries(heights.map((height, index) => obstacle(
    at + index * interval,
    level,
    index % 4 === 3 ? 'overhead' : 'ground',
    shapes[Math.max(1, Math.min(3, Math.trunc(height) || 1))],
  )));
}

export function staircaseBreach({
  at = 0.6,
  heights = [1, 2, 3, 3, 2, 1],
  levels = [2, 1, 2, 1, 2, 1],
  cellSize = CONFIG.obstacleCellSize,
} = {}) {
  const shapes = { 1: 'I1', 2: 'I2V', 3: 'I3V' };
  return freezeEntries(heights.map((height, index) => ({
    ...obstacle(
      at,
      levels[index % levels.length],
      'ground',
      shapes[Math.max(1, Math.min(3, Math.trunc(height) || 1))],
      index % 2 === 0 ? 'ammo' : 'target',
    ),
    xOffset: index * cellSize,
  })));
}

export function breachSequence({ at = 0.6, pairs = [] } = {}) {
  const spawns = [];
  for (let index = 0; index < pairs.length; index += 1) {
    const pairAt = at + index * 1.75;
    const pair = pairs[index];
    spawns.push(obstacle(pairAt, pair.ammo.level, pair.ammo.placement ?? 'ground', pair.ammo.shape, 'ammo'));
    spawns.push(obstacle(
      pairAt + 1.15,
      pair.target.level,
      pair.target.placement ?? 'ground',
      pair.target.shape,
      'target',
    ));
  }
  return freezeEntries(spawns);
}

const EARLY_UNLOCKS = Object.freeze({
  'd3-equalizer-a': 1000,
  'd2-staircase-breach': 1000,
  'd3-equalizer-b': 1800,
  'd4-breach-a': 2200,
  'd3-crossbeat': 4500,
  'd3-corridor': 4500,
  'd4-breach-b': 6000,
});

function familyForId(id) {
  if (id.includes('equalizer') || id.includes('wavewall')) return 'equalizer';
  if (id.includes('staircase') || id.includes('steps')) return 'staircase';
  if (id.includes('breach') || id.includes('finale')) return 'breach';
  if (id.includes('tunnel') || id.includes('corridor')) return 'tunnel';
  if (id.includes('slope') || id.includes('rise')) return 'terrain';
  return 'basic';
}

const pattern = (
  id,
  difficulty,
  duration,
  spawns,
  terrain = terrainFlow(),
  { unlockScore, family } = {},
) => Object.freeze({
  id,
  difficulty,
  unlockScore: unlockScore ?? EARLY_UNLOCKS[id] ?? CONFIG.difficulty[difficulty - 1].min,
  family: family ?? familyForId(id),
  duration,
  safe: true,
  terrain,
  spawns: freezeEntries([...spawns].sort((a, b) => a.at - b.at)),
});

const breachPairs = Object.freeze([
  Object.freeze({ ammo: { shape: 'PLUS', level: 2 }, target: { shape: 'J', level: 1 } }),
  Object.freeze({ ammo: { shape: 'T', level: 2 }, target: { shape: 'L', level: 2 } }),
  Object.freeze({ ammo: { shape: 'L', level: 3 }, target: { shape: 'PLUS', level: 3 } }),
]);

const BUILT_IN_PATTERNS = Object.freeze([
  pattern('d1-blocks', 1, 4.2, polyominoRun({ shapes: ['O', 'I2H', 'O'], levels: [1, 2, 1], placements: ['ground', 'overhead'], interval: 1.05 })),
  pattern('d1-slope', 1, 4.4, polyominoRun({ shapes: ['I1', 'O', 'I2H'], levels: [1, 1, 2], interval: 0.95 }), terrainFlow([
    { duration: 0.8, floorOffset: -48 }, { duration: 1.2, floorOffset: -48 }, { duration: 0.8, floorOffset: 0 },
  ])),
  pattern('d1-steps', 1, 4.1, polyominoRun({ shapes: ['I1', 'I2H', 'O'], levels: [1, 1, 2], placements: ['ground', 'overhead'], interval: 0.9 })),
  pattern('d1-gallery', 1, 4.5, polyominoRun({ shapes: ['L', 'T', 'J'], levels: [1, 2, 1], placements: ['overhead', 'ground'], interval: 1.05 })),

  pattern('d2-rhythm', 2, 4.4, polyominoRun({ shapes: ['O', 'T', 'I2V', 'L'], levels: [1, 2], placements: ['ground', 'overhead', 'ground'], interval: 0.78 })),
  pattern('d2-rise', 2, 4.8, polyominoRun({ shapes: ['I2H', 'O', 'T', 'J'], levels: [1, 2], interval: 0.82 }), terrainFlow([
    { duration: 0.9, floorOffset: -64 }, { duration: 1.1, floorOffset: -64 }, { duration: 0.9, floorOffset: 0 },
  ])),
  pattern('d2-tunnel', 2, 4.5, polyominoRun({ shapes: ['I2H', 'T', 'O', 'I2H'], levels: [2, 1], placements: ['overhead', 'ground'], interval: 0.76 }), terrainFlow([
    { duration: 0.8, ceilingOffset: 70 }, { duration: 1.4, ceilingOffset: 70 }, { duration: 0.8, ceilingOffset: 0 },
  ])),
  pattern('d2-silhouette', 2, 4.7, polyominoRun({ shapes: ['L', 'PLUS', 'J', 'T'], levels: [1, 2], placements: ['ground', 'overhead'], interval: 0.8 })),
  pattern('d2-staircase-breach', 2, 4.7, staircaseBreach()),

  pattern('d3-equalizer-a', 3, 3.5, equalizer({ heights: [1, 2, 3, 2, 1, 2, 1], level: 1 })),
  pattern('d3-equalizer-b', 3, 3.8, equalizer({ heights: [2, 1, 2, 3, 2, 1, 2, 1], interval: 0.36, level: 2 }), terrainFlow([
    { duration: 0.8, floorOffset: -36 }, { duration: 1.0, floorOffset: -36 }, { duration: 0.8, floorOffset: 0 },
  ])),
  pattern('d3-crossbeat', 3, 4.5, polyominoRun({ shapes: ['PLUS', 'T', 'L', 'J', 'O'], levels: [1, 3, 3], placements: ['ground', 'overhead'], interval: 0.68 })),
  pattern('d3-corridor', 3, 4.6, polyominoRun({ shapes: ['I2H', 'T', 'I2V', 'O', 'L'], levels: [3, 3, 3, 2], placements: ['overhead', 'ground', 'ground'], interval: 0.66 }), terrainFlow([
    { duration: 0.7, ceilingOffset: 82 }, { duration: 1.5, ceilingOffset: 82 }, { duration: 0.7, ceilingOffset: 0 },
  ])),

  pattern('d4-breach-a', 4, 5.1, breachSequence({ pairs: breachPairs.slice(0, 2) })),
  pattern('d4-breach-b', 4, 5.3, breachSequence({ pairs: [breachPairs[1], breachPairs[0]] }), terrainFlow([
    { duration: 0.9, floorOffset: -54 }, { duration: 1.3, floorOffset: -54 }, { duration: 0.9, floorOffset: 0 },
  ])),
  pattern('d4-wavewall', 4, 4.8, [...equalizer({ heights: [1, 2, 3, 2, 3, 2, 1], interval: 0.32, level: 2 }), ...polyominoRun({ at: 3.2, shapes: ['PLUS', 'T'], levels: [3, 2], interval: 0.6 })]),
  pattern('d4-pressure', 4, 5.0, polyominoRun({ shapes: ['T', 'PLUS', 'I3V', 'L', 'J', 'O'], levels: [2, 3], placements: ['ground', 'overhead', 'ground'], interval: 0.58 })),

  pattern('d5-breach-chain', 5, 6.5, breachSequence({ pairs: breachPairs })),
  pattern('d5-equalizer-cut', 5, 5.2, [...equalizer({ heights: [2, 3, 2, 1, 3, 2, 3, 1], interval: 0.3, level: 3 }), ...polyominoRun({ at: 3.4, shapes: ['PLUS', 'L'], levels: [3], interval: 0.55 })]),
  pattern('d5-tunnel-chain', 5, 5.8, breachSequence({ pairs: [breachPairs[2], breachPairs[1]] }), terrainFlow([
    { duration: 0.7, ceilingOffset: 90 }, { duration: 1.5, floorOffset: -54, ceilingOffset: 70 }, { duration: 0.9, floorOffset: 0, ceilingOffset: 0 },
  ])),
  pattern('d5-finale', 5, 6.0, [...polyominoRun({ shapes: ['PLUS', 'T', 'J'], levels: [3, 2], interval: 0.5 }), ...breachSequence({ at: 2.4, pairs: [breachPairs[1], breachPairs[2]] })], terrainFlow([
    { duration: 0.8, floorOffset: -64 }, { duration: 1.0, floorOffset: -64, ceilingOffset: 64 }, { duration: 0.8, floorOffset: 0, ceilingOffset: 0 },
  ])),
]);

const CUSTOM_PATTERN_TOOLS = Object.freeze({
  pattern,
  terrainFlow,
  polyominoRun,
  equalizer,
  staircaseBreach,
  breachSequence,
});

export function createPatternCatalog(customFactory = createCustomPatterns) {
  const customPatterns = customFactory(CUSTOM_PATTERN_TOOLS);
  if (!Array.isArray(customPatterns)) {
    throw new TypeError('createCustomPatterns() must return an array.');
  }
  return Object.freeze([...BUILT_IN_PATTERNS, ...customPatterns]);
}

export const PATTERNS = createPatternCatalog();

export function patternsForScore(score) {
  const safeScore = Math.max(0, Number(score) || 0);
  return PATTERNS.filter((entry) => entry.unlockScore <= safeScore);
}

function choose(pool, rng, excludedId = null, recentFamilies = []) {
  let candidates = [];
  for (let cooldown = recentFamilies.length; cooldown >= 0; cooldown -= 1) {
    const excludedFamilies = recentFamilies.slice(0, cooldown);
    candidates = pool.filter((entry) => (
      entry.id !== excludedId && !excludedFamilies.includes(entry.family)
    ));
    if (candidates.length) break;
  }
  const source = candidates.length ? candidates : pool;
  if (!source.length) return null;
  return source[Math.min(source.length - 1, Math.floor(rng() * source.length))];
}

export class PatternDirector {
  constructor({ save, rng = Math.random }) {
    this.save = save;
    this.rng = rng;
    this.previousId = save.recentPatternIds.at(0) ?? null;
  }

  nextBatch(score) {
    const eligible = patternsForScore(score);
    const seenIds = new Set(this.save.seenPatternIds);
    const seen = eligible.filter((entry) => seenIds.has(entry.id));
    const unseen = eligible.filter((entry) => !seenIds.has(entry.id));
    const selected = [];

    const recentIndex = new Map(this.save.recentPatternIds.map((id, index) => [id, index]));
    const fallback = [...eligible].sort((a, b) => (
      (recentIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER) - (recentIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER)
    ));
    const noveltyPool = [...unseen];
    const noveltyCount = seen.length ? Math.min(2, noveltyPool.length) : Math.min(10, noveltyPool.length);
    const noveltySlots = new Set(noveltyCount === 1
      ? [4]
      : Array.from({ length: noveltyCount }, (_, index) => (
        Math.floor(((index + 1) * 10) / (noveltyCount + 1))
      )));
    let lastId = this.previousId;
    const recentFamilies = this.save.recentPatternIds
      .map((id) => PATTERNS.find((entry) => entry.id === id)?.family)
      .filter(Boolean)
      .slice(0, 2);
    for (let index = 0; index < 10; index += 1) {
      const wantsNovelty = noveltySlots.has(index) && noveltyPool.length;
      const pool = wantsNovelty ? noveltyPool : (seen.length ? seen : (noveltyPool.length ? noveltyPool : fallback));
      const picked = choose(pool, this.rng, lastId, recentFamilies);
      selected.push(picked);
      lastId = picked.id;
      recentFamilies.unshift(picked.family);
      recentFamilies.length = Math.min(recentFamilies.length, 2);
      if (noveltyPool.includes(picked)) noveltyPool.splice(noveltyPool.indexOf(picked), 1);
    }

    for (const entry of selected) {
      if (!this.save.seenPatternIds.includes(entry.id)) this.save.seenPatternIds.push(entry.id);
      this.save.recentPatternIds = [entry.id, ...this.save.recentPatternIds.filter((id) => id !== entry.id)].slice(0, 50);
    }
    this.previousId = selected.at(-1)?.id ?? this.previousId;
    return selected;
  }

  createRecoveryPattern(score) {
    const milestone = Math.max(0, Math.floor(Number(score) || 0));
    return {
      id: `recovery-${milestone}`,
      difficulty: 1,
      duration: 4,
      safe: true,
      spawns: [
        { at: 1.4, kind: 'heal', placement: 'high', width: 42, height: 42 },
        obstacle(3, 1, 'ground', 'O'),
      ],
    };
  }
}
