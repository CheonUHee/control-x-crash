import { holdSecondsForLevel, maxHpForLevel, purchaseUpgrade, upgradeCostForLevel } from './progression.js';
import { resetProgress, resetSettings, writeSave } from './storage.js';

const byId = (id) => document.getElementById(id);

export class UIController {
  constructor({ save, storage = globalThis.localStorage }) {
    this.save = save;
    this.storage = storage;
    this.actions = {};
    this.currentScreen = 'title-screen';
    this.lastNonSettingsScreen = 'title-screen';
    this.confirmHandler = null;
    this.cacheElements();
    this.bindStaticEvents();
    this.refreshPersistentUI();
    this.syncSettingsUI();
  }

  cacheElements() {
    this.screens = [...document.querySelectorAll('.screen')];
    this.canvas = byId('game-canvas');
    this.pauseOverlay = byId('pause-overlay');
    this.resultOverlay = byId('result-overlay');
    this.resumeCount = byId('resume-count');
    this.tutorialPrompt = byId('tutorial-prompt');
    this.dialog = byId('confirm-dialog');
  }

  setActions(actions) { this.actions = actions; }

  bindStaticEvents() {
    byId('start-game').addEventListener('click', () => this.actions.start?.());
    byId('workshop-start').addEventListener('click', () => this.actions.start?.());
    byId('retry-game').addEventListener('click', () => this.actions.start?.());
    byId('pause-game').addEventListener('click', () => this.actions.pause?.());
    byId('resume-game').addEventListener('click', () => this.actions.resume?.());
    byId('open-workshop').addEventListener('click', () => this.showWorkshop());
    byId('result-workshop').addEventListener('click', () => this.showWorkshop());
    byId('workshop-back').addEventListener('click', () => this.showScreen('title-screen'));
    byId('result-title').addEventListener('click', () => this.showScreen('title-screen'));
    byId('pause-to-title').addEventListener('click', () => {
      this.actions.stop?.();
      this.showScreen('title-screen');
    });
    byId('brand-home').addEventListener('click', () => {
      this.actions.stop?.();
      this.showScreen('title-screen');
    });
    byId('open-settings').addEventListener('click', () => {
      this.lastNonSettingsScreen = this.currentScreen;
      this.showScreen('settings-screen');
    });
    byId('settings-back').addEventListener('click', () => this.showScreen(this.lastNonSettingsScreen));
    byId('buy-hp').addEventListener('click', () => this.buyUpgrade('hp'));
    byId('buy-hold').addEventListener('click', () => this.buyUpgrade('hold'));
    byId('reset-progress').addEventListener('click', () => this.askConfirm(
      '진행 데이터를 삭제할까요?',
      '최고 점수, 골드, 강화, 패턴 기록과 튜토리얼 기록이 삭제됩니다. 복구할 수 없습니다.',
      () => this.applyProgressReset(),
    ));
    byId('reset-settings').addEventListener('click', () => this.askConfirm(
      '환경설정을 기본값으로 되돌릴까요?',
      '진행 기록은 유지됩니다.',
      () => this.applySettingsReset(),
    ));
    byId('confirm-action').addEventListener('click', () => {
      this.confirmHandler?.();
      this.confirmHandler = null;
    });

    const settingBindings = [
      ['setting-muted', 'muted', 'checked'],
      ['setting-volume', 'effectsVolume', 'value'],
      ['setting-shake', 'screenShake', 'checked'],
      ['setting-motion', 'reducedMotion', 'checked'],
    ];
    for (const [id, key, property] of settingBindings) {
      byId(id).addEventListener('input', (event) => {
        const raw = event.target[property];
        this.save.settings[key] = key === 'effectsVolume' ? Number(raw) : Boolean(raw);
        writeSave(this.storage, this.save);
        document.documentElement.dataset.reducedMotion = String(this.save.settings.reducedMotion);
      });
    }
  }

  showScreen(id) {
    this.currentScreen = id;
    for (const screen of this.screens) screen.classList.toggle('is-active', screen.id === id);
    if (id !== 'game-screen') {
      this.pauseOverlay.hidden = true;
      this.resultOverlay.hidden = true;
      this.resumeCount.hidden = true;
    }
    this.refreshPersistentUI();
  }

  showGame() {
    this.showScreen('game-screen');
    this.resultOverlay.hidden = true;
    this.pauseOverlay.hidden = true;
    this.resumeCount.hidden = true;
  }

  showWorkshop() {
    this.showScreen('workshop-screen');
    this.renderWorkshop();
  }

  handleGameEvent(type, payload) {
    if (type === 'hud') this.updateHud(payload);
    if (type === 'tutorialPrompt') this.tutorialPrompt.textContent = payload.text;
    if (type === 'state') this.updateGameState(payload.state);
    if (type === 'resumeTick') {
      this.resumeCount.hidden = false;
      this.resumeCount.textContent = payload.value;
    }
    if (type === 'tutorialComplete') {
      this.save.tutorialComplete = true;
      writeSave(this.storage, this.save);
    }
    if (type === 'gameOver') this.showResults(payload);
    if (type === 'sound') this.actions.sound?.(payload.name);
  }

