/**
 * Synthesizes subtle, warm low-mid vinyl groove glide noise (non-shrill)
 * for 3-second forward/backward track skips, plus a mechanical latch/lock sound
 * when flipping a vinyl disc between Side A and Side B.
 */
export function startVinylScrubNoise(
  ctx: AudioContext,
  durationSec = 3,
  direction: 'forward' | 'backward' = 'forward',
  destinationNode?: AudioNode
): () => void {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Warm pink/brown-leaning groove friction without harsh high-pitched hiss
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    let sample = (b0 + b1 + b2 * 0.45) * 0.04;

    // Gentle low-level stylus groove tick
    if (Math.random() < (direction === 'backward' ? 0.0018 : 0.0014)) {
      sample += (Math.random() * 2 - 1) * 0.16;
    }
    data[i] = Math.max(-1, Math.min(1, sample));
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  // Keep filter warm & low-mid so skip never sounds high-pitched ("agudo")
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(
    direction === 'forward' ? 680 : 540,
    ctx.currentTime
  );
  lowpass.Q.value = 0.7;

  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.2);
  gain.gain.setValueAtTime(0.14, now + Math.max(0.25, durationSec - 0.3));
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  source.connect(lowpass);
  lowpass.connect(gain);
  gain.connect(destinationNode ?? ctx.destination);

  source.start(now);
  source.stop(now + durationSec);

  return () => {
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
      source.stop(ctx.currentTime + 0.08);
    } catch {
      // already stopped
    }
  };
}

/**
 * Plays a tactile mechanical spindle latch / click sound ("sonido de trabar")
 * when flipping the vinyl disc from Side A to Side B (or vice versa).
 */
export function playDiscFlipClickSound(ctx: AudioContext): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // 1. Low platter thud when disc seats onto spindle
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(145, now);
    thudOsc.frequency.exponentialRampToValueAtTime(48, now + 0.09);

    thudGain.gain.setValueAtTime(0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    thudOsc.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.12);

    // 2. Crisp mechanical spindle-lock snap 45ms later
    const clickLen = Math.floor(ctx.sampleRate * 0.035);
    const clickBuf = ctx.createBuffer(1, clickLen, ctx.sampleRate);
    const clickData = clickBuf.getChannelData(0);
    for (let i = 0; i < clickLen; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.006));
      clickData[i] = (Math.random() * 2 - 1) * env;
    }

    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = clickBuf;

    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.setValueAtTime(720, now + 0.045);
    clickFilter.Q.value = 1.6;

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.45, now + 0.045);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    clickSrc.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickSrc.start(now + 0.045);
  } catch {
    // ignore Web Audio failure
  }
}

const BREAK_SOUND_URL = '/assets/aistudio/minecraft-tool-break_2ab1d9be.mp3';
let cachedBreakBuffer: AudioBuffer | null = null;
let breakBufferPromise: Promise<AudioBuffer | null> | null = null;

export function preloadDiscBreakSound(ctx: AudioContext): void {
  if (cachedBreakBuffer || breakBufferPromise) return;
  breakBufferPromise = fetch(BREAK_SOUND_URL)
    .then((res) => {
      if (!res.ok) return null;
      return res.arrayBuffer();
    })
    .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
    .then((decoded) => {
      cachedBreakBuffer = decoded;
      return decoded;
    })
    .catch(() => null);
}

/**
 * Plays ONLY the uploaded break audio file when the vinyl disc breaks.
 */
export function playDiscShatterSound(ctx?: AudioContext): void {
  try {
    if (ctx && cachedBreakBuffer) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const src = ctx.createBufferSource();
      src.buffer = cachedBreakBuffer;
      src.connect(ctx.destination);
      src.start(0);
      return;
    }

    const audio = new Audio(BREAK_SOUND_URL);
    audio.volume = 1;
    audio.play().catch(() => {});
  } catch {
    // ignore audio playback failure
  }
}

