import React, { useMemo, useState } from 'react';
import {
  CyprusElectionMap,
  type MapLayerMode,
  type MapMetricMode,
} from '../components/CyprusElectionMap';
import { HistoricalTrendChart, type TrendSeriesItem } from '../components/HistoricalTrendChart';
import { PartyBadge } from '../components/PartyBadge';
import { ALL_PARTY_DEFAULTS, fmtInt, fmtPct, fmtPts } from '../lib/format';
import type {
  CandidateData,
  CyprusMapData,
  DistrictName,
  ElectionMeta,
  NeighborhoodData,
  PartyMeta,
  RegionData,
} from '../types/election';

interface DistrictsViewProps {
  meta: ElectionMeta;
  partiesMap: Record<string, PartyMeta>;
  regions: RegionData[];
  neighborhoods: NeighborhoodData[];
  mapData: CyprusMapData | null;
  candidatesMap: Record<string, CandidateData>;
  onOpenCandidate: (cand: CandidateData) => void;
  onOpenRegion: (reg: RegionData) => void;
  onOpenNeighborhood: (mah: NeighborhoodData) => void;
}

export const DistrictsView: React.FC<DistrictsViewProps> = ({
  meta,
  partiesMap,
  regions,
  neighborhoods,
  mapData,
  candidatesMap,
  onOpenCandidate,
  onOpenRegion,
  onOpenNeighborhood,
}) => {
  const [selectedName, setSelectedName] = useState<DistrictName>('Lefkoşa');
  const [mapLayer, setMapLayer] = useState<MapLayerMode>('districts');
  const [mapMetric, setMapMetric] = useState<MapMetricMode>('winner');
  const [detailMode, setDetailMode] = useState<'ballots' | 'dhondt'>('ballots');

  const { election, parties } = meta;

  const activeDistrict = useMemo(
    () => meta.districts.find((d) => d.name === selectedName) ?? meta.districts[0],
    [meta.districts, selectedName]
  );

  const districtRegions = useMemo(
    () => regions.filter((r) => r.district === activeDistrict.name),
    [regions, activeDistrict.name]
  );

  const districtTrendSeries = useMemo<TrendSeriesItem[]>(() => {
    const core = ['CTP', 'UBP', 'DP', 'TDP', 'HP', 'YDP', 'TAM PARTİ', 'BY', 'ÖRP', 'BDH'];
    const present = new Set([...parties.map((p) => p.code), ...core]);
    return [...present]
      .filter((code) => code !== 'BAGIMSIZ' && (partiesMap[code] || ALL_PARTY_DEFAULTS[code]))
      .map((code) => ({
        code,
        color: partiesMap[code]?.color ?? ALL_PARTY_DEFAULTS[code].color,
        values: {
          '2003': activeDistrict.history['2003']?.shares[code] ?? null,
          '2005': activeDistrict.history['2005']?.shares[code] ?? null,
          '2009': activeDistrict.history['2009']?.shares[code] ?? null,
          '2013': activeDistrict.history['2013']?.shares[code] ?? null,
          '2018': activeDistrict.history['2018']?.shares[code] ?? null,
          '2022': activeDistrict.history['2022']?.shares[code] ?? null,
          '2026': activeDistrict.history['2026']?.shares[code] ?? null,
        },
      }))
      .filter((s) => Object.values(s.values).some((v) => v !== null));
  }, [activeDistrict, parties, partiesMap]);

  const sortedParties = useMemo(() => {
    return parties
      .map((p) => ({
        meta: p,
        stats: activeDistrict.parties2026[p.code],
        seats: activeDistrict.seatsByParty[p.code] ?? 0,
      }))
      .sort((a, b) => (b.stats?.share ?? 0) - (a.stats?.share ?? 0));
  }, [parties, activeDistrict]);

  const electedCandList = useMemo(
    () =>
      activeDistrict.electedMPs
        .map((id) => candidatesMap[id])
        .filter((c): c is CandidateData => Boolean(c)),
    [activeDistrict.electedMPs, candidatesMap]
  );

  const tableParties = useMemo(
    () => parties.filter((p) => p.code !== 'BAGIMSIZ').slice(0, 6),
    [parties]
  );

  return (
    <div>
      {/* 6 District Quick Tabs */}
      <div className="district-selector-grid">
        {meta.districts.map((d) => {
          const isSelected = d.name === activeDistrict.name;
          const winColor = partiesMap[d.winner2026]?.color ?? '#2e8b57';
          return (
            <button
              key={d.name}
              type="button"
              className="district-tab-btn"
              aria-pressed={isSelected}
              onClick={() => setSelectedName(d.name)}
              style={{ borderTopColor: winColor }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                <strong style={{ fontSize: '0.96rem' }}>{d.name}</strong>
                <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                  {d.seatsTotal} MV
                </span>
              </div>
              <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                <PartyBadge partyCode={d.winner2026} partiesMap={partiesMap} size="xs" />
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {fmtPct(d.parties2026[d.winner2026]?.share, 1)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Map + Selected District Panel */}
      <div className="section-block grid-asymmetric">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Kuzey Kıbrıs Seçim Haritası ({election.year})</h2>
              <p className="panel-subtitle">
                6 ilçe, 19 belediye bölgesi ve {mapData ? mapData.villages.length : 248} köy/mahalle poligonu · Yakınlaştırıp tıklayarak inceleyin
              </p>
            </div>
          </div>
          {mapData && (
            <CyprusElectionMap
              year={election.year}
              prevYear={election.prevYear}
              mapData={mapData}
              districts={meta.districts}
              regions={regions}
              neighborhoods={neighborhoods}
              parties={parties}
              partiesMap={partiesMap}
              layer={mapLayer}
              onLayerChange={setMapLayer}
              metric={mapMetric}
              onMetricChange={setMapMetric}
              selectedDistrict={activeDistrict.name}
              onSelectDistrict={setSelectedName}
              onOpenRegion={onOpenRegion}
              onOpenNeighborhood={onOpenNeighborhood}
            />
          )}
          <p style={{ marginTop: '10px', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
            {election.year === 2026
              ? `Not: 2026 ulusal saf mühür sisteminde milletvekili dağılımı partilerin ülke geneli toplam oyu üzerinden d’Hondt ile hesaplanır; ilçe barları ise o ilçedeki ${activeDistrict.sandikCount} sandığın fiili oy dağılımını gösterir.`
              : activeDistrict.seatNote
                ? activeDistrict.seatNote
                : `${election.year} seçiminde (${election.system}) adayların oyları kendi ilçeleri bazında d’Hondt ile milletvekilliğine dönüştürülmüştür; ilçe barları ${activeDistrict.sandikCount} sandığın fiili oy dağılımını gösterir.`}
          </p>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                {activeDistrict.name} İlçesi ({election.year}) · {activeDistrict.seatsTotal} Milletvekili
              </h2>
              <p className="panel-subtitle">
                {fmtInt(activeDistrict.registered)} seçmen · {activeDistrict.sandikCount} sandık ·{' '}
                {activeDistrict.mahalleCount} mahalle · Katılım {fmtPct(activeDistrict.turnout, 2)} ·
                Geçersiz {fmtPct(activeDistrict.invalidRate, 2)}
              </p>
            </div>
            <div className="segmented">
              <button
                type="button"
                aria-pressed={detailMode === 'ballots'}
                onClick={() => setDetailMode('ballots')}
              >
                Sandık Oyları
              </button>
              <button
                type="button"
                aria-pressed={detailMode === 'dhondt'}
                onClick={() => setDetailMode('dhondt')}
              >
                d’Hondt Bölme ({activeDistrict.seatsTotal})
              </button>
            </div>
          </div>

          {detailMode === 'ballots' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {sortedParties.map(({ meta: pm, stats, seats }) => {
                const share = stats?.share ?? 0;
                const delta = stats?.delta22_26 ?? null;
                return (
                  <div
                    key={pm.code}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '124px minmax(0, 1fr) 142px',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <PartyBadge partyCode={pm.code} partiesMap={partiesMap} size="xs" />
                    <div
                      style={{
                        height: '18px',
                        background: 'var(--bg-subtle)',
                        borderRadius: '3px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.min(100, (share / 0.5) * 100)}%`,
                          height: '100%',
                          backgroundColor: pm.color,
                        }}
                      />
                    </div>
                    <div className="tabular" style={{ textAlign: 'right', fontSize: '0.84rem' }}>
                      <strong>{fmtPct(share, 2)}</strong>
                      {seats > 0 && (
                        <span style={{ marginLeft: '5px', fontWeight: 800, color: pm.color }}>
                          · {seats} MV
                        </span>
                      )}
                      {delta !== null && (
                        <span
                          style={{
                            marginLeft: '4px',
                            fontSize: '0.75rem',
                            color: delta >= 0 ? 'var(--positive)' : 'var(--negative)',
                          }}
                        >
                          ({delta >= 0 ? '+' : ''}
                          {delta.toFixed(1).replace('.', ',')})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : activeDistrict.dhondt.length === 0 ? (
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem' }}>
              {activeDistrict.seatNote ?? 'Bu seçim çevresi için ayrı d’Hondt tablosu bulunmuyor.'}
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Sıra</th>
                    <th>Parti</th>
                    <th className="num">d’Hondt Bölme Değeri</th>
                  </tr>
                </thead>
                <tbody>
                  {activeDistrict.dhondt.map((row) => (
                    <tr key={row.rank}>
                      <td>
                        <strong>#{row.rank}</strong>
                      </td>
                      <td>
                        <PartyBadge partyCode={row.party} partiesMap={partiesMap} size="xs" />
                      </td>
                      <td className="num mono">
                        {row.quotient.toLocaleString('tr-TR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Elected MPs + Municipalities in District */}
      <div className="section-block grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                {activeDistrict.name} — {election.year} Seçilen{' '}
                {electedCandList.length || activeDistrict.electedMPNames?.length || 0} Milletvekili
              </h2>
              <p className="panel-subtitle">
                {electedCandList.length > 0
                  ? 'Aday dosyası ve sandık dağılımı için tıklayın'
                  : 'Resmî YSK Gazete ilanına göre seçilen milletvekilleri'}
              </p>
            </div>
          </div>
          {electedCandList.length > 0 ? (
            <div className="mp-grid">
              {electedCandList.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  className="mp-item"
                  onClick={() => onOpenCandidate(cand)}
                >
                  <PartyBadge partyCode={cand.party} partiesMap={partiesMap} size="sm" hideCode />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '0.87rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {cand.name}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }} className="tabular">
                      {cand.party} · #{cand.ballotRank} → #{cand.prefRank} · {fmtInt(cand.tercih)} tercih
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : activeDistrict.electedMPNames && activeDistrict.electedMPNames.length > 0 ? (
            <div className="mp-grid">
              {activeDistrict.electedMPNames.map((mp, idx) => (
                <div key={`${mp.party}-${mp.name}-${idx}`} className="mp-item" style={{ cursor: 'default' }}>
                  <PartyBadge partyCode={mp.party} partiesMap={partiesMap} size="sm" hideCode />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '0.87rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {mp.name}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                      {mp.party} · Seçilen MV
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
              {activeDistrict.seatNote ?? 'Bu ilçe için ayrı seçilen milletvekili listesi bulunmuyor.'}
            </p>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                {activeDistrict.name} Belediye Bölgeleri ({districtRegions.length})
              </h2>
              <p className="panel-subtitle">Sandık ve mahalle detayı için bölgeye tıklayın</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bölge / Belediye</th>
                  <th className="num">Sandık</th>
                  <th className="num">Katılım</th>
                  <th>1. Parti</th>
                  <th className="num">Fark</th>
                </tr>
              </thead>
              <tbody>
                {districtRegions.map((reg) => (
                  <tr
                    key={reg.id}
                    className="clickable"
                    onClick={() => onOpenRegion(reg)}
                  >
                    <td>
                      <strong>{reg.name}</strong>
                    </td>
                    <td className="num">{reg.sandikCount}</td>
                    <td className="num">{fmtPct(reg.turnout, 1)}</td>
                    <td>
                      <PartyBadge partyCode={reg.winner} partiesMap={partiesMap} size="xs" />
                    </td>
                    <td className="num">{fmtPts(reg.marginPts, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* District 4-Election Trend */}
      <div className="section-block">
        <div className="section-header">
          <h2 className="section-title">{activeDistrict.name} İlçesi 7 Seçim Trendi (2003 – 2026)</h2>
          <p className="section-deck">
            2003–2013 Lefke ayrımı dahil modern ilçe sınırlarıyla karşılaştırmalı oy oranı
          </p>
        </div>
        <div className="panel">
          <HistoricalTrendChart series={districtTrendSeries} partiesMap={partiesMap} height={280} />
        </div>
      </div>

      {/* 6-District Cross Comparison Table */}
      <div className="section-block">
        <div className="section-header">
          <h2 className="section-title">6 İlçe Karşılaştırma Tablosu ({election.year})</h2>
          <p className="section-deck">Satıra tıklayarak ilgili ilçeyi seçebilirsiniz</p>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>İlçe</th>
                <th className="num">MV</th>
                <th className="num">Sandık</th>
                <th className="num">Seçmen</th>
                <th className="num">Katılım</th>
                <th className="num">Geçersiz</th>
                {tableParties.map((p) => (
                  <th key={p.code} className="num">{p.code}</th>
                ))}
                <th className="num">1.–2. Fark</th>
              </tr>
            </thead>
            <tbody>
              {meta.districts.map((d) => (
                <tr
                  key={d.name}
                  className="clickable"
                  style={d.name === activeDistrict.name ? { background: 'var(--vox-yellow-soft)' } : undefined}
                  onClick={() => setSelectedName(d.name)}
                >
                  <td>
                    <strong>{d.name}</strong>
                  </td>
                  <td className="num">{d.seatsTotal}</td>
                  <td className="num">{d.sandikCount}</td>
                  <td className="num">{fmtInt(d.registered)}</td>
                  <td className="num">{fmtPct(d.turnout, 2)}</td>
                  <td className="num">{fmtPct(d.invalidRate, 2)}</td>
                  {tableParties.map((p) => (
                    <td key={p.code} className="num">
                      {fmtPct(d.parties2026[p.code]?.share, 2)}
                    </td>
                  ))}
                  <td className="num">{fmtPts(d.marginPts2026, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
