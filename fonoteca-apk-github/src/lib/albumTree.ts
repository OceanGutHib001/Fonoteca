import { AlbumSortMode, Track } from '../types/music';

export interface AlbumNode {
  id: string; // unique path key, e.g. "Off The Wall" or "Off The Wall/Off The Wall Unreleased Songs"
  name: string; // display album or folder name
  folderName: string;
  folderPath: string;
  depth: number;
  artist: string;
  year?: number;
  coverArt?: string;
  tracks: Track[]; // direct tracks in this folder/album (sorted by disc + trackNumber)
  children: AlbumNode[]; // nested subfolders (e.g. Off The Wall Unreleased Songs)
  totalTracksCount: number; // direct + nested tracks
  totalDuration: number; // direct + nested duration
  minImportOrder: number;
  parentId?: string;
}

export function sortTracksByTrackNumber(tracks: Track[]): Track[] {
  return [...tracks].sort((a, b) => {
    const discDiff = (a.discNumber ?? 1) - (b.discNumber ?? 1);
    if (discDiff !== 0) return discDiff;

    const aNum = a.trackNumber ?? Number.MAX_SAFE_INTEGER;
    const bNum = b.trackNumber ?? Number.MAX_SAFE_INTEGER;
    if (aNum !== bNum) return aNum - bNum;

    return a.fileName.localeCompare(b.fileName, 'es', {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

interface MutableNode {
  id: string;
  folderName: string;
  folderPath: string;
  tracks: Track[];
  childrenMap: Map<string, MutableNode>;
  parentId?: string;
}

function collectDescendantTracks(node: AlbumNode): Track[] {
  const result = [...node.tracks];
  for (const child of node.children) {
    result.push(...collectDescendantTracks(child));
  }
  return result;
}

function finalizeNode(
  node: MutableNode,
  depth: number,
  sortMode: AlbumSortMode
): AlbumNode {
  const sortedTracks = sortTracksByTrackNumber(node.tracks);

  const finalizedChildren = Array.from(node.childrenMap.values()).map((child) =>
    finalizeNode(child, depth + 1, sortMode)
  );

  sortAlbumNodesInPlace(finalizedChildren, sortMode);

  // Determine representative metadata from direct tracks first, or recursively from descendants
  const allTracks = [...sortedTracks];
  if (allTracks.length === 0) {
    for (const child of finalizedChildren) {
      allTracks.push(...collectDescendantTracks(child));
    }
  }

  let coverArt = sortedTracks.find((t) => Boolean(t.coverArt))?.coverArt;
  if (!coverArt) {
    coverArt =
      finalizedChildren.find((c) => Boolean(c.coverArt))?.coverArt ||
      allTracks.find((t) => Boolean(t.coverArt))?.coverArt;
  }

  // Pick most frequent / earliest non-null year among direct tracks (or children)
  const yearCounts = new Map<number, number>();
  for (const t of sortedTracks) {
    if (t.year) {
      yearCounts.set(t.year, (yearCounts.get(t.year) || 0) + 1);
    }
  }
  let year: number | undefined;
  let bestCount = 0;
  for (const [y, count] of yearCounts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      year = y;
    }
  }
  if (!year) {
    year = finalizedChildren.find((c) => Boolean(c.year))?.year;
  }

  // Representative artist
  const artistCounts = new Map<string, number>();
  for (const t of sortedTracks.length > 0 ? sortedTracks : allTracks) {
    if (t.artist && t.artist !== 'Artista desconocido') {
      artistCounts.set(t.artist, (artistCounts.get(t.artist) || 0) + 1);
    }
  }
  let artist = 'Artista desconocido';
  let topArtistCount = 0;
  for (const [name, count] of artistCounts.entries()) {
    if (count > topArtistCount) {
      topArtistCount = count;
      artist = name;
    }
  }

  // Album display name:
  // - Subfolders (e.g. "Off The Wall Unreleased Songs") keep their folderName so bonus subfolders stay distinct.
  // - If the folder itself is named after the Artist (e.g. "Rick Astley/01.mp3") or is a generic container ("Sin álbum"),
  //   display the real ID3 album name from its tracks (e.g. "Whenever You Need Somebody").
  const normalizeText = (s: string) =>
    s.trim().toLowerCase().replace(/\s+/g, ' ');
  const albumCounts = new Map<string, number>();
  for (const t of sortedTracks) {
    if (t.album && t.album !== 'Sin álbum') {
      albumCounts.set(t.album, (albumCounts.get(t.album) || 0) + 1);
    }
  }
  let topAlbumName: string | undefined;
  let topAlbumCount = 0;
  for (const [name, count] of albumCounts.entries()) {
    if (count > topAlbumCount) {
      topAlbumCount = count;
      topAlbumName = name;
    }
  }

  const normFolder = normalizeText(node.folderName);
  const normArtist = normalizeText(artist);
  const isArtistFolder =
    artist !== 'Artista desconocido' &&
    (normFolder === normArtist ||
      (normArtist.split(' ').length >= 2 && normFolder.startsWith(normArtist)));
  const isGenericFolder =
    normFolder === 'sin álbum' ||
    normFolder === 'sin album' ||
    normFolder === 'others' ||
    normFolder === 'otros' ||
    normFolder === 'sueltas';

  let displayName = node.folderName;
  if (topAlbumName) {
    if (
      isArtistFolder ||
      isGenericFolder ||
      (depth === 0 &&
        albumCounts.size === 1 &&
        sortedTracks[0]?.folderSegments === undefined)
    ) {
      displayName = topAlbumName;
    }
  }

  const directDuration = sortedTracks.reduce(
    (sum, t) => sum + (t.duration || 0),
    0
  );
  const childrenDuration = finalizedChildren.reduce(
    (sum, c) => sum + c.totalDuration,
    0
  );
  const childrenTrackCount = finalizedChildren.reduce(
    (sum, c) => sum + c.totalTracksCount,
    0
  );

  const importOrders: number[] = [];
  for (const t of sortedTracks) {
    importOrders.push(t.importOrder ?? t.addedAt);
  }
  for (const c of finalizedChildren) {
    importOrders.push(c.minImportOrder);
  }
  const minImportOrder =
    importOrders.length > 0 ? Math.min(...importOrders) : Number.MAX_SAFE_INTEGER;

  return {
    id: node.id,
    name: displayName,
    folderName: node.folderName,
    folderPath: node.folderPath,
    depth,
    artist,
    year,
    coverArt,
    tracks: sortedTracks,
    children: finalizedChildren,
    totalTracksCount: sortedTracks.length + childrenTrackCount,
    totalDuration: directDuration + childrenDuration,
    minImportOrder,
    parentId: node.parentId,
  };
}

function getLeadingFolderNumber(name: string): number | null {
  const match = name.trim().match(/^(\d+)(?:[\s.\-_)]|$)/);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  return Number.isNaN(num) ? null : num;
}

function sortAlbumNodesInPlace(nodes: AlbumNode[], sortMode: AlbumSortMode): void {
  nodes.sort((a, b) => {
    if (sortMode === 'year') {
      const aYear = a.year ?? 9999;
      const bYear = b.year ?? 9999;
      if (aYear !== bYear) return aYear - bYear;
    } else if (sortMode === 'import') {
      if (a.minImportOrder !== b.minImportOrder) {
        return a.minImportOrder - b.minImportOrder;
      }
    } else {
      // 'folder' mode: respect explicit numeric folder prefixes first (01, 02...),
      // then chronological release year (Off The Wall 1979 -> Thriller 1982 -> Bad 1987),
      // then natural folder name.
      const aNum = getLeadingFolderNumber(a.folderName);
      const bNum = getLeadingFolderNumber(b.folderName);
      if (aNum !== null && bNum !== null && aNum !== bNum) {
        return aNum - bNum;
      }
      if (a.year && b.year && a.year !== b.year) {
        return a.year - b.year;
      }
    }
    return a.folderName.localeCompare(b.folderName, 'es', {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

export function buildAlbumTree(
  tracks: Track[],
  sortMode: AlbumSortMode = 'folder'
): {
  topAlbums: AlbumNode[];
  nodeById: Map<string, AlbumNode>;
  flatOrderedAlbums: AlbumNode[];
} {
  const root: MutableNode = {
    id: '__root__',
    folderName: '',
    folderPath: '',
    tracks: [],
    childrenMap: new Map(),
  };

  for (const track of tracks) {
    const segments =
      track.folderSegments && track.folderSegments.length > 0
        ? track.folderSegments
        : [track.album || 'Sin álbum'];

    let current = root;
    let builtPath = '';
    for (const seg of segments) {
      builtPath = builtPath ? `${builtPath}/${seg}` : seg;
      let child = current.childrenMap.get(seg);
      if (!child) {
        child = {
          id: builtPath,
          folderName: seg,
          folderPath: builtPath,
          tracks: [],
          childrenMap: new Map(),
          parentId: current.id === '__root__' ? undefined : current.id,
        };
        current.childrenMap.set(seg, child);
      }
      current = child;
    }
    current.tracks.push(track);
  }

  // Unwrap top-level library root container folders (e.g. "Music/" or "Michael Jackson/")
  // 1) Any single root folder with 0 direct tracks and subfolders
  // 2) Or a single root library folder with >= 2 subfolders that also happens to have loose tracks at root
  let topMutableNodes = Array.from(root.childrenMap.values());
  while (
    topMutableNodes.length === 1 &&
    topMutableNodes[0].childrenMap.size > 0 &&
    (topMutableNodes[0].tracks.length === 0 ||
      topMutableNodes[0].childrenMap.size >= 2)
  ) {
    const wrapper = topMutableNodes[0];
    const unwrapped = Array.from(wrapper.childrenMap.values());
    const unwrappedByName = new Map(
      unwrapped.map((child) => [child.folderName, child])
    );

    // Move any loose root tracks into their ID3 album bucket so the root folder name never poses as an album
    for (const looseTrack of wrapper.tracks) {
      const bucketName =
        looseTrack.album && looseTrack.album !== 'Sin álbum'
          ? looseTrack.album
          : 'Sueltas';
      let bucket = unwrappedByName.get(bucketName);
      if (!bucket) {
        bucket = {
          id: `${wrapper.id}/${bucketName}`,
          folderName: bucketName,
          folderPath: `${wrapper.folderPath}/${bucketName}`,
          tracks: [],
          childrenMap: new Map(),
          parentId: undefined,
        };
        unwrapped.push(bucket);
        unwrappedByName.set(bucketName, bucket);
      }
      bucket.tracks.push(looseTrack);
    }

    for (const child of unwrapped) {
      child.parentId = undefined;
    }
    topMutableNodes = unwrapped;
  }

  const topAlbums = topMutableNodes.map((n) => finalizeNode(n, 0, sortMode));
  sortAlbumNodesInPlace(topAlbums, sortMode);

  const nodeById = new Map<string, AlbumNode>();
  const flatOrderedAlbums: AlbumNode[] = [];

  // Only register folders that actually contain direct audio tracks as playable albums;
  // intermediate artist/category folders (e.g. C418/, Rick Astley/, videogames music/, others/) are containers only.
  const indexTree = (node: AlbumNode) => {
    if (node.tracks.length > 0) {
      nodeById.set(node.id, node);
      flatOrderedAlbums.push(node);
    }
    for (const child of node.children) {
      indexTree(child);
    }
  };

  for (const album of topAlbums) {
    indexTree(album);
  }

  return { topAlbums, nodeById, flatOrderedAlbums };
}
