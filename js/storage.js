const SAVE_KEY = 'cxc-save';
const SAVE_VERSION = 1;

export function createDefaultSettings() {
  return {
    muted: false,
    effectsVolume: 0.65,
    screenShake: true,
    reducedMotion: false,
  };
}

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    highScore: 0,
    gold: 0,
    hpLevel: 0,
    holdLevel: 0,
    seenPatternIds: [],
    recentPatternIds: [],
    tutorialComplete: false,
    settings: createDefaultSettings(),
  };
}

const safeInteger = (value, maximum = Number.MAX_SAFE_INTEGER) => {
  const number = Math.floor(Number(value) || 0);
  return Math.max(0, Math.min(maximum, number));
};

const stringList = (value) => (
  Array.isArray(value) ? [...new Set(value.filter((item) => typeof item === 'string'))] : []
);

function normalizeSave(value) {
  const source = value && typeof value === 'object' ? value : {};
  const defaults = createDefaultSave();
  const sourceSettings = source.settings && typeof source.settings === 'object' ? source.settings : {};
  return {
    version: SAVE_VERSION,
    highScore: safeInteger(source.highScore),
    gold: safeInteger(source.gold),
    hpLevel: safeInteger(source.hpLevel, 4),
    holdLevel: safeInteger(source.holdLevel, 4),
    seenPatternIds: stringList(source.seenPatternIds),
    recentPatternIds: stringList(source.recentPatternIds).slice(0, 50),
    tutorialComplete: Boolean(source.tutorialComplete),
    settings: {
      muted: typeof sourceSettings.muted === 'boolean' ? sourceSettings.muted : defaults.settings.muted,
      effectsVolume: Math.max(0, Math.min(1, Number(sourceSettings.effectsVolume ?? defaults.settings.effectsVolume))),
      screenShake: typeof sourceSettings.screenShake === 'boolean' ? sourceSettings.screenShake : defaults.settings.screenShake,
      reducedMotion: typeof sourceSettings.reducedMotion === 'boolean' ? sourceSettings.reducedMotion : defaults.settings.reducedMotion,
    },
  };
}

export function loadSave(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave();
    return normalizeSave(JSON.parse(raw));
  } catch {
    return createDefaultSave();
  }
}

export function writeSave(storage = globalThis.localStorage, save) {
  const normalized = normalizeSave(save);
  storage?.setItem(SAVE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function resetProgress(storage = globalThis.localStorage) {
  const current = loadSave(storage);
  const reset = createDefaultSave();
  reset.settings = current.settings;
  return writeSave(storage, reset);
}

export function resetSettings(storage = globalThis.localStorage) {
  const current = loadSave(storage);
  current.settings = createDefaultSettings();
  return writeSave(storage, current);
}

export { SAVE_KEY, SAVE_VERSION };
