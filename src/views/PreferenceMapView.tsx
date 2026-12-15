import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Expand, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { PartyBadge } from '../components/PartyBadge';
import { loadPartyCandidateMahalle } from '../lib/dataClient';
import { fmtInt, fmtPct, normalizeTr } from '../lib/format';
import type {
  CandidateData,
  CyprusMapData,
  DistrictName,
  ElectionMeta,
  ElectionYear,
  MapVillageShape,
  NeighborhoodData,
  PartyMeta,
} from '../types/election';

/**
 * Tercih Haritası — candidate preference votes on the 251 village/quarter polygons.
 *
 * Modes:
 *  - votes : raw preference votes (personal votes for independents) per polygon
 *  - rate  : preference votes ÷ the candidate's party seals (mühür) cast in that polygon
 *  - leader: which candidate of the party (optionally one district's list) topped preferences
 */

type PrefMode = 'votes' | 'rate' | 'leader';

interface PreferenceMapViewProps {
  selectedYear: ElectionYear;
  meta: ElectionMeta;
  candidates: CandidateData[];
  neighborhoods: NeighborhoodData[];
  mapData: CyprusMapData | null;
  partiesMap: Record<string, PartyMeta>;
  candId: string;
  onChangeCand: (id: string) => void;
  onOpenCandidate: (c: CandidateData) => void;
  onOpenNeighborhood: (n: NeighborhoodData) => void;
}

const DISTRICT_ORDER: DistrictName[] = [
  'Lefkoşa',
  'Gazimağusa',
  'Girne',
  'İskele',
  'Güzelyurt',
  'Lefke',
];

const LEADER_PALETTE = [
  '#1f77b4',
  '#e8590c',
  '#2b8a3e',
  '#c92a2a',
  '#7048e8',
  '#8c564b',
  '#d6336c',
  '#0c8599',
  '#a08a00',
  '#364fc7',
];
const LEADER_OTHER = '#a8a49a';
const NO_DATA = '#dcdad0';
const ZERO_FILL = '#ebe9e1';
const MIN_RATE_DENOM = 30;

// ---------- colour helpers ----------
function parseHex(h: string): [number, number, number] {
  const c = h.replace('#', '');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}
