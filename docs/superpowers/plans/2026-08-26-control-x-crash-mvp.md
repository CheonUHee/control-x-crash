# Control X Crash MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2026-08-26 23:59 KST까지 GitHub Pages에서 즉시 실행되는 `Control X Crash` 해커톤 MVP를 완성한다.

**Architecture:** 메뉴와 안내는 시맨틱 HTML/CSS로 만들고 실제 플레이는 1280×720 논리 해상도의 Canvas 2D로 렌더링한다. 점수·골드·난도·저장·패턴 선택은 Canvas와 분리된 ES Module 순수 로직으로 구현해 Node 내장 테스트 러너로 검증한다.

**Tech Stack:** HTML5, CSS3, JavaScript ES Modules, Canvas 2D, Web Audio API, Node.js 24 `node:test`, GitHub Pages

**Spec:** `docs/superpowers/specs/2026-08-26-control-x-crash-design.md`

## Global Constraints

- 외부 런타임 의존성과 빌드 과정 없이 정적 파일만으로 실행한다.
- 논리 해상도는 1280×720이며 화면비를 유지한다.
- 데스크톱 키보드 `↑`, `↓`, `Space`, `Esc`/`P`를 지원한다.
- Chrome·Edge·Firefox 최신 버전을 우선 지원하며 60fps를 목표로 한다.
- 모든 밸런스 값은 `js/config.js` 한 곳에서 조정 가능해야 한다.
- 진행 데이터와 환경설정은 `localStorage`에서 독립적으로 초기화할 수 있어야 한다.
- 실제 3D, 온라인 순위표, 모바일 입력, 외부 서버는 구현하지 않는다.

## File Map

- `package.json`: ES Module 및 테스트 명령
- `index.html`: 타이틀·게임 Canvas·HUD·결과·정비실·설정
- `guide.html`: 비대화형 조작 안내와 CSS 애니메이션
- `styles.css`: 공통 레이아웃, SF 테마, 반응형 UI, 모션 감소
- `js/config.js`: 밸런스와 기능 플래그
- `js/progression.js`: 점수·골드·난도·강화·상성 순수 함수
- `js/storage.js`: 버전된 로컬 저장, 초기화, 손상 복구
- `js/patterns.js`: 20개 패턴과 8:2 패턴 계승 디렉터
- `js/player.js`: 점프·슬라이딩·코요테·입력 버퍼·피격 상태
- `js/entities.js`: 장애물·회복 아이템·방출 투사체
- `js/game.js`: 상태 머신, 메인 루프, 충돌, 렌더링
- `js/ui.js`: DOM 화면·HUD·정비실·결과·설정 제어
- `js/main.js`: 앱 초기화와 입력 연결
- `tests/progression.test.mjs`: 수치·상성 경계 테스트
- `tests/storage.test.mjs`: 저장·초기화·손상 복구 테스트
- `tests/patterns.test.mjs`: 8:2 계승·연속 중복·소진 테스트

---

### Task 1: Pure Progression Rules and Test Harness

**Files:**
- Create: `package.json`
- Create: `js/config.js`
- Create: `js/progression.js`
- Create: `tests/progression.test.mjs`

**Interfaces:**
- Produces: `CONFIG`, `difficultyForScore(score)`, `goldForScore(score)`, `destroyScore(projectileLevel, targetLevel)`, `maxHpForLevel(level)`, `holdSecondsForLevel(level)`, `displayTenths(seconds)`

- [ ] **Step 1: Create the ES Module test harness and failing boundary tests**

```json
{"type":"module","scripts":{"test":"node --test"}}
```

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { difficultyForScore, goldForScore, destroyScore, maxHpForLevel, holdSecondsForLevel, displayTenths } from '../js/progression.js';

test('gold boundaries', () => {
  assert.equal(goldForScore(307), 0);
  assert.equal(goldForScore(308), 1);
  assert.equal(goldForScore(500), 25);
  assert.equal(goldForScore(3500), 400);
});

test('difficulty boundaries', () => {
  assert.equal(difficultyForScore(2999).level, 1);
  assert.equal(difficultyForScore(3000).level, 2);
  assert.equal(difficultyForScore(12000).level, 5);
});

