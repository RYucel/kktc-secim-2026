import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, ChevronDown, ChevronUp, Download } from 'lucide-react';
import {
  CyprusElectionMap,
  type MapLayerMode,
  type MapMetricMode,
} from '../components/CyprusElectionMap';
import { PartyBadge } from '../components/PartyBadge';
import { loadBallotBoxes } from '../lib/dataClient';
import { downloadCsv, fmtInt, fmtPct, fmtPts, normalizeTr } from '../lib/format';
import type {
  BallotBoxData,
  CyprusMapData,
  DistrictData,
  DistrictName,
  ElectionMeta,
  ElectionYear,
  NeighborhoodData,
  PartyMeta,
  RegionData,
} from '../types/election';

interface RegionsViewProps {
  selectedYear: ElectionYear;
  election: ElectionMeta['election'];
  regions: RegionData[];
  neighborhoods: NeighborhoodData[];
  districts: DistrictData[];
  mapData: CyprusMapData | null;
  parties: PartyMeta[];
  partiesMap: Record<string, PartyMeta>;
  onOpenRegion: (r: RegionData) => void;
  onOpenNeighborhood: (m: NeighborhoodData) => void;
}

type Granularity = 'regions' | 'neighborhoods' | 'sandik';
type TrajectoryFilter = 'all' | 'stronghold' | 'flipped22' | 'pendulum';
type SortField = 'name' | 'registered' | 'turnout' | 'invalid' | 'ctp' | 'ubp' | 'margin';

const DISTRICTS = ['Tümü', 'Lefkoşa', 'Gazimağusa', 'Girne', 'İskele', 'Güzelyurt', 'Lefke'];

function isPendulumTrajectory(trajectory: string): boolean {
  const parts = trajectory
    .split(/\s*→\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '—');
  if (parts.length < 3) return false;
  const first = parts[0];
  const last = parts[parts.length - 1];
  return first === last && parts.some((p) => p !== first);
}

