import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { loadBallotBoxes } from '../lib/dataClient';
import { fmtInt, fmtPct, fmtPts } from '../lib/format';
import type {
  BallotBoxData,
  ElectionYear,
  ElectionYearStr,
  NeighborhoodData,
  PartyMeta,
  RegionData,
} from '../types/election';
import { PartyBadge } from './PartyBadge';

interface RegionDetailDrawerProps {
  selectedYear: ElectionYear;
  neighborhood: NeighborhoodData | null;
  region: RegionData | null;
  parties: PartyMeta[];
  partiesMap: Record<string, PartyMeta>;
  onClose: () => void;
}

const YEARS: ElectionYearStr[] = ['2003', '2005', '2009', '2013', '2018', '2022', '2026'];

export const RegionDetailDrawer: React.FC<RegionDetailDrawerProps> = ({
  selectedYear,
  neighborhood,
  region,
  parties,
  partiesMap,
  onClose,
}) => {
  const [ballotBoxes, setBallotBoxes] = useState<BallotBoxData[] | null>(null);
  const [loadingBoxes, setLoadingBoxes] = useState(false);

  useEffect(() => {
    if (!neighborhood && !region) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [neighborhood, region, onClose]);

  useEffect(() => {
    setBallotBoxes(null);
  }, [selectedYear]);

  useEffect(() => {
    if (!neighborhood && !region) return;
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
  }, [neighborhood?.id, region?.id, selectedYear]);

  const filteredBoxes = useMemo(() => {
    if (!ballotBoxes) return [];
    if (neighborhood) {
      return ballotBoxes.filter((b) => b.mahalleId === neighborhood.id);
    }
    if (region) {
      return ballotBoxes.filter((b) => b.regionId === region.id);
    }
    return [];
  }, [ballotBoxes, neighborhood, region]);

  if (!neighborhood && !region) return null;

  const title = neighborhood ? neighborhood.name : region!.name;
  const subtitle = neighborhood
    ? `${neighborhood.district} İlçesi · ${neighborhood.regionName} Bölgesi`
    : `${region!.district} İlçesi · Belediye Bölgesi`;

  const registered = neighborhood ? neighborhood.registered2026 : region!.registered;
  const cast = neighborhood ? neighborhood.cast2026 : region!.cast;
  const turnout = neighborhood ? neighborhood.turnout2026 : region!.turnout;
  const invalidRate = neighborhood ? neighborhood.invalidRate2026 : region!.invalidRate;
  const winner = neighborhood ? neighborhood.winner2026 : region!.winner;

  const sortedParties = parties
    .map((p) => {
      const share = neighborhood
        ? neighborhood.shares2026[p.code] ?? 0
        : region!.parties[p.code]?.share ?? 0;
      const delta = neighborhood
        ? neighborhood.deltas22_26[p.code] ?? null
        : region!.parties[p.code]?.deltaPrev ?? null;
      return { meta: p, share, delta };
    })
    .sort((a, b) => b.share - a.share);

  return (
    <div
      className="drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} detay incelemesi`}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
              <PartyBadge partyCode={winner} partiesMap={partiesMap} size="md" />
              {neighborhood?.isStronghold && (
                <span className="elected-tag">7 Seçim Kalesi</span>
              )}
              {neighborhood && (
                <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  {neighborhood.trajectory}
                </span>
              )}
            </div>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
              {title}
            </h2>
            <p style={{ marginTop: '4px', color: 'var(--ink-secondary)', fontSize: '0.92rem' }}>
              {subtitle}
            </p>
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Kapat">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-stats-grid">
          <div className="drawer-stat">
            <div className="drawer-stat-label">Kayıtlı Seçmen</div>
            <div className="drawer-stat-value">{fmtInt(registered)}</div>
          </div>
          <div className="drawer-stat">
            <div className="drawer-stat-label">Oy Kullanan</div>
            <div className="drawer-stat-value">{fmtInt(cast)}</div>
          </div>
          <div className="drawer-stat">
            <div className="drawer-stat-label">Katılım Oranı</div>
            <div className="drawer-stat-value">{fmtPct(turnout, 2)}</div>
          </div>
          <div className="drawer-stat">
            <div className="drawer-stat-label">Geçersiz Pusula</div>
            <div className="drawer-stat-value">{fmtPct(invalidRate, 2)}</div>
          </div>
        </div>

        {/* 2026 Party Breakdown */}
        <div className="panel" style={{ marginBottom: '16px' }}>
          <div className="panel-header" style={{ marginBottom: '10px' }}>
            <div>
              <h3 className="panel-title">{selectedYear} Parti Dağılımı</h3>
              <p className="panel-subtitle">Tüm partilerin oy oranları ve önceki seçime göre değişim</p>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sortedParties.map(({ meta, share, delta }) => (
              <div
                key={meta.code}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '126px minmax(0, 1fr) 120px',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <PartyBadge partyCode={meta.code} partiesMap={partiesMap} size="xs" />
                <div style={{ height: '16px', background: 'var(--bg-subtle)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, share * 100 * 1.4)}%`,
                      height: '100%',
                      background: meta.color,
                    }}
                  />
                </div>
                <div className="tabular" style={{ textAlign: 'right', fontSize: '0.84rem' }}>
                  <strong>{fmtPct(share, 2)}</strong>
                  {delta !== null && (
                    <span
                      style={{
                        marginLeft: '5px',
                        fontSize: '0.75rem',
                        color: delta >= 0 ? 'var(--positive)' : 'var(--negative)',
                      }}
                    >
                      ({delta >= 0 ? '+' : ''}{delta.toFixed(1).replace('.', ',')})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 4-Election Neighborhood History */}
        {neighborhood && (
          <div className="panel" style={{ marginBottom: '16px' }}>
            <div className="panel-header" style={{ marginBottom: '10px' }}>
              <div>
                <h3 className="panel-title">7 Seçimlik Tarihsel Seyir (2003–2026)</h3>
                <p className="panel-subtitle">Her seçimde kazanan parti, katılım ve geçersiz oy oranı</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Yıl</th>
                    <th>1. Parti</th>
                    <th className="num">Katılım</th>
                    <th className="num">CTP</th>
                    <th className="num">UBP</th>
                    <th className="num">DP</th>
                    <th className="num">TDP</th>
                  </tr>
                </thead>
                <tbody>
                  {YEARS.map((yr) => {
                    const h = neighborhood.history[yr];
                    if (!h) {
                      return (
                        <tr key={yr}>
                          <td><strong>{yr}</strong></td>
                          <td colSpan={6} style={{ color: 'var(--ink-muted)' }}>
                            Bu yerleşimde {yr} yılı kaydı bulunmuyor
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={yr}>
                        <td><strong>{yr}</strong></td>
                        <td>
                          {h.winner ? (
                            <PartyBadge partyCode={h.winner} partiesMap={partiesMap} size="xs" />
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="num">{fmtPct(h.turnout, 1)}</td>
                        <td className="num">{fmtPct(h.shares['CTP'], 1)}</td>
                        <td className="num">{fmtPct(h.shares['UBP'], 1)}</td>
                        <td className="num">{fmtPct(h.shares['DP'], 1)}</td>
                        <td className="num">{fmtPct(h.shares['TDP'], 1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Ballot Boxes inside this neighborhood/region */}
        <div className="panel">
          <div className="panel-header" style={{ marginBottom: '10px' }}>
            <div>
              <h3 className="panel-title">{selectedYear} Sandık Detayları ({filteredBoxes.length} Sandık)</h3>
              <p className="panel-subtitle">{selectedYear} sandık bazında katılım, kazanan parti ve farklar</p>
            </div>
          </div>
          {loadingBoxes ? (
            <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem' }}>Sandıklar yükleniyor...</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Sandık</th>
                    {!neighborhood && <th>Mahalle</th>}
                    <th className="num">Seçmen</th>
                    <th className="num">Katılım</th>
                    <th>1. Parti</th>
                    <th className="num">CTP</th>
                    <th className="num">UBP</th>
                    <th className="num">Fark</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBoxes.map((b) => (
                    <tr key={`${b.district}-${b.sandikNo}`}>
                      <td>
                        <strong>#{b.sandikNo}</strong>
                      </td>
                      {!neighborhood && <td>{b.mahalle}</td>}
                      <td className="num">{fmtInt(b.registered)}</td>
                      <td className="num">{fmtPct(b.turnout, 1)}</td>
                      <td>
                        <PartyBadge partyCode={b.winner} partiesMap={partiesMap} size="xs" />
                      </td>
                      <td className="num">{fmtPct(b.shares['CTP'], 1)}</td>
                      <td className="num">{fmtPct(b.shares['UBP'], 1)}</td>
                      <td className="num">{fmtPts(b.marginPts, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
