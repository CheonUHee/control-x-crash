import { CONFIG } from './config.js';

const clampUpgradeLevel = (level) => Math.max(0, Math.min(4, Math.trunc(Number(level) || 0)));

export function difficultyForScore(score) {
  const safeScore = Math.max(0, Number(score) || 0);
  for (let index = CONFIG.difficulty.length - 1; index >= 0; index -= 1) {
    if (safeScore >= CONFIG.difficulty[index].min) return CONFIG.difficulty[index];
  }
  return CONFIG.difficulty[0];
}

export function goldForScore(score) {
  const safeScore = Math.max(0, Math.floor(Number(score) || 0));
  return Math.max(0, 25 + Math.floor((safeScore - 500) / 8));
}

export function destroyScore(projectileLevel, targetLevel) {
  const projectile = Math.trunc(Number(projectileLevel) || 0);
  const target = Math.trunc(Number(targetLevel) || 0);
  if (projectile < target || target < 1 || target > 3) {
    return { destroyed: false, score: 0 };
  }
  const baseScore = CONFIG.destroyPoints[target];
  return {
    destroyed: true,
    score: projectile === target ? Math.round(baseScore * 1.5) : baseScore,
  };
}

export function maxHpForLevel(level) {
  return 100 + clampUpgradeLevel(level) * 25;
}

export function holdSecondsForLevel(level) {
  return 3 + clampUpgradeLevel(level) * 0.5;
}

export function displayTenths(seconds) {
  const remaining = Math.max(0, Number(seconds) || 0);
  if (remaining === 0) return 0;
  return Math.ceil((remaining - Number.EPSILON) * 10) / 10;
}

export function upgradeCostForLevel(currentLevel) {
  const level = clampUpgradeLevel(currentLevel);
  return level >= 4 ? null : CONFIG.upgradeCosts[level];
}

export function purchaseUpgrade(save, track) {
  const key = track === 'hp' ? 'hpLevel' : track === 'hold' ? 'holdLevel' : null;
  if (!key) return { purchased: false, reason: 'invalid' };
  const level = clampUpgradeLevel(save[key]);
  const cost = upgradeCostForLevel(level);
  if (cost === null) return { purchased: false, reason: 'max' };
  if ((Number(save.gold) || 0) < cost) return { purchased: false, reason: 'insufficient' };
  save.gold -= cost;
  save[key] = level + 1;
  return { purchased: true, cost };
}
