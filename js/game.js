import { CONFIG } from './config.js';
import {
  destroyScore,
  difficultyForScore,
  displayTenths,
  goldForScore,
  holdSecondsForLevel,
} from './progression.js';
import { PatternDirector } from './patterns.js';
import { Player, isCuttable, resolveContact } from './player.js';
import { drawCrate, HealPickup, Obstacle, Projectile, rectsOverlap } from './entities.js';
import { sweepCompoundX } from './shapes.js';
import { TerrainField } from './terrain.js';
import { tutorialDiagramModel, TUTORIAL_STEPS } from './tutorial.js';

export function bufferIndicatorModel(player) {
  return {
    centerX: player.x - 34,
    centerY: player.y - 22,
    radius: 31,
    level: player.storedLevel,
    label: displayTenths(player.holdRemaining).toFixed(1),
  };
}

export function clipPlayfield(context) {
  context.beginPath();
  context.rect(0, CONFIG.playTop, CONFIG.width, CONFIG.playBottom - CONFIG.playTop);
  context.clip();
}

export class Game {
  constructor({ canvas, save, onEvent = () => {}, autoLoop = true }) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.canvas.width = CONFIG.width;
    this.canvas.height = CONFIG.height;
    this.save = save;
    this.onEvent = onEvent;
    this.autoLoop = autoLoop;
    this.patternDirector = new PatternDirector({ save });
    this.terrain = new TerrainField();
    this.player = new Player({ hpLevel: save.hpLevel });
    this.state = 'title';
    this.obstacles = [];
    this.projectiles = [];
    this.heals = [];
    this.particles = [];
    this.score = 0;
    this.rafId = null;
    this.lastTimestamp = null;
    this.elapsed = 0;
    this.screenShake = 0;
    this.resumeRemaining = 0;
    this.stateBeforePause = 'running';
    this.loop = this.loop.bind(this);
  }

  get difficulty() { return difficultyForScore(this.score); }
  get speed() { return CONFIG.baseSpeed * this.difficulty.speedFactor; }
  get holdLimit() { return holdSecondsForLevel(this.save.holdLevel) * this.difficulty.holdFactor; }
  get tutorialStep() { return TUTORIAL_STEPS[this.tutorialStepIndex] ?? null; }
  get tutorialStepId() { return this.tutorialStep?.id ?? null; }
  get tutorialStageId() { return this.tutorialStep?.stageId ?? null; }

  start({ firstRun = !this.save.tutorialComplete } = {}) {
    this.player = new Player({ hpLevel: this.save.hpLevel });
    this.obstacles = [];
    this.projectiles = [];
    this.heals = [];
    this.particles = [];
    this.terrain.reset();
    this.score = 0;
    this.nextRecoveryScore = CONFIG.recoveryInterval;
    this.currentPattern = null;
    this.patternBatch = [];
    this.patternIndex = 0;
    this.patternElapsed = 0;
    this.spawnIndex = 0;
    this.firstRun = Boolean(firstRun);
    this.tutorialStepIndex = 0;
    this.tutorialRetryRemaining = 0;
    this.tutorialElapsed = 0;
    this.tutorialActionSeen = false;
    this.tutorialAttemptFailed = false;
    this.tutorialObstacle = null;
    this.tutorialManualRelease = false;
    this.tutorialWorldFrozen = false;
    this.tutorialObservationRemaining = 0;
    this.state = firstRun ? 'tutorial' : 'running';
    this.onEvent('state', { state: this.state });
    if (firstRun) this.startTutorialStep();
    else this.onEvent('tutorialPrompt', { text: '' });
    if (this.autoLoop && this.rafId === null && typeof requestAnimationFrame === 'function') {
      this.lastTimestamp = null;
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  destroy() {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  loop(timestamp) {
    const delta = this.lastTimestamp === null ? 0 : Math.min(0.05, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    this.step(delta);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  }

  step(deltaSeconds) {
    const delta = Math.max(0, Math.min(0.05, Number(deltaSeconds) || 0));
    if (this.state === 'paused' || this.state === 'title' || this.state === 'gameOver') return;
    if (this.state === 'resumeCountdown') {
      this.resumeRemaining -= delta;
      this.onEvent('resumeTick', { value: Math.max(1, Math.ceil(this.resumeRemaining)) });
      if (this.resumeRemaining <= 0) {
        this.state = this.stateBeforePause;
        this.onEvent('state', { state: this.state });
      }
      return;
    }

    if (!(this.state === 'tutorial' && this.tutorialWorldFrozen)) this.elapsed += delta;
    if (this.state === 'tutorial') {
      if (this.stepTutorial(delta)) {
        this.emitHud();
        return;
      }
      if (this.tutorialWorldFrozen) {
        this.emitHud();
        return;
      }
      this.updateEntities(delta, false);
      this.evaluateTutorialStep();
      this.emitHud();
      return;
    }

    if (this.state === 'running') {
      this.stepRunning(delta);
      this.updateEntities(delta, true);
      this.emitHud();
    }
  }

  stepTutorial(delta) {
    if (this.tutorialRetryRemaining > 0) {
      this.tutorialRetryRemaining = Math.max(0, this.tutorialRetryRemaining - delta);
      if (this.tutorialRetryRemaining <= 0.0001) {
        this.tutorialRetryRemaining = 0;
        this.startTutorialStep();
      }
      return true;
    }
    if (this.tutorialStep?.kind === 'observation') {
      this.tutorialObservationRemaining = Math.max(0, this.tutorialObservationRemaining - delta);
      if (this.tutorialObservationRemaining <= 0.0001) {
        this.tutorialWorldFrozen = false;
        this.completeTutorialStep();
      }
      return true;
    }
    if (this.tutorialStep?.kind !== 'message') return false;
    this.tutorialElapsed += delta;
    if (this.tutorialElapsed + 0.0001 < this.tutorialStep.duration) return false;
    this.completeTutorialStep();
    return true;
  }

  startTutorialStep() {
    const step = this.tutorialStep;
    if (!step) {
      this.finishTutorial();
      return;
    }
    if (!step.preserveWorld) {
      this.obstacles = [];
      this.projectiles = [];
      this.heals = [];
    }
    if (!step.preserveStored) {
      this.player.storedLevel = null;
      this.player.holdRemaining = 0;
    }
    this.tutorialActionSeen = false;
    this.tutorialAttemptFailed = false;
    this.tutorialManualRelease = false;
    this.tutorialElapsed = 0;
    this.tutorialWorldFrozen = step.kind === 'observation';
    this.tutorialObservationRemaining = step.kind === 'observation' ? step.duration : 0;
    if (!step.preserveWorld) this.tutorialObstacle = null;
    if (step.spawn) {
      this.tutorialObstacle = Obstacle.fromSpawn(step.spawn);
      this.obstacles.push(this.tutorialObstacle);
    }
    if (step.kind === 'release-practice') {
      this.player.storedLevel = step.storedLevel;
      this.player.holdRemaining = 3;
      this.tutorialObstacle = Obstacle.fromSpawn({ level: step.targetLevel, placement: 'ground' });
      this.obstacles.push(this.tutorialObstacle);
    }
    this.onEvent('tutorialPrompt', { text: step.prompt });
  }

  evaluateTutorialStep() {
    if (this.tutorialRetryRemaining > 0) return;
    if (this.tutorialStep?.kind === 'jump-practice') {
      if (this.tutorialAttemptFailed) {
        this.retryTutorialStep('object-failure-practice');
        return;
      }
      const passedAllObstacles = this.obstacles.length > 0
        && this.obstacles.every((obstacle) => obstacle.right < this.player.x);
      if (passedAllObstacles) {
        if (this.tutorialActionSeen) this.completeTutorialStep();
        else this.retryTutorialStep('object-failure-practice');
      }
      return;
    }
    if (this.tutorialStep?.kind === 'release-practice') {
      const targetInvalid = !this.tutorialObstacle
        || this.tutorialObstacle.dead
        || !this.obstacles.includes(this.tutorialObstacle);
      const missedAfterRelease = this.tutorialManualRelease && this.projectiles.length === 0;
      const targetPassed = this.tutorialObstacle?.right < this.player.x;
      if (targetInvalid || missedAfterRelease || targetPassed) this.retryTutorialStep();
      return;
    }
    if (this.tutorialStep?.kind !== 'instruction') return;
    if (!this.tutorialObstacle || this.tutorialObstacle.dead || !this.obstacles.includes(this.tutorialObstacle)) {
      this.retryTutorialStep();
      return;
    }
    if (this.tutorialObstacle.right >= this.player.x) return;
    if (['jump', 'slide'].includes(this.tutorialStageId)) {
      if (this.tutorialActionSeen && !this.tutorialAttemptFailed) this.completeTutorialStep();
      else this.retryTutorialStep();
      return;
    }
    this.retryTutorialStep();
  }

  completeTutorialStep() {
    this.tutorialStepIndex += 1;
    if (this.tutorialStepIndex >= TUTORIAL_STEPS.length) {
      this.finishTutorial();
      return;
    }
    this.tutorialRetryRemaining = 0;
    this.startTutorialStep();
  }

  retryTutorialStep(stepId = this.tutorialStepId) {
    const stepIndex = TUTORIAL_STEPS.findIndex((step) => step.id === stepId);
    if (stepIndex < 0) return;
    this.tutorialStepIndex = stepIndex;
    this.tutorialRetryRemaining = 0.6;
    this.tutorialObstacle = null;
    this.obstacles = [];
    this.projectiles = [];
    this.onEvent('tutorialPrompt', { text: '다시 시도합니다' });
  }

  finishTutorial() {
    this.state = 'running';
    this.score = 0;
    this.obstacles = [];
    this.projectiles = [];
    this.heals = [];
    this.player.reset();
    this.onEvent('tutorialPrompt', { text: '' });
    this.onEvent('state', { state: 'running' });
    this.onEvent('tutorialComplete', {});
  }

  requestJump() {
    this.player.requestJump();
    if (
      this.state === 'tutorial'
      && (this.tutorialStageId === 'jump' || this.tutorialStepId === 'object-jump')
    ) this.tutorialActionSeen = true;
  }

  setSlideHeld(held) {
    this.player.setSlideHeld(held);
    if (held && this.state === 'tutorial' && this.tutorialStageId === 'slide') this.tutorialActionSeen = true;
  }

  isTutorialActionAllowed(action) {
    if (this.state !== 'tutorial') return true;
    if (action === 'space') {
      return ['cut', 'object-success-practice', 'object-failure-practice'].includes(this.tutorialStepId);
    }
    return true;
  }

  isTutorialHoldTimerFrozen() {
    return this.state === 'tutorial' && this.tutorialStep?.timer === 'frozen';
  }

  stepRunning(delta) {
    this.score += 10 * this.difficulty.speedFactor * delta;
    while (this.score >= this.nextRecoveryScore) {
      this.spawnRecovery(this.nextRecoveryScore);
      this.nextRecoveryScore += CONFIG.recoveryInterval;
    }
    this.stepPattern(delta);
  }

  stepPattern(delta) {
    if (!this.currentPattern) {
      if (!this.patternBatch.length || this.patternIndex >= this.patternBatch.length) {
        this.patternBatch = this.patternDirector.nextBatch(this.score);
        this.patternIndex = 0;
      }
      this.currentPattern = this.patternBatch[this.patternIndex];
      this.patternIndex += 1;
      this.patternElapsed = 0;
      this.spawnIndex = 0;
      if (this.currentPattern.terrain?.length) {
        this.terrain.enqueue(this.currentPattern.terrain, CONFIG.width, this.speed);
      }
    }
    this.patternElapsed += delta;
    while (
      this.spawnIndex < this.currentPattern.spawns.length
      && this.patternElapsed >= this.currentPattern.spawns[this.spawnIndex].at
    ) {
      const spawn = this.currentPattern.spawns[this.spawnIndex];
      const spawnX = CONFIG.width + 80 + (Number(spawn.xOffset) || 0);
      const surfaces = this.terrain.sample(spawnX);
      if (spawn.kind === 'heal') this.heals.push(new HealPickup({ x: spawnX, y: surfaces.floorY - 155 }));
      else this.obstacles.push(Obstacle.fromSpawn(spawn, spawnX, surfaces));
      this.spawnIndex += 1;
    }
    if (this.patternElapsed >= this.currentPattern.duration) this.currentPattern = null;
  }

  spawnRecovery(score) {
    this.obstacles = this.obstacles.filter((entry) => entry.x < CONFIG.width - 120);
    const recovery = this.patternDirector.createRecoveryPattern(score);
    const heal = recovery.spawns.find((spawn) => spawn.kind === 'heal');
    this.heals.push(new HealPickup({ x: CONFIG.width + 90, y: CONFIG.groundY - 155 }));
    this.onEvent('recoverySpawn', { score, heal });
  }

  updateEntities(delta, scoringEnabled) {
    const speed = this.speed;
    this.terrain.update(delta, speed);
    this.player.update(delta, this.terrain.sample(this.player.centerX));

    for (const obstacle of this.obstacles) obstacle.update(delta, speed);
    for (const projectile of this.projectiles) projectile.update(delta);
    for (const heal of this.heals) heal.update(delta, speed);
    for (const particle of this.particles) {
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.life -= delta;
    }

    this.resolveProjectileCollisions(scoringEnabled);
    this.resolveHealCollisions();
    this.resolvePlayerCollisions();

    if (this.player.storedLevel !== null && !this.isTutorialHoldTimerFrozen()) {
      this.player.holdRemaining -= delta;
      if (this.player.holdRemaining <= 0.0001 && this.state !== 'gameOver') this.releaseStored(true);
    }

    this.obstacles = this.obstacles.filter((entry) => !entry.dead && entry.right > -120);
    this.projectiles = this.projectiles.filter((entry) => !entry.dead && entry.x < CONFIG.width + 180);
    this.heals = this.heals.filter((entry) => !entry.dead && entry.x + entry.width > -80);
    this.particles = this.particles.filter((entry) => entry.life > 0);
  }

  resolveProjectileCollisions(scoringEnabled) {
    for (const projectile of this.projectiles) {
      if (projectile.dead) continue;
      const contact = this.obstacles
        .filter((obstacle) => !obstacle.dead)
        .map((obstacle) => ({ obstacle, contact: sweepCompoundX(projectile, obstacle) }))
        .filter((entry) => entry.contact)
        .sort((a, b) => a.contact.time - b.contact.time)[0];
      if (!contact) continue;
      const target = contact.obstacle;
      const result = destroyScore(projectile.level, target.level);
      projectile.dead = true;
      if (result.destroyed) {
        target.dead = true;
        if (scoringEnabled) this.score += result.score;
        this.spawnParticles(target.x + target.width / 2, target.y + target.height / 2, '#75fff1', 12);
        this.onEvent('sound', { name: 'destroy' });
        if (
          this.state === 'tutorial'
          && this.tutorialStepId === 'object-success-practice'
          && target === this.tutorialObstacle
          && this.tutorialManualRelease
        ) this.completeTutorialStep();
      } else {
        const failedX = contact.contact.movingX - 0.001;
        this.obstacles.push(new Obstacle({
          x: failedX,
          y: projectile.y,
          width: projectile.width,
          height: projectile.height,
          level: projectile.level,
          shapeId: projectile.shapeId,
          cells: projectile.cells,
          cellSize: projectile.cellSize,
          failedRelease: true,
        }));
        this.onEvent('sound', { name: 'fail' });
        if (
          this.state === 'tutorial'
          && this.tutorialStepId === 'object-failure-practice'
          && target === this.tutorialObstacle
          && this.tutorialManualRelease
        ) this.completeTutorialStep();
      }
    }
  }

  resolveHealCollisions() {
    for (const heal of this.heals) {
      if (!heal.dead && rectsOverlap(this.player.rect, heal.rect)) {
        heal.dead = true;
        const amount = this.player.heal(CONFIG.healAmount);
        this.spawnParticles(heal.x, heal.y, '#75ff9c', 10);
        this.onEvent('heal', { amount });
        this.onEvent('sound', { name: 'heal' });
      }
    }
  }

  resolvePlayerCollisions() {
    const previousBottom = this.player.previousY + this.player.height;
    for (const obstacle of this.obstacles) {
      if (obstacle.dead || !rectsOverlap(this.player.rect, obstacle.rect)) continue;
      const cells = obstacle.collisionRects
        .filter((cell) => rectsOverlap(this.player.rect, cell))
        .sort((a, b) => a.y - b.y);
      if (!cells.length) continue;
      const landingCell = cells.find((cell) => resolveContact({
        descending: this.player.velocityY >= 0,
        previousBottom,
        top: cell.y,
        normalY: previousBottom <= cell.y + 8 ? -1 : 0,
      }) === 'top');
      if (landingCell) {
        this.player.setGroundedOn(landingCell.y);
        continue;
      }
      if (this.state === 'tutorial') {
        this.tutorialAttemptFailed = true;
        continue;
      }
      if (this.player.takeDamage(obstacle.damage)) {
        this.screenShake = this.save.settings.screenShake ? 0.32 : 0;
        this.spawnParticles(this.player.centerX, this.player.centerY, '#ff557a', 9);
        this.onEvent('damage', { amount: obstacle.damage });
        this.onEvent('sound', { name: 'damage' });
        if (this.player.hp <= 0) {
          this.endRun();
          return;
        }
      }
    }
  }

  performAction() {
    if (!['tutorial', 'running'].includes(this.state)) return 'ignored';
    if (!this.isTutorialActionAllowed('space')) return 'ignored';
    if (this.player.storedLevel !== null) {
      if (this.state === 'tutorial' && this.tutorialStep?.kind === 'release-practice') {
        this.tutorialManualRelease = true;
      }
      this.releaseStored(false);
      return 'release';
    }
    const target = this.findCutTarget();
    if (!target) return 'miss';
    target.dead = true;
    this.player.storeObstacle(target);
    this.player.holdRemaining = this.state === 'tutorial' ? 3 : this.holdLimit;
    this.spawnParticles(target.x, target.y, '#75fff1', 8);
    this.onEvent('sound', { name: 'cut' });
    this.onEvent('cut', { level: target.level });
    this.obstacles = this.obstacles.filter((entry) => !entry.dead);
    if (this.state === 'tutorial' && this.tutorialStageId === 'cut') this.completeTutorialStep();
    return 'cut';
  }

  findCutTarget() {
    const candidates = this.obstacles
      .filter((entry) => !entry.dead && entry.x >= this.player.right)
      .map((entry) => ({ entry, time: (entry.x - this.player.right) / this.speed }))
      .filter(({ time }) => isCuttable(time))
      .sort((a, b) => a.time - b.time);
    return candidates[0]?.entry ?? null;
  }

  releaseStored(automatic) {
    const stored = this.player.clearStoredObstacle();
    if (!stored) return false;
    const projectile = new Projectile({
      x: this.player.right + 10,
      y: 0,
      level: stored.level,
      speed: this.speed * CONFIG.projectileSpeedFactor,
      shapeId: stored.shapeId,
      cells: stored.cells,
      cellSize: stored.cellSize,
    });
    projectile.y = this.player.centerY - projectile.height / 2;
    this.projectiles.push(projectile);
    this.onEvent('release', { level: stored.level, automatic });
    this.onEvent('sound', { name: 'release' });
    if (automatic && this.state === 'tutorial' && this.tutorialStepId === 'save-countdown') {
      this.completeTutorialStep();
    }
    return true;
  }

  pause() {
    if (!['tutorial', 'running'].includes(this.state)) return;
    this.stateBeforePause = this.state;
    this.state = 'paused';
    this.onEvent('state', { state: 'paused' });
  }

  resumeCountdown() {
    if (this.state !== 'paused') return;
    this.state = 'resumeCountdown';
    this.resumeRemaining = 3;
    this.onEvent('state', { state: 'resumeCountdown' });
  }

  endRun() {
    if (this.state === 'gameOver') return;
    this.state = 'gameOver';
    const finalScore = Math.max(0, Math.floor(this.score));
    const gold = goldForScore(finalScore);
    this.onEvent('gameOver', { score: finalScore, gold });
    this.onEvent('sound', { name: 'gameOver' });
  }

  emitHud() {
    this.onEvent('hud', {
      score: Math.floor(this.score),
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      storedLevel: this.player.storedLevel,
      holdDisplay: displayTenths(this.player.holdRemaining),
      difficulty: this.difficulty.level,
    });
  }

  spawnParticles(x, y, color, count) {
    if (this.save.settings.reducedMotion) return;
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count + Math.random() * 0.4;
      const speed = 80 + Math.random() * 180;
      this.particles.push({
        x, y, color,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.35,
      });
    }
  }

  render() {
    const context = this.context;
    if (!context?.save) return;
    this.screenShake = Math.max(0, this.screenShake - 0.016);
    const shake = this.screenShake > 0 ? Math.sin(this.elapsed * 90) * 8 * (this.screenShake / 0.32) : 0;
    context.save();
    context.fillStyle = '#020306';
    context.fillRect(0, 0, CONFIG.width, CONFIG.height);
    clipPlayfield(context);
    context.translate(shake, 0);
    this.drawBackground(context);
    const target = this.player.storedLevel === null ? this.findCutTarget() : null;
    for (const obstacle of this.obstacles) obstacle.draw(context, { targeted: obstacle === target });
    for (const heal of this.heals) heal.draw(context);
    for (const projectile of this.projectiles) projectile.draw(context);
    this.drawPlayer(context);
    for (const particle of this.particles) {
      context.globalAlpha = Math.min(1, particle.life * 2.5);
      context.fillStyle = particle.color;
      context.fillRect(particle.x, particle.y, 6, 6);
    }
    context.globalAlpha = 1;
    if (this.state === 'tutorial' && this.tutorialStep?.diagram) this.drawTutorialDiagram(context);
    context.restore();
  }

  drawTutorialDiagram(context) {
    const model = tutorialDiagramModel(this.tutorialStep?.diagram);
    if (!model) return;

    const panel = { x: CONFIG.width / 2 - 360, y: 190, width: 720, height: 235 };
    const crateSize = 82;
    context.save();
    context.fillStyle = 'rgba(4,15,25,.94)';
    context.strokeStyle = '#75fff1';
    context.lineWidth = 3;
    context.shadowColor = '#2affd5';
    context.shadowBlur = 20;
    context.fillRect(panel.x, panel.y, panel.width, panel.height);
    context.strokeRect(panel.x, panel.y, panel.width, panel.height);
    context.shadowBlur = 0;
    context.fillStyle = '#e7fffb';
    context.font = '800 24px ui-monospace, monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(model.title, CONFIG.width / 2, panel.y + 30);

    if (this.tutorialStep.diagram === 'hierarchy') {
      const centers = [CONFIG.width / 2 - 205, CONFIG.width / 2, CONFIG.width / 2 + 205];
      for (let index = 0; index < model.levels.length; index += 1) {
        const centerX = centers[index];
        drawCrate(context, {
          x: centerX - crateSize / 2,
          y: panel.y + 68,
          size: crateSize,
          level: model.levels[index],
          alpha: 1,
        });
        context.fillStyle = '#ffffff';
        context.font = '900 24px ui-monospace, monospace';
        context.fillText(String(model.levels[index]), centerX, panel.y + 174);
        if (index < model.operators.length) {
          context.fillStyle = '#75fff1';
          context.font = '900 42px ui-monospace, monospace';
          context.fillText(model.operators[index], (centers[index] + centers[index + 1]) / 2, panel.y + 110);
        }
      }
    } else {
      const centers = [CONFIG.width / 2 - 120, CONFIG.width / 2 + 120];
      for (let index = 0; index < model.levels.length; index += 1) {
        drawCrate(context, {
          x: centers[index] - crateSize / 2,
          y: panel.y + 65,
          size: crateSize,
          level: model.levels[index],
          alpha: 1,
        });
      }
      context.fillStyle = '#75fff1';
      context.font = '900 42px ui-monospace, monospace';
      context.fillText(model.operators[0], CONFIG.width / 2, panel.y + 105);
      context.fillStyle = '#ffdf75';
      context.font = '900 24px ui-monospace, monospace';
      context.fillText(model.scoreLabel, CONFIG.width / 2, panel.y + 190);
    }
    context.restore();
  }

  drawBackground(context) {
    const gradient = context.createLinearGradient(0, 0, 0, CONFIG.height);
    gradient.addColorStop(0, '#07111f');
    gradient.addColorStop(0.65, '#10233a');
    gradient.addColorStop(1, '#08121e');
    context.fillStyle = gradient;
    context.fillRect(0, 0, CONFIG.width, CONFIG.height);

    for (let layer = 0; layer < 3; layer += 1) {
      const spacing = 260 - layer * 45;
      const offset = -((this.elapsed * this.speed * (0.08 + layer * 0.05)) % spacing);
      context.globalAlpha = 0.12 + layer * 0.06;
      context.fillStyle = layer === 2 ? '#2c6985' : '#1b405d';
      for (let x = offset; x < CONFIG.width + spacing; x += spacing) {
        context.fillRect(x, 120 + layer * 65, 34 + layer * 12, 360 - layer * 40);
        context.fillRect(x - 30, 140 + layer * 65, 110, 18);
      }
    }
    context.globalAlpha = 1;

    this.terrain.draw(context);
  }

  drawPlayer(context) {
    const player = this.player;
    context.save();
    if (player.invulnerableRemaining > 0) context.globalAlpha = 0.45 + Math.sin(this.elapsed * 35) * 0.25;
    context.translate(player.x, player.y);
    context.fillStyle = '#d8e8ef';
    context.strokeStyle = '#75fff1';
    context.lineWidth = 3;
    context.shadowColor = '#2affd5';
    context.shadowBlur = player.storedLevel === null ? 8 : 18;
    if (player.sliding) {
      context.fillRect(16, 12, 62, 34);
      context.strokeRect(16, 12, 62, 34);
      context.fillStyle = '#ffcf5a';
      context.fillRect(70, 19, 16, 15);
    } else {
      context.beginPath();
      context.roundRect(17, 30, 36, 46, 8);
      context.fill();
      context.stroke();
      context.beginPath();
      context.arc(35, 17, 15, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.fillStyle = '#ffcf5a';
      context.fillRect(31, 13, 15, 7);
      const stride = player.grounded ? Math.sin(this.elapsed * 18) * 8 : 0;
      context.strokeStyle = '#c9dce5';
      context.lineWidth = 8;
      context.beginPath();
      context.moveTo(27, 73); context.lineTo(22 + stride, 101);
      context.moveTo(44, 73); context.lineTo(49 - stride, 101);
      context.moveTo(18, 39); context.lineTo(4, 65 + stride * 0.4);
      context.moveTo(52, 39); context.lineTo(65, 65 - stride * 0.4);
      context.stroke();
    }
    context.restore();
    if (player.storedLevel !== null) this.drawBufferIndicator(context);
  }

  drawBufferIndicator(context) {
    const { centerX, centerY, radius, level, label } = bufferIndicatorModel(this.player);
    context.save();
    context.fillStyle = 'rgba(4,15,25,.9)';
    context.strokeStyle = '#75fff1';
    context.lineWidth = 3;
    context.shadowColor = '#2affd5';
    context.shadowBlur = 18;
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    drawCrate(context, {
      x: centerX - 18,
      y: centerY - 18,
      size: 36,
      level,
      alpha: 1,
    });
    context.shadowBlur = 10;
    context.fillStyle = '#e7fffb';
    context.font = '800 20px ui-monospace, monospace';
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.fillText(label, centerX, centerY - radius - 7);
    context.restore();
  }
}
