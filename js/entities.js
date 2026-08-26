import { CONFIG } from './config.js';
import { entityCellRects, getShape, shapeBoundaryEdges } from './shapes.js';

export function rectsOverlap(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y;
}

const LEVEL_STYLES = Object.freeze({
  1: { fill: '#9a572f', edge: '#ffd1a1', detail: '#5d321d' },
  2: { fill: '#e89836', edge: '#ffe39a', detail: '#70451b' },
  3: { fill: '#9a45d4', edge: '#75fff1', detail: '#251242' },
});

export function drawCrate(context, { x, y, size, level, alpha = 0.96 }) {
  const style = LEVEL_STYLES[level] ?? LEVEL_STYLES[1];
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = style.fill;
  context.strokeStyle = style.edge;
  context.lineWidth = Math.max(2, size * 0.035);
  context.shadowColor = style.edge;
  context.shadowBlur = Math.max(6, size * 0.14);

  context.beginPath();
  if (level === 3) {
    const bevel = size * 0.14;
    context.moveTo(x + bevel, y);
    context.lineTo(x + size - bevel, y);
    context.lineTo(x + size, y + bevel);
    context.lineTo(x + size, y + size - bevel);
    context.lineTo(x + size - bevel, y + size);
    context.lineTo(x + bevel, y + size);
    context.lineTo(x, y + size - bevel);
    context.lineTo(x, y + bevel);
    context.closePath();
  } else {
    context.rect(x, y, size, size);
  }
  context.fill();
  context.stroke();

  context.shadowBlur = 0;
  context.strokeStyle = style.detail;
  context.lineWidth = Math.max(2, size * 0.055);
  if (level === 1) {
    const inset = size * 0.16;
    context.strokeRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
    context.beginPath();
    context.moveTo(x + inset, y + inset);
    context.lineTo(x + size - inset, y + size - inset);
    context.moveTo(x + size - inset, y + inset);
    context.lineTo(x + inset, y + size - inset);
    context.stroke();
  } else if (level === 2) {
    for (let offset = 0.2; offset < 0.9; offset += 0.18) {
      context.beginPath();
      context.moveTo(x + size * offset, y + size * 0.12);
      context.lineTo(x + size * offset, y + size * 0.88);
      context.stroke();
    }
    context.strokeRect(x + size * 0.08, y + size * 0.08, size * 0.84, size * 0.84);
  } else {
    context.strokeRect(x + size * 0.22, y + size * 0.22, size * 0.56, size * 0.56);
    context.fillStyle = style.edge;
    context.fillRect(x + size * 0.33, y + size * 0.43, size * 0.34, size * 0.14);
    context.strokeStyle = '#f1b8ff';
    context.beginPath();
    context.moveTo(x + size * 0.08, y + size * 0.5);
    context.lineTo(x + size * 0.22, y + size * 0.5);
    context.moveTo(x + size * 0.78, y + size * 0.5);
    context.lineTo(x + size * 0.92, y + size * 0.5);
    context.stroke();
  }
  context.restore();
}

export class Obstacle {
  constructor({
    x,
    y,
    width,
    height,
    level = 1,
    placement = 'ground',
    failedRelease = false,
    shapeId = null,
    cells = null,
    cellSize = CONFIG.obstacleCellSize,
  }) {
    this.x = x;
    this.y = y;
    this.previousX = x;
    this.shapeId = shapeId;
    this.cells = cells ? cells.map(([cellX, cellY]) => [cellX, cellY]) : null;
    this.cellSize = cellSize;
    this.width = width ?? (this.cells
      ? (Math.max(...this.cells.map(([cellX]) => cellX)) + 1) * this.cellSize
      : CONFIG.obstacleSize);
    this.height = height ?? (this.cells
      ? (Math.max(...this.cells.map(([, cellY]) => cellY)) + 1) * this.cellSize
      : CONFIG.obstacleSize);
    this.level = level;
    this.placement = placement;
    this.damage = CONFIG.damage[level];
    this.failedRelease = failedRelease;
    this.dead = false;
  }

  static fromSpawn(spawn, x = CONFIG.width + 80, surfaces = null) {
    const model = getShape(spawn.shape ?? 'O', spawn.cellSize);
    const width = model.width;
    const height = model.height;
    const placement = spawn.placement ?? 'ground';
    const floorY = surfaces?.floorY ?? CONFIG.groundY;
    const ceilingY = surfaces?.ceilingY ?? CONFIG.playTop;
    const y = placement === 'overhead'
      ? Math.max(ceilingY, floorY - CONFIG.overheadClearance - height)
      : floorY - height;
    return new Obstacle({
      x,
      y,
      width,
      height,
      level: spawn.level ?? 1,
      placement,
      shapeId: model.id,
      cells: model.cells,
      cellSize: model.cellSize,
    });
  }

