/**
 * Real-time stereo granular/dual-delay pitch shifter running on an AudioWorklet thread.
 * Shifts musical pitch (-12 to +12 semitones) without altering playback speed.
 * Uses true bit-transparent bypass at 0 semitones.
 */

const WORKLET_CODE = `
class VinylPitchShifterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'semitones',
        defaultValue: 0,
        minValue: -12,
        maxValue: 12,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    this.bufSize = 8192;
    this.mask = this.bufSize - 1;
    this.grainSize = 2048;
    this.baseDelay = 128;
    this.bufL = new Float32Array(this.bufSize);
    this.bufR = new Float32Array(this.bufSize);
    this.writeIdx = 0;
    this.phase = 0;
    this.smoothedSemi = 0;
  }

  readInterp(buf, delay) {
    const pos = this.writeIdx - delay;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const idx0 = ((i0 % this.bufSize) + this.bufSize) % this.bufSize;
    const idx1 = (idx0 + 1) & this.mask;
    return buf[idx0] * (1 - frac) + buf[idx1] * frac;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const inL = input && input[0] ? input[0] : null;
    const inR = input && input[1] ? input[1] : inL;
    const outL = output[0];
    const outR = output[1] || output[0];

    const targetSemi = parameters.semitones[0] ?? 0;
    const frames = outL.length;

    if (!inL) {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
      return true;
    }

    for (let i = 0; i < frames; i++) {
      this.smoothedSemi += (targetSemi - this.smoothedSemi) * 0.0025;
      const sL = inL[i] || 0;
      const sR = inR ? (inR[i] || 0) : sL;

      this.bufL[this.writeIdx] = sL;
      this.bufR[this.writeIdx] = sR;

      if (Math.abs(this.smoothedSemi) < 0.015 && Math.abs(targetSemi) < 0.015) {
        outL[i] = sL;
        if (outR !== outL) outR[i] = sR;
        this.writeIdx = (this.writeIdx + 1) & this.mask;
        continue;
      }

      const ratio = Math.pow(2, this.smoothedSemi / 12);
      const step = Math.abs(1 - ratio) / this.grainSize;
      this.phase += step;
      if (this.phase >= 1) this.phase -= Math.floor(this.phase);

      const phA = this.phase;
      const phB = phA >= 0.5 ? phA - 0.5 : phA + 0.5;

      const dA =
        ratio >= 1
          ? this.baseDelay + (1 - phA) * this.grainSize
          : this.baseDelay + phA * this.grainSize;
      const dB =
        ratio >= 1
          ? this.baseDelay + (1 - phB) * this.grainSize
          : this.baseDelay + phB * this.grainSize;

      const sinA = Math.sin(Math.PI * phA);
      const gA = sinA * sinA;
      const gB = 1 - gA;

      outL[i] =
        this.readInterp(this.bufL, dA) * gA +
        this.readInterp(this.bufL, dB) * gB;

      if (outR !== outL) {
        outR[i] =
          this.readInterp(this.bufR, dA) * gA +
          this.readInterp(this.bufR, dB) * gB;
      }

      this.writeIdx = (this.writeIdx + 1) & this.mask;
    }

    return true;
  }
}

registerProcessor('vinyl-pitch-shifter', VinylPitchShifterProcessor);
`;

let registeredForContext: WeakMap<AudioContext, Promise<boolean>> = new WeakMap();

export async function createPitchShifterNode(
  ctx: AudioContext,
  initialSemitones = 0
): Promise<{
  input: AudioNode;
  output: AudioNode;
  setSemitones: (val: number) => void;
} | null> {
  if (typeof AudioWorkletNode === 'undefined' || !ctx.audioWorklet) {
    return null;
  }

  try {
    let regPromise = registeredForContext.get(ctx);
    if (!regPromise) {
      const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      regPromise = ctx.audioWorklet
        .addModule(url)
        .then(() => {
          URL.revokeObjectURL(url);
          return true;
        })
        .catch(() => {
          URL.revokeObjectURL(url);
          return false;
        });
      registeredForContext.set(ctx, regPromise);
    }

    const ok = await regPromise;
    if (!ok) return null;

    const node = new AudioWorkletNode(ctx, 'vinyl-pitch-shifter', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: {
        semitones: initialSemitones,
      },
    });

    const param = node.parameters.get('semitones');

    return {
      input: node,
      output: node,
      setSemitones: (val: number) => {
        if (!param) return;
        const clamped = Math.max(-12, Math.min(12, val));
        param.setTargetAtTime(clamped, ctx.currentTime, 0.02);
      },
    };
  } catch {
    return null;
  }
}
