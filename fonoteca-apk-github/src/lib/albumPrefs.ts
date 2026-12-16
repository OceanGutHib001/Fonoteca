import { VinylPressingConfig, VinylSideId, VinylStyle } from '../types/music';

const DUST_STORAGE_KEY = 'fonoteca_album_dust';
const PRESSING_STORAGE_KEY = 'fonoteca_album_pressings';

export const DEFAULT_PRESSING: VinylPressingConfig = {
  style: 'classic',
};

export function getLpNumberForSide(side: VinylSideId): 1 | 2 | 3 {
  if (side === 'E' || side === 'F') return 3;
  if (side === 'C' || side === 'D') return 2;
  return 1;
}

export function getLpPressingKey(albumId: string, lpNumber: 1 | 2 | 3): string {
  return `${albumId}::lp${lpNumber}`;
}

export function getAlbumLpPressing(
  map: Record<string, VinylPressingConfig>,
  albumId: string,
  lpNumber: 1 | 2 | 3
): VinylPressingConfig {
  const perLp = map[getLpPressingKey(albumId, lpNumber)];
  if (perLp) return perLp;
  if (lpNumber === 1 && map[albumId]) return map[albumId];
  return DEFAULT_PRESSING;
}

export function loadAlbumDustMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(DUST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, number>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveAlbumDustMap(map: Record<string, number>): void {
  try {
    localStorage.setItem(DUST_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadAlbumPressingsMap(): Record<string, VinylPressingConfig> {
  try {
    const raw = localStorage.getItem(PRESSING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, VinylPressingConfig>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveAlbumPressingsMap(
  map: Record<string, VinylPressingConfig>
): void {
  try {
    localStorage.setItem(PRESSING_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export const VINYL_STYLE_LABELS: Record<VinylStyle, string> = {
  classic: 'Negro clásico',
  transparent: 'Transparente',
  splatter: 'Marmoleado',
  picture: 'Picture Disc',
  gold: 'Edición Oro',
  neon: 'Neón Glow',
};
