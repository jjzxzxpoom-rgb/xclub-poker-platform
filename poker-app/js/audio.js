/**
 * Lightweight Web Audio API sound synthesizer (zero external audio files)
 */
(function (global) {
  let ctx = null;
  let muted = false;

  function getCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.12, delay = 0) {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  const PokerAudio = {
    setMuted(val) { muted = !!val; },
    isMuted() { return muted; },

    deal() {
      playTone(520, 0.05, 'triangle', 0.07);
    },
    check() {
      playTone(220, 0.06, 'sine', 0.12);
      playTone(180, 0.05, 'sine', 0.08, 0.05);
    },
    chip() {
      playTone(1450, 0.05, 'triangle', 0.09);
      playTone(1850, 0.06, 'sine', 0.07, 0.03);
    },
    fold() {
      playTone(260, 0.09, 'sine', 0.06);
      playTone(170, 0.09, 'sine', 0.05, 0.04);
    },
    allin() {
      playTone(440, 0.08, 'triangle', 0.12);
      playTone(660, 0.12, 'triangle', 0.12, 0.07);
      playTone(880, 0.18, 'sine', 0.12, 0.14);
    },
    win() {
      playTone(523.25, 0.12, 'triangle', 0.12, 0);
      playTone(659.25, 0.12, 'triangle', 0.12, 0.1);
      playTone(783.99, 0.14, 'triangle', 0.12, 0.2);
      playTone(1046.5, 0.28, 'sine', 0.14, 0.3);
    },
    turnAlert() {
      playTone(660, 0.07, 'sine', 0.06);
    }
  };

  global.PokerAudio = PokerAudio;
})(window);
