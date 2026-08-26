import { CONFIG } from './config.js';

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

export class TerrainField {
  constructor({ baseFloorY = CONFIG.groundY, baseCeilingY = CONFIG.playTop } = {}) {
    this.baseFloorY = baseFloorY;
    this.baseCeilingY = baseCeilingY;
    this.reset();
  }

  reset() {
    this.nodes = [];
  }

  enqueue(nodes, startX = CONFIG.width, speed = CONFIG.baseSpeed) {
    const safeSpeed = Math.max(1, Number(speed) || CONFIG.baseSpeed);
    for (const node of nodes ?? []) {
      const floorY = clamp(Number(node.floorY) || this.baseFloorY, CONFIG.playTop + 120, CONFIG.playBottom);
      const ceilingY = clamp(Number(node.ceilingY) || this.baseCeilingY, CONFIG.playTop, floorY - 120);
      const expanded = {
        x: startX + Math.max(0, Number(node.at) || 0) * safeSpeed,
        floorY,
        ceilingY,
      };
      const duplicateIndex = this.nodes.findIndex((entry) => Math.abs(entry.x - expanded.x) < 0.001);
      if (duplicateIndex >= 0) this.nodes[duplicateIndex] = expanded;
      else this.nodes.push(expanded);
    }
    this.nodes.sort((a, b) => a.x - b.x);
  }

  update(deltaSeconds, worldSpeed) {
    const distance = Math.max(0, Number(deltaSeconds) || 0) * Math.max(0, Number(worldSpeed) || 0);
    for (const node of this.nodes) node.x -= distance;
    const firstRetainedIndex = this.nodes.findIndex((node) => node.x >= -200);
    if (firstRetainedIndex < 0) this.nodes = [];
    else if (firstRetainedIndex > 0) this.nodes = this.nodes.slice(firstRetainedIndex - 1);
  }

  sample(x) {
    const targetX = Number(x) || 0;
    if (!this.nodes.length || targetX < this.nodes[0].x || targetX > this.nodes.at(-1).x) {
      return { floorY: this.baseFloorY, ceilingY: this.baseCeilingY };
    }
    if (targetX === this.nodes[0].x) {
      const { floorY, ceilingY } = this.nodes[0];
      return { floorY, ceilingY };
    }
    for (let index = 1; index < this.nodes.length; index += 1) {
      const right = this.nodes[index];
      if (targetX > right.x) continue;
      const left = this.nodes[index - 1];
      const span = right.x - left.x;
      const progress = span <= 0 ? 1 : (targetX - left.x) / span;
      return {
        floorY: left.floorY + (right.floorY - left.floorY) * progress,
        ceilingY: left.ceilingY + (right.ceilingY - left.ceilingY) * progress,
      };
    }
    return { floorY: this.baseFloorY, ceilingY: this.baseCeilingY };
  }

  draw(context) {
    const xValues = [
      0,
      ...this.nodes.filter((node) => node.x > 0 && node.x < CONFIG.width).map((node) => node.x),
      CONFIG.width,
    ].filter((value, index, values) => index === 0 || value !== values[index - 1]);
    const samples = xValues.map((x) => ({ x, ...this.sample(x) }));

    context.save();
    context.fillStyle = '#0a1826';
    context.strokeStyle = 'rgba(117,255,241,.38)';
    context.lineWidth = 3;

    context.beginPath();
    context.moveTo(0, CONFIG.playBottom);
    for (const point of samples) context.lineTo(point.x, point.floorY);
    context.lineTo(CONFIG.width, CONFIG.playBottom);
    context.closePath();
    context.fill();
    context.stroke();

    context.beginPath();
    context.moveTo(0, CONFIG.playTop);
    for (const point of samples) context.lineTo(point.x, point.ceilingY);
    context.lineTo(CONFIG.width, CONFIG.playTop);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }
}
