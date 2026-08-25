import { CONFIG } from './config.js';

export function rectsOverlap(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y;
}

const LEVEL_STYLES = Object.freeze({
  1: { fill: '#4bd8ff', edge: '#b7f4ff' },
  2: { fill: '#ffc857', edge: '#fff0b0' },
  3: { fill: '#ff557a', edge: '#ffc1cf' },
});

export class Obstacle {
  constructor({ x, y, width, height, level = 1, placement = 'ground', failedRelease = false }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.level = level;
    this.placement = placement;
    this.damage = CONFIG.damage[level];
    this.failedRelease = failedRelease;
    this.dead = false;
  }

  static fromSpawn(spawn, x = CONFIG.width + 80) {
    const width = spawn.width ?? 74;
    const height = spawn.height ?? 96;
    const placement = spawn.placement ?? 'ground';
    const y = placement === 'overhead'
      ? CONFIG.groundY - 205
      : CONFIG.groundY - height;
    return new Obstacle({ x, y, width, height, level: spawn.level ?? 1, placement });
  }

  get rect() { return { x: this.x, y: this.y, width: this.width, height: this.height }; }
  get right() { return this.x + this.width; }

  update(deltaSeconds, worldSpeed) {
    this.x -= worldSpeed * deltaSeconds;
  }

  draw(context, { targeted = false } = {}) {
    const style = LEVEL_STYLES[this.level];
    context.save();
    context.shadowColor = style.fill;
    context.shadowBlur = 14;
    context.fillStyle = style.fill;
    context.strokeStyle = style.edge;
    context.lineWidth = 3;

    context.beginPath();
    if (this.level === 1) {
      const radius = Math.min(18, this.width / 4, this.height / 4);
      context.roundRect(this.x, this.y, this.width, this.height, radius);
    } else if (this.level === 2) {
      context.moveTo(this.x + 12, this.y);
      context.lineTo(this.right - 12, this.y);
      context.lineTo(this.right, this.y + 18);
      context.lineTo(this.right - 8, this.y + this.height);
      context.lineTo(this.x + 8, this.y + this.height);
      context.lineTo(this.x, this.y + 18);
      context.closePath();
    } else {
      const spikes = 5;
      for (let index = 0; index <= spikes; index += 1) {
        const px = this.x + (this.width * index) / spikes;
        const py = index % 2 === 0 ? this.y + 12 : this.y;
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.lineTo(this.right, this.y + this.height);
      context.lineTo(this.x, this.y + this.height);
      context.closePath();
    }
    context.globalAlpha = this.failedRelease ? 0.82 : 0.95;
    context.fill();
    context.stroke();

    context.globalAlpha = 0.25;
    context.fillStyle = '#06121f';
    for (let y = this.y + 12; y < this.y + this.height; y += 16) {
      context.fillRect(this.x + 6, y, this.width - 12, 3);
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
  constructor({ x, y, level, speed }) {
    this.x = x;
    this.y = y;
    this.level = level;
    this.speed = speed;
    this.width = 58 + level * 8;
    this.height = 44 + level * 7;
    this.dead = false;
  }

  get rect() { return { x: this.x, y: this.y, width: this.width, height: this.height }; }

  update(deltaSeconds) {
    this.x += this.speed * deltaSeconds;
  }

  draw(context) {
    const style = LEVEL_STYLES[this.level];
    context.save();
    const trail = context.createLinearGradient(this.x - 110, 0, this.x + this.width, 0);
    trail.addColorStop(0, 'rgba(117,255,241,0)');
    trail.addColorStop(1, 'rgba(117,255,241,.65)');
    context.fillStyle = trail;
    context.fillRect(this.x - 110, this.y + this.height * 0.35, 115, this.height * 0.3);
    context.fillStyle = style.fill;
    context.strokeStyle = '#c9fff8';
    context.shadowColor = '#2affd5';
    context.shadowBlur = 18;
    context.lineWidth = 3;
    context.globalAlpha = 0.88;
    context.fillRect(this.x, this.y, this.width, this.height);
    context.strokeRect(this.x, this.y, this.width, this.height);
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
