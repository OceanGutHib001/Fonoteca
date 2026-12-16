import { EqBandConfig, EqPreset } from '../types/music';

export const EQ_BANDS: EqBandConfig[] = [
  { frequency: 60, label: '60 Hz', type: 'lowshelf' },
  { frequency: 230, label: '230 Hz', type: 'peaking' },
  { frequency: 910, label: '910 Hz', type: 'peaking' },
  { frequency: 3600, label: '3.6 kHz', type: 'peaking' },
  { frequency: 14000, label: '14 kHz', type: 'highshelf' },
];

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Plano', gains: [0, 0, 0, 0, 0] },
  { id: 'vinyl', name: 'Vinilo cálido', gains: [3.5, 2.5, 0.5, -1, 1.5] },
  { id: 'funk', name: 'Pop / Funk', gains: [4.5, 2, -1, 3, 4] },
  { id: 'rock', name: 'Rock', gains: [4, 1.5, -1.5, 3, 4.5] },
  { id: 'vocal', name: 'Voces', gains: [-1.5, 0.5, 4, 3, 1] },
  { id: 'bass', name: 'Graves', gains: [7, 4.5, 0, -1, 0.5] },
];

export const DEFAULT_EQ_GAINS: [number, number, number, number, number] = [
  0, 0, 0, 0, 0,
];