  updateGameState(state) {
    this.pauseOverlay.hidden = state !== 'paused';
    this.resumeCount.hidden = state !== 'resumeCountdown';
  }

  updateHud({ score, hp, maxHp, storedLevel, holdDisplay, difficulty }) {
    byId('hud-score').textContent = score.toLocaleString('ko-KR');
    byId('hud-best').textContent = Math.max(this.save.highScore, score).toLocaleString('ko-KR');
    byId('hud-hp').textContent = Math.ceil(hp);
    byId('hud-max-hp').textContent = maxHp;
    byId('hud-hp-fill').style.width = `${Math.max(0, (hp / maxHp) * 100)}%`;
    byId('hud-tier').textContent = String(difficulty).padStart(2, '0');
    byId('hud-storage').textContent = storedLevel === null ? 'EMPTY' : `LEVEL ${storedLevel}`;
    byId('hud-hold').textContent = storedLevel === null ? '—' : `${holdDisplay.toFixed(1)} SEC`;
    byId('storage-block').classList.toggle('is-loaded', storedLevel !== null);
  }

  showResults({ score, gold }) {
    const isRecord = score > this.save.highScore;
    this.save.highScore = Math.max(this.save.highScore, score);
    this.save.gold += gold;
    writeSave(this.storage, this.save);
    byId('result-score').textContent = score.toLocaleString('ko-KR');
    byId('result-gold').textContent = `+${gold.toLocaleString('ko-KR')}`;
    byId('new-record').hidden = !isRecord;
    this.resultOverlay.hidden = false;
    this.refreshPersistentUI();
  }

  buyUpgrade(track) {
    const result = purchaseUpgrade(this.save, track);
    if (result.purchased) {
      writeSave(this.storage, this.save);
      this.actions.sound?.('purchase');
      this.renderWorkshop();
      this.refreshPersistentUI();
    }
  }

  renderWorkshop() {
    byId('workshop-gold').textContent = this.save.gold.toLocaleString('ko-KR');
    this.renderUpgrade('hp', this.save.hpLevel, maxHpForLevel, 'hp-pips', 'hp-current', 'hp-next', 'buy-hp', (value) => String(value));
    this.renderUpgrade('hold', this.save.holdLevel, holdSecondsForLevel, 'hold-pips', 'hold-current', 'hold-next', 'buy-hold', (value) => value.toFixed(1));
  }

  renderUpgrade(track, level, valueForLevel, pipsId, currentId, nextId, buttonId, format) {
    const pips = byId(pipsId);
    pips.replaceChildren(...Array.from({ length: 4 }, (_, index) => {
      const pip = document.createElement('i');
      pip.className = index < level ? 'is-filled' : '';
      return pip;
    }));
    byId(currentId).textContent = format(valueForLevel(level));
    byId(nextId).textContent = format(valueForLevel(Math.min(4, level + 1)));
    const cost = upgradeCostForLevel(level);
    const button = byId(buttonId);
    button.textContent = cost === null ? '최대 강화' : `${cost} 골드`;
    button.disabled = cost === null || this.save.gold < cost;
    button.dataset.track = track;
  }

  refreshPersistentUI() {
    byId('title-high-score').textContent = this.save.highScore.toLocaleString('ko-KR');
    byId('title-gold').textContent = this.save.gold.toLocaleString('ko-KR');
    const hpCost = upgradeCostForLevel(this.save.hpLevel);
    const holdCost = upgradeCostForLevel(this.save.holdLevel);
    byId('workshop-notice').hidden = !(
      (hpCost !== null && this.save.gold >= hpCost)
      || (holdCost !== null && this.save.gold >= holdCost)
    );
  }

  syncSettingsUI() {
    byId('setting-muted').checked = this.save.settings.muted;
    byId('setting-volume').value = this.save.settings.effectsVolume;
    byId('setting-shake').checked = this.save.settings.screenShake;
    byId('setting-motion').checked = this.save.settings.reducedMotion;
    document.documentElement.dataset.reducedMotion = String(this.save.settings.reducedMotion);
  }

  askConfirm(title, message, handler) {
    byId('confirm-title').textContent = title;
    byId('confirm-message').textContent = message;
    this.confirmHandler = handler;
    this.dialog.showModal();
  }

  applyProgressReset() {
    const reset = resetProgress(this.storage);
    Object.assign(this.save, reset);
    this.refreshPersistentUI();
    this.renderWorkshop();
    this.showScreen('title-screen');
  }

  applySettingsReset() {
    const reset = resetSettings(this.storage);
    Object.assign(this.save, reset);
    this.syncSettingsUI();
    this.refreshPersistentUI();
  }
}
