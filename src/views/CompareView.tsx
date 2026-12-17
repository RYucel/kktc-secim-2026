import React, { useEffect, useMemo, useState } from 'react';
import { PartyBadge } from '../components/PartyBadge';
import { fmtInt, fmtPct, fmtPts, normalizeTr } from '../lib/format';
import type {
  CandidateData,
  DistrictName,
  ElectionMeta,
  ElectionYear,
  NeighborhoodData,
  PartyMeta,
  RegionData,
} from '../types/election';

interface CompareViewProps {
  selectedYear: ElectionYear;
  meta: ElectionMeta;
  partiesMap: Record<string, PartyMeta>;
  regions: RegionData[];
  neighborhoods: NeighborhoodData[];
  candidates: CandidateData[];
  candAId: string;
  candBId: string;
  onChangeCandA: (id: string) => void;
  onChangeCandB: (id: string) => void;
  onOpenNeighborhood: (m: NeighborhoodData) => void;
}

type StudioMode = 'candidates' | 'places' | 'scatter';
type ScatterMetric =
  | 'turnout2026'
  | 'invalidRate2026'
  | 'registered2026'
  | 'ctpDelta'
  | 'ubpDelta'
  | `party:${string}`;

const DISTRICT_ORDER: DistrictName[] = [
  'Lefkoşa',
  'Gazimağusa',
  'Girne',
  'İskele',
  'Güzelyurt',
  'Lefke',
];

function getScatterVal(m: NeighborhoodData, k: ScatterMetric): number | null {
  if (k.startsWith('party:')) {
    const pcode = k.slice(6);
    return (m.shares2026[pcode] ?? 0) * 100;
  }
  switch (k) {
    case 'turnout2026':
      return m.turnout2026 * 100;
    case 'invalidRate2026':
      return m.invalidRate2026 * 100;
    case 'registered2026':
      return m.registered2026;
    case 'ctpDelta':
      return m.deltas22_26['CTP'];
    case 'ubpDelta':
      return m.deltas22_26['UBP'];
    default:
      return null;
  }
}

