import type {
  BallotBoxData,
  CandidateData,
  CyprusMapData,
  ElectionMeta,
  NeighborhoodData,
  RegionData,
} from '../types/election';

export const GITHUB_REPO = 'RYucel/kktc-secim-2026';
export const GITHUB_BRANCH = 'main';
export const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}`;

export type DataSourceMode = 'github' | 'local';

interface CacheEntry<T> {
  data: T;
  source: DataSourceMode;
}

const memCache = new Map<string, Promise<CacheEntry<unknown>>>();
let activeSource: DataSourceMode = 'github';

function shouldPreferLocal(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('source') === 'local';
}

export function getActiveSource(): DataSourceMode {
  return activeSource;
}

export function getDataUrl(relPath: string, source: DataSourceMode): string {
  const clean = relPath.replace(/^\/+/, '');
  if (source === 'github') {
    return `${GITHUB_RAW_BASE}/${clean}`;
  }
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${clean}`;
}

export function getLogoUrl(logoRelPath: string): string {
  return getDataUrl(logoRelPath, activeSource);
}

export function getLocalLogoFallbackUrl(logoRelPath: string): string {
  return getDataUrl(logoRelPath, 'local');
}

async function fetchJsonWithFallback<T>(relPath: string): Promise<CacheEntry<T>> {
  const preferLocal = shouldPreferLocal();
  const primary: DataSourceMode = preferLocal ? 'local' : 'github';
  const secondary: DataSourceMode = preferLocal ? 'github' : 'local';

  try {
    const res = await fetch(getDataUrl(relPath, primary), { cache: 'default' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as T;
    activeSource = primary;
    return { data, source: primary };
  } catch {
    const res2 = await fetch(getDataUrl(relPath, secondary), { cache: 'default' });
    if (!res2.ok) {
      throw new Error(`Veri yüklenemedi (${relPath}): HTTP ${res2.status}`);
    }
    const data = (await res2.json()) as T;
    activeSource = secondary;
    return { data, source: secondary };
  }
}

function loadCached<T>(relPath: string): Promise<CacheEntry<T>> {
  const existing = memCache.get(relPath);
  if (existing) return existing as Promise<CacheEntry<T>>;
  const p = fetchJsonWithFallback<T>(relPath);
  memCache.set(relPath, p as Promise<CacheEntry<unknown>>);
  return p;
}

export async function loadMeta(): Promise<CacheEntry<ElectionMeta>> {
  return loadCached<ElectionMeta>('data/meta.json');
}

export async function loadRegions(): Promise<CacheEntry<RegionData[]>> {
  return loadCached<RegionData[]>('data/regions.json');
}

export async function loadNeighborhoods(): Promise<CacheEntry<NeighborhoodData[]>> {
  return loadCached<NeighborhoodData[]>('data/neighborhoods.json');
}

export async function loadBallotBoxes(): Promise<CacheEntry<BallotBoxData[]>> {
  return loadCached<BallotBoxData[]>('data/ballot_boxes.json');
}

export async function loadCandidates(): Promise<CacheEntry<CandidateData[]>> {
  return loadCached<CandidateData[]>('data/candidates.json');
}

export async function loadPartyCandidateMahalle(
  partySlug: string
): Promise<CacheEntry<Record<string, [number, number][]>>> {
  return loadCached<Record<string, [number, number][]>>(`data/cand_mahalle/${partySlug}.json`);
}

export async function loadCyprusMap(): Promise<CacheEntry<CyprusMapData>> {
  return loadCached<CyprusMapData>('data/cyprus_map.json');
}
