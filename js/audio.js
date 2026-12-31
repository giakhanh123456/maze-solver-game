(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MazeAudio = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createAudioController(initialEnabled) {
    let enabled = initialEnabled !== false;
    let ctx = null;

    function ensureContext() {
      if (!enabled || typeof window === 'undefined') {
        return null;
      }
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          return null;
        }
        try {
          ctx = new AudioCtx();
        } catch (_err) {
          return null;
        }
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      return ctx;
    }

    function playTone(freq, duration, options) {
      const audio = ensureContext();
      if (!audio) {
        return;
      }
      const opts = options || {};
      const now = audio.currentTime + (opts.delay || 0);
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const volume = opts.volume !== undefined ? opts.volume : 0.055;

      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (opts.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(opts.endFreq, now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    return {
      isEnabled: function () {
        return enabled;
      },
      setEnabled: function (value) {
        enabled = Boolean(value);
      },
      playStep: function (stepIndex) {
        // Gentle pentatonic micro-variation so stepping feels tactile and pleasant.
        const notes = [392, 440, 493.88, 523.25, 587.33];
        const base = notes[(stepIndex || 0) % notes.length];
        playTone(base, 0.065, { type: 'triangle', volume: 0.04, endFreq: base * 1.03 });
      },
      playBump: function () {
        playTone(135, 0.09, { type: 'sine', volume: 0.055, endFreq: 82 });
      },
      playUndo: function () {
        playTone(340, 0.075, { type: 'triangle', volume: 0.038, endFreq: 255 });
      },
      playRedo: function () {
        playTone(280, 0.075, { type: 'triangle', volume: 0.038, endFreq: 375 });
      },
      playSolved: function (isBfs) {
        if (isBfs) {
          playTone(523.25, 0.14, { type: 'triangle', volume: 0.045, delay: 0 });
          playTone(659.25, 0.16, { type: 'triangle', volume: 0.045, delay: 0.07 });
          playTone(783.99, 0.22, { type: 'sine', volume: 0.04, delay: 0.14 });
        } else {
          playTone(440, 0.14, { type: 'triangle', volume: 0.042, delay: 0 });
          playTone(554.37, 0.16, { type: 'triangle', volume: 0.042, delay: 0.07 });
          playTone(659.25, 0.22, { type: 'sine', volume: 0.038, delay: 0.14 });
        }
      },
      playVictory: function () {
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach(function (note, idx) {
          playTone(note, 0.42, {
            type: idx === chord.length - 1 ? 'sine' : 'triangle',
            volume: 0.05,
            delay: idx * 0.085
          });
        });
      },
      playNewMaze: function () {
        playTone(329.63, 0.08, { type: 'sine', volume: 0.032, delay: 0 });
        playTone(440, 0.11, { type: 'sine', volume: 0.032, delay: 0.05 });
      }
    };
  }

  return {
    createAudioController: createAudioController
  };
});
