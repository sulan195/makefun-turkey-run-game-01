// Gobble Dash — all sound is synthesized with WebAudio oscillators; there
// are no audio files. The AudioContext is created lazily on the first user
// gesture, so browsers never block it, and the game plays fine with no
// sound at all when that is unavailable.
const MUTE_STORAGE_KEY = 'gobble_dash_muted_v1';

// The mute choice is remembered between visits, in the same storage the
// best score uses. A player who mutes once should not have to mute every
// time they open the game; a browser that refuses storage just forgets,
// and the mute still applies for this visit.
function readMutedPreference() {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function storeMutedPreference(nextMuted) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (nextMuted) window.localStorage.setItem(MUTE_STORAGE_KEY, '1');
    else window.localStorage.removeItem(MUTE_STORAGE_KEY);
  } catch {
    // Private mode or blocked storage: the mute still applies this visit.
  }
}

export function createAudio() {
  let ctx = null;
  let masterGain = null;
  let muted = readMutedPreference();
  let gestureSeen = false;

  function markGesture() {
    gestureSeen = true;
    if (ctx && ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {});
  }

  if (typeof window !== 'undefined') {
    const opts = { capture: true, passive: true };
    window.addEventListener('pointerdown', markGesture, opts);
    window.addEventListener('keydown', markGesture, opts);
  }

  function ensureContext() {
    if (muted || !gestureSeen || typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        ctx = new AudioCtor();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.26;
        masterGain.connect(ctx.destination);
      } catch {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  // One enveloped frequency sweep; every effect below is built from these.
  function sweep({ type = 'triangle', from = 320, to = 480, duration = 0.14, gain = 0.35, delay = 0 }) {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;
    const t0 = audioCtx.currentTime + delay;
    const t1 = t0 + duration;
    const osc = audioCtx.createOscillator();
    const env = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, from), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, to), t1);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.018, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(env);
    env.connect(masterGain);
    osc.start(t0);
    osc.stop(t1 + 0.01);
  }

  // The turkey's gobble: a triangle carrier wobbling down under a fast LFO.
  function gobble() {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;
    const t0 = audioCtx.currentTime;
    const duration = 0.26;
    const carrier = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    const env = audioCtx.createGain();
    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(420, t0);
    carrier.frequency.exponentialRampToValueAtTime(245, t0 + duration);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, t0);
    lfoGain.gain.setValueAtTime(68, t0);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.38, t0 + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(masterGain);
    carrier.start(t0);
    lfo.start(t0);
    carrier.stop(t0 + duration + 0.01);
    lfo.stop(t0 + duration + 0.01);
  }

  function jump() {
    sweep({ type: 'triangle', from: 250, to: 560, duration: 0.13, gain: 0.34 });
  }

  function hit() {
    sweep({ type: 'sawtooth', from: 185, to: 52, duration: 0.22, gain: 0.48 });
    sweep({ type: 'square', from: 120, to: 44, duration: 0.16, gain: 0.28, delay: 0.02 });
  }

  function dash() {
    sweep({ type: 'triangle', from: 310, to: 760, duration: 0.16, gain: 0.34 });
    sweep({ type: 'sine', from: 480, to: 940, duration: 0.13, gain: 0.22, delay: 0.03 });
  }

  function spotted() {
    sweep({ type: 'square', from: 540, to: 620, duration: 0.08, gain: 0.28 });
    sweep({ type: 'square', from: 720, to: 860, duration: 0.11, gain: 0.3, delay: 0.085 });
  }

  function win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i += 1) {
      sweep({
        type: 'triangle',
        from: notes[i],
        to: notes[i] * 1.02,
        duration: i === notes.length - 1 ? 0.34 : 0.13,
        gain: 0.34,
        delay: i * 0.1,
      });
    }
  }

  function lose() {
    const notes = [350, 295, 235, 155];
    for (let i = 0; i < notes.length; i += 1) {
      sweep({
        type: 'sawtooth',
        from: notes[i],
        to: notes[i] * 0.86,
        duration: i === notes.length - 1 ? 0.36 : 0.15,
        gain: 0.3,
        delay: i * 0.13,
      });
    }
  }

  function click() {
    sweep({ type: 'sine', from: 680, to: 460, duration: 0.045, gain: 0.24 });
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    storeMutedPreference(muted);
    if (masterGain && ctx) masterGain.gain.setValueAtTime(muted ? 0 : 0.26, ctx.currentTime);
  }

  function isMuted() {
    return muted;
  }

  return {
    gobble, jump, hit, dash, spotted, win, lose, click,
    setMuted, isMuted, unlock: markGesture,
  };
}
