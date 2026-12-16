import { parseBlob } from 'music-metadata';
import { Track } from '../types/music';

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'flac',
  'ogg',
  'm4a',
  'aac',
  'opus',
  'webm',
  'aiff',
  'aif',
  'mp4',
]);

export function isSupportedAudioFile(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) {
    return true;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return AUDIO_EXTENSIONS.has(ext);
}

function getFileExtensionLabel(fileName: string, mimeType: string): string {
  const ext = fileName.split('.').pop()?.toUpperCase();
  if (ext && ext.length <= 5) return ext;
  if (mimeType.includes('mpeg')) return 'MP3';
  if (mimeType.includes('flac')) return 'FLAC';
  if (mimeType.includes('wav')) return 'WAV';
  if (mimeType.includes('ogg')) return 'OGG';
  if (mimeType.includes('mp4') || mimeType.includes('aac')) return 'M4A';
  return 'AUDIO';
}

function parseTrackNumberFromFilename(fileName: string): number | undefined {
  const baseName = fileName.replace(/\.[^/.]+$/, '').trim();
  // Match patterns like "01 Wanna Be Startin' Somethin'", "02 - Baby Be Mine", "1. Title", "1-01 Title"
  const discTrackMatch = baseName.match(/^\d+[-.](\d{1,3})[\s.\-_]+/);
  if (discTrackMatch) {
    const n = Number.parseInt(discTrackMatch[1], 10);
    if (n > 0 && n < 1000) return n;
  }
  const leadingMatch = baseName.match(/^(\d{1,3})[\s.\-_]+/);
  if (leadingMatch) {
    const n = Number.parseInt(leadingMatch[1], 10);
    if (n > 0 && n < 1000) return n;
  }
  return undefined;
}

function parseYearFromText(text?: string): number | undefined {
  if (!text) return undefined;
  const match = text.match(/\b(19\d{2}|20\d{2})\b/);
  if (match) {
    const y = Number.parseInt(match[1], 10);
    if (y >= 1900 && y <= 2099) return y;
  }
  return undefined;
}

function parseFilenameFallback(fileName: string): { title: string; artist: string } {
  const baseName = fileName.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  const cleaned =
    baseName.replace(/^(?:\d+[-.])?\d{1,3}[\s.\-_]+/, '').trim() || baseName;

  const separatorMatch = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (separatorMatch) {
    return {
      artist: separatorMatch[1].trim(),
      title: separatorMatch[2].trim(),
    };
  }
  return {
    artist: 'Artista desconocido',
    title: cleaned || fileName,
  };
}

function extractFolderSegments(relativePath?: string): string[] {
  if (!relativePath) return [];
  const normalized = relativePath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();
  const parts = normalized.split('/').filter(Boolean);
  // Last part is the file name itself
  if (parts.length <= 1) return [];
  return parts.slice(0, -1);
}

async function compressCoverArt(
  data: Uint8Array,
  format: string
): Promise<string | undefined> {
  try {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const blob = new Blob([copy.buffer], { type: format || 'image/jpeg' });
    const url = URL.createObjectURL(blob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = url;
      });

      const maxDim = 360;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;

      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', 0.82);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return undefined;
  }
}

async function readAudioDurationFallback(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve) => {
      const audio = new Audio();
      const timeout = window.setTimeout(() => {
        cleanup();
        resolve(0);
      }, 4000);

      const cleanup = () => {
        window.clearTimeout(timeout);
        audio.src = '';
        URL.revokeObjectURL(url);
      };

      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
        cleanup();
        resolve(dur);
      };
      audio.onerror = () => {
        cleanup();
        resolve(0);
      };
      audio.src = url;
    });
  } catch {
    URL.revokeObjectURL(url);
    return 0;
  }
}

export interface FileWithPath {
  file: File;
  relativePath?: string;
}

export async function extractTrackMetadata(
  file: File,
  options?: { relativePath?: string; importOrder?: number }
): Promise<Track> {
  const relPath =
    options?.relativePath ||
    (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
    undefined;
  const folderSegments = extractFolderSegments(relPath);
  const immediateFolder =
    folderSegments.length > 0
      ? folderSegments[folderSegments.length - 1]
      : undefined;

  const fallback = parseFilenameFallback(file.name);
  let title = fallback.title;
  let artist = fallback.artist;
  let album = immediateFolder || 'Sin álbum';
  let year: number | undefined;
  let trackNumber: number | undefined = parseTrackNumberFromFilename(file.name);
  let discNumber: number | undefined;
  let duration = 0;
  let sampleRate: number | undefined;
  let bitrate: number | undefined;
  let coverArt: string | undefined;

  try {
    const metadata = await parseBlob(file, { duration: true });
    if (metadata.common.title?.trim()) {
      title = metadata.common.title.trim();
    }
    if (metadata.common.artist?.trim()) {
      artist = metadata.common.artist.trim();
    } else if (metadata.common.albumArtist?.trim()) {
      artist = metadata.common.albumArtist.trim();
    }
    if (metadata.common.album?.trim()) {
      album = metadata.common.album.trim();
    }
    if (metadata.common.year) {
      year = metadata.common.year;
    } else if (metadata.common.originalYear) {
      year = metadata.common.originalYear;
    } else if (metadata.common.date) {
      year = parseYearFromText(metadata.common.date);
    }
    if (metadata.common.trackNumber) {
      trackNumber = metadata.common.trackNumber;
    }
    if (metadata.common.discNumber) {
      discNumber = metadata.common.discNumber;
    }
    if (metadata.format.duration && Number.isFinite(metadata.format.duration)) {
      duration = metadata.format.duration;
    }
    if (metadata.format.sampleRate) {
      sampleRate = metadata.format.sampleRate;
    }
    if (metadata.format.bitrate) {
      bitrate = Math.round(metadata.format.bitrate / 1000);
    }

    const picture = metadata.common.picture?.[0];
    if (picture && picture.data?.length) {
      coverArt = await compressCoverArt(picture.data, picture.format);
    }
  } catch {
    // Fallback gracefully to filename + HTMLAudioElement duration
  }

  if (!year) {
    year = parseYearFromText(immediateFolder) || parseYearFromText(album);
  }

  if (!duration || duration <= 0) {
    duration = await readAudioDurationFallback(file);
  }

  return {
    id: crypto.randomUUID(),
    title,
    artist,
    album,
    year,
    trackNumber,
    discNumber,
    duration,
    format: getFileExtensionLabel(file.name, file.type),
    sampleRate,
    bitrate,
    fileName: file.name,
    fileSize: file.size,
    fileLastModified: file.lastModified,
    mimeType: file.type || 'audio/mpeg',
    folderPath: folderSegments.length > 0 ? folderSegments.join('/') : undefined,
    folderSegments: folderSegments.length > 0 ? folderSegments : undefined,
    importOrder: options?.importOrder ?? Date.now(),
    coverArt,
    liked: false,
    playCount: 0,
    addedAt: Date.now(),
  };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) {
    return `${mb.toFixed(1)} MB`;
  }
  return `${(mb / 1024).toFixed(2)} GB`;
}
