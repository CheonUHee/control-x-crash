# 커스텀 레벨 작성 가이드

직접 만든 레벨은 [`js/custom-patterns.js`](../js/custom-patterns.js)의 `return []` 안에 `pattern(...)`을 추가하면 자동으로 기존 패턴 목록에 합쳐집니다. `js/patterns.js`는 수정할 필요가 없습니다.

## 가장 빠른 작성법

`custom-patterns.js`에 들어 있는 주석 예제를 복사해 주석을 풀거나, 아래 코드를 `return [`과 `];` 사이에 붙여 넣으세요.

```js
pattern(
  'custom-my-first-level', // 중복되지 않는 ID
  3,                       // 난이도 표시값: 1~5
  5,                       // 패턴 길이(초)
  polyominoRun({
    at: 0.5,               // 첫 장애물 등장 시점(초)
    interval: 0.38,        // 장애물 사이 시간(초)
    shapes: ['I1', 'I2V', 'I3V', 'PLUS'],
    levels: [1, 2, 2, 3],
    placements: ['ground'],
  }),
  terrainFlow([
    { duration: 1, floorOffset: -36 },
    { duration: 1, floorOffset: 0 },
  ]),
  { unlockScore: 1200, family: 'custom' },
),
```

저장한 뒤 게임을 새로고침하면 1200점부터 이 패턴이 후보에 포함됩니다. `unlockScore`는 실제 등장 점수이고, 두 번째 인자인 난이도 숫자는 분류·표시용입니다.

## 블록과 배치 값

- 모양: `I1`, `I2H`, `I2V`, `I3H`, `I3V`, `O`, `L`, `J`, `T`, `PLUS`
- 레벨: `1`, `2`, `3`
- 배치: `ground`는 바닥, `overhead`는 천장
- `at`: 패턴 시작부터 첫 장애물까지의 초
- `interval`: 다음 장애물까지의 초. 값을 줄일수록 블록이 촘촘해집니다.

`shapes`, `levels`, `placements`의 길이가 달라도 짧은 배열은 처음부터 반복됩니다. 예를 들어 `levels: [1, 2]`는 장애물 레벨을 1, 2, 1, 2 순서로 배치합니다.

## 사용할 수 있는 생성기

- `polyominoRun(...)`: 모양·레벨·상하 배치를 순서대로 반복합니다.
- `equalizer(...)`: 세로 블록 높이를 파형처럼 이어 붙입니다.
- `staircaseBreach(...)`: 틈 없는 계단형 절단·방출 구간을 만듭니다.
- `breachSequence(...)`: 탄약 역할 장애물과 표적 장애물을 순서대로 만듭니다.
- `terrainFlow(...)`: 바닥 높이와 천장 높이를 시간에 따라 바꿉니다.

여러 생성기를 한 패턴에 합치려면 전개 문법을 사용합니다.

```js
[
  ...equalizer({ at: 0.5, heights: [1, 2, 3, 2, 1], level: 2 }),
  ...polyominoRun({ at: 2.8, shapes: ['PLUS', 'T'], levels: [2, 3] }),
]
```

## 지형 작성

`floorOffset`은 기본 바닥에서의 픽셀 차이입니다. 음수면 바닥이 위로 올라갑니다. `ceilingOffset`은 기본 천장에서의 픽셀 차이이며 양수면 천장이 내려옵니다.

```js
terrainFlow([
  { duration: 0.8, floorOffset: -48 },
  { duration: 1.2, floorOffset: -48, ceilingOffset: 50 },
  { duration: 0.8, floorOffset: 0, ceilingOffset: 0 },
])
```

엔진은 지나치게 급한 경사를 완화하고 마지막 지형을 기본 높이로 되돌립니다. 플레이 가능성까지 자동 보장하지는 않으므로, 새 패턴은 지정한 `unlockScore` 근처에서 직접 플레이해 확인하세요. 패턴 `duration`은 마지막 장애물의 등장 시점보다 길게 잡는 것이 안전합니다.

## 확인

문법과 기존 규칙이 깨지지 않았는지는 다음 명령으로 확인합니다.

```powershell
npm test
```
