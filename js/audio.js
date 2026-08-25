const FALLBACK_TONE = Object.freeze({
  frequency: 220,
  endFrequency: 220,
  duration: 0.08,
  type: 'sine',
  gain: 0.03,
});

const TONES = Object.freeze({
  jump: { frequency: 260, endFrequency: 520, duration: 0.12, type: 'square', gain: 0.06 },
  cut: { frequency: 880, endFrequency: 330, duration: 0.13, type: 'sawtooth', gain: 0.065 },
  release: { frequency: 180, endFrequency: 720, duration: 0.18, type: 'sawtooth', gain: 0.07 },
  destroy: { frequency: 130, endFrequency: 70, duration: 0.28, type: 'square', gain: 0.09 },
  fail: { frequency: 170, endFrequency: 110, duration: 0.22, type: 'sawtooth', gain: 0.07 },
  damage: { frequency: 95, endFrequency: 45, duration: 0.32, type: 'sawtooth', gain: 0.11 },
  heal: { frequency: 420, endFrequency: 840, duration: 0.24, type: 'sine', gain: 0.07 },
  purchase: { frequency: 520, endFrequency: 1040, duration: 0.2, type: 'triangle', gain: 0.07 },
  gameOver: { frequency: 220, endFrequency: 55, duration: 0.7, type: 'sawtooth', gain: 0.085 },
});

export function toneForSound(name) {
  return TONES[name] ?? FALLBACK_TONE;
}

export class AudioEngine {
  constructor(settingsProvider) {
    this.settingsProvider = settingsProvider;
    this.context = null;
  }

  play(name) {
    const settings = this.settingsProvider();
    if (settings.muted || settings.effectsVolume <= 0) return;
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return;
    if (!this.context) this.context = new Context();
    if (this.context.state === 'suspended') this.context.resume();

    const tone = toneForSound(name);
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, tone.endFrequency), now + tone.duration);
    gain.gain.setValueAtTime(tone.gain * settings.effectsVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.duration);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + tone.duration);
  }
}
