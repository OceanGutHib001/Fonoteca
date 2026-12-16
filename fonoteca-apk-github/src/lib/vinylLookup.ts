import { Track } from '../types/music';

export interface RealVinylSidesTitles {
  A: string[];
  B: string[];
  C: string[];
  D: string[];
  E: string[];
  F: string[];
}

export interface RealVinylLookupResult {
  key: string;
  status: 'found' | 'not_found';
  resolvedArtist?: string;
  resolvedAlbum?: string;
  lpCount: number;
  isDoubleLP: boolean;
  sides: RealVinylSidesTitles;
  checkedAt: number;
}

const STORAGE_KEY = 'fonoteca_vinyl_lookup_v4';
const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const NOT_FOUND_TTL_MS = 12 * 60 * 60 * 1000;

const inFlightRequests = new Map<string, Promise<RealVinylLookupResult | null>>();
let lastMbRequestAt = 0;

export function normalizeLookupText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripTrackDecorators(value: string): string {
  return normalizeLookupText(
    value
      .replace(/^\d+[-.]\d+\s*[-–—.]?\s*/, '')
      .replace(/^\d{1,3}\s*[-–—.]\s*/, '')
      .replace(
        /\((?:remaster(?:ed)?|album version|single version|radio edit|bonus track|deluxe|original(?: version)?|mono|stereo|live|feat\.?[^)]*|with [^)]*|\d{4}[^)]*)\)/gi,
        ''
      )
      .replace(
        /\[(?:remaster(?:ed)?|explicit|clean|flac|mp3|wav|\d{4}[^\]]*)\]/gi,
        ''
      )
  );
}

function cleanAlbumSearchName(albumName: string): string {
  return albumName
    .replace(/^\d{1,3}\s*[-._)]\s*/, '')
    .replace(/\[(?:flac|mp3|wav|alac|aac|vinyl|lp|2lp|3lp|cd|\d{4}[^\]]*)\]/gi, '')
    .replace(/\((?:19\d{2}|20\d{2}|deluxe[^)]*|remaster[^)]*|special edition[^)]*)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanArtistSearchName(artist: string): string {
  const norm = normalizeLookupText(artist);
  if (
    !norm ||
    norm === 'artista desconocido' ||
    norm === 'unknown artist' ||
    norm === 'various artists' ||
    norm === 'varios artistas'
  ) {
    return '';
  }
  return artist.trim();
}

export function getVinylLookupCacheKey(artist: string, albumName: string): string {
  const a = normalizeLookupText(cleanArtistSearchName(artist) || 'unknown');
  const b = normalizeLookupText(cleanAlbumSearchName(albumName) || albumName);
  return `${a}:::${b}`;
}