/**
 * Plays a hollow plastic-in-bin clatter when dropping a broken disc half into the trash.
 */
export function playTrashDropSound(ctx: AudioContext): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.12);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    const clackLen = Math.floor(ctx.sampleRate * 0.05);
    const clackBuf = ctx.createBuffer(1, clackLen, ctx.sampleRate);
    const data = clackBuf.getChannelData(0);
    for (let i = 0; i < clackLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.01));
    }
    const src = ctx.createBufferSource();
    src.buffer = clackBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now + 0.03);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.25, now + 0.03);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now + 0.03);
  } catch {
    // ignore Web Audio failure
  }
}

/**
 * Soft platter seat click when a replacement vinyl disc rises onto the turntable.
 */
export function playFreshDiscSeatSound(ctx: AudioContext): void {
  playDiscFlipClickSound(ctx);
}

const SLEEVE_SOUND_URL =
  '/assets/aistudio/mattiamarcelli-thump_bag-over-soft-chair-534999_e4077c88.mp3';
let cachedSleeveBuffer: AudioBuffer | null = null;
let sleeveBufferPromise: Promise<AudioBuffer | null> | null = null;

export function preloadDiscSleeveSound(ctx: AudioContext): void {
  if (cachedSleeveBuffer || sleeveBufferPromise) return;
  sleeveBufferPromise = fetch(SLEEVE_SOUND_URL)
    .then((res) => {
      if (!res.ok) return null;
      return res.arrayBuffer();
    })
    .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
    .then((decoded) => {
      cachedSleeveBuffer = decoded;
      return decoded;
    })
    .catch(() => null);
}

/**
 * Plays the tactile sleeve slide/thump sound when pulling a disc out of
 * or putting a disc back into its album sleeve.
 */
export function playDiscSleeveSound(ctx?: AudioContext): void {
  try {
    if (ctx && cachedSleeveBuffer) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const src = ctx.createBufferSource();
      src.buffer = cachedSleeveBuffer;
      src.connect(ctx.destination);
      src.start(0);
      return;
    }

    const audio = new Audio(SLEEVE_SOUND_URL);
    audio.volume = 1;
    audio.play().catch(() => {});
  } catch {
    // ignore audio playback failure
  }
}

/**
 * Crisp spindle/platter "crack" when placing a vinyl disc onto or lifting it off the turntable.
 */
export function playPlatterDiscCrackSound(
  ctx: AudioContext,
  action: 'place' | 'remove'
): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // Sharp tactile crack/snap burst
    const crackDur = action === 'place' ? 0.045 : 0.038;
    const crackLen = Math.floor(ctx.sampleRate * crackDur);
    const crackBuf = ctx.createBuffer(1, crackLen, ctx.sampleRate);
    const crackData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackLen; i++) {
      const decay = action === 'place' ? 0.0075 : 0.006;
      const env = Math.exp(-i / (ctx.sampleRate * decay));
      crackData[i] = (Math.random() * 2 - 1) * env;
    }

    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = crackBuf;

    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(
      action === 'place' ? 1250 : 1550,
      now
    );
    crackFilter.Q.value = action === 'place' ? 1.4 : 1.7;

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(action === 'place' ? 0.55 : 0.48, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + crackDur);

    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(ctx.destination);
    crackSrc.start(now);

    // Subtle spindle/platter body thud or unlatch pop
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = action === 'place' ? 'triangle' : 'sine';
    if (action === 'place') {
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.095);
      oscGain.gain.setValueAtTime(0.32, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.105);
    } else {
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(235, now + 0.045);
      oscGain.gain.setValueAtTime(0.22, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    }
  } catch {
    // ignore Web Audio failure
  }
}

/**
 * Airy whoosh sound during the AUTO disc turn/flip animation before landing on the platter.
 */
