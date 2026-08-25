const obstacle = (at, level, placement = 'ground', width = 74, height = 96) => ({
  at, kind: 'obstacle', level, placement, width, height,
});

const pattern = (id, difficulty, duration, spawns) => Object.freeze({
  id,
  difficulty,
  duration,
  safe: true,
  spawns: Object.freeze(spawns.map((spawn) => Object.freeze(spawn))),
});

export const PATTERNS = Object.freeze([
  pattern('d1-a', 1, 4.2, [obstacle(1.2, 1), obstacle(3.0, 1, 'overhead', 96, 72)]),
  pattern('d1-b', 1, 4.4, [obstacle(1.1, 2), obstacle(3.2, 1)]),
  pattern('d1-c', 1, 4.5, [obstacle(1.0, 1, 'overhead', 110, 72), obstacle(3.2, 2)]),
  pattern('d1-d', 1, 4.6, [obstacle(1.3, 1), obstacle(2.3, 1), obstacle(3.7, 2, 'overhead', 104, 72)]),

  pattern('d2-a', 2, 4.5, [obstacle(0.9, 1), obstacle(2.0, 2), obstacle(3.5, 1, 'overhead', 118, 72)]),
  pattern('d2-b', 2, 4.7, [obstacle(1.0, 2, 'overhead', 120, 72), obstacle(2.8, 1), obstacle(3.8, 3)]),
  pattern('d2-c', 2, 4.4, [obstacle(1.1, 1), obstacle(2.1, 1, 'overhead', 98, 72), obstacle(3.3, 2)]),
  pattern('d2-d', 2, 4.8, [obstacle(0.8, 2), obstacle(2.4, 2, 'overhead', 128, 72), obstacle(4.0, 1)]),

  pattern('d3-a', 3, 4.8, [obstacle(0.9, 2), obstacle(2.0, 1), obstacle(3.0, 3), obstacle(4.0, 1, 'overhead', 104, 72)]),
  pattern('d3-b', 3, 4.6, [obstacle(0.8, 1, 'overhead', 130, 72), obstacle(2.0, 2), obstacle(3.3, 3, 'overhead', 96, 72)]),
  pattern('d3-c', 3, 5.0, [obstacle(1.0, 3), obstacle(2.7, 1), obstacle(3.7, 2), obstacle(4.4, 1, 'overhead', 92, 72)]),
  pattern('d3-d', 3, 4.9, [obstacle(0.9, 2), obstacle(1.9, 2, 'overhead', 110, 72), obstacle(3.3, 1), obstacle(4.1, 3)]),

  pattern('d4-a', 4, 5.0, [obstacle(0.8, 3), obstacle(1.9, 2), obstacle(2.9, 1, 'overhead', 120, 72), obstacle(4.1, 3)]),
  pattern('d4-b', 4, 4.8, [obstacle(0.7, 2, 'overhead', 126, 72), obstacle(1.8, 3), obstacle(3.0, 2), obstacle(4.0, 1)]),
  pattern('d4-c', 4, 5.1, [obstacle(0.8, 1), obstacle(1.7, 3, 'overhead', 102, 72), obstacle(2.8, 2), obstacle(4.1, 3)]),
  pattern('d4-d', 4, 5.0, [obstacle(0.8, 2), obstacle(1.7, 1), obstacle(2.6, 3), obstacle(3.7, 2, 'overhead', 118, 72)]),

  pattern('d5-a', 5, 5.0, [obstacle(0.7, 3), obstacle(1.6, 2, 'overhead', 110, 72), obstacle(2.6, 3), obstacle(3.6, 1), obstacle(4.4, 2)]),
  pattern('d5-b', 5, 5.2, [obstacle(0.7, 2), obstacle(1.6, 3), obstacle(2.7, 1, 'overhead', 132, 72), obstacle(3.8, 3), obstacle(4.6, 2)]),
  pattern('d5-c', 5, 5.1, [obstacle(0.7, 3, 'overhead', 112, 72), obstacle(1.8, 2), obstacle(2.7, 3), obstacle(3.7, 1, 'overhead', 100, 72), obstacle(4.5, 3)]),
  pattern('d5-d', 5, 5.2, [obstacle(0.7, 1), obstacle(1.5, 3), obstacle(2.5, 2, 'overhead', 124, 72), obstacle(3.5, 3), obstacle(4.5, 2)]),
]);

function choose(pool, rng, excludedId = null) {
  const candidates = pool.filter((entry) => entry.id !== excludedId);
  const source = candidates.length ? candidates : pool;
  if (!source.length) return null;
  return source[Math.min(source.length - 1, Math.floor(rng() * source.length))];
}

function shuffleWithoutAdjacentRepeats(items, rng, previousId) {
  const source = [...items];
  const result = [];
  while (source.length) {
    const validIndexes = source
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.id !== (result.at(-1)?.id ?? previousId));
    const choices = validIndexes.length ? validIndexes : source.map((item, index) => ({ item, index }));
    const picked = choices[Math.min(choices.length - 1, Math.floor(rng() * choices.length))];
    result.push(picked.item);
    source.splice(picked.index, 1);
  }
  return result;
}

export class PatternDirector {
  constructor({ save, rng = Math.random }) {
    this.save = save;
    this.rng = rng;
    this.previousId = save.recentPatternIds.at(0) ?? null;
  }

  nextBatch(difficulty) {
    const level = Math.max(1, Math.min(5, Math.trunc(difficulty) || 1));
    const eligible = PATTERNS.filter((entry) => entry.difficulty <= level);
    const seenIds = new Set(this.save.seenPatternIds);
    const seen = eligible.filter((entry) => seenIds.has(entry.id));
    const unseen = eligible.filter((entry) => !seenIds.has(entry.id));
    const selected = [];

    if (seen.length && unseen.length) {
      let lastId = this.previousId;
      for (let index = 0; index < 8; index += 1) {
        const picked = choose(seen, this.rng, lastId);
        selected.push(picked);
        lastId = picked.id;
      }
      const noveltyPool = [...unseen];
      for (let index = 0; index < Math.min(2, noveltyPool.length); index += 1) {
        const picked = choose(noveltyPool, this.rng, lastId);
        selected.push(picked);
        noveltyPool.splice(noveltyPool.indexOf(picked), 1);
        lastId = picked.id;
      }
    }

    const recentIndex = new Map(this.save.recentPatternIds.map((id, index) => [id, index]));
    const fallback = [...eligible].sort((a, b) => (
      (recentIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER) - (recentIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER)
    ));
    let lastId = selected.at(-1)?.id ?? this.previousId;
    while (selected.length < 10) {
      const pool = unseen.length && !seen.length ? unseen : fallback;
      const picked = choose(pool, this.rng, lastId);
      selected.push(picked);
      lastId = picked.id;
    }

    const batch = shuffleWithoutAdjacentRepeats(selected, this.rng, this.previousId);
    for (const entry of batch) {
      if (!this.save.seenPatternIds.includes(entry.id)) this.save.seenPatternIds.push(entry.id);
      this.save.recentPatternIds = [entry.id, ...this.save.recentPatternIds.filter((id) => id !== entry.id)].slice(0, 50);
    }
    this.previousId = batch.at(-1)?.id ?? this.previousId;
    return batch;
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
        obstacle(3, 1, 'ground', 68, 82),
      ],
    };
  }
}
