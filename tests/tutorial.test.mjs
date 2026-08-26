import test from 'node:test';
import assert from 'node:assert/strict';
import * as tutorialModule from '../js/tutorial.js';

test('the hierarchy diagram presents all obstacle levels in ascending order', () => {
  assert.equal(typeof tutorialModule.tutorialDiagramModel, 'function');
  assert.deepEqual(tutorialModule.tutorialDiagramModel('hierarchy'), {
    title: '장애물 레벨',
    levels: [1, 2, 3],
    operators: ['<', '<'],
  });
});

test('the bonus diagram compares equal levels and explains the added score', () => {
  assert.equal(typeof tutorialModule.tutorialDiagramModel, 'function');
  assert.deepEqual(tutorialModule.tutorialDiagramModel('bonus'), {
    title: '동일 레벨 파괴 보너스',
    levels: [1, 1],
    operators: ['='],
    scoreLabel: '100 + 50% BONUS = 150',
  });
});
