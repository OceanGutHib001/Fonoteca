import { Track, VinylSideId } from '../types/music';
import { sortTracksByTrackNumber } from './albumTree';
import {
  doTrackTitlesMatch,
  RealVinylLookupResult,
  RealVinylSidesTitles,
  stripTrackDecorators,
} from './vinylLookup';

export interface VinylSidesResult {
  sideA: Track[];
  sideB: Track[];
  sideC: Track[];
  sideD: Track[];
  sideE: Track[];
  sideF: Track[];
  hasTwoSides: boolean;
  isDoubleLP: boolean;
  lpCount: number;
  availableSides: VinylSideId[];
  sidesMap: Record<VinylSideId, Track[]>;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface AlbumSideRule {
  albumKeywords: string[];
  excludeAlbumKeywords?: string[];
  realSides: RealVinylSidesTitles;
}

const HISTORY_CONTINUES_2LP: RealVinylSidesTitles = {
  A: [
    'Scream',
    "They Don't Care About Us",
    'Stranger in Moscow',
    'This Time Around',
  ],
  B: ['Earth Song', 'D.S.', 'Money', 'Come Together'],
  C: ['You Are Not Alone', 'Childhood', 'Tabloid Junkie', '2 Bad'],
  D: ['HIStory', 'Little Susie', 'Smile'],
  E: [],
  F: [],
};

// Verified real-world vinyl LP side layouts (1LP, 2LP, and 3LP)
const ALBUM_SIDE_RULES: AlbumSideRule[] = [
  {
    albumKeywords: ['off the wall'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake'],
    // Official 1979 1LP Vinyl
    realSides: {
      A: [
        "Don't Stop 'Til You Get Enough",
        'Rock with You',
        "Workin' Day and Night",
        'Get on the Floor',
      ],
      B: [
        'Off the Wall',
        'Girlfriend',
        "She's Out of My Life",
        "I Can't Help It",
        "It's the Falling in Love",
        'Burn This Disco Out',
      ],
      C: [],
      D: [],
      E: [],
      F: [],
    },
  },
  {
    albumKeywords: ['thriller'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake', '40'],
    // Official 1982 1LP Vinyl
    realSides: {
      A: [
        "Wanna Be Startin' Somethin'",
        'Baby Be Mine',
        'The Girl Is Mine',
        'Thriller',
      ],
      B: [
        'Beat It',
        'Billie Jean',
        'Human Nature',
        'P.Y.T. (Pretty Young Thing)',
        'The Lady in My Life',
      ],
      C: [],
      D: [],
      E: [],
      F: [],
    },
  },
  {
    albumKeywords: ['bad'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake'],
    // Official 1987 1LP Vinyl
    realSides: {
      A: [
        'Bad',
        'The Way You Make Me Feel',
        'Speed Demon',
        'Liberian Girl',
        'Just Good Friends',
      ],
      B: [
        'Another Part of Me',
        'Man in the Mirror',
        "I Just Can't Stop Loving You",
        'Dirty Diana',
        'Smooth Criminal',
      ],
      C: [],
      D: [],
      E: [],
      F: [],
    },
  },
  {
    albumKeywords: ['dangerous'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake'],
    // Official 1991 2LP Vinyl:
    // LP1: Side A (Jam..In the Closet), Side B (She Drives Me Wild..Heal the World)
    // LP2: Side C (Black or White..Give In to Me), Side D (Will You Be There..Dangerous)
    realSides: {
      A: ['Jam', 'Why You Wanna Trip on Me', 'In the Closet'],
      B: [
        'She Drives Me Wild',
        'Remember the Time',
        "Can't Let Her Get Away",
        'Heal the World',
      ],
      C: ['Black or White', 'Who Is It', 'Give In to Me'],
      D: ['Will You Be There', 'Keep the Faith', 'Gone Too Soon', 'Dangerous'],
      E: [],
      F: [],
    },
  },
  {
    albumKeywords: ['history'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake'],
    // Official 1995 3LP Vinyl (Sides A-F across LP 1, LP 2, LP 3)
    realSides: {
      A: [
        'Billie Jean',
        'The Way You Make Me Feel',
        'Black or White',
        'Rock with You',
        "She's Out of My Life",
        'Bad',
      ],
      B: [
        "I Just Can't Stop Loving You",
        'Man in the Mirror',
        'Thriller',
        'Beat It',
        'The Girl Is Mine',
      ],
      C: [
        'Remember the Time',
        "Don't Stop 'Til You Get Enough",
        "Wanna Be Startin' Somethin'",
        'Heal the World',
      ],
      D: [
        'Scream',
        "They Don't Care About Us",
        'Stranger in Moscow',
        'This Time Around',
        'Earth Song',
      ],
      E: [
        'D.S.',
        'Money',
        'Come Together',
        'You Are Not Alone',
        'Childhood',
        'Tabloid Junkie',
      ],
      F: ['2 Bad', 'HIStory', 'Little Susie', 'Smile'],
    },
  },
  {
    albumKeywords: ['invincible'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake'],
    // Official 2001 2LP Vinyl
    realSides: {
      A: ['Unbreakable', 'Heartbreaker', 'Invincible', 'Break of Dawn'],
      B: ['Heaven Can Wait', 'You Rock My World', 'Butterflies', 'Speechless'],
      C: ['2000 Watts', 'You Are My Life', 'Privacy', "Don't Walk Away"],
      D: ['Cry', 'The Lost Children', 'Whatever Happens', 'Threatened'],
      E: [],
      F: [],
    },
  },
  {
    albumKeywords: ['michael'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake'],
    // Standard 1LP Vinyl layout
    realSides: {
      A: [
        'Hold My Hand',
        'Hollywood Tonight',
        'Keep Your Head Up',
        '(I Like) The Way You Love Me',
        'Monster',
      ],
      B: [
        'Best of Joy',
        'Breaking News',
        "(I Can't Make It) Another Day",
        'Behind the Mask',
        'Much Too Soon',
      ],
      C: [],
      D: [],
      E: [],
      F: [],
    },
  },
  {
    albumKeywords: ['xscape'],
    excludeAlbumKeywords: ['unreleased', 'demo', 'outtake'],
    // Official 2014 1LP Vinyl (8 contemporary tracks)
    realSides: {
      A: [
        'Love Never Felt So Good',
        'Chicago',
        'Loving You',
        'A Place with No Name',
      ],
      B: [
        'Slave to the Rhythm',
        'Do You Know Where Your Children Are',
        'Blue Gangsta',
        'Xscape',
      ],
      C: [],
      D: [],
      E: [],
      F: [],
    },
  },
];

function splitTwoHalves(tracks: Track[]): [Track[], Track[]] {
  if (tracks.length <= 1) return [tracks, []];
  const half = Math.ceil(tracks.length / 2);
  return [tracks.slice(0, half), tracks.slice(half)];
}

function makeResult(
  sideA: Track[],
  sideB: Track[],
  sideC: Track[] = [],
  sideD: Track[] = [],
  sideE: Track[] = [],
  sideF: Track[] = []
): VinylSidesResult {
  const availableSides: VinylSideId[] = [];
  if (sideA.length > 0) availableSides.push('A');
  if (sideB.length > 0) availableSides.push('B');
  if (sideC.length > 0) availableSides.push('C');
  if (sideD.length > 0) availableSides.push('D');
  if (sideE.length > 0) availableSides.push('E');
  if (sideF.length > 0) availableSides.push('F');

  const hasLP1 = sideA.length > 0 || sideB.length > 0;
  const hasLP2 = sideC.length > 0 || sideD.length > 0;
  const hasLP3 = sideE.length > 0 || sideF.length > 0;
  const lpCount = (hasLP1 ? 1 : 0) + (hasLP2 ? 1 : 0) + (hasLP3 ? 1 : 0);

  return {
    sideA,
    sideB,
    sideC,
    sideD,
    sideE,
    sideF,
    hasTwoSides: availableSides.length > 1,
    isDoubleLP: lpCount >= 2,
    lpCount: Math.max(1, lpCount),
    availableSides: availableSides.length > 0 ? availableSides : ['A'],
    sidesMap: { A: sideA, B: sideB, C: sideC, D: sideD, E: sideE, F: sideF },
  };
}

// Compact empty leading/gap LPs so LP 1 (A/B) always exists before LP 2 (C/D) and LP 3 (E/F)
function compactDiscBuckets(
  buckets: Record<VinylSideId, Track[]>
): VinylSidesResult | null {
  const rawPairs: Array<[Track[], Track[]]> = [
    [buckets.A, buckets.B],
    [buckets.C, buckets.D],
    [buckets.E, buckets.F],
  ];
  const pairs = rawPairs.filter(([s1, s2]) => s1.length > 0 || s2.length > 0);

  if (pairs.length === 0) return null;

  // Ensure every active LP has at least its first side populated (split if only second side had tracks)
  const normalizedPairs = pairs.map(([s1, s2]) => {
    if (s1.length === 0 && s2.length > 0) {
      return splitTwoHalves(s2);
    }
    return [s1, s2] as [Track[], Track[]];
  });

  const [a, b] = normalizedPairs[0] ?? [[], []];
  const [c, d] = normalizedPairs[1] ?? [[], []];
  const [e, f] = normalizedPairs[2] ?? [[], []];

  const totalSides = [a, b, c, d, e, f].filter((s) => s.length > 0).length;
  if (totalSides < 2) return null;

  return makeResult(a, b, c, d, e, f);
}

function mapTracksToRealSides(
  ordered: Track[],
  realSides: RealVinylSidesTitles
): VinylSidesResult | null {
  const assigned = new Set<string>();
  const buckets: Record<VinylSideId, Track[]> = {
    A: [],
    B: [],
    C: [],
    D: [],
    E: [],
    F: [],
  };
  const sideOrder: VinylSideId[] = ['A', 'B', 'C', 'D', 'E', 'F'];

  // Pass 1: exact normalized title match first
  for (const side of sideOrder) {
    for (const targetTitle of realSides[side]) {
      const normTarget = stripTrackDecorators(targetTitle);
      const exactNormTarget = normalizeText(targetTitle);
      const match = ordered.find((t) => {
        if (assigned.has(t.id)) return false;
        const normTrack = normalizeText(t.title);
        if (normTrack === exactNormTarget) return true;
        return stripTrackDecorators(t.title) === normTarget;
      });
      if (match) {
        assigned.add(match.id);
        buckets[side].push(match);
      }
    }
  }

  // Pass 2: fuzzy contains match for remaining tracks
  for (const side of sideOrder) {
    for (const targetTitle of realSides[side]) {
      const alreadyHasTarget = buckets[side].some((t) =>
        doTrackTitlesMatch(t.title, targetTitle)
      );
      if (alreadyHasTarget) continue;

      const match = ordered.find(
        (t) => !assigned.has(t.id) && doTrackTitlesMatch(t.title, targetTitle)
      );
      if (match) {
        assigned.add(match.id);
        buckets[side].push(match);
      }
    }
  }

  // Require >= 60% of user's tracks to match so partial/unrelated hits never scramble the album
  if (assigned.size < Math.max(4, Math.ceil(ordered.length * 0.6))) {
    return null;
  }

  // Append only a couple of extra bonus tracks cleanly to the last active side
  const remaining = ordered.filter((t) => !assigned.has(t.id));
  if (remaining.length > 0) {
    const activeSides = sideOrder.filter((s) => buckets[s].length > 0);
    const lastActiveSide =
      activeSides.length > 0 ? activeSides[activeSides.length - 1] : 'B';
    buckets[lastActiveSide].push(...remaining);
  }

  return compactDiscBuckets(buckets);
}

export function splitAlbumSides(
  albumName: string,
  rawTracks: Track[],
  realLookup?: RealVinylLookupResult | null
): VinylSidesResult {
  const ordered = sortTracksByTrackNumber(rawTracks);

  // Albums with 5 or fewer tracks always stay on a single vinyl side (no flip needed)
  if (ordered.length <= 5) {
    return makeResult(ordered, []);
  }

  // 1. Built-in verified real vinyl catalog first (authoritative & instant)
  const normAlbum = normalizeText(albumName);

  // Special case: HIStory folder containing only Disc 2 ("HIStory Continues", Scream..Smile)
  if (
    normAlbum.includes('history') &&
    !normAlbum.includes('unreleased') &&
    !normAlbum.includes('demo') &&
    !normAlbum.includes('outtake')
  ) {
    const hasContinuesOnly =
      ordered.length <= 16 &&
      ordered.some((t) => doTrackTitlesMatch(t.title, 'Scream')) &&
      !ordered.some((t) => doTrackTitlesMatch(t.title, 'Billie Jean'));
    if (hasContinuesOnly) {
      const mappedContinues = mapTracksToRealSides(
        ordered,
        HISTORY_CONTINUES_2LP
      );
      if (mappedContinues) return mappedContinues;
    }
  }

  const matchedRule = ALBUM_SIDE_RULES.find((rule) => {
    const hasKeyword = rule.albumKeywords.some((kw) => normAlbum.includes(kw));
    if (!hasKeyword) return false;
    if (rule.excludeAlbumKeywords?.some((ex) => normAlbum.includes(ex))) {
      return false;
    }
    return true;
  });

  if (matchedRule) {
    const mapped = mapTracksToRealSides(ordered, matchedRule.realSides);
    if (mapped) {
      return mapped;
    }
  }

  // 2. Live researched real-life vinyl layout (from MusicBrainz cache)
  if (realLookup && realLookup.status === 'found') {
    const mapped = mapTracksToRealSides(ordered, realLookup.sides);
    if (mapped) {
      return mapped;
    }
  }

  // 3. Explicit multi-disc metadata (Disc 1 + Disc 2 + Disc 3 tags)
  const disc1Explicit = ordered.filter((t) => (t.discNumber ?? 1) === 1);
  const disc2Explicit = ordered.filter((t) => (t.discNumber ?? 1) === 2);
  const disc3Explicit = ordered.filter((t) => (t.discNumber ?? 1) >= 3);
  if (disc1Explicit.length > 0 && disc2Explicit.length > 0) {
    const [sideA, sideB] =
      disc1Explicit.length <= 4
        ? [disc1Explicit, []]
        : splitTwoHalves(disc1Explicit);
    const [sideC, sideD] =
      disc2Explicit.length <= 4
        ? [disc2Explicit, []]
        : splitTwoHalves(disc2Explicit);
    const [sideE, sideF] =
      disc3Explicit.length > 0
        ? disc3Explicit.length <= 4
          ? [disc3Explicit, []]
          : splitTwoHalves(disc3Explicit)
        : [[], []];
    return makeResult(sideA, sideB, sideC, sideD, sideE, sideF);
  }

  // 4. Fallback when no real vinyl edition is found: always 1 single LP with 2 sides (Side A & Side B)
  const half = Math.ceil(ordered.length / 2);
  return makeResult(ordered.slice(0, half), ordered.slice(half));
}
