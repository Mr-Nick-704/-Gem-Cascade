/**
 * Audio — Web Audio API sound effects synthesizer
 * Generates all sounds programmatically, no external files needed.
 */
const Audio = (() => {
  let ctx = null;
  let enabled = true;

  function getCtx() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.15, delay = 0) {
    if (!enabled) return;
    try {
      const c = getCtx();
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime + delay);
      gain.gain.setValueAtTime(volume, c.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(c.currentTime + delay);
      osc.stop(c.currentTime + delay + duration);
    } catch (e) { /* silent fail */ }
  }

  function playNoise(duration, volume = 0.05) {
    if (!enabled) return;
    try {
      const c = getCtx();
      const bufferSize = c.sampleRate * duration;
      const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * volume;
      }
      const source = c.createBufferSource();
      const gain = c.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(volume, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
      source.connect(gain);
      gain.connect(c.destination);
      source.start();
    } catch (e) { /* silent fail */ }
  }

  return {
    enable: () => { enabled = true; },
    disable: () => { enabled = false; },

    select() {
      playTone(600, 0.1, 'sine', 0.12);
    },

    swap() {
      playTone(400, 0.08, 'sine', 0.1);
      playTone(500, 0.08, 'sine', 0.1, 0.05);
    },

    match(comboLevel = 0) {
      const baseFreq = 523 + comboLevel * 80;
      playTone(baseFreq, 0.15, 'sine', 0.15);
      playTone(baseFreq * 1.25, 0.15, 'sine', 0.12, 0.05);
      playTone(baseFreq * 1.5, 0.12, 'sine', 0.1, 0.1);
    },

    cascade(level) {
      const freq = 440 + level * 120;
      playTone(freq, 0.2, 'triangle', 0.15);
      playTone(freq * 1.5, 0.15, 'triangle', 0.1, 0.08);
    },

    special() {
      playTone(880, 0.3, 'sine', 0.15);
      playTone(1108, 0.25, 'sine', 0.12, 0.08);
      playTone(1318, 0.2, 'sine', 0.1, 0.16);
    },

    invalid() {
      playTone(200, 0.15, 'square', 0.08);
      playTone(180, 0.15, 'square', 0.08, 0.08);
    },

    levelWin() {
      [523, 659, 784, 1047].forEach((f, i) => {
        playTone(f, 0.3, 'sine', 0.12, i * 0.12);
      });
    },

    levelFail() {
      [400, 350, 300, 250].forEach((f, i) => {
        playTone(f, 0.3, 'sine', 0.1, i * 0.15);
      });
    },

    click() {
      playTone(800, 0.05, 'sine', 0.08);
    },
  };
})();
