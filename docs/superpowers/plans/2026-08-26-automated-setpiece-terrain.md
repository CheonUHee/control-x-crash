# Automated Setpiece Terrain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 중앙 플레이 밴드 안에서 짧은 점프로 복합 장애물을 잘라 저장하고 같은 도형으로 연쇄 파괴하는 자동 세트피스 시스템을 만든다.

**Architecture:** 지형은 독립적인 연속 높이 필드로, 장애물은 셀 마스크 기반 복합 엔티티로 모델링한다. 패턴 생성기는 수작업 모티프를 일반 스폰 배열과 지형 노드로 확장하며, 기존 `PatternDirector`와 게임 루프는 확장된 결과만 소비한다.

**Tech Stack:** 브라우저 Canvas 2D, 표준 JavaScript ES modules, CSS, Node.js `node:test`

**Spec:** `docs/superpowers/specs/2026-08-26-automated-setpiece-terrain-design.md`

## Global Constraints

- 캔버스는 1280×720이며 상·하단 블랙바는 각각 86px이다.
- 플레이 밴드는 `y=86..634`, 기본 바닥은 `y=560`이다.
- 점프 높이는 100px, 총 지속시간은 0.58초이다.
- 기본 셀 크기는 36px이며 표준 `O` 장애물은 72×72이다.
- 바닥은 끊기지 않고, 천장과 바닥 간격은 120px 이상이며 경사 절댓값은 0.35 이하이다.
- 복합 도형 전체가 하나의 레벨과 하나의 잘라내기 단위를 가진다.
- 외곽 사각형이 아니라 실제 셀의 최초 접촉에서 방출 레벨을 비교한다.
- 틈, 추락, 범용 맵 에디터, 완전 절차 생성, 자동 공략 AI는 만들지 않는다.

---

### Task 1: 짧은 점프 리듬

**Files:**
- Modify: `js/config.js:1-18`
- Modify: `tests/progression.test.mjs:75-82`
- Modify: `tests/entities.test.mjs:17-25`
- Modify: `tests/game.test.mjs:221-240`

**Interfaces:**
- Consumes: 기존 `Player.requestJump()`와 `Player.update(deltaSeconds, floorY)`
- Produces: `CONFIG.jumpHeight === 100`, `CONFIG.jumpDuration === 0.58`, `CONFIG.groundY === 560`, 플레이 밴드와 셀 크기 상수

- [ ] **Step 1: 점프 궤적 실패 테스트 작성**

`tests/progression.test.mjs`에 높이와 체공 시간을 실제 `Player`로 측정하는 테스트를 추가한다.

```js
test('jump clears one O block but returns within 0.58 seconds', () => {
  const player = new Player({ hpLevel: 0 });
  const startY = player.y;
  let minimumY = startY;
  let elapsed = 0;
  player.requestJump();

  while (elapsed < 1 && (elapsed === 0 || !player.grounded)) {
    player.update(0.01);
    elapsed += 0.01;
    minimumY = Math.min(minimumY, player.y);
  }

  const rise = startY - minimumY;
  assert.ok(rise >= 98 && rise <= 102);
  assert.ok(rise > 72);
  assert.ok(rise < 108);
  assert.ok(elapsed >= 0.56 && elapsed <= 0.61);
});
```

- [ ] **Step 2: 테스트가 기존 170px/0.82초 설정 때문에 실패하는지 확인**

Run: `node --test tests/progression.test.mjs`

Expected: FAIL; `rise`가 약 170이고 `elapsed`가 약 0.82이다.

- [ ] **Step 3: 점프와 기준 바닥 설정 변경**

`js/config.js`에서 다음 상수를 변경하고 플레이 밴드 상수를 추가한다.

```js
playTop: 86,
playBottom: 634,
groundY: 560,
jumpHeight: 100,
jumpDuration: 0.58,
obstacleCellSize: 36,
```

기존 테스트 중 지면 좌표 자체를 계약으로 검사하는 두 곳은 `610`을 `560`으로 변경한다. 장애물 크기 기대값은 Task 3 전까지 88×88로 유지한다.

- [ ] **Step 4: 점프 테스트와 전체 회귀 테스트 실행**

Run: `node --test tests/progression.test.mjs && npm test`

Expected: PASS. 기존 장애물 수치에 의존해 실패하는 테스트는 다음 태스크의 RED 입력으로 남긴다.

