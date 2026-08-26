export const TUTORIAL_MESSAGE_SECONDS = 2.5;
export const TUTORIAL_LONG_MESSAGE_SECONDS = 5;
export const TUTORIAL_OBSERVE_SECONDS = 1.2;

const TUTORIAL_DIAGRAMS = Object.freeze({
  hierarchy: Object.freeze({
    title: '장애물 레벨',
    levels: Object.freeze([1, 2, 3]),
    operators: Object.freeze(['<', '<']),
  }),
  bonus: Object.freeze({
    title: '동일 레벨 파괴 보너스',
    levels: Object.freeze([1, 1]),
    operators: Object.freeze(['=']),
    scoreLabel: '100 + 50% BONUS = 150',
  }),
});

export function tutorialDiagramModel(kind) {
  return TUTORIAL_DIAGRAMS[kind] ?? null;
}

const freezeStep = (step) => Object.freeze({
  ...step,
  spawn: step.spawn ? Object.freeze(step.spawn) : undefined,
});

export const TUTORIAL_STEPS = Object.freeze([
  { id: 'jump', stageId: 'jump', kind: 'instruction', prompt: '↑ 키를 눌러, 점프로 장애물을 넘으세요', action: 'jump', spawn: { level: 1, placement: 'ground' } },
  { id: 'slide', stageId: 'slide', kind: 'instruction', prompt: '↓ 키를 꾹 눌러, 슬라이딩으로 통과하세요', action: 'slide', spawn: { level: 1, placement: 'overhead' } },
  { id: 'cut', stageId: 'cut', kind: 'instruction', prompt: 'SPACE 바를 눌러, 가장 가까운 장애물을 잘라 저장하세요', action: 'cut', spawn: { level: 1, placement: 'ground' } },
  { id: 'save-explain', stageId: 'save', kind: 'message', prompt: '장애물은 3초 동안 저장할 수 있으며, 제한 시간이 지나면 장애물이 앞으로 방출됩니다.', duration: TUTORIAL_MESSAGE_SECONDS, timer: 'frozen', preserveStored: true },
  { id: 'save-countdown', stageId: 'save', kind: 'auto-release', prompt: '장애물은 3초 동안 저장할 수 있으며, 제한 시간이 지나면 장애물이 앞으로 방출됩니다.', timer: 'running', preserveStored: true },
  { id: 'object-intro', stageId: 'object', kind: 'message', prompt: '저장한 장애물은 방출하여 파괴할 수 있습니다.', duration: TUTORIAL_MESSAGE_SECONDS, diagram: 'hierarchy', preserveWorld: true },
  { id: 'object-success-rule', stageId: 'object', kind: 'message', prompt: '이때, 부딪히는 장애물의 레벨과 방출하는 장애물의 레벨이 같거나 낮으면,\n두 장애물은 파괴되고 점수를 획득합니다.', duration: TUTORIAL_LONG_MESSAGE_SECONDS, diagram: 'hierarchy' },
  { id: 'object-success-practice', stageId: 'object', kind: 'release-practice', prompt: '직접 시도해 보세요.', storedLevel: 1, targetLevel: 1, timer: 'frozen' },
  { id: 'object-failure-rule', stageId: 'object', kind: 'message', prompt: '반대로, 부딪히는 장애물의 레벨이 방출하는 장애물의 레벨보다 높으면,\n장애물은 파괴되지 않고 앞에 쌓이게 됩니다.', duration: TUTORIAL_LONG_MESSAGE_SECONDS, diagram: 'hierarchy' },
  { id: 'object-recovery-rule', stageId: 'object', kind: 'message', prompt: '이때는 앞에 쌓인 장애물을 다시 자르거나 점프로 넘어가세요.', duration: TUTORIAL_LONG_MESSAGE_SECONDS, diagram: 'hierarchy' },
  { id: 'object-failure-practice', stageId: 'object', kind: 'release-practice', prompt: '직접 시도해보세요.', storedLevel: 1, targetLevel: 2, timer: 'frozen' },
  { id: 'object-observe', stageId: 'object', kind: 'observation', prompt: '직접 시도해보세요.', duration: TUTORIAL_OBSERVE_SECONDS, preserveWorld: true },
  { id: 'object-jump', stageId: 'object', kind: 'jump-practice', prompt: '직접 시도해보세요.', action: 'jump', preserveWorld: true },
  { id: 'addinfo', stageId: 'addinfo', kind: 'message', prompt: '잘하셨습니다!\n동일한 레벨의 장애물이 파괴되면 보너스 점수가 있으니 이용해보세요.', duration: TUTORIAL_LONG_MESSAGE_SECONDS, diagram: 'bonus' },
].map(freezeStep));