  get rect() { return { x: this.x, y: this.y, width: this.width, height: this.height }; }
  get collisionRects() { return entityCellRects(this); }
  get right() { return this.x + this.width; }

  update(deltaSeconds, worldSpeed) {
    this.previousX = this.x;
    this.x -= worldSpeed * deltaSeconds;
  }

  draw(context, { targeted = false } = {}) {
    context.save();
    if (this.cells) {
      for (const cell of this.collisionRects) {
        drawCrate(context, {
          x: cell.x,
          y: cell.y,
          size: this.cellSize,
          level: this.level,
          alpha: this.failedRelease ? 0.8 : 0.96,
        });
      }
      const style = LEVEL_STYLES[this.level] ?? LEVEL_STYLES[1];
      context.strokeStyle = style.edge;
      context.lineWidth = 3;
      context.beginPath();
      for (const edge of shapeBoundaryEdges(this)) {
        context.moveTo(this.x + edge.x1, this.y + edge.y1);
        context.lineTo(this.x + edge.x2, this.y + edge.y2);
      }
      context.stroke();
    } else {
      drawCrate(context, {
        x: this.x,
        y: this.y,
        size: Math.min(this.width, this.height),
        level: this.level,
        alpha: this.failedRelease ? 0.8 : 0.96,
      });
    }

    if (targeted) {
      context.globalAlpha = 1;
      context.strokeStyle = '#75fff1';
      context.lineWidth = 4;
      context.setLineDash([9, 7]);
      context.shadowColor = '#2affd5';
      context.shadowBlur = 22;
      context.strokeRect(this.x - 8, this.y - 8, this.width + 16, this.height + 16);
    }
    context.restore();
  }
}

export class Projectile {
  constructor({
    x,
    y,
    level,
    speed,
    shapeId = null,
    cells = null,
    cellSize = CONFIG.obstacleCellSize,
  }) {
    this.x = x;
    this.y = y;
    this.previousX = x;
    this.level = level;
    this.speed = speed;
    const model = shapeId ? getShape(shapeId, cellSize) : null;
    this.shapeId = model?.id ?? null;
    this.cells = cells
      ? cells.map(([cellX, cellY]) => [cellX, cellY])
      : model?.cells.map(([cellX, cellY]) => [cellX, cellY]) ?? null;
    this.cellSize = model?.cellSize ?? cellSize;
    this.width = this.cells
      ? (Math.max(...this.cells.map(([cellX]) => cellX)) + 1) * this.cellSize
      : CONFIG.obstacleSize;
    this.height = this.cells
      ? (Math.max(...this.cells.map(([, cellY]) => cellY)) + 1) * this.cellSize
      : CONFIG.obstacleSize;
    this.dead = false;
  }

  get rect() { return { x: this.x, y: this.y, width: this.width, height: this.height }; }
  get collisionRects() { return entityCellRects(this); }

  update(deltaSeconds) {
    this.previousX = this.x;
    this.x += this.speed * deltaSeconds;
  }

  draw(context) {
    context.save();
    const trail = context.createLinearGradient(this.x - 110, 0, this.x + this.width, 0);
    trail.addColorStop(0, 'rgba(117,255,241,0)');
    trail.addColorStop(1, 'rgba(117,255,241,.65)');
    context.fillStyle = trail;
    context.fillRect(this.x - 110, this.y + this.height * 0.35, 115, this.height * 0.3);
    if (this.cells) {
      for (const cell of this.collisionRects) {
        drawCrate(context, { x: cell.x, y: cell.y, size: this.cellSize, level: this.level, alpha: 0.9 });
      }
    } else {
      drawCrate(context, { x: this.x, y: this.y, size: this.width, level: this.level, alpha: 0.9 });
    }
    context.restore();
  }
}

export class HealPickup {
  constructor({ x, y }) {
    this.x = x;
    this.y = y;
    this.width = 42;
    this.height = 42;
    this.dead = false;
    this.phase = 0;
  }

  get rect() { return { x: this.x, y: this.y, width: this.width, height: this.height }; }

  update(deltaSeconds, worldSpeed) {
    this.x -= worldSpeed * deltaSeconds;
    this.phase += deltaSeconds * 5;
  }

  draw(context) {
    const y = this.y + Math.sin(this.phase) * 6;
    context.save();
    context.translate(this.x + this.width / 2, y + this.height / 2);
    context.rotate(this.phase * 0.15);
    context.fillStyle = '#75ff9c';
    context.strokeStyle = '#e2ffe9';
    context.shadowColor = '#36ff73';
    context.shadowBlur = 20;
    context.lineWidth = 3;
    context.fillRect(-7, -20, 14, 40);
    context.fillRect(-20, -7, 40, 14);
    context.strokeRect(-7, -20, 14, 40);
    context.restore();
  }
}