- [ ] **Step 5: 커밋**

```bash
git add js/config.js tests/progression.test.mjs tests/entities.test.mjs tests/game.test.mjs
git commit -m "feat: tighten jump rhythm"
```

---

### Task 2: 셀 도형 카탈로그와 정밀 충돌 기하

**Files:**
- Create: `js/shapes.js`
- Create: `tests/shapes.test.mjs`

**Interfaces:**
- Consumes: `CONFIG.obstacleCellSize`
- Produces:
  - `getShape(shapeId, cellSize?) -> { id, cells, cellSize, width, height }`
  - `entityCellRects(entity, xOverride?, yOverride?) -> Rect[]`
  - `compoundOverlap(a, b) -> boolean`
  - `sweepCompoundX(moving, target) -> null | { time, movingX }`
  - `shapeBoundaryEdges(shape) -> Array<{ x1, y1, x2, y2 }>`

- [ ] **Step 1: 도형 정규화와 빈 홈 테스트 작성**

`tests/shapes.test.mjs`를 만든다.

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compoundOverlap, entityCellRects, getShape, shapeBoundaryEdges, sweepCompoundX,
} from '../js/shapes.js';

test('catalog normalizes O and PLUS around occupied cells', () => {
  assert.deepEqual(getShape('O'), {
    id: 'O', cellSize: 36,
    cells: [[0, 0], [1, 0], [0, 1], [1, 1]],
    width: 72, height: 72,
  });
  assert.deepEqual(getShape('PLUS').cells, [
    [1, 0], [0, 1], [1, 1], [2, 1], [1, 2],
  ]);
  assert.equal(getShape('PLUS').width, 108);
  assert.equal(shapeBoundaryEdges(getShape('PLUS')).length, 12);
});

