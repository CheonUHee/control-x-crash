import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultSave,
  loadSave,
  writeSave,
  resetProgress,
  resetSettings,
} from '../js/storage.js';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.get(key) ?? null; }
  setItem(key, value) { this.map.set(key, value); }
  removeItem(key) { this.map.delete(key); }
}

test('missing and corrupt saves recover to independent defaults', () => {
  const storage = new MemoryStorage();
  const first = loadSave(storage);
  first.gold = 999;
  assert.equal(loadSave(new MemoryStorage()).gold, 0);

  storage.setItem('cxc-save', '{bad');
  assert.deepEqual(loadSave(storage), createDefaultSave());
});

test('loaded saves clamp unsafe values and preserve valid progress', () => {
  const storage = new MemoryStorage();
  storage.setItem('cxc-save', JSON.stringify({
    version: 1,
    highScore: 1234,
    gold: -8,
    hpLevel: 99,
    holdLevel: 2,
    seenPatternIds: ['d1-a', 7],
    recentPatternIds: ['d1-a'],
    tutorialComplete: true,
    settings: { muted: true, effectsVolume: 7, screenShake: false, reducedMotion: true },
  }));
  const save = loadSave(storage);
  assert.equal(save.highScore, 1234);
  assert.equal(save.gold, 0);
  assert.equal(save.hpLevel, 4);
  assert.equal(save.holdLevel, 2);
  assert.deepEqual(save.seenPatternIds, ['d1-a']);
  assert.equal(save.settings.effectsVolume, 1);
});

test('progress and settings reset independently', () => {
  const storage = new MemoryStorage();
  const save = createDefaultSave();
  save.gold = 500;
  save.highScore = 9000;
  save.settings.muted = true;
  writeSave(storage, save);

  const progressReset = resetProgress(storage);
  assert.equal(progressReset.gold, 0);
  assert.equal(progressReset.highScore, 0);
  assert.equal(progressReset.settings.muted, true);

  progressReset.gold = 300;
  writeSave(storage, progressReset);
  const settingsReset = resetSettings(storage);
  assert.equal(settingsReset.gold, 300);
  assert.deepEqual(settingsReset.settings, createDefaultSave().settings);
});
