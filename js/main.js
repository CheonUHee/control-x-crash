import { Game } from './game.js';
import { loadSave } from './storage.js';
import { UIController } from './ui.js';

const save = loadSave(globalThis.localStorage);
const ui = new UIController({ save });
const game = new Game({
  canvas: ui.canvas,
  save,
  onEvent: (type, payload) => ui.handleGameEvent(type, payload),
});

const isPlaying = () => ['tutorial', 'warmup', 'running', 'paused', 'resumeCountdown'].includes(game.state);

ui.setActions({
  start: () => {
    ui.showGame();
    game.start({ firstRun: !save.tutorialComplete });
    ui.canvas.focus?.();
  },
  pause: () => game.pause(),
  resume: () => game.resumeCountdown(),
  stop: () => {
    game.state = 'title';
  },
  sound: () => {},
});

document.addEventListener('keydown', (event) => {
  if (!isPlaying()) return;
  if (['ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  if (event.code === 'ArrowUp') game.player.requestJump();
  if (event.code === 'ArrowDown') game.player.setSlideHeld(true);
  if (event.code === 'Space') game.performAction();
  if (event.code === 'Escape' || event.code === 'KeyP') {
    if (game.state === 'paused') game.resumeCountdown();
    else game.pause();
  }
});

document.addEventListener('keyup', (event) => {
  if (event.code === 'ArrowDown') game.player.setSlideHeld(false);
});

const pauseForLostFocus = () => {
  if (['tutorial', 'warmup', 'running'].includes(game.state)) game.pause();
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseForLostFocus();
});
window.addEventListener('blur', pauseForLostFocus);