export function loadVinylLookupCache(): Record<string, RealVinylLookupResult> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, RealVinylLookupResult>;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function saveVinylLookupEntry(entry: RealVinylLookupResult): void {
  try {
    const cache = loadVinylLookupCache();
    cache[entry.key] = entry;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

function isCacheEntryFresh(entry: RealVinylLookupResult | undefined): boolean {
  if (!entry) return false;
  const age = Date.now() - entry.checkedAt;
  if (entry.status === 'found') {
    return age < FOUND_TTL_MS;
  }
  return age < NOT_FOUND_TTL_MS;
}

export function doTrackTitlesMatch(a: string, b: string): boolean {
  const na = stripTrackDecorators(a);
  const nb = stripTrackDecorators(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 5 && nb.length >= 5 && (na.includes(nb) || nb.includes(na))) {
    return true;
  }
  return false;
}

async function throttledMbFetch(url: string): Promise<Response> {
  const now = Date.now();
  const waitMs = Math.max(0, 1050 - (now - lastMbRequestAt));
  if (waitMs > 0) {
    await new Promise((r) => window.setTimeout(r, waitMs));
  }
  lastMbRequestAt = Date.now();

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7000);
  try {
    return await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

interface MbReleaseTrack {
  number?: string;
  title?: string;
  recording?: { title?: string };
}

interface MbMedium {
  format?: string;
  position?: number;
  'track-count'?: number;
  tracks?: MbReleaseTrack[];
}

interface MbArtistCredit {
  name?: string;
  joinphrase?: string;
  artist?: { name?: string };
}

interface MbSearchRelease {
  id: string;
  title?: string;
  status?: string;
  date?: string;
  'track-count'?: number;
  media?: Array<{ format?: string; 'track-count'?: number }>;
  'artist-credit'?: MbArtistCredit[];
  'release-group'?: {
    'primary-type'?: string;
    'secondary-types'?: string[];
  };
}

interface MbReleaseDetail {
  id: string;
  title?: string;
  status?: string;
  media?: MbMedium[];
  'artist-credit'?: MbArtistCredit[];
}

function formatArtistCredit(credits?: MbArtistCredit[]): string | undefined {
  if (!credits || credits.length === 0) return undefined;
  const joined = credits
    .map((c) => `${c.name || c.artist?.name || ''}${c.joinphrase || ''}`)
    .join('')
    .trim();
  if (!joined || normalizeLookupText(joined) === 'various artists') {
    return undefined;
  }
  return joined;
}

function emptySides(): RealVinylSidesTitles {
  return { A: [], B: [], C: [], D: [], E: [], F: [] };
}

function extractSidesFromMedia(
  mediaList: MbMedium[]
): RealVinylSidesTitles | null {
  const vinylMedia = mediaList.filter((m) => {
    const fmt = normalizeLookupText(m.format || '');
    return !fmt || fmt.includes('vinyl') || fmt.includes('lp') || fmt.includes('12');
  });
  const activeMedia = vinylMedia.length > 0 ? vinylMedia : mediaList;
  if (activeMedia.length === 0) return null;

  const sides = emptySides();

  if (activeMedia.length === 1) {
    const tracks = activeMedia[0].tracks || [];
    if (tracks.length === 0) return null;
    const hasLetteredSides = tracks.some((t) =>
      /^[a-f]/i.test((t.number || '').trim())
    );
    if (hasLetteredSides) {
      for (const tr of tracks) {
        const title = (tr.title || tr.recording?.title || '').trim();
        if (!title) continue;
        const letter = (tr.number || '').trim().charAt(0).toUpperCase();
        if (
          letter === 'A' ||
          letter === 'B' ||
          letter === 'C' ||
          letter === 'D' ||
          letter === 'E' ||
          letter === 'F'
        ) {
          sides[letter].push(title);
        }
      }
    } else {
      const half = Math.ceil(tracks.length / 2);
      tracks.forEach((tr, idx) => {
        const title = (tr.title || tr.recording?.title || '').trim();
        if (!title) return;
        if (idx < half) sides.A.push(title);
        else sides.B.push(title);
      });
    }
  } else {
    // 2LP or 3LP: LP 1 -> A/B, LP 2 -> C/D, LP 3 -> E/F
    const lpPairs: Array<['A' | 'C' | 'E', 'B' | 'D' | 'F']> = [
      ['A', 'B'],
      ['C', 'D'],
      ['E', 'F'],
    ];

    const assignDisc = (
      discTracks: MbReleaseTrack[],
      firstSide: 'A' | 'C' | 'E',
      secondSide: 'B' | 'D' | 'F'
    ) => {
      if (discTracks.length === 0) return;
      const hasLetters = discTracks.some((t) =>
        /^[a-f]/i.test((t.number || '').trim())
      );
      if (hasLetters) {
        for (const tr of discTracks) {
          const title = (tr.title || tr.recording?.title || '').trim();
          if (!title) continue;
          const letter = (tr.number || '').trim().charAt(0).toUpperCase();
          if (letter === 'A' || letter === 'C' || letter === 'E') {
            if (
              (letter === 'C' || letter === 'E') &&
              firstSide === 'A'
            ) {
              sides[letter].push(title);
            } else {
              sides[firstSide].push(title);
            }
          } else if (letter === 'B' || letter === 'D' || letter === 'F') {
            if (
              (letter === 'D' || letter === 'F') &&
              secondSide === 'B'
            ) {
              sides[letter].push(title);
            } else {
              sides[secondSide].push(title);
            }
          } else {
            sides[firstSide].push(title);
          }
        }
      } else {
        const half = Math.ceil(discTracks.length / 2);
        discTracks.forEach((tr, idx) => {
          const title = (tr.title || tr.recording?.title || '').trim();
          if (!title) return;
          if (idx < half) sides[firstSide].push(title);
          else sides[secondSide].push(title);
        });
      }
    };

    for (let i = 0; i < Math.min(3, activeMedia.length); i++) {
      assignDisc(activeMedia[i].tracks || [], lpPairs[i][0], lpPairs[i][1]);
    }
  }

  const totalParsed =
    sides.A.length +
    sides.B.length +
    sides.C.length +
    sides.D.length +
    sides.E.length +
    sides.F.length;
  if (totalParsed === 0) return null;
  return sides;
}

function scoreReleaseCandidate(
  rel: MbSearchRelease,
  cleanAlbum: string,
  cleanArtist: string,
  userTrackCount: number
): number {
  let score = 0;
  const relTitle = normalizeLookupText(rel.title || '');
  const targetTitle = normalizeLookupText(cleanAlbum);

  if (relTitle === targetTitle) score += 55;
  else if (relTitle.includes(targetTitle) || targetTitle.includes(relTitle)) {
    score += 25;
  }

  // Avoid remix/karaoke/tribute/instrumental mismatches unless the album itself asks for them
  const unwantedMods = ['remix', 'instrumental', 'karaoke', 'tribute', 'cover'];
  for (const mod of unwantedMods) {
    if (relTitle.includes(mod) && !targetTitle.includes(mod)) {
      score -= 55;
    }
  }

  if (cleanArtist) {
    const relArtist = normalizeLookupText(
      formatArtistCredit(rel['artist-credit']) || ''
    );
    const targetArtist = normalizeLookupText(cleanArtist);
    if (relArtist === targetArtist) score += 45;
    else if (relArtist.includes(targetArtist) || targetArtist.includes(relArtist)) {
      score += 20;
    }
  }

  const status = normalizeLookupText(rel.status || '');
  if (status === 'official') score += 40;
  else if (status === 'bootleg' || status === 'pseudo release') score -= 60;

  const primaryType = normalizeLookupText(
    rel['release-group']?.['primary-type'] || ''
  );
  if (userTrackCount >= 6) {
    if (primaryType === 'album') score += 35;
    else if (primaryType === 'single') score -= 90;
    else if (primaryType === 'ep') score -= 35;
  }

  const totalCount =
    rel['track-count'] ??
    rel.media?.reduce((sum, m) => sum + (m['track-count'] || 0), 0) ??
    0;
  if (totalCount > 0) {
    const diff = Math.abs(totalCount - userTrackCount);
    score += Math.max(-45, 50 - diff * 6);
  }

  const vinylCount = (rel.media || []).filter((m) =>
    normalizeLookupText(m.format || '').includes('vinyl')
  ).length;
  if (vinylCount >= 1 && vinylCount <= 3) {
    score += 25;
  }

  return score;
}

async function searchMusicBrainzReleases(
  query: string
): Promise<MbSearchRelease[]> {
  const url = `https://musicbrainz.org/ws/2/release?query=${encodeURIComponent(
    query
  )}&fmt=json&limit=12`;
  const res = await throttledMbFetch(url);
  if (!res.ok) return [];
  const data = (await res.json()) as { releases?: MbSearchRelease[] };
  return Array.isArray(data.releases) ? data.releases : [];
}

export async function researchAlbumVinylLayout(
  artist: string,
  albumName: string,
  tracks: Track[]
): Promise<RealVinylLookupResult | null> {
  if (tracks.length <= 5) return null;

  const key = getVinylLookupCacheKey(artist, albumName);
  const cache = loadVinylLookupCache();
  const cached = cache[key];
  if (isCacheEntryFresh(cached)) {
    return cached;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const existingPromise = inFlightRequests.get(key);
  if (existingPromise) {
    return existingPromise;
  }

  const work = (async (): Promise<RealVinylLookupResult | null> => {
    try {
      const cleanAlbum = cleanAlbumSearchName(albumName) || albumName.trim();
      const cleanArtist = cleanArtistSearchName(artist);

      let candidates: MbSearchRelease[] = [];
      if (cleanArtist) {
        candidates = await searchMusicBrainzReleases(
          `release:"${cleanAlbum}" AND artist:"${cleanArtist}" AND format:Vinyl`
        );
        if (candidates.length === 0) {
          candidates = await searchMusicBrainzReleases(
            `release:(${cleanAlbum}) AND artist:(${cleanArtist}) AND format:Vinyl`
          );
        }
      }

      if (candidates.length === 0) {
        candidates = await searchMusicBrainzReleases(
          `release:"${cleanAlbum}" AND format:Vinyl`
        );
      }

      if (candidates.length === 0) {
        const notFound: RealVinylLookupResult = {
          key,
          status: 'not_found',
          lpCount: 1,
          isDoubleLP: false,
          sides: emptySides(),
          checkedAt: Date.now(),
        };
        saveVinylLookupEntry(notFound);
        return notFound;
      }

      const ranked = [...candidates].sort(
        (a, b) =>
          scoreReleaseCandidate(b, cleanAlbum, cleanArtist, tracks.length) -
          scoreReleaseCandidate(a, cleanAlbum, cleanArtist, tracks.length)
      );

      const userTitles = tracks.map((t) => t.title);
      const minRequiredMatches = Math.min(
        tracks.length,
        Math.max(4, Math.ceil(tracks.length * 0.6))
      );

      for (const candidate of ranked.slice(0, 3)) {
        const detailUrl = `https://musicbrainz.org/ws/2/release/${candidate.id}?inc=recordings+artists&fmt=json`;
        const detailRes = await throttledMbFetch(detailUrl);
        if (!detailRes.ok) continue;
        const detail = (await detailRes.json()) as MbReleaseDetail;
        const media = detail.media || [];
        const extracted = extractSidesFromMedia(media);
        if (!extracted) continue;

        const allMbTitles = [
          ...extracted.A,
          ...extracted.B,
          ...extracted.C,
          ...extracted.D,
          ...extracted.E,
          ...extracted.F,
        ];
        const matchedCount = userTitles.filter((ut) =>
          allMbTitles.some((mbTitle) => doTrackTitlesMatch(ut, mbTitle))
        ).length;

        if (matchedCount < minRequiredMatches) continue;

        const hasDisc2Matches = [...extracted.C, ...extracted.D].some((mbTitle) =>
          userTitles.some((ut) => doTrackTitlesMatch(ut, mbTitle))
        );
        const hasDisc3Matches = [...extracted.E, ...extracted.F].some((mbTitle) =>
          userTitles.some((ut) => doTrackTitlesMatch(ut, mbTitle))
        );

        const lpCount = hasDisc3Matches ? 3 : hasDisc2Matches ? 2 : 1;

        const found: RealVinylLookupResult = {
          key,
          status: 'found',
          resolvedArtist: formatArtistCredit(detail['artist-credit']),
          resolvedAlbum: detail.title?.trim() || undefined,
          lpCount,
          isDoubleLP: lpCount >= 2,
          sides: {
            A: extracted.A,
            B: extracted.B,
            C: hasDisc2Matches || hasDisc3Matches ? extracted.C : [],
            D: hasDisc2Matches || hasDisc3Matches ? extracted.D : [],
            E: hasDisc3Matches ? extracted.E : [],
            F: hasDisc3Matches ? extracted.F : [],
          },
          checkedAt: Date.now(),
        };
        saveVinylLookupEntry(found);
        return found;
      }

      const notFound: RealVinylLookupResult = {
        key,
        status: 'not_found',
        lpCount: 1,
        isDoubleLP: false,
        sides: emptySides(),
        checkedAt: Date.now(),
      };
      saveVinylLookupEntry(notFound);
      return notFound;
    } catch {
      return null;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, work);
  return work;
}