test('combat and upgrades', () => {
  assert.deepEqual(destroyScore(2, 2), { destroyed: true, score: 300 });
  assert.deepEqual(destroyScore(1, 2), { destroyed: false, score: 0 });
  assert.equal(maxHpForLevel(4), 200);
  assert.equal(holdSecondsForLevel(4), 5);
  assert.equal(displayTenths(0.01), 0.1);
});
```

- [ ] **Step 2: Run the tests and verify the missing module failure**

Run: `npm test`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `js/progression.js`.

- [ ] **Step 3: Implement exact configuration and pure formulas**

```js
export const CONFIG = Object.freeze({
  width: 1280, height: 720, baseSpeed: 360,
  damage: [0, 25, 35, 50], destroyPoints: [0, 100, 200, 400],
  difficulty: [
    { level: 1, min: 0, holdFactor: 1, speedFactor: 1 },
    { level: 2, min: 3000, holdFactor: .9, speedFactor: 1.05 },
    { level: 3, min: 6000, holdFactor: .8, speedFactor: 1.10 },
    { level: 4, min: 9000, holdFactor: .7, speedFactor: 1.15 },
    { level: 5, min: 12000, holdFactor: .6, speedFactor: 1.20 }
  ],
  upgradeCosts: [100, 200, 350, 550]
});
```

Implement the named exports with score clamping, level clamping, exact-match 50% bonus, and tenth-second ceiling.

- [ ] **Step 4: Run the tests**

Run: `npm test`

Expected: all `progression` tests PASS.

- [ ] **Step 5: Commit**

```bash
git add package.json js/config.js js/progression.js tests/progression.test.mjs
git commit -m "feat: add tested progression rules"
```

---

### Task 2: Persistence and Pattern Inheritance

**Files:**
- Create: `js/storage.js`
- Create: `js/patterns.js`
- Create: `tests/storage.test.mjs`
- Create: `tests/patterns.test.mjs`

**Interfaces:**
- Consumes: `CONFIG.upgradeCosts`
- Produces: `createDefaultSave()`, `loadSave(storage)`, `writeSave(storage, save)`, `resetProgress(storage)`, `resetSettings(storage)`, `PATTERNS`, `PatternDirector.nextBatch(difficulty)`

- [ ] **Step 1: Write failing persistence tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave, loadSave, resetProgress, resetSettings } from '../js/storage.js';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.get(k) ?? null; }
  setItem(k, v) { this.map.set(k, v); }
  removeItem(k) { this.map.delete(k); }
}

test('corrupt saves recover safely', () => {
  const storage = new MemoryStorage();
  storage.setItem('cxc-save', '{bad');
  assert.deepEqual(loadSave(storage), createDefaultSave());
});

test('progress and settings reset independently', () => {
  const storage = new MemoryStorage();
  const save = createDefaultSave();
  save.gold = 500; save.settings.muted = true;
  storage.setItem('cxc-save', JSON.stringify(save));
  assert.equal(resetProgress(storage).settings.muted, true);
  assert.equal(resetSettings(storage).gold, 0);
});
```

- [ ] **Step 2: Write failing pattern director tests**

Create a deterministic injected RNG returning known values. Assert that a full batch contains 8 seen and 2 unseen patterns when both pools are available, never repeats the immediately previous ID, moves exposed IDs into `seenPatternIds`, and falls back to least-recently-used IDs when unseen patterns are exhausted.

- [ ] **Step 3: Run tests and verify failures**

Run: `npm test`

Expected: FAIL because storage and pattern modules do not exist.

- [ ] **Step 4: Implement versioned persistence and 20 pattern templates**

Use schema version `1`. A save contains `highScore`, `gold`, `hpLevel`, `holdLevel`, `seenPatternIds`, `recentPatternIds`, `tutorialComplete`, and `settings`. Define four templates per difficulty. Each template contains an ID, minimum difficulty, duration, and an array of obstacle/heal spawn descriptors `{ at, kind, level, y, width, height }`.

- [ ] **Step 5: Implement `PatternDirector` with injected RNG**

