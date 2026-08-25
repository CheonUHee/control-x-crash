import test from 'node:test';
import assert from 'node:assert/strict';
import { toneForSound } from '../js/audio.js';

test('every game sound maps to a finite audible envelope', () => {
  for (const name of ['jump', 'cut', 'release', 'destroy', 'fail', 'damage', 'heal', 'purchase', 'gameOver']) {
    const tone = toneForSound(name);
    assert.ok(Number.isFinite(tone.frequency));
    assert.ok(tone.frequency > 20);
    assert.ok(tone.duration > 0 && tone.duration <= 1);
    assert.ok(['sine', 'square', 'sawtooth', 'triangle'].includes(tone.type));
  }
});

test('unknown sound names use a quiet neutral fallback', () => {
  assert.deepEqual(toneForSound('unknown'), {
    frequency: 220,
    endFrequency: 220,
    duration: 0.08,
    type: 'sine',
    gain: 0.03,
  });
});
