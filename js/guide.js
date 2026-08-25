import { loadSave } from './storage.js';

const save = loadSave(globalThis.localStorage);
document.documentElement.dataset.reducedMotion = String(save.settings.reducedMotion);