test('empty cells inside overlapping bounds do not collide', () => {
  const plus = { x: 0, y: 0, previousX: 0, ...getShape('PLUS') };
  const corner = {
    x: 72, y: 0, previousX: 72, cellSize: 36, width: 72, height: 108,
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
```

- [ ] **Step 2: 모듈 부재로 실패하는지 확인**

Run: `node --test tests/shapes.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `js/shapes.js`.

- [ ] **Step 3: 불변 도형 카탈로그 구현**

`js/shapes.js`에 다음 카탈로그를 만든다.

```js
const CATALOG = {
  I1: [[0, 0]],
  I2H: [[0, 0], [1, 0]],
  I2V: [[0, 0], [0, 1]],
  I3H: [[0, 0], [1, 0], [2, 0]],
  I3V: [[0, 0], [0, 1], [0, 2]],
  O: [[0, 0], [1, 0], [0, 1], [1, 1]],
  L: [[0, 0], [0, 1], [0, 2], [1, 2]],
  J: [[1, 0], [1, 1], [0, 2], [1, 2]],
  T: [[0, 0], [1, 0], [2, 0], [1, 1]],
  PLUS: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
};
```

모든 셀과 반환 모델을 동결한다. 알 수 없는 ID는 `O`로 대체한다. `entityCellRects`는 `cells`가 없는 레거시 엔티티에는 `[entity.rect]`를 반환한다. `shapeBoundaryEdges`는 각 셀의 상하좌우 중 이웃 셀이 없는 변만 반환한다.

- [ ] **Step 4: 셀 겹침과 수평 스윕 구현**

`compoundOverlap`은 외곽 사각형으로 먼저 거른 뒤 셀 사각형 쌍을 검사한다. `sweepCompoundX`는 각 수직 중첩 셀 쌍에 대해 이전 프레임의 상대 X와 현재 상대 X를 사용해 진입 시간을 구하고 가장 작은 `0..1` 값을 반환한다. 현재 프레임에 이미 셀이 겹친 경우도 누락하지 않는다.

```js
export function sweepCompoundX(moving, target) {
  const startRects = entityCellRects(moving, moving.previousX ?? moving.x);
  const endRects = entityCellRects(moving);
  const targetStart = entityCellRects(target, target.previousX ?? target.x);
  const targetEnd = entityCellRects(target);
  if (compoundOverlap(
    { ...moving, x: moving.previousX ?? moving.x },
    { ...target, x: target.previousX ?? target.x },
  )) return { time: 0, movingX: moving.previousX ?? moving.x };

  let earliest = null;
  for (let aIndex = 0; aIndex < startRects.length; aIndex += 1) {
    for (let bIndex = 0; bIndex < targetStart.length; bIndex += 1) {
      const a0 = startRects[aIndex];
      const a1 = endRects[aIndex];
      const b0 = targetStart[bIndex];
      const b1 = targetEnd[bIndex];
      if (!(a0.y < b0.y + b0.height && a0.y + a0.height > b0.y)) continue;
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
  if (earliest === null) return compoundOverlap(moving, target)
    ? { time: 1, movingX: moving.x }
    : null;
  const previousX = moving.previousX ?? moving.x;
  return { time: earliest, movingX: previousX + (moving.x - previousX) * earliest };
}
```

- [ ] **Step 5: 도형 테스트 통과 확인**

Run: `node --test tests/shapes.test.mjs`

Expected: PASS.

- [ ] **Step 6: 커밋**

```bash
git add js/shapes.js tests/shapes.test.mjs
git commit -m "feat: add polyomino collision geometry"
```

---

### Task 3: 복합 장애물 엔티티와 도형 보존 방출

**Files:**
- Modify: `js/entities.js:1-155`
- Modify: `js/player.js:32-49`
- Modify: `js/game.js:1-12, 170-193, 335-490`
- Modify: `tests/entities.test.mjs`
- Modify: `tests/game.test.mjs:196-240`

**Interfaces:**
- Consumes: `getShape`, `entityCellRects`, `shapeBoundaryEdges`, `compoundOverlap`, `sweepCompoundX`, 기존 `destroyScore`
- Produces:
  - `Obstacle.collisionRects`
  - `Projectile.collisionRects`
  - `Player.storeObstacle(obstacle)`
  - `Player.clearStoredObstacle() -> { level, shapeId, cellSize, cells } | null`
  - 도형을 보존하는 `Game.performAction()`과 `Game.releaseStored()`

- [ ] **Step 1: 엔티티 크기와 도형 보존 실패 테스트 작성**

`tests/entities.test.mjs`의 고정 88×88 기대값을 교체하고 다음 테스트를 추가한다.

```js
test('spawned obstacles use their occupied-cell geometry', () => {
  const square = Obstacle.fromSpawn({ level: 1, shape: 'O', placement: 'ground' }, 1300);
  const cross = Obstacle.fromSpawn({ level: 2, shape: 'PLUS', placement: 'ground' }, 1300);
  assert.deepEqual([square.width, square.height], [72, 72]);
  assert.deepEqual([cross.width, cross.height], [108, 108]);
  assert.equal(square.y + square.height, 560);
  assert.equal(cross.collisionRects.length, 5);
});
```

`tests/game.test.mjs`에 전체 도형 저장·방출 테스트를 추가한다.

```js
test('cut and release preserve the whole obstacle shape and level', () => {
  const game = new Game({ canvas: fakeCanvas(), save: createDefaultSave(), autoLoop: false });
  game.start({ firstRun: false });
  game.state = 'running';
  game.obstacles = [Obstacle.fromSpawn(
    { level: 2, shape: 'PLUS', placement: 'ground' }, game.player.right + game.speed * 0.3,
  )];

  assert.equal(game.performAction(), 'cut');
  assert.equal(game.player.storedLevel, 2);
  assert.equal(game.player.storedShapeId, 'PLUS');
  assert.equal(game.performAction(), 'release');
  assert.equal(game.projectiles[0].shapeId, 'PLUS');
  assert.equal(game.projectiles[0].collisionRects.length, 5);
});
```

- [ ] **Step 2: 기존 정사각형 구현 때문에 실패하는지 확인**

Run: `node --test tests/entities.test.mjs tests/game.test.mjs`

Expected: FAIL; `Obstacle.fromSpawn`이 shape를 무시하고 `Player`가 도형을 저장하지 않는다.

- [ ] **Step 3: `Obstacle`과 `Projectile`을 셀 모델로 확장**

두 클래스는 `shapeId`, `cells`, `cellSize`, 계산된 `width/height`, `previousX`를 가진다. `update()` 시작 시 `previousX = x`를 저장한다. `collisionRects`는 `entityCellRects(this)`를 반환한다. 그리기는 각 셀마다 기존 `drawCrate()`를 호출한 뒤 `shapeBoundaryEdges`의 노출 변을 레벨 색상으로 한 번 더 그려 전체 실루엣을 강조한다. 내부 공유 변에는 외곽 강조선을 추가하지 않는다.

`Obstacle.fromSpawn(spawn, x, surfaces)`의 기본 도형은 `O`이며 다음 배치를 사용한다.

```js
const model = getShape(spawn.shape ?? 'O', spawn.cellSize);
const floorY = surfaces?.floorY ?? CONFIG.groundY;
const ceilingY = surfaces?.ceilingY ?? CONFIG.playTop;
const y = placement === 'overhead' ? ceilingY : floorY - model.height;
```

- [ ] **Step 4: 플레이어 저장 상태 확장**

`Player.reset()`에 `storedShapeId`, `storedCells`, `storedCellSize`를 초기화한다. 튜토리얼이 직접 `storedLevel`만 설정하는 경우 `O`를 기본 도형으로 사용한다.

```js
storeObstacle(obstacle) {
  this.storedLevel = obstacle.level;
  this.storedShapeId = obstacle.shapeId ?? 'O';
  this.storedCells = obstacle.cells.map(([x, y]) => [x, y]);
  this.storedCellSize = obstacle.cellSize;
}
```

- [ ] **Step 5: 게임의 플레이어·투사체 충돌을 실제 셀로 전환**

- 플레이어 대 장애물은 외곽 후보 검사 뒤 `obstacle.collisionRects` 각각에 기존 `resolveContact`를 적용한다.
- 투사체 대 장애물은 `sweepCompoundX` 결과가 있는 후보 중 `time`이 가장 작은 대상을 선택한다.
- 강하거나 같은 투사체는 기존 점수 규칙으로 필드 도형 전체를 제거한다.
- 약한 투사체는 `contact.movingX - 0.001` 위치에서 동일 셀 모델을 가진 `failedRelease` 장애물로 전환한다.

- [ ] **Step 6: 엔티티와 게임 테스트 통과 확인**

Run: `node --test tests/shapes.test.mjs tests/entities.test.mjs tests/game.test.mjs`

Expected: PASS. 빈 홈 맞물림 테스트와 기존 튜토리얼 방출 테스트도 통과한다.

- [ ] **Step 7: 커밋**

```bash
git add js/entities.js js/player.js js/game.js tests/entities.test.mjs tests/game.test.mjs
git commit -m "feat: preserve polyominoes through cut and release"
```

---

### Task 4: 연속 바닥·천장 충돌 지형

**Files:**
- Create: `js/terrain.js`
- Create: `tests/terrain.test.mjs`
- Modify: `js/player.js:79-113`
- Modify: `js/game.js:24-80, 303-350, 629-666`
- Modify: `tests/progression.test.mjs`
- Modify: `tests/game.test.mjs`

**Interfaces:**
- Produces:
  - `new TerrainField({ baseFloorY?, baseCeilingY? })`
  - `TerrainField.reset()`
  - `TerrainField.enqueue(nodes, startX, speed)`
  - `TerrainField.update(deltaSeconds, speed)`
  - `TerrainField.sample(x) -> { floorY, ceilingY }`
  - `TerrainField.draw(context)`
- Changes: `Player.update(deltaSeconds, { floorY, ceilingY })`

- [ ] **Step 1: 보간·연속성·이동 실패 테스트 작성**

`tests/terrain.test.mjs`를 만든다.

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { TerrainField } from '../js/terrain.js';

test('terrain interpolates floor and ceiling without gaps', () => {
  const terrain = new TerrainField();
  terrain.enqueue([
    { at: 0, floorY: 560, ceilingY: 86 },
    { at: 1, floorY: 476, ceilingY: 126 },
    { at: 2, floorY: 560, ceilingY: 86 },
  ], 1280, 480);
  assert.deepEqual(terrain.sample(1520), { floorY: 518, ceilingY: 106 });
  assert.equal(terrain.sample(1760).floorY, 476);
  assert.equal(terrain.sample(2240).floorY, 560);
});

test('terrain nodes scroll with the world', () => {
  const terrain = new TerrainField();
  terrain.enqueue([{ at: 0, floorY: 560, ceilingY: 86 }], 1280, 480);
  terrain.update(0.5, 480);
  assert.equal(terrain.nodes[0].x, 1040);
});
```

- [ ] **Step 2: 모듈 부재로 실패하는지 확인**

Run: `node --test tests/terrain.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: `TerrainField` 최소 구현**

`sample(x)`는 정렬된 두 노드를 찾아 선형 보간하고, 범위 밖에서는 `{ floorY: CONFIG.groundY, ceilingY: CONFIG.playTop }`을 반환한다. `enqueue`는 `x = startX + node.at * speed`로 확장하며 시작과 끝 기본 노드를 보존한다. `update`는 모든 노드를 왼쪽으로 이동시키고 `x < -200`인 노드를 제거한다.

- [ ] **Step 4: 플레이어 바닥·천장 테스트 작성**

```js
test('player follows a rising floor and stops at a ceiling without damage', () => {
  const player = new Player({ hpLevel: 0 });
  player.update(0.016, { floorY: 530, ceilingY: 86 });
  assert.equal(player.bottom, 530);
  player.requestJump();
  for (let i = 0; i < 20; i += 1) player.update(0.01, { floorY: 530, ceilingY: 390 });
  assert.ok(player.y >= 390);
  assert.equal(player.hp, player.maxHp);
});
```

- [ ] **Step 5: 플레이어 표면 옵션 구현**

`Player.update`는 숫자 인수를 이전 API 호환용 바닥 높이로 처리하고, 객체이면 바닥과 천장을 모두 사용한다. 지면에 붙어 있던 프레임에는 새 `floorY`로 캐릭터를 운반한다. 점프 중 `y < ceilingY`이면 `y = ceilingY`, `velocityY = Math.max(0, velocityY)`로 처리한다.

- [ ] **Step 6: 게임 루프에 지형 연결**

- 생성자와 `start()`에서 `TerrainField`를 생성/초기화한다.
- 새 패턴을 선택할 때 `currentPattern.terrain`을 enqueue한다.
- `updateEntities`에서 지형을 먼저 이동하고 `terrain.sample(player.centerX)` 결과를 `player.update`에 넘긴다.
- 장애물 생성 시 `terrain.sample(CONFIG.width + 80)`을 `Obstacle.fromSpawn`에 넘긴다.
- `drawBackground`의 고정 평면을 제거하고 `terrain.draw(context)`를 호출한다.

- [ ] **Step 7: 지형·플레이어·게임 테스트 통과 확인**

Run: `node --test tests/terrain.test.mjs tests/progression.test.mjs tests/game.test.mjs`

Expected: PASS.

- [ ] **Step 8: 커밋**

```bash
git add js/terrain.js js/player.js js/game.js tests/terrain.test.mjs tests/progression.test.mjs tests/game.test.mjs
git commit -m "feat: add continuous collision terrain"
```

---

### Task 5: 반자동 세트피스 생성기와 촘촘한 패턴

**Files:**
- Modify: `js/patterns.js:1-40`
- Modify: `tests/patterns.test.mjs`
- Modify: `js/game.js:303-324`

**Interfaces:**
- Produces:
  - `terrainFlow(commands) -> FrozenTerrainNode[]`
  - `polyominoRun(options) -> FrozenSpawn[]`
  - `equalizer(options) -> FrozenSpawn[]`
  - `breachSequence(options) -> FrozenSpawn[]`
- Changes: 패턴 엔트리에 `terrain` 배열 추가

- [ ] **Step 1: 생성기 계약 실패 테스트 작성**

`tests/patterns.test.mjs`에 다음을 추가한다.

```js
import {
  PATTERNS, PatternDirector, breachSequence, equalizer, terrainFlow,
} from '../js/patterns.js';

test('terrain flow returns to its base height without gaps', () => {
  const nodes = terrainFlow([
    { duration: 0.8, floorOffset: -72, ceilingOffset: 36 },
    { duration: 0.8, floorOffset: 0, ceilingOffset: 0 },
  ]);
  assert.deepEqual(nodes[0], { at: 0, floorY: 560, ceilingY: 86 });
  assert.deepEqual(nodes.at(-1), { at: 1.6, floorY: 560, ceilingY: 86 });
  assert.ok(nodes.every((node) => node.floorY - node.ceilingY >= 120));
});

test('equalizer creates a dense visible wave', () => {
  const spawns = equalizer({ at: 0.5, heights: [1, 2, 3, 2, 1], interval: 0.34, level: 1 });
  assert.deepEqual(spawns.map((spawn) => spawn.shape), ['I1', 'I2V', 'I3V', 'I2V', 'I1']);
  assert.ok(spawns.every((spawn, index) => index === 0 || spawn.at - spawns[index - 1].at <= 0.35));
});

test('breach sequence always presents ammunition before its target', () => {
  const spawns = breachSequence({
    at: 0.6,
    pairs: [{ ammo: { shape: 'PLUS', level: 2 }, target: { shape: 'L', level: 1 } }],
  });
  assert.equal(spawns[0].role, 'ammo');
  assert.equal(spawns[1].role, 'target');
  assert.ok(spawns[1].at > spawns[0].at);
  assert.ok(spawns[1].at - spawns[0].at < 3);
});
```

- [ ] **Step 2: 내보내기 부재로 실패하는지 확인**

Run: `node --test tests/patterns.test.mjs`

Expected: FAIL because the generator exports do not exist.

- [ ] **Step 3: 생성기 구현**

- `terrainFlow`는 명령의 누적 duration으로 노드를 만들고 floor/ceiling을 설정 범위로 clamp한다. 마지막 명령이 기본 오프셋이 아니면 0.6초 복귀 노드를 덧붙인다.
- `polyominoRun`은 shapes/levels/placements 배열을 순환하며 `at + index * interval` 스폰을 만든다.
- `equalizer`는 높이 1/2/3을 `I1/I2V/I3V`로 매핑한다.
- `breachSequence`는 각 쌍마다 ammo와 target을 1.15초 간격으로 만들고 다음 쌍은 1.75초 뒤 시작한다.
- 반환 배열과 각 항목을 동결한다.

- [ ] **Step 4: 패턴 카탈로그를 생성기 조합으로 재작성**

난이도별 네 패턴과 총 20개라는 기존 계약은 유지한다.

- 난이도 1~2: `polyominoRun` 중심, 0.65~0.9초 간격
- 난이도 3: `equalizer` 2종 포함, 0.34~0.55초 간격
- 난이도 4~5: 두세 쌍의 `breachSequence` 포함
- 각 난이도에 최소 하나의 `terrainFlow` 경사 패턴 포함
- 모든 패턴은 지형 기본 높이로 끝나며 duration은 마지막 스폰 뒤 최소 0.6초 여유를 둔다.

- [ ] **Step 5: 게임이 패턴 시작 시 지형을 한 번만 enqueue하도록 연결**

`Game.stepPattern`에서 새 `currentPattern`을 선택하는 분기에만 다음을 호출한다.

```js
this.terrain.enqueue(this.currentPattern.terrain, CONFIG.width, this.speed);
```

- [ ] **Step 6: 패턴과 게임 테스트 통과 확인**

Run: `node --test tests/patterns.test.mjs tests/game.test.mjs`

Expected: PASS; 카탈로그 수, novelty 배치, 생성기 순서가 모두 유지된다.

- [ ] **Step 7: 커밋**

```bash
git add js/patterns.js js/game.js tests/patterns.test.mjs tests/game.test.mjs
git commit -m "feat: generate automated obstacle setpieces"
```

---

### Task 6: 중앙 플레이 밴드와 블랙바 렌더링

**Files:**
- Modify: `js/game.js:544-565, 629-666`
- Modify: `styles.css:76-99, 130-153`
- Modify: `tests/game.test.mjs`

**Interfaces:**
- Consumes: `CONFIG.playTop`, `CONFIG.playBottom`, `TerrainField.draw`
- Produces: `clipPlayfield(context)`, 화면 흔들림과 독립적인 상·하단 블랙바, 중앙 밴드 클리핑

- [ ] **Step 1: 플레이 밴드 설정 실패 테스트 작성**

`tests/game.test.mjs`에 클리핑 helper 계약을 추가한다.

```js
test('playfield clip leaves symmetric letterbox bars outside the world', () => {
  const calls = [];
  const context = {
    beginPath: () => calls.push(['beginPath']),
    rect: (...args) => calls.push(['rect', ...args]),
    clip: () => calls.push(['clip']),
  };
  clipPlayfield(context);
  assert.deepEqual(calls, [
    ['beginPath'], ['rect', 0, 86, 1280, 548], ['clip'],
  ]);
});
```

테스트 상단의 `game.js` named import에 `clipPlayfield`를 추가한다.

- [ ] **Step 2: 설정 import 부재 또는 렌더 계약 실패 확인**

Run: `node --test tests/game.test.mjs`

Expected: FAIL because `clipPlayfield` is not exported.

- [ ] **Step 3: 렌더 순서 변경**

다음 helper를 내보내고 `Game.render()`에서 사용한다. 렌더는 먼저 캔버스 전체를 검정으로 채운다. 그 다음 중앙 밴드로 clip한 내부 save/restore에서만 흔들림, 배경, 지형, 엔티티, 플레이어, 파티클을 그린다. 블랙바에는 흔들림을 적용하지 않는다.

```js
export function clipPlayfield(context) {
  context.beginPath();
  context.rect(0, CONFIG.playTop, CONFIG.width, CONFIG.playBottom - CONFIG.playTop);
  context.clip();
}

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
context.restore();
```

- [ ] **Step 4: HUD와 안내 위치 조정**

`styles.css`에서 HUD 높이가 86px 안에 들어오도록 패딩과 글자 크기를 줄인다. `.tutorial-prompt`는 `bottom: 92px`, `.pause-button`은 `bottom: 20px`로 두어 하단 바 안에 배치한다. 모바일 HUD 축소 규칙은 유지한다.

- [ ] **Step 5: 게임 테스트와 브라우저 수동 확인**

Run: `node --test tests/game.test.mjs && npm test`

Expected: PASS with no warnings.

수동 확인:

1. `index.html`을 브라우저에서 연다.
2. 상·하단 바가 같은 높이이고 월드가 중앙에서만 움직이는지 확인한다.
3. HUD가 상단 바, 일시정지가 하단 바에 완전히 들어가는지 확인한다.
4. 화면 흔들림 중 블랙바가 움직이지 않는지 확인한다.

- [ ] **Step 6: 커밋**

```bash
git add js/game.js styles.css tests/game.test.mjs
git commit -m "feat: frame gameplay with letterbox bars"
```

---

### Task 7: 통합 밸런스와 제출 검증

**Files:**
- Verify: `js/patterns.js`, `js/config.js`
- Verify: all `js/*.js`, `tests/*.mjs`, `index.html`, `styles.css`

**Interfaces:**
- Consumes: 앞선 모든 태스크의 공개 인터페이스
- Produces: 제출 가능한 통합 빌드

- [ ] **Step 1: 전체 자동 테스트 실행**

Run: `npm test`

Expected: 모든 테스트 PASS, uncaught error와 warning 없음.

- [ ] **Step 2: JavaScript 문법 검사**

Run: `Get-ChildItem js -Filter *.js | ForEach-Object { node --check $_.FullName }`

Expected: 출력 없이 exit code 0.

- [ ] **Step 3: 핵심 플레이 시나리오 수동 검증**

각 항목을 실제 플레이에서 확인한다.

1. 점프가 `O` 하나는 넘고 `I3V`는 넘지 못한다.
2. 평지에서 경사로 진입할 때 캐릭터가 튀거나 바닥에 빠지지 않는다.
3. `PLUS`가 `L/J`의 빈 홈에 들어갈 때 조기 충돌하지 않는다.
4. 레벨 2 방출체가 레벨 1 필드 도형 전체를 파괴한다.
5. 레벨 1 방출체가 레벨 2 도형과 닿으면 맞물린 마지막 안전 위치에 남는다.
6. 이퀄라이저 파형이 연속된 하나의 장면처럼 보인다.
7. 돌파 세트피스에서 잘라내기와 방출을 두 번 이상 반복할 수 있다.
8. 튜토리얼을 처음부터 끝까지 완료할 수 있다.

- [ ] **Step 4: 발견된 결함마다 재현 테스트부터 작성**

수동 검증 중 결함이 나오면 해당 모듈 테스트에 재현 사례를 먼저 추가하고 RED를 확인한 뒤 최소 수정한다. 테스트 없이 게임 코드만 조정하지 않는다.

- [ ] **Step 5: 최종 회귀 테스트**

Run: `npm test`

Expected: 모든 테스트 PASS.

- [ ] **Step 6: 작업 트리 상태 확인**

Run: `git status --short`

Expected: 사용자가 기존에 만든 `초기 기획안.md` 외에 미커밋 구현 파일이 없다.