The constructor accepts `{ save, rng = Math.random }`. `nextBatch(difficulty)` returns ten pattern objects, attempts an 8:2 seen/unseen split, shuffles them, prevents immediate repetition, updates `seenPatternIds` and LRU order, and exposes a `createRecoveryPattern(score)` helper for 3,000-point milestones.

- [ ] **Step 6: Run tests**

Run: `npm test`

Expected: all persistence and pattern tests PASS.

- [ ] **Step 7: Commit**

```bash
git add js/storage.js js/patterns.js tests/storage.test.mjs tests/patterns.test.mjs
git commit -m "feat: add persistence and inherited patterns"
```

---

### Task 3: Playable Canvas Core

**Files:**
- Create: `js/player.js`
- Create: `js/entities.js`
- Create: `js/game.js`
- Modify: `js/config.js`
- Modify: `tests/progression.test.mjs`

**Interfaces:**
- Consumes: `CONFIG`, progression functions, `PatternDirector`, save data
- Produces: `Player`, `Obstacle`, `Projectile`, `HealPickup`, `Game.start()`, `Game.pause()`, `Game.resumeCountdown()`, `Game.destroy()`

- [ ] **Step 1: Add failing tests for combat timing helpers**

Add pure helper tests for `isCuttable(timeToCollision, 0.6)`, `resolveContact({ descending, previousBottom, top, normalY })`, and `canTakeDamage(invulnerableSeconds)`.

- [ ] **Step 2: Run the tests and verify failure**

Run: `npm test`

Expected: FAIL because the helper exports do not exist.

- [ ] **Step 3: Implement `Player` and entity classes**

`Player` owns position, velocity, HP, grounded/sliding/invulnerable state, coyote timer, jump buffer, stored obstacle level, and hold timer. `Obstacle` exposes top/side/bottom rectangles and level damage. `Projectile` moves at `playerSpeed * 2.25`. `HealPickup` restores 35 HP without exceeding max HP.

- [ ] **Step 4: Implement the `Game` state machine and loop**

Use states `title`, `tutorial`, `warmup`, `running`, `paused`, `resumeCountdown`, and `gameOver`. Apply the spec's collision priority, fixed-step-safe delta clamp of 50ms, distance score, difficulty transitions, 3,000-point recovery insertion, cut targeting, timer display, manual/automatic release, and failed-release recutting.

- [ ] **Step 5: Implement Canvas rendering**

Draw a parallax warehouse, perspective floor grid, humanoid android, three distinct obstacle silhouettes, cyan cut hologram, stored-object icon, projectile trail, hit glitch, particles, HP bar, score, high score, gold, difficulty tier, and one-decimal hold timer. Use shapes and gradients only so missing assets cannot block the game.

- [ ] **Step 6: Run unit tests and a syntax import smoke test**

Run: `npm test`

Run: `node -e "Promise.all(['./js/player.js','./js/entities.js','./js/game.js'].map(p=>import(p)))"`

Expected: all tests PASS and imports exit 0.

- [ ] **Step 7: Commit**

```bash
git add js/config.js js/player.js js/entities.js js/game.js tests/progression.test.mjs
git commit -m "feat: build playable runner core"
```

---

### Task 4: Menus, Progression UI, and App Integration

**Files:**
- Create: `index.html`
- Create: `styles.css`
- Create: `js/ui.js`
- Create: `js/main.js`

**Interfaces:**
- Consumes: `Game`, persistence functions, progression functions, `CONFIG.upgradeCosts`
- Produces: complete title → play → result → retry/workshop flow

- [ ] **Step 1: Create semantic screen markup**

Add title, game canvas, HUD, pause overlay, result panel, workshop, settings, confirmation modal, and navigation to `guide.html`. Every button has a stable ID consumed by `ui.js` and keyboard focus styles.

- [ ] **Step 2: Build the SF visual system**

Define CSS custom properties for warehouse navy, cyan hologram, warning amber, danger coral, panel glass, and text colors. Add responsive 16:9 canvas wrapping, glass panels, neon buttons, upgrade cards, and reduced-motion rules.

- [ ] **Step 3: Implement `UIController`**

Wire screen transitions, HUD updates, result score/gold/new-record display, upgrade purchases with exact costs, insufficient-gold states, progress reset confirmation, settings reset, mute, screen shake, and reduced motion. Upgrade writes happen immediately through `writeSave`.

