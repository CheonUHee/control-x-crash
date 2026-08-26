import { CONFIG } from './config.js';
import { maxHpForLevel } from './progression.js';

export function isCuttable(timeToCollision, windowSeconds = CONFIG.cutWindowSeconds) {
  return Number.isFinite(timeToCollision) && timeToCollision >= 0 && timeToCollision <= windowSeconds;
}

export function resolveContact({ descending, previousBottom, top, normalY }) {
  const approachedFromAbove = previousBottom <= top + 8;
  return descending && approachedFromAbove && normalY < -0.5 ? 'top' : 'damage';
}

export function canTakeDamage(invulnerableSeconds) {
  return Number(invulnerableSeconds) <= 0;
}

export class Player {
  constructor({ hpLevel = 0 } = {}) {
    this.x = CONFIG.playerX;
    this.standingWidth = 64;
    this.standingHeight = 104;
    this.slideWidth = 94;
    this.slideHeight = 56;
    this.maxHp = maxHpForLevel(hpLevel);
    this.reset();
  }

  reset() {
    this.width = this.standingWidth;
    this.height = this.standingHeight;
    this.y = CONFIG.groundY - this.height;
    this.previousY = this.y;
    this.velocityY = 0;
    this.hp = this.maxHp;
    this.grounded = true;
    this.groundedOnTerrain = true;
    this.sliding = false;
    this.slideHeld = false;
    this.coyoteRemaining = CONFIG.coyoteSeconds;
    this.jumpBufferRemaining = 0;
    this.invulnerableRemaining = 0;
    this.storedLevel = null;
    this.storedShapeId = null;
    this.storedCells = null;
    this.storedCellSize = null;
    this.holdRemaining = 0;
  }

  get bottom() { return this.y + this.height; }
  get right() { return this.x + this.width; }
  get centerX() { return this.x + this.width / 2; }
  get centerY() { return this.y + this.height / 2; }
  get rect() { return { x: this.x, y: this.y, width: this.width, height: this.height }; }

  requestJump() {
    this.jumpBufferRemaining = CONFIG.jumpBufferSeconds;
  }

  setSlideHeld(held) {
    this.slideHeld = Boolean(held);
  }

  setGroundedOn(top) {
    this.y = top - this.height;
    this.velocityY = 0;
    this.grounded = true;
    this.groundedOnTerrain = false;
    this.coyoteRemaining = CONFIG.coyoteSeconds;
  }

  takeDamage(amount) {
    if (!canTakeDamage(this.invulnerableRemaining)) return false;
    this.hp = Math.max(0, this.hp - Math.max(0, Number(amount) || 0));
    this.invulnerableRemaining = CONFIG.invulnerabilitySeconds;
    return true;
  }

  heal(amount) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + Math.max(0, Number(amount) || 0));
    return this.hp - before;
  }

  storeObstacle(obstacle) {
    this.storedLevel = obstacle.level;
    this.storedShapeId = obstacle.shapeId ?? 'O';
    this.storedCells = obstacle.cells?.map(([x, y]) => [x, y]) ?? null;
    this.storedCellSize = obstacle.cellSize ?? CONFIG.obstacleCellSize;
  }

  clearStoredObstacle() {
    if (this.storedLevel === null) return null;
    const stored = {
      level: this.storedLevel,
      shapeId: this.storedShapeId ?? 'O',
      cells: this.storedCells?.map(([x, y]) => [x, y]) ?? null,
      cellSize: this.storedCellSize ?? CONFIG.obstacleCellSize,
    };
    this.storedLevel = null;
    this.storedShapeId = null;
    this.storedCells = null;
    this.storedCellSize = null;
    this.holdRemaining = 0;
    return stored;
  }

  update(deltaSeconds, surfaces = CONFIG.groundY) {
    const delta = Math.max(0, Math.min(0.05, Number(deltaSeconds) || 0));
    const floorY = typeof surfaces === 'number' ? surfaces : surfaces.floorY ?? CONFIG.groundY;
    const ceilingY = typeof surfaces === 'number' ? CONFIG.playTop : surfaces.ceilingY ?? CONFIG.playTop;
    this.previousY = this.y;
    if (this.grounded && this.groundedOnTerrain) this.y = floorY - this.height;
    this.invulnerableRemaining = Math.max(0, this.invulnerableRemaining - delta);
    this.jumpBufferRemaining = Math.max(0, this.jumpBufferRemaining - delta);

    if (this.grounded) this.coyoteRemaining = CONFIG.coyoteSeconds;
    else this.coyoteRemaining = Math.max(0, this.coyoteRemaining - delta);

    const canJump = this.grounded || this.coyoteRemaining > 0;
    if (this.jumpBufferRemaining > 0 && canJump) {
      const launchVelocity = -(4 * CONFIG.jumpHeight) / CONFIG.jumpDuration;
      this.velocityY = launchVelocity;
      this.grounded = false;
      this.groundedOnTerrain = false;
      this.coyoteRemaining = 0;
      this.jumpBufferRemaining = 0;
      this.exitSlide();
    }

    if (this.grounded && this.slideHeld) this.enterSlide();
    else if (!this.slideHeld) this.exitSlide();

    const gravity = (8 * CONFIG.jumpHeight) / (CONFIG.jumpDuration ** 2);
    this.y += this.velocityY * delta + 0.5 * gravity * delta ** 2;
    this.velocityY += gravity * delta;

    if (this.y < ceilingY) {
      this.y = ceilingY;
      this.velocityY = Math.max(0, this.velocityY);
    }

    if (this.bottom >= floorY) {
      this.y = floorY - this.height;
      this.velocityY = 0;
      this.grounded = true;
      this.groundedOnTerrain = true;
    } else {
      this.grounded = false;
    }
  }

  enterSlide() {
    if (this.sliding) return;
    const bottom = this.bottom;
    this.sliding = true;
    this.width = this.slideWidth;
    this.height = this.slideHeight;
    this.y = bottom - this.height;
  }

  exitSlide() {
    if (!this.sliding) return;
    const bottom = this.bottom;
    this.sliding = false;
    this.width = this.standingWidth;
    this.height = this.standingHeight;
    this.y = bottom - this.height;
  }
}