function lerpColor(t: number, a: string, b: string): string {
  const c = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const r = Math.round(r1 + (r2 - r1) * c);
  const g = Math.round(g1 + (g2 - g1) * c);
  const bl = Math.round(b1 + (b2 - b1) * c);
  return `#${[r, g, bl].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}
/** Sequential ramp light → party colour → darkened party colour. */
function ramp(base: string, t: number): string {
  const light = '#f3f0e4';
  const dark = lerpColor(0.45, base, '#000000');
  return t < 0.62 ? lerpColor(t / 0.62, light, base) : lerpColor((t - 0.62) / 0.38, base, dark);
}

/** Quantile thresholds on positive values; returns ascending unique cut points (k classes → ≤ k-1 cuts). */
function quantileBreaks(values: number[], k: number): number[] {
  const v = values.filter((x) => x > 0).sort((a, b) => a - b);
  if (v.length === 0) return [];
  const cuts: number[] = [];
  for (let i = 1; i < k; i++) {
    const q = v[Math.min(v.length - 1, Math.floor((i * v.length) / k))];
    if (q < v[v.length - 1] && (cuts.length === 0 || q > cuts[cuts.length - 1])) cuts.push(q);
  }
  return cuts;
}
function classIndex(x: number, cuts: number[]): number {
  let i = 0;
  while (i < cuts.length && x > cuts[i]) i++;
  return i;
}

interface VillageStat {
  votes: number;
  denom: number;
  rate: number | null;
  /** candidate → votes inside this polygon (whole party, all districts) */
  byCand: Map<string, number>;
}

export const PreferenceMapView: React.FC<PreferenceMapViewProps> = ({
  selectedYear,
  meta,
  candidates,
  neighborhoods,
  mapData,
  partiesMap,
  candId,
  onChangeCand,
  onOpenCandidate,
  onOpenNeighborhood,
}) => {
  const [mode, setMode] = useState<PrefMode>('votes');
  const [distFilter, setDistFilter] = useState<DistrictName | 'Tümü'>('Tümü');
  const [search, setSearch] = useState('');
  const [partyRows, setPartyRows] = useState<Record<string, [number, number][]> | null>(null);
  const [rowsKey, setRowsKey] = useState<string>('');
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const isDar2013 = selectedYear === 2009 || selectedYear === 2013;

  // ---------- candidate resolution ----------
  const personal = (c: CandidateData) => (c.party === 'BAGIMSIZ' ? c.toplam : c.tercih);

  const candidate = useMemo(() => {
    const found = candidates.find((c) => c.id === candId);
    if (found) return found;
    return [...candidates].sort((a, b) => personal(b) - personal(a))[0] ?? null;
  }, [candidates, candId]);

  const party = candidate?.party ?? 'CTP';
  const pMeta = partiesMap[party] ?? partiesMap['BAGIMSIZ'];
  const baseColor = pMeta?.color ?? '#2e8b57';
  const isIndependent = party === 'BAGIMSIZ';
  const voteWord = isIndependent ? 'Oy' : 'Tercih';
  const denomLabel = isIndependent
    ? 'Oy Kullanan'
    : isDar2013
      ? `${party} Seçmen Eşd.`
      : `${party} Mühür`;

  // Independents do not have an intra-party leader mode; fall back to votes if active.
  useEffect(() => {
    if (isIndependent && mode === 'leader') {
      setMode('votes');
    }
  }, [isIndependent, mode]);

  // If an external caller selects a candidate outside the active district filter, reset filter.
  useEffect(() => {
    if (candidate && distFilter !== 'Tümü' && candidate.district !== distFilter) {
      setDistFilter('Tümü');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidate?.id]);

  const partyOrder = useMemo(() => {
    const present = new Set(candidates.map((c) => c.party));
    return meta.parties.map((p) => p.code).filter((code) => present.has(code));
  }, [meta.parties, candidates]);

  const partyCands = useMemo(
    () =>
      candidates
        .filter((c) => c.party === party)
        .sort((a, b) => personal(b) - personal(a)),
    [candidates, party]
  );

  const listCands = useMemo(() => {
    const q = normalizeTr(search);
    return partyCands.filter(
      (c) =>
        (distFilter === 'Tümü' || c.district === distFilter) &&
        (!q || normalizeTr(c.name).includes(q))
    );
  }, [partyCands, distFilter, search]);

  const pool = useMemo(
    () => partyCands.filter((c) => distFilter === 'Tümü' || c.district === distFilter),
    [partyCands, distFilter]
  );

  // ---------- load per-mahalle candidate rows for the active party ----------
  useEffect(() => {
    if (!pMeta) return;
    const key = `${selectedYear}:${pMeta.slug}`;
    if (key === rowsKey && partyRows) return;
    let alive = true;
    setLoadErr(null);
    loadPartyCandidateMahalle(selectedYear, pMeta.slug)
      .then(({ data }) => {
        if (!alive) return;
        setPartyRows(data);
        setRowsKey(key);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setLoadErr(e instanceof Error ? e.message : 'Mahalle tercih verisi yüklenemedi');
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, pMeta?.slug]);

  const rowsReady = partyRows !== null && rowsKey === `${selectedYear}:${pMeta?.slug}`;

  const mahById = useMemo(() => new Map(neighborhoods.map((n) => [n.id, n])), [neighborhoods]);

  // A mahalle (electoral unit) can span several DLS polygons; keep every polygon it maps to.
  const mahToVillages = useMemo(() => {
    const m = new Map<number, string[]>();
    mapData?.villages.forEach((v) =>
      v.mahalleIds.forEach((id) => {
        const arr = m.get(id);
        if (arr) arr.push(v.id);
        else m.set(id, [v.id]);
      })
    );
    return m;
  }, [mapData]);

  /** mahalle → candidate → votes (whole party). Unit-level truth used for counts & rankings. */
  const mahCandVotes = useMemo(() => {
    const out = new Map<number, Map<string, number>>();
    if (!rowsReady || !partyRows) return out;
    for (const [cid, rows] of Object.entries(partyRows)) {
      for (const [mid, val] of rows) {
        let mm = out.get(mid);
        if (!mm) out.set(mid, (mm = new Map()));
        mm.set(cid, (mm.get(cid) ?? 0) + val);
      }
    }
    return out;
  }, [rowsReady, partyRows]);

  // ---------- aggregate to polygons ----------
  const villageStats = useMemo(() => {
    const out = new Map<string, VillageStat>();
    if (!mapData || !rowsReady || !partyRows) return out;

    for (const v of mapData.villages) {
      const linked = v.mahalleIds.map((id) => mahById.get(id)).filter(Boolean) as NeighborhoodData[];
      if (linked.length === 0) continue;
      const denom = linked.reduce(
        (s, m) => s + (isIndependent ? m.cast2026 : m.partyMuhur?.[party] ?? 0),
        0
      );
      out.set(v.id, { votes: 0, denom, rate: null, byCand: new Map() });
    }
    mahCandVotes.forEach((cm, mid) => {
      for (const vid of mahToVillages.get(mid) ?? []) {
        const st = out.get(vid);
        if (!st) continue;
        cm.forEach((val, cid) => st.byCand.set(cid, (st.byCand.get(cid) ?? 0) + val));
      }
    });
    const sel = candidate?.id ?? '';
    out.forEach((st) => {
      st.votes = st.byCand.get(sel) ?? 0;
      st.rate = st.denom > 0 ? st.votes / st.denom : null;
    });
    return out;
  }, [mapData, rowsReady, partyRows, mahById, mahToVillages, mahCandVotes, isIndependent, party, candidate?.id]);

  // ---------- classification ----------
  const scale = useMemo(() => {
    const breakVals: number[] = [];
    const allPos: number[] = [];
    villageStats.forEach((st) => {
      if (mode === 'votes') {
        if (st.votes > 0) {
          breakVals.push(st.votes);
          allPos.push(st.votes);
        }
      } else if (mode === 'rate' && st.rate !== null && st.rate > 0) {
        allPos.push(st.rate);
        if (st.denom >= 5) breakVals.push(st.rate);
      }
    });
    const min = allPos.length ? Math.min(...allPos) : 0;
    const max = allPos.length ? Math.max(...allPos) : 0;
    const rawCuts = quantileBreaks(breakVals.length ? breakVals : allPos, 5);
    const cuts = rawCuts.filter((c) => c > min && c < max);
    const n = cuts.length + 1;
    const colors = Array.from({ length: n }, (_, i) =>
      ramp(baseColor, n === 1 ? 0.8 : 0.16 + (0.84 * i) / (n - 1))
    );
    return { cuts, colors, min, max };
  }, [villageStats, mode, baseColor]);

  const candById = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);

  // Leader per polygon within pool (deterministic tie-break by overall preference votes)
  const leaderInfo = useMemo(() => {
    const poolIds = new Set(pool.map((c) => c.id));
    const overallVotes = (cid: string) => {
      const c = candById.get(cid);
      return c ? (c.party === 'BAGIMSIZ' ? c.toplam : c.tercih) : 0;
    };
    const rankEntries = (cm: Map<string, number>) =>
      [...cm.entries()]
        .filter(([cid, val]) => poolIds.has(cid) && val > 0)
        .sort((a, b) => b[1] - a[1] || overallVotes(b[0]) - overallVotes(a[0]));

    const perVillage = new Map<
      string,
      { leader: string; leaderVotes: number; second: string | null; secondVotes: number; poolTotal: number; tied: boolean }
    >();
    // Count leadership on electoral units (mahalle), so shared polygons are not double counted.
    const ledCount = new Map<string, number>();
    mahCandVotes.forEach((cm) => {
      const ranked = rankEntries(cm);
      if (ranked.length > 0) {
        const best = ranked[0][0];
        ledCount.set(best, (ledCount.get(best) ?? 0) + 1);
      }
    });
    villageStats.forEach((st, vid) => {
      const ranked = rankEntries(st.byCand);
      if (ranked.length > 0) {
        const total = ranked.reduce((s, [, v]) => s + v, 0);
        const [leader, leaderVotes] = ranked[0];
        const second = ranked[1]?.[0] ?? null;
        const secondVotes = ranked[1]?.[1] ?? 0;
        perVillage.set(vid, {
          leader,
          leaderVotes,
          second,
          secondVotes,
          poolTotal: total,
          tied: secondVotes > 0 && secondVotes === leaderVotes,
        });
      }
    });
    const ranking = [...ledCount.entries()].sort((a, b) => b[1] - a[1] || overallVotes(b[0]) - overallVotes(a[0]));
    const colorOf = new Map<string, string>();
    ranking.slice(0, LEADER_PALETTE.length).forEach(([cid], i) => colorOf.set(cid, LEADER_PALETTE[i]));
    return { perVillage, ranking, colorOf };
  }, [villageStats, mahCandVotes, pool, candById]);

  const getFill = (vid: string): { fill: string; opacity: number } => {
    const st = villageStats.get(vid);
    if (!st) return { fill: NO_DATA, opacity: 0.6 };
    if (mode === 'leader') {
      const li = leaderInfo.perVillage.get(vid);
      if (!li) return { fill: ZERO_FILL, opacity: 0.9 };
      const share = li.poolTotal > 0 ? li.leaderVotes / li.poolTotal : 0;
      return {
        fill: leaderInfo.colorOf.get(li.leader) ?? LEADER_OTHER,
        opacity: 0.5 + 0.48 * Math.max(0, Math.min(1, (share - 0.08) / 0.35)),
      };
    }
    const x = mode === 'votes' ? st.votes : st.rate;
    if (x === null) return { fill: NO_DATA, opacity: 0.6 };
    if (x <= 0) return { fill: ZERO_FILL, opacity: 0.95 };
    return { fill: scale.colors[classIndex(x, scale.cuts)], opacity: 0.96 };
  };

  // ---------- side stats ----------
  // Unit-level (mahalle) summary: each electoral unit counted once.
  const summary = useMemo(() => {
    let withVotes = 0;
    let total = 0;
    const items: { mah: NeighborhoodData; votes: number; denom: number; rate: number | null }[] = [];
    const sel = candidate?.id ?? '';
    for (const mah of neighborhoods) {
      const votes = mahCandVotes.get(mah.id)?.get(sel) ?? 0;
      const denom = isIndependent ? mah.cast2026 : mah.partyMuhur?.[party] ?? 0;
      if (votes > 0) withVotes++;
      total += votes;
      items.push({ mah, votes, denom, rate: denom > 0 ? votes / denom : null });
    }
    const byVotes = [...items].sort((a, b) => b.votes - a.votes);
    const top10Share = total > 0 ? byVotes.slice(0, 10).reduce((s, x) => s + x.votes, 0) / total : 0;
    const byRate = items
      .filter((x) => x.rate !== null && x.denom >= MIN_RATE_DENOM)
      .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
    const led = sel ? leaderInfo.ranking.find(([cid]) => cid === sel)?.[1] ?? 0 : 0;
    return { withVotes, total, units: items.length, byVotes, byRate, top10Share, led };
  }, [neighborhoods, mahCandVotes, isIndependent, party, leaderInfo, candidate?.id]);

  const polygonCount = mapData?.villages.length ?? 0;

  // ---------- map viewport (zoom / pan / expand) ----------
  const [vbX, vbY, vbW, vbH] = mapData?.viewBox ?? [0, 0, 1000, 600];
  const [viewBox, setViewBox] = useState<[number, number, number, number]>([vbX, vbY, vbW, vbH]);
  const [focusDist, setFocusDist] = useState<DistrictName | 'Tümü'>('Tümü');
  const [hovered, setHovered] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef({ active: false, sx: 0, sy: 0, ovb: [0, 0, 0, 0] as number[], moved: false });

  useEffect(() => {
    if (mapData) setViewBox(mapData.viewBox);
  }, [mapData]);

  useEffect(() => {
    if (!expanded) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('.drawer-backdrop')) setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  const zoomRatio = vbW / viewBox[2];
  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    setViewBox(([x, y, w, h]) => {
      const nw = Math.max(vbW / 12, Math.min(vbW, w / factor));
      const nh = nw * (vbH / vbW);
      const ax = cx ?? x + w / 2;
      const ay = cy ?? y + h / 2;
      const rx = (ax - x) / w;
      const ry = (ay - y) / h;
      const nx = Math.max(vbX - 40, Math.min(vbX + vbW - nw + 40, ax - rx * nw));
      const ny = Math.max(vbY - 40, Math.min(vbY + vbH - nh + 40, ay - ry * nh));
      return [nx, ny, nw, nh];
    });
  };
  const resetZoom = () => {
    setFocusDist('Tümü');
    setViewBox([vbX, vbY, vbW, vbH]);
  };
  const focusOn = (d: DistrictName | 'Tümü') => {
    setFocusDist(d);
    if (d === 'Tümü' || !mapData) return setViewBox([vbX, vbY, vbW, vbH]);
    const shape = mapData.districts.find((s) => s.name === d);
    if (!shape) return;
    const [x1, y1, x2, y2] = shape.bbox;
    let tw = Math.max(80, x2 - x1) * 1.48;
    let th = Math.max(60, y2 - y1) * 1.48;
    const aspect = vbW / vbH;
    if (tw / th > aspect) th = tw / aspect;
    else tw = th * aspect;
    setViewBox([(x1 + x2) / 2 - tw / 2, (y1 + y2) / 2 - th / 2, tw, th]);
  };
  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    e.preventDefault();
    const r = svgRef.current.getBoundingClientRect();
    const sx = viewBox[0] + ((e.clientX - r.left) / r.width) * viewBox[2];
    const sy = viewBox[1] + ((e.clientY - r.top) / r.height) * viewBox[3];
    zoomAt(e.deltaY < 0 ? 1.25 : 0.8, sx, sy);
  };
  const onDown = (e: React.MouseEvent<SVGSVGElement>) => {
    drag.current = { active: true, sx: e.clientX, sy: e.clientY, ovb: [...viewBox], moved: false };
  };
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!drag.current.active || !svgRef.current) return;
    const dx = e.clientX - drag.current.sx;
    const dy = e.clientY - drag.current.sy;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.current.moved = true;
    const r = svgRef.current.getBoundingClientRect();
    const [ox, oy, ow, oh] = drag.current.ovb;
    setViewBox([ox - (dx / r.width) * ow, oy - (dy / r.height) * oh, ow, oh]);
  };
  const onUp = () => {
    drag.current.active = false;
  };

  const villageLabel = (v: MapVillageShape) => v.label.split(' · ')[0];

  const fmtVal = (st: VillageStat | undefined): string => {
    if (!st) return '';
    if (mode === 'rate') return st.rate === null ? '—' : fmtPct(st.rate, 1);
    return fmtInt(st.votes);
  };

  const openVillage = (v: MapVillageShape) => {
    const first = v.mahalleIds[0];
    const n = first !== undefined ? mahById.get(first) : undefined;
    if (n) onOpenNeighborhood(n);
  };

  // ---------- render pieces ----------
  const renderLegend = () => {
    if (mode === 'leader') {
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', fontSize: '0.78rem' }}>
          {leaderInfo.ranking.slice(0, LEADER_PALETTE.length).map(([cid, n]) => {
            const c = candById.get(cid);
            return (
              <button
                key={cid}
                type="button"
                onClick={() => onChangeCand(cid)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  fontWeight: cid === candidate?.id ? 800 : 500,
                  color: 'var(--ink-primary)',
                  textDecoration: cid === candidate?.id ? 'underline' : 'none',
                }}
              >
                <span style={{ width: 12, height: 12, borderRadius: 2, background: leaderInfo.colorOf.get(cid) }} />
                {c?.name ?? cid} ({n})
              </button>
            );
          })}
          {leaderInfo.ranking.length > LEADER_PALETTE.length && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: 12, height: 12, borderRadius: 2, background: LEADER_OTHER }} />
              Diğer adaylar
            </span>
          )}
        </div>
      );
    }
    const { cuts, colors, min, max } = scale;
    const isRate = mode === 'rate';
    const f = (x: number) => (isRate ? fmtPct(x, 1) : fmtInt(x));
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px', fontSize: '0.76rem' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: 14, height: 12, background: ZERO_FILL, border: '1px solid #d4d1c5' }} />
          {isRate ? '%0' : '0'}
        </span>
        {colors.map((col, i) => {
          const lo = i === 0 ? min : cuts[i - 1];
          const hi = i === cuts.length ? max : cuts[i];
          const loTxt = i === 0 ? f(lo) : isRate ? f(lo) : fmtInt(lo + 1);
          return (
            <span key={col + i} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: 14, height: 12, background: col }} />
              <span className="tabular">
                {loTxt === f(hi) ? f(hi) : `${loTxt}–${f(hi)}`}
              </span>
            </span>
          );
        })}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--ink-muted)' }}>
          <span style={{ width: 14, height: 12, background: NO_DATA, opacity: 0.6 }} />
          Veri yok
        </span>
      </div>
    );
  };

  const renderReadout = () => {
    const v = hovered ? mapData?.villages.find((x) => x.id === hovered) : undefined;
    const st = hovered ? villageStats.get(hovered) : undefined;
    if (!v || !st || !candidate) {
      return (
        <span style={{ color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
          Köy/mahalle ayrıntısı için haritanın üzerine gelin, sandık detayları için tıklayın. Sürükleyerek
          kaydırabilir, tekerlekle yakınlaşabilirsiniz.
        </span>
      );
    }
    // In leader mode rank within active pool; in votes/rate mode rank within the full party so "Parti içi sıra" is exact.
    const rankScope = mode === 'leader' ? new Set(pool.map((c) => c.id)) : null;
    const ranked = [...st.byCand.entries()]
      .filter(([cid, val]) => val > 0 && (rankScope === null || rankScope.has(cid)))
      .sort((a, b) => b[1] - a[1]);
    const rank = ranked.findIndex(([cid]) => cid === candidate.id);
    const li = leaderInfo.perVillage.get(v.id);
    const leaderCand = li ? candById.get(li.leader) : undefined;
    const linked = v.mahalleIds.map((id) => mahById.get(id)?.name).filter(Boolean);
    const shared = v.mahalleIds.some((id) => (mahToVillages.get(id)?.length ?? 0) > 1);
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px 14px', width: '100%' }}>
        <div>
          <strong>{villageLabel(v)}</strong>{' '}
          <span style={{ color: 'var(--ink-muted)', fontSize: '0.8rem' }}>({v.district})</span>
          {linked.length > 1 && (
            <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>Bağlı: {linked.join(', ')}</div>
          )}
          {shared && (
            <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
              Sandık verisi komşu poligon(lar)la ortak seçim biriminden gelir.
            </div>
          )}
        </div>
        <div className="tabular" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: '0.83rem' }}>
          {mode === 'leader' && leaderCand && li ? (
            <>
              <span>
                Lider: <strong style={{ color: leaderInfo.colorOf.get(li.leader) ?? 'inherit' }}>{leaderCand.name}</strong>{' '}
                ({fmtInt(li.leaderVotes)} · {fmtPct(li.poolTotal > 0 ? li.leaderVotes / li.poolTotal : 0, 1)}
                {li.tied ? ' · eşitlik' : ''})
              </span>
              {li.second && (
                <span>
                  2.: {candById.get(li.second)?.name} ({fmtInt(li.secondVotes)})
                </span>
              )}
              <span>
                {candidate.name.split(' ').slice(-1)[0]}: <strong>{fmtInt(st.votes)}</strong>
                {rank >= 0 ? ` · ${rank + 1}. sıra` : ''}
              </span>
            </>
          ) : (
            <>
              <span>
                {voteWord}: <strong>{fmtInt(st.votes)}</strong>
              </span>
              <span>
                {denomLabel}: <strong>{fmtInt(st.denom)}</strong>
              </span>
              <span>
                Oran: <strong>{st.rate === null ? '—' : fmtPct(st.rate, 1)}</strong>
              </span>
              {!isIndependent && (
                <span>
                  Parti içi sıra: <strong>{rank >= 0 ? `${rank + 1} / ${ranked.length}` : '—'}</strong>
                </span>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const renderMap = (big: boolean) => {
    if (!mapData) {
      return <div className="panel">Harita yükleniyor...</div>;
    }
    return (
      <>
        <div className="map-toolbar">
          <div className="chip-row" style={{ gap: '4px' }}>
            <button
              type="button"
              className="chip-btn"
              style={{ height: '28px', fontSize: '0.78rem', paddingInline: '9px' }}
              aria-pressed={focusDist === 'Tümü'}
              onClick={resetZoom}
            >
              Ada Geneli
            </button>
            {mapData.districts.map((d) => (
              <button
                key={d.name}
                type="button"
                className="chip-btn"
                style={{ height: '28px', fontSize: '0.78rem', paddingInline: '9px' }}
                aria-pressed={focusDist === d.name}
                onClick={() => focusOn(d.name)}
              >
                {d.name}
              </button>
            ))}
          </div>
          {!big && (
            <button
              type="button"
              className="btn-primary"
              style={{ height: '32px', fontSize: '0.82rem', paddingInline: '11px' }}
              onClick={() => setExpanded(true)}
            >
              <Expand size={14} />
              Büyük Harita
            </button>
          )}
        </div>

        <div className={big ? 'map-stage map-stage-expanded' : 'map-stage'}>
          <svg
            ref={svgRef}
            viewBox={viewBox.join(' ')}
            className="map-svg"
            role="img"
            aria-label={`${candidate?.name ?? ''} köy/mahalle tercih oyu haritası`}
            onWheel={onWheel}
            onMouseDown={onDown}
            onMouseMove={onMove}
            onMouseUp={onUp}
            onMouseLeave={() => {
              onUp();
              setHovered(null);
            }}
          >
            <path d={mapData.islandPath} fill="#e8e5db" stroke="#c8c5b8" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            {mapData.villages.map((v) => {
              const { fill, opacity } = getFill(v.id);
              const isHover = hovered === v.id;
              const dim = focusDist !== 'Tümü' && v.district !== focusDist;
              const ledBySel =
                mode === 'leader' && candidate && leaderInfo.perVillage.get(v.id)?.leader === candidate.id;
              return (
                <path
                  key={v.id}
                  d={v.d}
                  fill={fill}
                  fillOpacity={dim ? opacity * 0.4 : opacity}
                  stroke={isHover ? '#1a1a18' : ledBySel ? '#1a1a18' : '#ffffff'}
                  strokeWidth={isHover ? 2.2 : ledBySel ? 1.6 : 0.7}
                  vectorEffect="non-scaling-stroke"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHovered(v.id)}
                  onClick={() => {
                    if (!drag.current.moved) openVillage(v);
                  }}
                />
              );
            })}
            {mapData.districts.map((d) => (
              <path
                key={`b-${d.name}`}
                d={d.d}
                fill="none"
                stroke="#1a1a18"
                strokeWidth={candidate?.district === d.name ? 2.2 : 1.1}
                strokeOpacity={candidate?.district === d.name ? 0.9 : 0.5}
                vectorEffect="non-scaling-stroke"
                style={{ pointerEvents: 'none' }}
              />
            ))}
            {zoomRatio >= 1.8 &&
              mapData.villages.map((v) => {
                const fs = ((big ? 10.5 : 9) / zoomRatio) * 1.3;
                const st = villageStats.get(v.id);
                const showVal = mode !== 'leader' && zoomRatio >= 2.4 && st;
                return (
                  <g key={`l-${v.id}`} style={{ pointerEvents: 'none' }}>
                    <text
                      x={v.lx}
                      y={v.ly}
                      textAnchor="middle"
                      fontSize={fs}
                      fontWeight={700}
                      fill="#1a1a18"
                      stroke="#ffffff"
                      strokeWidth={fs * 0.35}
                      paintOrder="stroke"
                    >
                      {villageLabel(v)}
                    </text>
                    {showVal && (
                      <text
                        x={v.lx}
                        y={v.ly + fs * 1.1}
                        textAnchor="middle"
                        fontSize={fs * 0.9}
                        fontWeight={800}
                        fill="#1a1a18"
                        stroke="#ffffff"
                        strokeWidth={fs * 0.32}
                        paintOrder="stroke"
                      >
                        {fmtVal(st)}
                      </text>
                    )}
                  </g>
                );
              })}
          </svg>

          <div className="map-zoom-controls" aria-label="Harita yakınlaştırma kontrolleri">
            <button type="button" onClick={() => zoomAt(1.45)} title="Yakınlaştır" aria-label="Yakınlaştır">
              <ZoomIn size={15} />
            </button>
            <button type="button" onClick={() => zoomAt(0.7)} title="Uzaklaştır" aria-label="Uzaklaştır">
              <ZoomOut size={15} />
            </button>
            <button type="button" onClick={resetZoom} title="Ada Geneline Sıfırla" aria-label="Ada Geneline Sıfırla">
              <RotateCcw size={15} />
            </button>
            {candidate && (
              <button
                type="button"
                onClick={() => focusOn(candidate.district)}
                title={`${candidate.district} ilçesine odaklan`}
                aria-label={`${candidate.district} ilçesine odaklan`}
              >
                <Maximize2 size={15} />
              </button>
            )}
          </div>

          {!rowsReady && !loadErr && (
            <div
              style={{
                position: 'absolute',
                left: 12,
                top: 12,
                background: 'rgba(255,255,255,0.92)',
                padding: '6px 10px',
                borderRadius: 4,
                fontSize: '0.8rem',
                fontWeight: 700,
              }}
            >
              Mahalle tercih verisi yükleniyor...
            </div>
          )}
        </div>

        <div className="map-readout">{renderReadout()}</div>
        <div>{renderLegend()}</div>
        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
          Harita: Kıbrıs Tapu ve Kadastro Dairesi (DLS, 2024 İdari Sınırlar) · Tercih verisi: KKTC YSK ({selectedYear})
          {mode !== 'leader' && ' · Renk sınıfları adayın kendi dağılımının beşte birlik dilimleridir.'}
        </div>
      </>
    );
  };

  if (!candidate) {
    return <div className="panel">Bu seçim yılı için aday verisi bulunamadı.</div>;
  }

  const modeFormula =
    mode === 'votes'
      ? isIndependent
        ? 'Her köy/mahallede adayın aldığı ham oy sayısı.'
        : 'Her köy/mahallede adayın aldığı ham tercih oyu sayısı.'
      : mode === 'rate'
        ? isIndependent
          ? 'Formül: Adayın köy/mahallede aldığı oy ÷ o köy/mahallede oy kullanan seçmen.'
          : `Formül: Adayın köy/mahallede aldığı tercih oyu ÷ ${party} partisinin o köy/mahallede aldığı ${isDar2013 ? 'seçmen eşdeğeri' : 'mühür'} sayısı.`
        : `Her köy/mahallede ${party} ${distFilter === 'Tümü' ? 'adayları' : `${distFilter} adayları`} arasında en çok tercih oyu alan aday. Renk koyuluğu liderin parti içi tercih payını gösterir; seçili adayın lider olduğu yerler kalın çerçevelidir.`;

  return (
    <div>
      {/* Controls */}
      <div className="filter-bar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '10px' }}>
        <div className="chip-row" style={{ gap: '5px' }}>
          <span className="control-label" style={{ marginRight: 4 }}>Parti:</span>
          {partyOrder.map((code) => (
            <button
              key={code}
              type="button"
              className="chip-btn"
              aria-pressed={party === code}
              style={{ height: '30px', fontSize: '0.8rem', paddingInline: '10px' }}
              onClick={() => {
                if (code === party) return;
                const top = candidates
                  .filter((c) => c.party === code && (distFilter === 'Tümü' || c.district === distFilter))
                  .sort((a, b) => personal(b) - personal(a))[0] ??
                  candidates.filter((c) => c.party === code).sort((a, b) => personal(b) - personal(a))[0];
                if (top) onChangeCand(top.id);
              }}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: partiesMap[code]?.color ?? '#888',
                  display: 'inline-block',
                  marginRight: 5,
                }}
              />
              {code === 'BAGIMSIZ' ? 'Bağımsız' : code}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <div className="segmented" role="group" aria-label="Aday ilçesi">
            <button type="button" aria-pressed={distFilter === 'Tümü'} onClick={() => setDistFilter('Tümü')}>
              Tüm İlçeler
            </button>
            {DISTRICT_ORDER.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={distFilter === d}
                onClick={() => {
                  setDistFilter(d);
                  if (candidate.district !== d) {
                    const top = partyCands.find((c) => c.district === d);
                    if (top) onChangeCand(top.id);
                  }
                }}
              >
                {d}
              </button>
            ))}
          </div>
          <input
            id="prefmap-cand-search"
            name="prefmapCandSearch"
            type="search"
            className="text-input"
            style={{ minWidth: '170px', height: '34px' }}
            placeholder="Aday ara..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Aday ara"
          />
          <select
            id="prefmap-cand-select"
            name="prefmapCandSelect"
            className="select-input"
            style={{ minWidth: '260px', flex: '1 1 260px', maxWidth: '460px' }}
            value={candidate.id}
            onChange={(e) => onChangeCand(e.target.value)}
            aria-label="Aday seçimi"
          >
            {!listCands.some((c) => c.id === candidate.id) && (
              <option value={candidate.id}>
                {candidate.name} ({candidate.district} · {fmtInt(personal(candidate))})
              </option>
            )}
            {listCands.map((c) => (
              <option key={c.id} value={c.id}>
                {c.elected ? '★ ' : ''}
                {c.name} ({c.district} · {fmtInt(personal(c))} {isIndependent ? 'oy' : 'tercih'})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <div className="segmented" role="group" aria-label="Harita göstergesi">
            <button type="button" aria-pressed={mode === 'votes'} onClick={() => setMode('votes')}>
              {isIndependent ? 'Oy Sayısı' : 'Tercih Oyu Sayısı'}
            </button>
            <button type="button" aria-pressed={mode === 'rate'} onClick={() => setMode('rate')}>
              {isIndependent ? 'Oy Oranı (%)' : `Tercih / ${isDar2013 ? 'Seçmen Eşd.' : 'Mühür'} (%)`}
            </button>
            {!isIndependent && (
              <button type="button" aria-pressed={mode === 'leader'} onClick={() => setMode('leader')}>
                Parti İçi Tercih Lideri
              </button>
            )}
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', flex: '1 1 320px' }}>{modeFormula}</span>
        </div>
      </div>

      {loadErr && (
        <div className="panel" role="alert" style={{ marginBottom: 12, color: 'var(--negative)' }}>
          {loadErr}
        </div>
      )}

      <div className="prefmap-grid">
        {/* Map column */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="panel-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="panel-title">
                {candidate.name} — {mode === 'leader' ? `${party} Parti İçi Tercih Liderleri` : `Köy/Mahalle ${voteWord} Haritası`}
              </h2>
              <p className="panel-subtitle">
                {selectedYear} · {summary.units} seçim birimi (mahalle/köy), {polygonCount} harita poligonu ·{' '}
                {candidate.district} ilçesi kalın sınırla gösterilir
              </p>
            </div>
          </div>
          {!expanded && renderMap(false)}
        </div>

        {/* Side column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: 6 }}>
              <PartyBadge partyCode={candidate.party} partiesMap={partiesMap} size="sm" />
              {candidate.elected && (
                <span className="elected-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Award size={12} /> Seçildi
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenCandidate(candidate)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                fontSize: '1.22rem',
                fontWeight: 900,
                letterSpacing: '-0.02em',
                textAlign: 'left',
                color: 'var(--ink-primary)',
              }}
              title="Aday dosyasını aç"
            >
              {candidate.name}
            </button>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
              {candidate.district} · Pusula #{candidate.ballotRank}
              {!isIndependent && ` · Tercih sırası #${candidate.prefRank}`}
            </p>
            <div className="drawer-stats-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginTop: 10, marginBottom: 0 }}>
              <div className="drawer-stat">
                <div className="drawer-stat-label">{isIndependent ? 'Toplam Oy' : 'Tercih Oyu'}</div>
                <div className="drawer-stat-value" style={{ color: baseColor }}>
                  {fmtInt(personal(candidate))}
                </div>
              </div>
              <div className="drawer-stat">
                <div className="drawer-stat-label">Oy Aldığı Yer</div>
                <div className="drawer-stat-value">
                  {fmtInt(summary.withVotes)} / {fmtInt(summary.units)}
                </div>
              </div>
              <div className="drawer-stat">
                <div className="drawer-stat-label">Kendi İlçesi Payı</div>
                <div className="drawer-stat-value">{fmtPct(candidate.homeDistrictShare, 1)}</div>
              </div>
              <div className="drawer-stat">
                <div className="drawer-stat-label">
                  {mode === 'leader' ? 'Lider Olduğu Yer' : 'İlk 10 Yerin Payı'}
                </div>
                <div className="drawer-stat-value">
                  {mode === 'leader' ? fmtInt(summary.led) : fmtPct(summary.top10Share, 1)}
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header" style={{ marginBottom: 8 }}>
              <div>
                <h3 className="panel-title">
                  {mode === 'leader'
                    ? 'En Çok Yerde Lider Olan Adaylar'
                    : mode === 'rate'
                      ? `En Yüksek ${voteWord} Oranı`
                      : `En Çok ${voteWord} Aldığı Yerler`}
                </h3>
                <p className="panel-subtitle">
                  {mode === 'leader'
                    ? 'Adaya tıklayarak haritasını açın'
                    : mode === 'rate'
                      ? `Payda ≥ ${MIN_RATE_DENOM} olan köy/mahalleler · satıra tıklayın`
                      : 'Satıra tıklayarak sandık detayını açın'}
                </p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table drawer-compact-table">
                {mode === 'leader' ? (
                  <>
                    <thead>
                      <tr>
                        <th>Aday</th>
                        <th>İlçe</th>
                        <th className="num">Lider</th>
                        <th className="num">Tercih</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderInfo.ranking.slice(0, 12).map(([cid, n]) => {
                        const c = candById.get(cid);
                        if (!c) return null;
                        return (
                          <tr
                            key={cid}
                            className="clickable"
                            onClick={() => onChangeCand(cid)}
                            style={cid === candidate.id ? { background: 'var(--bg-subtle)' } : undefined}
                          >
                            <td>
                              <span
                                style={{
                                  display: 'inline-block',
                                  width: 10,
                                  height: 10,
                                  borderRadius: 2,
                                  marginRight: 6,
                                  background: leaderInfo.colorOf.get(cid) ?? LEADER_OTHER,
                                }}
                              />
                              <strong>{c.name}</strong>
                            </td>
                            <td>{c.district}</td>
                            <td className="num">{fmtInt(n)}</td>
                            <td className="num">{fmtInt(c.tercih)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </>
                ) : (
                  <>
                    <thead>
                      <tr>
                        <th>Köy / Mahalle</th>
                        <th className="num">{voteWord}</th>
                        <th className="num">{denomLabel}</th>
                        <th className="num">Oran</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(mode === 'rate' ? summary.byRate : summary.byVotes)
                        .filter((x) => x.votes > 0)
                        .slice(0, 12)
                        .map(({ mah, votes, denom, rate }) => (
                          <tr
                            key={mah.id}
                            className="clickable"
                            onClick={() => onOpenNeighborhood(mah)}
                            onMouseEnter={() => setHovered(mahToVillages.get(mah.id)?.[0] ?? null)}
                            onMouseLeave={() => setHovered(null)}
                          >
                            <td>
                              <strong>{mah.name}</strong>{' '}
                              <span style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>{mah.district}</span>
                            </td>
                            <td className="num">
                              <strong>{fmtInt(votes)}</strong>
                            </td>
                            <td className="num">{fmtInt(denom)}</td>
                            <td className="num">{rate === null ? '—' : fmtPct(rate, 1)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </>
                )}
              </table>
            </div>
          </div>
        </div>
      </div>

      {expanded && (
        <div
          className="map-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Tercih haritası — büyük görünüm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div className="map-modal-dialog">
            <div className="map-modal-header">
              <div>
                <h2 style={{ fontSize: '1.22rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
                  {candidate.name} ({candidate.party}) — {mode === 'leader' ? 'Parti İçi Tercih Liderleri' : `${voteWord} Haritası`} ({selectedYear})
                </h2>
                <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>{modeFormula}</p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setExpanded(false)}>
                <X size={16} />
                Kapat
              </button>
            </div>
            {renderMap(true)}
          </div>
        </div>
      )}
    </div>
  );
};