- [ ] **Step 4: Implement app bootstrap and inputs**

`main.js` loads the save, constructs UI and Game, maps keydown/keyup while ignoring `event.repeat`, prevents scrolling only during gameplay, pauses on `visibilitychange`/`blur`, and starts a 3·2·1 resume countdown.

- [ ] **Step 5: Run tests and local HTTP smoke test**

Run: `npm test`

Run: `python -m http.server 4173`

Open: `http://localhost:4173/index.html`

Expected: title loads, start begins a run, controls work, death opens results, gold persists, upgrades apply, retry starts immediately.

- [ ] **Step 6: Commit**

```bash
git add index.html styles.css js/ui.js js/main.js
git commit -m "feat: add complete game and upgrade flow"
```

---

### Task 5: Tutorial, Guide, Settings, and Audio Feedback

**Files:**
- Create: `guide.html`
- Modify: `styles.css`
- Modify: `js/game.js`
- Modify: `js/ui.js`
- Modify: `js/main.js`

**Interfaces:**
- Consumes: saved `tutorialComplete` and settings
- Produces: first-run tutorial, repeat warmup, guide animations, procedural sound cues

- [ ] **Step 1: Implement tutorial and warmup sequences**

The first run plays a 20-second damage-free, score-free sequence with prompts for jump, slide, cut, manual release, and automatic release. Later runs play a 9-second score-free warmup with normal damage. At the transition to running, reset score and first-run HP, then persist `tutorialComplete`.

- [ ] **Step 2: Create the non-interactive guide**

Build sections for execution, controls, obstacle levels, hologram targeting, storage countdown, release matchups, HP/healing/upgrades, pause, local save, and reset. Add four 2–4 second CSS animation cards for jump, slide, cut, and release. The page must not register keyboard gameplay handlers.

- [ ] **Step 3: Add procedural audio**

Use a lazily-created `AudioContext` and short oscillator/noise envelopes for jump, cut, release, destroy, damage, heal, purchase, and game over. Respect mute and effect-volume settings and do not require external audio files.

- [ ] **Step 4: Verify reduced motion and reset behavior**

With reduced motion enabled, stop guide loops, screen shake, and nonessential particles while retaining state indicators. Verify progress reset preserves settings and settings reset preserves progress.

- [ ] **Step 5: Run tests and commit**

Run: `npm test`

```bash
git add guide.html styles.css js/game.js js/ui.js js/main.js
git commit -m "feat: add tutorial guide and feedback"
```

---

### Task 6: Browser QA and GitHub Pages Readiness

**Files:**
- Create: `README.md`
- Modify: files found defective during verification

**Interfaces:**
- Consumes: complete static app
- Produces: verified submission artifact and deployment instructions

- [ ] **Step 1: Run all automated checks**

Run: `npm test`

Run: `node -e "Promise.all(['./js/config.js','./js/progression.js','./js/storage.js','./js/patterns.js','./js/player.js','./js/entities.js','./js/game.js','./js/ui.js'].map(p=>import(p)))"`

Expected: all tests PASS and all modules import without syntax errors.

- [ ] **Step 2: Perform the full browser checklist**

Verify title, first tutorial, warmup, jump, slide, safe top landing, damaging side/bottom, cut target hologram, cut storage, tenth-second timer, manual and automatic projectile, all three matchups, failed-release recut, recovery at 3,000 points, difficulty transitions, pause/blur recovery, death, gold formula, upgrades, immediate retry, both reset paths, refresh persistence, guide animations, and responsive resizing.

- [ ] **Step 3: Check relative paths from a project subdirectory**

Serve the repository root and open both `/index.html` and `/guide.html`. Confirm no absolute filesystem or root-relative asset URLs exist so GitHub Pages project paths work.

- [ ] **Step 4: Write submission README**

Document the game premise, controls, local run command, GitHub Pages deployment steps, browser support, save behavior, and reset instructions.

- [ ] **Step 5: Final verification commit**

```bash
git add README.md index.html guide.html styles.css js tests package.json
git commit -m "chore: verify hackathon submission build"
```

