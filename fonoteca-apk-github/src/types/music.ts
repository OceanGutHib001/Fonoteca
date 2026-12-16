export type VinylStyle =
  | 'classic'
  | 'transparent'
  | 'splatter'
  | 'picture'
  | 'gold'
  | 'neon';
export type VinylSideId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface VinylPressingConfig {
  style: VinylStyle;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year?: number;
  trackNumber?: number;
  discNumber?: number;
  duration: number; // seconds
  format: string;
  sampleRate?: number;
  bitrate?: number;
  fileName: string;
  fileSize: number;
  fileLastModified?: number;
  mimeType: string;
  folderPath?: string;
  folderSegments?: string[];
  importOrder?: number;
  coverArt?: string;
  liked: boolean;
  playCount: number;
  addedAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type LibraryView =
  | { type: 'albums'; selectedAlbumId?: string }
  | { type: 'artists'; selectedArtist?: string };

export type AlbumSortMode = 'folder' | 'year' | 'import';

export interface ImportStatus {
  active: boolean;
  total: number;
  processed: number;
  added: number;
  skipped: number;
  currentFile: string;
}

export interface EqBandConfig {
  frequency: number;
  label: string;
  type: BiquadFilterType;
}

export interface EqPreset {
  id: string;
  name: string;
  gains: [number, number, number, number, number];
}