export const CompareView: React.FC<CompareViewProps> = ({
  selectedYear,
  meta,
  partiesMap,
  regions,
  neighborhoods,
  candidates,
  candAId,
  candBId,
  onChangeCandA,
  onChangeCandB,
  onOpenNeighborhood,
}) => {
  const [mode, setMode] = useState<StudioMode>(candidates.length > 0 ? 'candidates' : 'places');
  const [candSearchA, setCandSearchA] = useState('');
  const [candSearchB, setCandSearchB] = useState('');

  useEffect(() => {
    if (candidates.length === 0 && mode === 'candidates') {
      setMode('places');
    }
  }, [candidates.length, mode]);

  // Place comparison state
  const [placeLevel, setPlaceLevel] = useState<'region' | 'neighborhood'>('region');
  const [placeAKey, setPlaceAKey] = useState<string>(regions[0]?.id ?? '');
  const [placeBKey, setPlaceBKey] = useState<string>(regions[1]?.id ?? '');

  // Scatter state
  const [xMetric, setXMetric] = useState<ScatterMetric>('turnout2026');
  const [yMetric, setYMetric] = useState<ScatterMetric>('party:UBP');
  const [scatterDistrict, setScatterDistrict] = useState<string>('Tümü');
  const [hoverDot, setHoverDot] = useState<NeighborhoodData | null>(null);

  const scatterMetrics = useMemo<
    { key: ScatterMetric; label: string; isPct: boolean; isPts?: boolean }[]
  >(() => {
    const partyOpts = meta.parties
      .filter((p) => p.code !== 'BAGIMSIZ')
      .map((p) => ({
        key: `party:${p.code}` as ScatterMetric,
        label: `${p.code} Oy Oranı (%)`,
        isPct: true,
      }));
    const deltaOpts = meta.election.prevYear
      ? [
          {
            key: 'ctpDelta' as ScatterMetric,
            label: `CTP ${meta.election.prevYear}→${selectedYear} Değişim (puan)`,
            isPct: false,
            isPts: true,
          },
          {
            key: 'ubpDelta' as ScatterMetric,
            label: `UBP ${meta.election.prevYear}→${selectedYear} Değişim (puan)`,
            isPct: false,
            isPts: true,
          },
        ]
      : [];
    return [
      { key: 'turnout2026', label: 'Katılım Oranı (%)', isPct: true },
      { key: 'invalidRate2026', label: 'Geçersiz Pusula (%)', isPct: true },
      ...partyOpts,
      ...deltaOpts,
      { key: 'registered2026', label: 'Kayıtlı Seçmen Sayısı', isPct: false },
    ];
  }, [meta.parties, meta.election.prevYear, selectedYear]);

  useEffect(() => {
    const validKeys = new Set(scatterMetrics.map((m) => m.key));
    if (!validKeys.has(xMetric)) setXMetric('turnout2026');
    if (!validKeys.has(yMetric)) setYMetric('party:UBP');
  }, [scatterMetrics, xMetric, yMetric]);

  const sortedCands = useMemo(
    () => [...candidates].sort((a, b) => b.tercih - a.tercih),
    [candidates]
  );

  const candA = useMemo(
    () => candidates.find((c) => c.id === candAId) ?? sortedCands[0],
    [candidates, candAId, sortedCands]
  );
  const candB = useMemo(
    () => candidates.find((c) => c.id === candBId) ?? sortedCands[1],
    [candidates, candBId, sortedCands]
  );

  const optionsA = useMemo(() => {
    const q = normalizeTr(candSearchA);
    return sortedCands.filter(
      (c) => !q || normalizeTr(`${c.name} ${c.party} ${c.district}`).includes(q)
    );
  }, [sortedCands, candSearchA]);

  const optionsB = useMemo(() => {
    const q = normalizeTr(candSearchB);
    return sortedCands.filter(
      (c) => !q || normalizeTr(`${c.name} ${c.party} ${c.district}`).includes(q)
    );
  }, [sortedCands, candSearchB]);

  // Diverging region diffs for Candidate A vs B
  const regionDiffs = useMemo(() => {
    if (!candA || !candB) return [];
    return regions
      .map((r) => {
        const aVal = candA.byRegion[r.id] ?? 0;
        const bVal = candB.byRegion[r.id] ?? 0;
        return {
          region: r,
          aVal,
          bVal,
          diff: aVal - bVal,
        };
      })
      .sort((x, y) => y.diff - x.diff);
  }, [candA, candB, regions]);

  const maxAbsDiff = Math.max(1, ...regionDiffs.map((d) => Math.abs(d.diff)));

  // Place comparison resolution
  const placeItems = useMemo(() => {
    if (placeLevel === 'region') {
      return regions.map((r) => ({
        key: r.id,
        label: `${r.name} (${r.district})`,
        registered: r.registered,
        turnout: r.turnout,
        invalidRate: r.invalidRate,
        winner: r.winner,
        shares: Object.fromEntries(
          Object.entries(r.parties).map(([k, v]) => [k, v.share])
        ) as Record<string, number>,
      }));
    }
    return neighborhoods.map((m) => ({
      key: String(m.id),
      label: `${m.name} (${m.district})`,
      registered: m.registered2026,
      turnout: m.turnout2026,
      invalidRate: m.invalidRate2026,
      winner: m.winner2026,
      shares: m.shares2026,
    }));
  }, [placeLevel, regions, neighborhoods]);

  const placeA = placeItems.find((p) => p.key === placeAKey) ?? placeItems[0];
  const placeB = placeItems.find((p) => p.key === placeBKey) ?? placeItems[1] ?? placeItems[0];

  // Scatter data & Pearson r
  const scatterPoints = useMemo(() => {
    const pts = neighborhoods
      .filter((m) => scatterDistrict === 'Tümü' || m.district === scatterDistrict)
      .map((m) => {
        const xv = getScatterVal(m, xMetric);
        const yv = getScatterVal(m, yMetric);
        if (xv === null || yv === null) return null;
        return { m, x: xv, y: yv };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    let r = 0;
    if (pts.length > 2) {
      const n = pts.length;
      const mx = pts.reduce((s, p) => s + p.x, 0) / n;
      const my = pts.reduce((s, p) => s + p.y, 0) / n;
      let num = 0;
      let dx2 = 0;
      let dy2 = 0;
      for (const p of pts) {
        const dx = p.x - mx;
        const dy = p.y - my;
        num += dx * dy;
        dx2 += dx * dx;
        dy2 += dy * dy;
      }
      r = dx2 > 0 && dy2 > 0 ? num / Math.sqrt(dx2 * dy2) : 0;
    }

    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const calcBounds = (vals: number[], metricKey: ScatterMetric): [number, number] => {
      if (vals.length === 0) return [0, 1];
      let lo = Math.min(...vals);
      let hi = Math.max(...vals);
      const rawSpan = Math.max(0.5, hi - lo);
      const pad = rawSpan * 0.06;
      const isDelta = metricKey === 'ctpDelta' || metricKey === 'ubpDelta';
      lo = isDelta ? lo - pad : Math.max(0, lo - pad);
      hi = hi + pad;
      if (hi - lo < 1) hi = lo + 1;
      return [lo, hi];
    };
    const [minX, maxX] = calcBounds(xs, xMetric);
    const [minY, maxY] = calcBounds(ys, yMetric);

    return { pts, r, minX, maxX, minY, maxY };
  }, [neighborhoods, xMetric, yMetric, scatterDistrict]);

  const colorA = partiesMap[candA?.party ?? 'CTP']?.color ?? '#2e8b57';
  const colorB =
    candA?.party === candB?.party
      ? '#386c72'
      : partiesMap[candB?.party ?? 'UBP']?.color ?? '#e67e22';

  return (
    <div>
      <div className="filter-bar">
        <div className="segmented" role="group" aria-label="Karşılaştırma modu">
          <button
            type="button"
            aria-pressed={mode === 'candidates'}
            disabled={candidates.length === 0}
            title={candidates.length === 0 ? `${selectedYear} seçiminde aday bazlı tercih verisi bulunmuyor` : undefined}
            style={candidates.length === 0 ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
            onClick={() => setMode('candidates')}
          >
            Aday vs Aday
          </button>
          <button
            type="button"
            aria-pressed={mode === 'places'}
            onClick={() => setMode('places')}
          >
            Bölge / Mahalle Kıyaslama
          </button>
          <button
            type="button"
            aria-pressed={mode === 'scatter'}
            onClick={() => setMode('scatter')}
          >
            Dağılım Keşfi ({neighborhoods.length} Mahalle)
          </button>
        </div>
      </div>

      {/* MODE 1: CANDIDATE VS CANDIDATE */}
      {mode === 'candidates' && candidates.length === 0 && (
        <div className="panel" style={{ padding: '24px', maxWidth: '720px' }}>
          <h2 className="panel-title">{selectedYear} Seçimi — Aday Bazlı Kıyaslama Bulunmuyor</h2>
          <p style={{ marginTop: '8px', color: 'var(--ink-secondary)' }}>
            Aday tercih verisi 2009–2026 seçimleri için mevcuttur. Bu yıl için{' '}
            <strong>Bölge / Mahalle Kıyaslama</strong> veya <strong>Dağılım Keşfi</strong> modlarını
            kullanabilirsiniz.
          </p>
        </div>
      )}
      {mode === 'candidates' && candA && candB && (
        <div>
          <div className="grid-2 section-block">
            <div className="panel" style={{ borderTop: `4px solid ${colorA}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                <PartyBadge partyCode={candA.party} partiesMap={partiesMap} size="sm" />
                <input
                  type="search"
                  className="text-input"
                  style={{ minWidth: '170px', height: '32px' }}
                  placeholder="Aday A ara..."
                  value={candSearchA}
                  onChange={(e) => setCandSearchA(e.target.value)}
                />
              </div>
              <select
                className="select-input"
                style={{ width: '100%', marginBottom: '12px' }}
                value={candA.id}
                onChange={(e) => onChangeCandA(e.target.value)}
                aria-label="Birinci aday seçimi"
              >
                {optionsA.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.party} · {c.district} · {fmtInt(c.tercih)} tercih)
                  </option>
                ))}
              </select>
              <div className="drawer-stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 0 }}>
                <div className="drawer-stat">
                  <div className="drawer-stat-label">Tercih Oyu</div>
                  <div className="drawer-stat-value" style={{ color: colorA }}>{fmtInt(candA.tercih)}</div>
                </div>
                <div className="drawer-stat">
                  <div className="drawer-stat-label">Toplam Oy</div>
                  <div className="drawer-stat-value">{fmtInt(candA.toplam)}</div>
                </div>
                <div className="drawer-stat">
                  <div className="drawer-stat-label">Pusula / Tercih</div>
                  <div className="drawer-stat-value">#{candA.ballotRank} → #{candA.prefRank}</div>
                </div>
              </div>
            </div>

            <div className="panel" style={{ borderTop: `4px solid ${colorB}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                <PartyBadge partyCode={candB.party} partiesMap={partiesMap} size="sm" />
                <input
                  type="search"
                  className="text-input"
                  style={{ minWidth: '170px', height: '32px' }}
                  placeholder="Aday B ara..."
                  value={candSearchB}
                  onChange={(e) => setCandSearchB(e.target.value)}
                />
              </div>
              <select
                className="select-input"
                style={{ width: '100%', marginBottom: '12px' }}
                value={candB.id}
                onChange={(e) => onChangeCandB(e.target.value)}
                aria-label="İkinci aday seçimi"
              >
                {optionsB.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.party} · {c.district} · {fmtInt(c.tercih)} tercih)
                  </option>
                ))}
              </select>
              <div className="drawer-stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 0 }}>
                <div className="drawer-stat">
                  <div className="drawer-stat-label">Tercih Oyu</div>
                  <div className="drawer-stat-value" style={{ color: colorB }}>{fmtInt(candB.tercih)}</div>
                </div>
                <div className="drawer-stat">
                  <div className="drawer-stat-label">Toplam Oy</div>
                  <div className="drawer-stat-value">{fmtInt(candB.toplam)}</div>
                </div>
                <div className="drawer-stat">
                  <div className="drawer-stat-label">Pusula / Tercih</div>
                  <div className="drawer-stat-value">#{candB.ballotRank} → #{candB.prefRank}</div>
                </div>
              </div>
            </div>
          </div>

          {/* 6-District Head-to-Head */}
          <div className="grid-2 section-block">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">6 İlçede Tercih Oyu Karşılaştırması</h2>
                  <p className="panel-subtitle">
                    {candA.name} vs {candB.name}
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {DISTRICT_ORDER.map((d) => {
                  const va = candA.byDistrict[d] ?? 0;
                  const vb = candB.byDistrict[d] ?? 0;
                  const maxD = Math.max(
                    1,
                    ...DISTRICT_ORDER.flatMap((x) => [candA.byDistrict[x] ?? 0, candB.byDistrict[x] ?? 0])
                  );
                  return (
                    <div key={d}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '3px' }}>
                        <strong>{d}</strong>
                        <span className="tabular">
                          <span style={{ color: colorA, fontWeight: 700 }}>{fmtInt(va)}</span> vs{' '}
                          <span style={{ color: colorB, fontWeight: 700 }}>{fmtInt(vb)}</span>
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div style={{ height: '10px', background: 'var(--bg-subtle)', borderRadius: '2px' }}>
                          <div style={{ width: `${(va / maxD) * 100}%`, height: '100%', background: colorA, borderRadius: '2px' }} />
                        </div>
                        <div style={{ height: '10px', background: 'var(--bg-subtle)', borderRadius: '2px' }}>
                          <div style={{ width: `${(vb / maxD) * 100}%`, height: '100%', background: colorB, borderRadius: '2px' }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 19-Region Diverging Chart */}
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">19 Bölgede Tercih Farkı (Aday A − Aday B)</h2>
                  <p className="panel-subtitle">
                    Sola uzanan çubuklar {candB.name}, sağa uzananlar {candA.name} üstünlüğünü gösterir
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {regionDiffs.map(({ region, diff, aVal, bVal }) => {
                  const pct = (Math.abs(diff) / maxAbsDiff) * 50;
                  const isPos = diff >= 0;
                  return (
                    <div
                      key={region.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '150px minmax(0, 1fr) 74px',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '0.8rem',
                      }}
                      title={`${region.name}: ${candA.name} ${fmtInt(aVal)} vs ${candB.name} ${fmtInt(bVal)}`}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                        {region.name}
                      </span>
                      <div
                        style={{
                          position: 'relative',
                          height: '14px',
                          background: 'var(--bg-subtle)',
                          borderRadius: '2px',
                        }}
                      >
                        <div
                          style={{
                            position: 'absolute',
                            left: '50%',
                            top: 0,
                            bottom: 0,
                            width: '1.5px',
                            background: 'var(--ink-primary)',
                            opacity: 0.4,
                          }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            top: '2px',
                            bottom: '2px',
                            left: isPos ? '50%' : `${50 - pct}%`,
                            width: `${pct}%`,
                            background: isPos ? colorA : colorB,
                            borderRadius: '2px',
                          }}
                        />
                      </div>
                      <span
                        className="tabular"
                        style={{
                          textAlign: 'right',
                          fontWeight: 700,
                          color: isPos ? colorA : colorB,
                        }}
                      >
                        {diff > 0 ? `+${fmtInt(diff)}` : fmtInt(diff)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: PLACE VS PLACE */}
      {mode === 'places' && placeA && placeB && (
        <div>
          <div className="filter-bar">
            <div className="segmented">
              <button
                type="button"
                aria-pressed={placeLevel === 'region'}
                onClick={() => {
                  setPlaceLevel('region');
                  setPlaceAKey(regions[0]?.id ?? '');
                  setPlaceBKey(regions[1]?.id ?? '');
                }}
              >
                19 Belediye Bölgesi
              </button>
              <button
                type="button"
                aria-pressed={placeLevel === 'neighborhood'}
                onClick={() => {
                  setPlaceLevel('neighborhood');
                  setPlaceAKey(String(neighborhoods[0]?.id ?? 0));
                  setPlaceBKey(String(neighborhoods[1]?.id ?? 1));
                }}
              >
                {neighborhoods.length} Mahalle / Köy
              </button>
            </div>

            <select
              className="select-input"
              value={placeA.key}
              onChange={(e) => setPlaceAKey(e.target.value)}
              aria-label="Birinci yer"
            >
              {placeItems.map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>

            <span style={{ fontWeight: 800 }}>vs</span>

            <select
              className="select-input"
              value={placeB.key}
              onChange={(e) => setPlaceBKey(e.target.value)}
              aria-label="İkinci yer"
            >
              {placeItems.map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  {placeA.label} vs {placeB.label}
                </h2>
                <p className="panel-subtitle">
                  Seçmen: {fmtInt(placeA.registered)} vs {fmtInt(placeB.registered)} · Katılım:{' '}
                  {fmtPct(placeA.turnout, 1)} vs {fmtPct(placeB.turnout, 1)} · Geçersiz:{' '}
                  {fmtPct(placeA.invalidRate, 2)} vs {fmtPct(placeB.invalidRate, 2)}
                </p>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Parti</th>
                    <th className="num">{placeA.label}</th>
                    <th className="num">{placeB.label}</th>
                    <th className="num">Fark (A − B)</th>
                  </tr>
                </thead>
                <tbody>
                  {meta.parties.map((p) => {
                    const sa = placeA.shares[p.code] ?? 0;
                    const sb = placeB.shares[p.code] ?? 0;
                    const diffPts = (sa - sb) * 100;
                    return (
                      <tr key={p.code}>
                        <td>
                          <PartyBadge partyCode={p.code} partiesMap={partiesMap} size="xs" />
                        </td>
                        <td className="num">
                          <strong>{fmtPct(sa, 2)}</strong>
                        </td>
                        <td className="num">
                          <strong>{fmtPct(sb, 2)}</strong>
                        </td>
                        <td
                          className="num"
                          style={{
                            fontWeight: 700,
                            color:
                              diffPts > 0.05
                                ? 'var(--positive)'
                                : diffPts < -0.05
                                  ? 'var(--negative)'
                                  : 'var(--ink-muted)',
                          }}
                        >
                          {fmtPts(diffPts)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: SCATTER EXPLORER */}
      {mode === 'scatter' && (
        <div>
          <div className="filter-bar">
            <div className="control-group">
              <label className="control-label" htmlFor="sc-x">X Ekseni:</label>
              <select
                id="sc-x"
                className="select-input"
                value={xMetric}
                onChange={(e) => setXMetric(e.target.value as ScatterMetric)}
              >
                {scatterMetrics.map((m) => (
                  <option key={m.key} value={m.key}>{m.label}</option>
                ))}
              </select>
            </div>

            <div className="control-group">
              <label className="control-label" htmlFor="sc-y">Y Ekseni:</label>
              <select
                id="sc-y"
                className="select-input"
                value={yMetric}
                onChange={(e) => setYMetric(e.target.value as ScatterMetric)}
              >
                {scatterMetrics.map((m) => (
                  <option key={m.key} value={m.key}>{m.label}</option>
                ))}
              </select>
            </div>

            <div className="control-group">
              <label className="control-label" htmlFor="sc-d">İlçe:</label>
              <select
                id="sc-d"
                className="select-input"
                value={scatterDistrict}
                onChange={(e) => setScatterDistrict(e.target.value)}
              >
                <option value="Tümü">Tüm İlçeler ({neighborhoods.length})</option>
                {DISTRICT_ORDER.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div style={{ marginLeft: 'auto', fontSize: '0.88rem', fontWeight: 700 }} className="mono">
              Pearson r = {scatterPoints.r.toFixed(3).replace('.', ',')} (n={scatterPoints.pts.length})
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  {scatterMetrics.find((m) => m.key === xMetric)?.label} ×{' '}
                  {scatterMetrics.find((m) => m.key === yMetric)?.label}
                </h2>
                <p className="panel-subtitle">
                  Nokta renkleri {selectedYear} mahalle 1. partisini gösterir. İncelemek için noktaya tıklayın.
                </p>
              </div>
            </div>

            <svg
              viewBox="0 0 760 360"
              style={{ width: '100%', height: 'auto', display: 'block' }}
              role="img"
              aria-label="238 mahalle dağılım grafiği"
            >
              {(() => {
                const padL = 56;
                const padR = 24;
                const padT = 20;
                const padB = 42;
                const w = 760 - padL - padR;
                const h = 360 - padT - padB;
                const spanX = Math.max(0.001, scatterPoints.maxX - scatterPoints.minX);
                const spanY = Math.max(0.001, scatterPoints.maxY - scatterPoints.minY);
                const px = (v: number) => padL + ((v - scatterPoints.minX) / spanX) * w;
                const py = (v: number) => padT + h - ((v - scatterPoints.minY) / spanY) * h;

                const ticks = [0, 0.25, 0.5, 0.75, 1];
                const fmtTick = (val: number, span: number) =>
                  span < 12 ? val.toFixed(1).replace('.', ',') : val.toFixed(0);
                return (
                  <g>
                    {ticks.map((t) => {
                      const xv = scatterPoints.minX + t * spanX;
                      const yv = scatterPoints.minY + t * spanY;
                      return (
                        <g key={t}>
                          <line x1={padL} y1={py(yv)} x2={760 - padR} y2={py(yv)} stroke="#e2e0d6" />
                          <text x={padL - 8} y={py(yv) + 4} textAnchor="end" fontSize="10.5" fill="#6f6e67">
                            {fmtTick(yv, spanY)}
                          </text>
                          <line x1={px(xv)} y1={padT} x2={px(xv)} y2={padT + h} stroke="#efede3" />
                          <text x={px(xv)} y={padT + h + 18} textAnchor="middle" fontSize="10.5" fill="#6f6e67">
                            {fmtTick(xv, spanX)}
                          </text>
                        </g>
                      );
                    })}
                    {scatterPoints.minY < 0 && scatterPoints.maxY > 0 && (
                      <line
                        x1={padL}
                        y1={py(0)}
                        x2={760 - padR}
                        y2={py(0)}
                        stroke="#1a1a18"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                        opacity={0.45}
                      />
                    )}
                    {scatterPoints.minX < 0 && scatterPoints.maxX > 0 && (
                      <line
                        x1={px(0)}
                        y1={padT}
                        x2={px(0)}
                        y2={padT + h}
                        stroke="#1a1a18"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                        opacity={0.45}
                      />
                    )}
                    <line x1={padL} y1={padT + h} x2={760 - padR} y2={padT + h} stroke="#1a1a18" strokeWidth="1.3" />
                    <line x1={padL} y1={padT} x2={padL} y2={padT + h} stroke="#1a1a18" strokeWidth="1.3" />

                    {scatterPoints.pts.map(({ m, x, y }) => {
                      const c = partiesMap[m.winner2026]?.color ?? '#64748b';
                      const rDot = Math.max(3.5, Math.min(11, Math.sqrt(m.registered2026) / 6));
                      const isHover = hoverDot?.id === m.id;
                      return (
                        <circle
                          key={m.id}
                          cx={px(x)}
                          cy={py(y)}
                          r={isHover ? rDot + 3 : rDot}
                          fill={c}
                          fillOpacity={isHover ? 1 : 0.74}
                          stroke={isHover ? '#1a1a18' : '#ffffff'}
                          strokeWidth={isHover ? 2 : 1}
                          style={{ cursor: 'pointer' }}
                          onMouseEnter={() => setHoverDot(m)}
                          onMouseLeave={() => setHoverDot(null)}
                          onClick={() => onOpenNeighborhood(m)}
                        >
                          <title>{`${m.name} (${m.district})`}</title>
                        </circle>
                      );
                    })}
                  </g>
                );
              })()}
            </svg>

            <div
              style={{
                marginTop: '10px',
                padding: '10px 14px',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.86rem',
                minHeight: '42px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              {hoverDot ? (
                <>
                  <span>
                    <strong>{hoverDot.name}</strong> ({hoverDot.district} · {hoverDot.regionName}) —{' '}
                    1. Parti: <strong>{hoverDot.winner2026}</strong> · Seçmen:{' '}
                    {fmtInt(hoverDot.registered2026)} · Katılım: {fmtPct(hoverDot.turnout2026, 1)} ·
                    CTP: {fmtPct(hoverDot.shares2026['CTP'], 1)} · UBP:{' '}
                    {fmtPct(hoverDot.shares2026['UBP'], 1)}
                  </span>
                  <span style={{ color: 'var(--vox-teal)', fontWeight: 700 }}>
                    Detay için tıklayın
                  </span>
                </>
              ) : (
                <span style={{ color: 'var(--ink-muted)' }}>
                  Bir mahalle veya köyün değerlerini görmek için grafik üzerindeki bir dairenin
                  üzerine gelin (daire büyüklüğü kayıtlı seçmen sayısını temsil eder).
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