export const RegionsView: React.FC<RegionsViewProps> = ({
  selectedYear,
  election,
  regions,
  neighborhoods,
  districts,
  mapData,
  parties,
  partiesMap,
  onOpenRegion,
  onOpenNeighborhood,
}) => {
  const [granularity, setGranularity] = useState<Granularity>('neighborhoods');
  const [mapOpen, setMapOpen] = useState(true);
  const [mapLayer, setMapLayer] = useState<MapLayerMode>('villages');
  const [mapMetric, setMapMetric] = useState<MapMetricMode>('winner');
  const [districtFilter, setDistrictFilter] = useState<string>('Tümü');
  const [regionFilter, setRegionFilter] = useState<string>('Tümü');
  const [winnerFilter, setWinnerFilter] = useState<string>('Tümü');
  const [trajFilter, setTrajFilter] = useState<TrajectoryFilter>('all');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('registered');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [ballotBoxes, setBallotBoxes] = useState<BallotBoxData[] | null>(null);
  const [loadingBoxes, setLoadingBoxes] = useState(false);

  useEffect(() => {
    setBallotBoxes(null);
    setWinnerFilter('Tümü');
    setMapMetric('winner');
    if (!election.prevYear && trajFilter === 'flipped22') {
      setTrajFilter('all');
    }
  }, [selectedYear, election.prevYear, trajFilter]);

  useEffect(() => {
    if (granularity !== 'sandik' || ballotBoxes !== null) return;
    let active = true;
    setLoadingBoxes(true);
    loadBallotBoxes(selectedYear)
      .then((res) => {
        if (active) setBallotBoxes(res.data);
      })
      .finally(() => {
        if (active) setLoadingBoxes(false);
      });
    return () => {
      active = false;
    };
  }, [granularity, ballotBoxes, selectedYear]);

  const availableRegions = useMemo(() => {
    if (districtFilter === 'Tümü') return regions;
    return regions.filter((r) => r.district === districtFilter);
  }, [regions, districtFilter]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const q = normalizeTr(search);

  const filteredRegions = useMemo(() => {
    const list = regions.filter((r) => {
      if (districtFilter !== 'Tümü' && r.district !== districtFilter) return false;
      if (winnerFilter !== 'Tümü' && r.winner !== winnerFilter) return false;
      if (q && !normalizeTr(`${r.name} ${r.district}`).includes(q)) return false;
      return true;
    });
    return list.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortField) {
        case 'name':
          return mul * a.name.localeCompare(b.name, 'tr-TR');
        case 'registered':
          return mul * (a.registered - b.registered);
        case 'turnout':
          return mul * (a.turnout - b.turnout);
        case 'invalid':
          return mul * (a.invalidRate - b.invalidRate);
        case 'ctp':
          return mul * ((a.parties['CTP']?.share ?? 0) - (b.parties['CTP']?.share ?? 0));
        case 'ubp':
          return mul * ((a.parties['UBP']?.share ?? 0) - (b.parties['UBP']?.share ?? 0));
        case 'margin':
          return mul * (a.marginPts - b.marginPts);
      }
    });
  }, [regions, districtFilter, winnerFilter, q, sortField, sortDir]);

  const filteredNeighborhoods = useMemo(() => {
    const list = neighborhoods.filter((m) => {
      if (districtFilter !== 'Tümü' && m.district !== districtFilter) return false;
      if (regionFilter !== 'Tümü' && m.regionId !== regionFilter) return false;
      if (winnerFilter !== 'Tümü' && m.winner2026 !== winnerFilter) return false;
      if (trajFilter === 'stronghold' && !m.isStronghold) return false;
      if (trajFilter === 'flipped22' && !m.flipped22_26) return false;
      if (trajFilter === 'pendulum' && !isPendulumTrajectory(m.trajectory)) return false;
      if (q && !normalizeTr(`${m.name} ${m.regionName} ${m.district}`).includes(q)) return false;
      return true;
    });
    return list.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortField) {
        case 'name':
          return mul * a.name.localeCompare(b.name, 'tr-TR');
        case 'registered':
          return mul * (a.registered2026 - b.registered2026);
        case 'turnout':
          return mul * (a.turnout2026 - b.turnout2026);
        case 'invalid':
          return mul * (a.invalidRate2026 - b.invalidRate2026);
        case 'ctp':
          return mul * ((a.shares2026['CTP'] ?? 0) - (b.shares2026['CTP'] ?? 0));
        case 'ubp':
          return mul * ((a.shares2026['UBP'] ?? 0) - (b.shares2026['UBP'] ?? 0));
        case 'margin':
          return mul * (a.marginPts2026 - b.marginPts2026);
      }
    });
  }, [neighborhoods, districtFilter, regionFilter, winnerFilter, trajFilter, q, sortField, sortDir]);

  const filteredBoxes = useMemo(() => {
    if (!ballotBoxes) return [];
    const list = ballotBoxes.filter((b) => {
      if (districtFilter !== 'Tümü' && b.district !== districtFilter) return false;
      if (regionFilter !== 'Tümü' && b.regionId !== regionFilter) return false;
      if (winnerFilter !== 'Tümü' && b.winner !== winnerFilter) return false;
      if (q && !normalizeTr(`${b.mahalle} ${b.regionName} ${b.district} ${b.sandikNo}`).includes(q)) {
        return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortField) {
        case 'name':
          return mul * (a.mahalle.localeCompare(b.mahalle, 'tr-TR') || a.sandikNo - b.sandikNo);
        case 'registered':
          return mul * (a.registered - b.registered);
        case 'turnout':
          return mul * (a.turnout - b.turnout);
        case 'invalid':
          return mul * (a.invalidRate - b.invalidRate);
        case 'ctp':
          return mul * ((a.shares['CTP'] ?? 0) - (b.shares['CTP'] ?? 0));
        case 'ubp':
          return mul * ((a.shares['UBP'] ?? 0) - (b.shares['UBP'] ?? 0));
        case 'margin':
          return mul * (a.marginPts - b.marginPts);
      }
    });
  }, [ballotBoxes, districtFilter, regionFilter, winnerFilter, q, sortField, sortDir]);

  const pageSize = 80;
  const currentTotal =
    granularity === 'regions'
      ? filteredRegions.length
      : granularity === 'neighborhoods'
        ? filteredNeighborhoods.length
        : filteredBoxes.length;
  const totalPages = Math.max(1, Math.ceil(currentTotal / pageSize));
  const safePage = Math.min(page, totalPages);

  const trajCounts = useMemo(() => {
    let stronghold = 0;
    let flipped = 0;
    let pendulum = 0;
    for (const m of neighborhoods) {
      if (m.isStronghold) stronghold++;
      if (m.flipped22_26) flipped++;
      if (isPendulumTrajectory(m.trajectory)) {
        pendulum++;
      }
    }
    return { stronghold, flipped, pendulum };
  }, [neighborhoods]);

  const handleExport = () => {
    const partyCodes = parties.map((p) => p.code);
    const partyHeaders = partyCodes.map((code) => `${code} %`);
    if (granularity === 'regions') {
      downloadCsv(
        `kktc_${selectedYear}_bolgeler.csv`,
        ['İlçe', 'Bölge', 'Sandık', 'Seçmen', 'Oy Kullanan', 'Katılım %', 'Geçersiz %', '1. Parti', ...partyHeaders],
        filteredRegions.map((r) => [
          r.district,
          r.name,
          r.sandikCount,
          r.registered,
          r.cast,
          (r.turnout * 100).toFixed(2),
          (r.invalidRate * 100).toFixed(2),
          r.winner,
          ...partyCodes.map((code) => ((r.parties[code]?.share ?? 0) * 100).toFixed(2)),
        ])
      );
    } else if (granularity === 'neighborhoods') {
      downloadCsv(
        `kktc_${selectedYear}_mahalleler.csv`,
        ['İlçe', 'Bölge', 'Mahalle/Köy', 'Sandık', 'Seçmen', 'Oy Kullanan', 'Katılım %', 'Geçersiz %', '1. Parti', 'Yörünge (03-05-09-13-18-22-26)', ...partyHeaders],
        filteredNeighborhoods.map((m) => [
          m.district,
          m.regionName,
          m.name,
          m.sandik2026,
          m.registered2026,
          m.cast2026,
          (m.turnout2026 * 100).toFixed(2),
          (m.invalidRate2026 * 100).toFixed(2),
          m.winner2026,
          m.trajectory,
          ...partyCodes.map((code) => ((m.shares2026[code] ?? 0) * 100).toFixed(2)),
        ])
      );
    } else {
      downloadCsv(
        `kktc_${selectedYear}_sandiklar.csv`,
        ['İlçe', 'Bölge', 'Mahalle', 'Sandık No', 'Seçmen', 'Oy Kullanan', 'Geçerli', 'Geçersiz', 'Katılım %', 'Geçersiz %', '1. Parti', ...partyHeaders],
        filteredBoxes.map((b) => [
          b.district,
          b.regionName,
          b.mahalle,
          b.sandikNo,
          b.registered,
          b.cast,
          b.valid,
          b.invalid,
          (b.turnout * 100).toFixed(2),
          (b.invalidRate * 100).toFixed(2),
          b.winner,
          ...partyCodes.map((code) => ((b.shares[code] ?? 0) * 100).toFixed(2)),
        ])
      );
    }
  };

  const renderStackedBar = (shares: Record<string, number>) => {
    const order = parties.filter((p) => p.code !== 'BAGIMSIZ').slice(0, 6).map((p) => p.code);
    return (
      <div className="mini-stack" title={order.join(' / ')}>
        {order.map((code) => {
          const pct = (shares[code] ?? 0) * 100;
          if (pct <= 0.3) return null;
          return (
            <div
              key={code}
              style={{
                width: `${pct}%`,
                backgroundColor: partiesMap[code]?.color ?? '#999',
              }}
            />
          );
        })}
      </div>
    );
  };

  const SortTh = ({ field, label, num }: { field: SortField; label: string; num?: boolean }) => (
    <th className={num ? 'num' : undefined}>
      <button type="button" className="sort-btn" onClick={() => toggleSort(field)}>
        <span>{label}</span>
        <ArrowDownUp size={12} opacity={sortField === field ? 1 : 0.4} />
      </button>
    </th>
  );

  const mahalleById = useMemo(
    () => new Map(neighborhoods.map((m) => [m.id, m])),
    [neighborhoods]
  );

  return (
    <div>
      {/* Interactive Village / Region Choropleth Map */}
      {mapData && (
        <div className="panel section-block" style={{ marginBottom: '18px' }}>
          <div className="panel-header" style={{ marginBottom: mapOpen ? '12px' : 0 }}>
            <div>
              <h2 className="panel-title">İnteraktif Köy, Mahalle &amp; Bölge Haritası</h2>
              <p className="panel-subtitle">
                Resmi DLS idari sınırları üzerinde {mapData.villages.length} köy/mahalle veya 19 belediye bölgesi · Detay
                çekmecesi için herhangi bir poligona tıklayın
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setMapOpen((v) => !v)}
            >
              {mapOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              {mapOpen ? 'Haritayı Gizle' : 'Haritayı Göster'}
            </button>
          </div>
          {mapOpen && (
            <CyprusElectionMap
              year={selectedYear}
              prevYear={election.prevYear}
              mapData={mapData}
              districts={districts}
              regions={regions}
              neighborhoods={neighborhoods}
              parties={parties}
              partiesMap={partiesMap}
              layer={mapLayer}
              onLayerChange={setMapLayer}
              metric={mapMetric}
              onMetricChange={setMapMetric}
              selectedDistrict={
                districtFilter === 'Tümü' ? 'Tümü' : (districtFilter as DistrictName)
              }
              onSelectDistrict={(d) => {
                setDistrictFilter(d);
                setRegionFilter('Tümü');
                setPage(1);
              }}
              onOpenRegion={onOpenRegion}
              onOpenNeighborhood={onOpenNeighborhood}
            />
          )}
        </div>
      )}

      {/* Top Controls */}
      <div className="filter-bar">
        <div className="segmented" role="group" aria-label="Veri düzeyi">
          <button
            type="button"
            aria-pressed={granularity === 'regions'}
            onClick={() => {
              setGranularity('regions');
              setPage(1);
            }}
          >
            {regions.length} Bölge / Belediye
          </button>
          <button
            type="button"
            aria-pressed={granularity === 'neighborhoods'}
            onClick={() => {
              setGranularity('neighborhoods');
              setPage(1);
            }}
          >
            {neighborhoods.length} Mahalle / Köy
          </button>
          <button
            type="button"
            aria-pressed={granularity === 'sandik'}
            onClick={() => {
              setGranularity('sandik');
              setPage(1);
            }}
          >
            {election.totalSandik} Sandık
          </button>
        </div>

        <div className="control-group">
          <label className="control-label" htmlFor="reg-district-sel">İlçe:</label>
          <select
            id="reg-district-sel"
            className="select-input"
            value={districtFilter}
            onChange={(e) => {
              setDistrictFilter(e.target.value);
              setRegionFilter('Tümü');
              setPage(1);
            }}
          >
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        {granularity !== 'regions' && (
          <div className="control-group">
            <label className="control-label" htmlFor="reg-bel-sel">Bölge:</label>
            <select
              id="reg-bel-sel"
              className="select-input"
              value={regionFilter}
              onChange={(e) => {
                setRegionFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="Tümü">Tüm Bölgeler ({availableRegions.length})</option>
              {availableRegions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.district})
                </option>
              ))}
            </select>
          </div>
        )}

        <input
          type="search"
          className="text-input"
          placeholder={
            granularity === 'sandik'
              ? 'Mahalle veya sandık no ara...'
              : 'Bölge veya mahalle ara...'
          }
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />

        <button type="button" className="btn-secondary" onClick={handleExport} style={{ marginLeft: 'auto' }}>
          <Download size={15} />
          CSV İndir ({currentTotal})
        </button>
      </div>

      {/* Winner & Trajectory Filter Chips */}
      <div className="filter-bar" style={{ paddingBlock: '10px' }}>
        <span className="control-label">1. Parti:</span>
        <div className="chip-row">
          <button
            type="button"
            className="chip-btn"
            aria-pressed={winnerFilter === 'Tümü'}
            onClick={() => {
              setWinnerFilter('Tümü');
              setPage(1);
            }}
          >
            Tümü
          </button>
          {parties.slice(0, 6).map((p) => (
            <button
              key={p.code}
              type="button"
              className="chip-btn"
              aria-pressed={winnerFilter === p.code}
              onClick={() => {
                setWinnerFilter(winnerFilter === p.code ? 'Tümü' : p.code);
                setPage(1);
              }}
            >
              <PartyBadge partyCode={p.code} partiesMap={partiesMap} size="xs" />
            </button>
          ))}
        </div>

        {granularity === 'neighborhoods' && (
          <>
            <span className="control-label" style={{ marginLeft: '8px' }}>Yörünge:</span>
            <div className="chip-row">
              {(
                [
                  ['all', 'Tümü'],
                  ['stronghold', `7 Seçim Kaleleri (${trajCounts.stronghold})`],
                  ...(election.prevYear
                    ? ([
                        [
                          'flipped22',
                          `${String(election.prevYear).slice(2)}→${String(selectedYear).slice(2)} El Değiştirenler (${trajCounts.flipped})`,
                        ],
                      ] as [TrajectoryFilter, string][])
                    : []),
                  ['pendulum', `Sarkaçlar (${trajCounts.pendulum})`],
                ] as [TrajectoryFilter, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className="chip-btn"
                  aria-pressed={trajFilter === k}
                  onClick={() => {
                    setTrajFilter(k);
                    setPage(1);
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Table */}
      {granularity === 'sandik' && loadingBoxes ? (
        <div className="panel">{election.totalSandik} sandık verisi yükleniyor...</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <SortTh
                  field="name"
                  label={
                    granularity === 'regions'
                      ? 'Bölge / Belediye'
                      : granularity === 'neighborhoods'
                        ? 'Mahalle / Köy'
                        : 'Sandık & Mahalle'
                  }
                />
                <th>İlçe</th>
                <SortTh field="registered" label="Seçmen" num />
                <SortTh field="turnout" label="Katılım" num />
                <SortTh field="invalid" label="Geçersiz" num />
                <th>1. Parti</th>
                <SortTh field="ctp" label="CTP" num />
                <SortTh field="ubp" label="UBP" num />
                <th>Dağılım</th>
                <SortTh field="margin" label="Fark" num />
                {granularity === 'neighborhoods' && <th>2003–2026 Yörünge</th>}
              </tr>
            </thead>
            <tbody>
              {granularity === 'regions' &&
                filteredRegions
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((r) => {
                    const sharesFlat: Record<string, number> = {};
                    Object.entries(r.parties).forEach(([k, v]) => {
                      sharesFlat[k] = v.share;
                    });
                    return (
                      <tr key={r.id} className="clickable" onClick={() => onOpenRegion(r)}>
                        <td>
                          <strong>{r.name}</strong>
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                            {r.sandikCount} sandık · {r.mahalleCount} mahalle
                          </div>
                        </td>
                        <td>{r.district}</td>
                        <td className="num">{fmtInt(r.registered)}</td>
                        <td className="num">{fmtPct(r.turnout, 1)}</td>
                        <td className="num">{fmtPct(r.invalidRate, 2)}</td>
                        <td>
                          <PartyBadge partyCode={r.winner} partiesMap={partiesMap} size="xs" />
                        </td>
                        <td className="num">
                          <strong>{fmtPct(r.parties['CTP']?.share, 1)}</strong>
                        </td>
                        <td className="num">{fmtPct(r.parties['UBP']?.share, 1)}</td>
                        <td>{renderStackedBar(sharesFlat)}</td>
                        <td className="num">{fmtPts(r.marginPts, false)}</td>
                      </tr>
                    );
                  })}

              {granularity === 'neighborhoods' &&
                filteredNeighborhoods
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((m) => (
                    <tr key={m.id} className="clickable" onClick={() => onOpenNeighborhood(m)}>
                      <td>
                        <strong>{m.name}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                          {m.regionName} · {m.sandik2026} sandık
                        </div>
                      </td>
                      <td>{m.district}</td>
                      <td className="num">{fmtInt(m.registered2026)}</td>
                      <td className="num">{fmtPct(m.turnout2026, 1)}</td>
                      <td className="num">{fmtPct(m.invalidRate2026, 2)}</td>
                      <td>
                        <PartyBadge partyCode={m.winner2026} partiesMap={partiesMap} size="xs" />
                      </td>
                      <td className="num">
                        <strong>{fmtPct(m.shares2026['CTP'], 1)}</strong>
                      </td>
                      <td className="num">{fmtPct(m.shares2026['UBP'], 1)}</td>
                      <td>{renderStackedBar(m.shares2026)}</td>
                      <td className="num">{fmtPts(m.marginPts2026, false)}</td>
                      <td>
                        <span className="mono" style={{ fontSize: '0.76rem' }}>
                          {m.trajectory}
                        </span>
                      </td>
                    </tr>
                  ))}

              {granularity === 'sandik' &&
                filteredBoxes
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((b) => {
                    const mObj = mahalleById.get(b.mahalleId);
                    return (
                      <tr
                        key={`${b.district}-${b.sandikNo}`}
                        className={mObj ? 'clickable' : undefined}
                        onClick={() => {
                          if (mObj) onOpenNeighborhood(mObj);
                        }}
                      >
                        <td>
                          <strong>Sandık #{b.sandikNo}</strong> · {b.mahalle}
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                            {b.regionName}
                          </div>
                        </td>
                        <td>{b.district}</td>
                        <td className="num">{fmtInt(b.registered)}</td>
                        <td className="num">{fmtPct(b.turnout, 1)}</td>
                        <td className="num">{fmtPct(b.invalidRate, 2)}</td>
                        <td>
                          <PartyBadge partyCode={b.winner} partiesMap={partiesMap} size="xs" />
                        </td>
                        <td className="num">
                          <strong>{fmtPct(b.shares['CTP'], 1)}</strong>
                        </td>
                        <td className="num">{fmtPct(b.shares['UBP'], 1)}</td>
                        <td>{renderStackedBar(b.shares)}</td>
                        <td className="num">{fmtPts(b.marginPts, false)}</td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '12px',
            fontSize: '0.86rem',
          }}
        >
          <span style={{ color: 'var(--ink-secondary)' }}>
            Toplam <strong>{currentTotal}</strong> kayıt · Sayfa {safePage} / {totalPages}
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Önceki
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Sonraki
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
