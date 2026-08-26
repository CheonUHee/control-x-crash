import { CONFIG } from './config.js';

const freezeCells = (cells) => Object.freeze(cells.map(([x, y]) => Object.freeze([x, y])));

const CATALOG = Object.freeze({
  I1: freezeCells([[0, 0]]),
  I2H: freezeCells([[0, 0], [1, 0]]),
  I2V: freezeCells([[0, 0], [0, 1]]),
  I3H: freezeCells([[0, 0], [1, 0], [2, 0]]),
  I3V: freezeCells([[0, 0], [0, 1], [0, 2]]),
  O: freezeCells([[0, 0], [1, 0], [0, 1], [1, 1]]),
  L: freezeCells([[0, 0], [0, 1], [0, 2], [1, 2]]),
  J: freezeCells([[1, 0], [1, 1], [0, 2], [1, 2]]),
  T: freezeCells([[0, 0], [1, 0], [2, 0], [1, 1]]),
  PLUS: freezeCells([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]),
});

const overlaps = (a, b) => a.x < b.x + b.width
  && a.x + a.width > b.x
  && a.y < b.y + b.height
  && a.y + a.height > b.y;

export function getShape(shapeId = 'O', cellSize = CONFIG.obstacleCellSize) {
  const id = Object.hasOwn(CATALOG, shapeId) ? shapeId : 'O';
  const cells = CATALOG[id];
  const safeCellSize = Math.max(1, Number(cellSize) || CONFIG.obstacleCellSize);
  const widthCells = Math.max(...cells.map(([x]) => x)) + 1;
  const heightCells = Math.max(...cells.map(([, y]) => y)) + 1;
  return Object.freeze({
    id,
    cellSize: safeCellSize,
    cells,
    width: widthCells * safeCellSize,
    height: heightCells * safeCellSize,
  });
}

export function entityCellRects(entity, xOverride = entity.x, yOverride = entity.y) {
  if (!Array.isArray(entity.cells) || !entity.cells.length || !entity.cellSize) {
    return [{ x: xOverride, y: yOverride, width: entity.width, height: entity.height }];
  }
  return entity.cells.map(([cellX, cellY]) => ({
    x: xOverride + cellX * entity.cellSize,
    y: yOverride + cellY * entity.cellSize,
    width: entity.cellSize,
    height: entity.cellSize,
  }));
}

export function compoundOverlap(a, b) {
  if (!overlaps(a, b)) return false;
  const aRects = entityCellRects(a);
  const bRects = entityCellRects(b);
  return aRects.some((aRect) => bRects.some((bRect) => overlaps(aRect, bRect)));
}

export function shapeBoundaryEdges(shape) {
  const occupied = new Set(shape.cells.map(([x, y]) => `${x},${y}`));
  const size = shape.cellSize;
  const edges = [];
  for (const [x, y] of shape.cells) {
    const left = x * size;
    const top = y * size;
    if (!occupied.has(`${x},${y - 1}`)) edges.push({ x1: left, y1: top, x2: left + size, y2: top });
    if (!occupied.has(`${x + 1},${y}`)) edges.push({ x1: left + size, y1: top, x2: left + size, y2: top + size });
    if (!occupied.has(`${x},${y + 1}`)) edges.push({ x1: left + size, y1: top + size, x2: left, y2: top + size });
    if (!occupied.has(`${x - 1},${y}`)) edges.push({ x1: left, y1: top + size, x2: left, y2: top });
  }
  return edges;
}

const verticalOverlap = (a, b) => a.y < b.y + b.height && a.y + a.height > b.y;

export function sweepCompoundX(moving, target) {
  const movingStartX = moving.previousX ?? moving.x;
  const targetStartX = target.previousX ?? target.x;
  const movingAtStart = { ...moving, x: movingStartX };
  const targetAtStart = { ...target, x: targetStartX };
  if (compoundOverlap(movingAtStart, targetAtStart)) return { time: 0, movingX: movingStartX };

  const startRects = entityCellRects(moving, movingStartX);
  const endRects = entityCellRects(moving);
  const targetStartRects = entityCellRects(target, targetStartX);
  const targetEndRects = entityCellRects(target);
  let earliest = null;

  for (let movingIndex = 0; movingIndex < startRects.length; movingIndex += 1) {
    for (let targetIndex = 0; targetIndex < targetStartRects.length; targetIndex += 1) {
      const a0 = startRects[movingIndex];
      const a1 = endRects[movingIndex];
      const b0 = targetStartRects[targetIndex];
      const b1 = targetEndRects[targetIndex];
      if (!verticalOverlap(a0, b0)) continue;
      const relativeDx = (a1.x - a0.x) - (b1.x - b0.x);
      if (relativeDx === 0) continue;
      const distance = relativeDx > 0
        ? b0.x - (a0.x + a0.width)
        : (b0.x + b0.width) - a0.x;
      const time = distance / relativeDx;
      if (time < 0 || time > 1 || (earliest !== null && time >= earliest)) continue;
      earliest = time;
    }
  }

  if (earliest === null) {
    return compoundOverlap(moving, target) ? { time: 1, movingX: moving.x } : null;
  }
  return {
    time: earliest,
    movingX: movingStartX + (moving.x - movingStartX) * earliest,
  };
}