export function playDiscAirWhooshSound(ctx: AudioContext): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const durationSec = 0.52;
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.06 * white) / 1.06;
      data[i] = lastOut * 2.4;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(980, now + 0.24);
    filter.frequency.exponentialRampToValueAtTime(340, now + durationSec);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.32, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + durationSec);
  } catch {
    // ignore Web Audio failure
  }
}

/**
 * Gentle light breeze ("vientesito") sound when the album sleeve glides away after placing the disc.
 */
export function playSleeveBreezeSound(ctx: AudioContext): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const durationSec = 0.4;
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);

    let b0 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.92 * b0 + white * 0.22;
      data[i] = b0;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1280, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(640, now + durationSec);
    filter.Q.value = 0.85;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + durationSec);
  } catch {
    // ignore Web Audio failure
  }
}

/**
 * Very short, crisp physical push-button click for turntable hardware buttons.
 */
export function playTurntableButtonClickSound(ctx: AudioContext): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // 18ms tactile switch contact click
    const len = Math.floor(ctx.sampleRate * 0.02);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0032));
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.value = 1.5;

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.35, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

    src.connect(filter);
    filter.connect(clickGain);
    clickGain.connect(ctx.destination);
    src.start(now);

    // 24ms short damped housing knock
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.024);
    oscGain.gain.setValueAtTime(0.22, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  } catch {
    // ignore Web Audio failure
  }
}

/**
 * Tactile stylus cue lever sound when lifting or dropping the needle onto a vinyl groove
 * (used in Repeat Track groove-loop mode and cueing).
 */
export function playTonearmCueSound(
  ctx: AudioContext,
  action: 'lift' | 'drop'
): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    if (action === 'lift') {
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
      oscGain.gain.setValueAtTime(0.18, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } else {
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);
      oscGain.gain.setValueAtTime(0.26, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);

      // Gentle needle-in-groove micro tick
      const len = Math.floor(ctx.sampleRate * 0.024);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] =
          (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0045));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, now + 0.01);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.2, now + 0.01);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now + 0.01);
    }
  } catch {
    // ignore Web Audio failure
  }
}

/**
 * Silky carbon-fiber bristle brushing sound when sweeping dust off the vinyl disc.
 */
export function playCarbonBrushSweepSound(ctx: AudioContext): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const dur = 0.13;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.085, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur);
  } catch {
    // ignore Web Audio failure
  }
}

export interface VinylDustEngine {
  setLevel: (dustLevel: number, isActive: boolean) => void;
  dispose: () => void;
}

/**
 * Continuous real-time vinyl surface crackle & dust warmth engine.
 * Connected into the master audio bus so Mixtape recordings also capture vinyl character.
 */
export function createVinylDustEngine(
  ctx: AudioContext,
  destinationNode: AudioNode
): VinylDustEngine {
  const dur = 3.0;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);

  let b0 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.94 * b0 + white * 0.05;
    let sample = b0 * 0.35;
    // Sporadic subtle vinyl dust ticks
    if (Math.random() < 0.00095) {
      sample += (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.42);
    }
    data[i] = Math.max(-1, Math.min(1, sample));
  }

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 650;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 4200;

  const gain = ctx.createGain();
  gain.gain.value = 0;

  src.connect(hp);
  hp.connect(lp);
  lp.connect(gain);
  gain.connect(destinationNode);
  src.start();

  return {
    setLevel: (dustLevel: number, isActive: boolean) => {
      try {
        const clamped = Math.max(0, Math.min(1, dustLevel));
        const target = isActive && clamped > 0.05 ? clamped * 0.24 : 0;
        gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      } catch {
        // ignore
      }
    },
    dispose: () => {
      try {
        src.stop();
        src.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Generates a WaveShaper distortion curve for the 10-second dirty-vinyl warning phase.
 */
export function makeVinylDistortionCurve(
  amount = 65
): Float32Array<ArrayBuffer> {
  const nSamples = 1024;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / nSamples - 1;
    curve[i] =
      ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}


