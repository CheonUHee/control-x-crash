import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compoundOverlap,
  entityCellRects,
  getShape,
  shapeBoundaryEdges,
  sweepCompoundX,
} from '../js/shapes.js';

test('catalog normalizes square and cross shapes to occupied cells', () => {
  assert.deepEqual(getShape('O'), {
    id: 'O',
    cellSize: 36,
    cells: [[0, 0], [1, 0], [0, 1], [1, 1]],
    width: 72,
    height: 72,
  });
  assert.deepEqual(getShape('PLUS').cells, [
    [1, 0], [0, 1], [1, 1], [2, 1], [1, 2],
  ]);
  assert.equal(getShape('PLUS').width, 108);
  assert.equal(shapeBoundaryEdges(getShape('PLUS')).length, 12);
});

test('unknown shapes fall back to the standard square', () => {
  assert.equal(getShape('unknown').id, 'O');
});

test('entity cells use the entity position and preserve empty holes', () => {
  const plus = { x: 10, y: 20, ...getShape('PLUS') };
  assert.deepEqual(entityCellRects(plus)[0], { x: 46, y: 20, width: 36, height: 36 });
  assert.equal(entityCellRects(plus).length, 5);
});

test('empty cells inside overlapping bounds do not collide', () => {
  const plus = { x: 0, y: 0, previousX: 0, ...getShape('PLUS') };
  const corner = {
    x: 72,
    y: 0,
    previousX: 72,
    cellSize: 36,
    width: 72,
    height: 108,
    cells: [[1, 0], [1, 1], [0, 2], [1, 2]],
  };
  assert.equal(compoundOverlap(plus, corner), false);
});

test('horizontal sweep returns the first occupied-cell contact', () => {
  const moving = { x: 108, previousX: 0, y: 0, ...getShape('PLUS') };
  const target = { x: 144, previousX: 144, y: 0, ...getShape('L') };
  const contact = sweepCompoundX(moving, target);
  assert.ok(contact);
  assert.ok(contact.time >= 0 && contact.time <= 1);
  assert.equal(compoundOverlap(
    { ...moving, x: contact.movingX - 0.001 }, target,
  ), false);
});
