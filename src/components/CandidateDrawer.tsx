import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Award, MapPinned, X } from 'lucide-react';
import { loadPartyCandidateMahalle } from '../lib/dataClient';
import { fmtInt, fmtPct, fmtSignedInt } from '../lib/format';
import type {
  CandidateData,
  DistrictName,
  ElectionYear,
  NeighborhoodData,
  PartyMeta,
  RegionData,
} from '../types/election';
import { PartyBadge } from './PartyBadge';

interface CandidateDrawerProps {
  selectedYear: ElectionYear;
  hasKarma: boolean;
  candidate: CandidateData | null;
  partiesMap: Record<string, PartyMeta>;
  regionsMap: Record<string, RegionData>;
  neighborhoods: NeighborhoodData[];
  onClose: () => void;
  onCompareCandidate: (cand: CandidateData) => void;
  onShowOnMap?: (cand: CandidateData) => void;
  onOpenNeighborhood?: (m: NeighborhoodData) => void;
}

const DISTRICT_ORDER: DistrictName[] = [
  'Lefkoşa',
  'Gazimağusa',
  'Girne',
  'İskele',
  'Güzelyurt',
  'Lefke',
];

export const CandidateDrawer: React.FC<CandidateDrawerProps> = ({
  selectedYear,
  hasKarma,
  candidate,
  partiesMap,
  regionsMap,
  neighborhoods,
  onClose,
  onCompareCandidate,
  onShowOnMap,
  onOpenNeighborhood,
}) => {
  const [showAllMahalle, setShowAllMahalle] = useState(false);
  const [allMahalleRows, setAllMahalleRows] = useState<[number, number][] | null>(null);
  const [loadingAll, setLoadingAll] = useState(false);

  useEffect(() => {
    setShowAllMahalle(false);
    setAllMahalleRows(null);
  }, [candidate?.id, selectedYear]);

  useEffect(() => {
    if (!candidate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [candidate, onClose]);

  if (!candidate) return null;

  const pMeta = partiesMap[candidate.party] || partiesMap['BAGIMSIZ'];
  const isIndependent = candidate.party === 'BAGIMSIZ';
  const personalVotesTotal = isIndependent ? candidate.toplam : candidate.tercih;
  const maxDistVotes = Math.max(
    1,
    ...DISTRICT_ORDER.map((d) => candidate.byDistrict[d] ?? 0)
  );

  const regionEntries = Object.entries(candidate.byRegion)
    .map(([rid, val]) => ({
      rid,
      name: regionsMap[rid]?.name ?? rid,
      district: regionsMap[rid]?.district ?? '',
      val,
    }))
    .filter((x) => x.val > 0)
    .sort((a, b) => b.val - a.val);
  const maxRegVotes = Math.max(1, regionEntries[0]?.val ?? 1);

  const handleLoadAllMahalle = async () => {
    if (allMahalleRows) {
      setShowAllMahalle((v) => !v);
      return;
    }
    setLoadingAll(true);
    try {
      const { data } = await loadPartyCandidateMahalle(selectedYear, pMeta.slug);
      setAllMahalleRows(data[candidate.id] ?? []);
      setShowAllMahalle(true);
    } finally {
      setLoadingAll(false);
    }
  };

  const mahById = new Map(neighborhoods.map((n) => [n.id, n]));

  return (
    <div
      className="drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${candidate.name} aday dosyası`}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <PartyBadge partyCode={candidate.party} partiesMap={partiesMap} size="md" showFullName />
              {candidate.elected && (
                <span className="elected-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Award size={12} /> Seçilen Milletvekili
                </span>
              )}
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
              {candidate.name}
            </h2>
            <p style={{ marginTop: '4px', color: 'var(--ink-secondary)', fontSize: '0.92rem' }}>
              Aday Bölgesi: <strong>{candidate.district}</strong> · Pusula Sırası:{' '}
              <strong>#{candidate.ballotRank}</strong>
              {!isIndependent && (
                <>
                  {' '}
                  · Tercih Sırası: <strong>#{candidate.prefRank}</strong> (
                  {fmtSignedInt(candidate.rankDelta)})
                  {candidate.toplamRank !== undefined &&
                    candidate.toplamRank !== candidate.prefRank && (
                      <>
                        {' '}
                        · Toplam Oy Sırası: <strong>#{candidate.toplamRank}</strong>
                      </>
                    )}
                </>
              )}
            </p>
          </div>

          <button type="button" className="drawer-close" onClick={onClose} aria-label="Kapat">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary"
            onClick={() => onCompareCandidate(candidate)}
          >
            <ArrowRightLeft size={15} />
            Karşılaştırma Stüdyosunda Kıyasla
          </button>
          {onShowOnMap && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onShowOnMap(candidate)}
            >
              <MapPinned size={15} />
              Tercih Haritasında Gör
            </button>
          )}
        </div>

        {isIndependent ? (
          <div className="drawer-stats-grid">
            <div className="drawer-stat">
              <div className="drawer-stat-label">Toplam Oy</div>
              <div className="drawer-stat-value">{fmtInt(candidate.toplam)}</div>
            </div>
            <div className="drawer-stat">
              <div className="drawer-stat-label">Aday İlçesi</div>
              <div className="drawer-stat-value">{candidate.district}</div>
            </div>
            <div className="drawer-stat">
              <div className="drawer-stat-label">Kendi İlçesi Payı</div>
              <div className="drawer-stat-value">{fmtPct(candidate.homeDistrictShare, 1)}</div>
            </div>
            <div className="drawer-stat">
              <div className="drawer-stat-label">İlçe Dışı Payı</div>
              <div className="drawer-stat-value">
                {selectedYear === 2009 || selectedYear === 2013 ? 'Dar Bölge' : fmtPct(1 - candidate.homeDistrictShare, 1)}
              </div>
            </div>
          </div>
        ) : (
          <div className="drawer-stats-grid">
            <div className="drawer-stat">
              <div className="drawer-stat-label">Toplam Oy</div>
              <div className="drawer-stat-value">{fmtInt(candidate.toplam)}</div>
            </div>
            <div className="drawer-stat">
              <div className="drawer-stat-label">Tercih Oyu</div>
              <div className="drawer-stat-value" style={{ color: pMeta?.color }}>
                {fmtInt(candidate.tercih)}
              </div>
            </div>
            <div className="drawer-stat">
              <div className="drawer-stat-label">
                {hasKarma
                  ? 'Mühür + Karma'
                  : selectedYear === 2009 || selectedYear === 2013
                    ? 'Mühür + Karma Oyu'
                    : 'Parti Mühürü'}
              </div>
              <div className="drawer-stat-value">
                {hasKarma
                  ? `${fmtInt(candidate.muhur)} + ${fmtInt(candidate.karma ?? 0)}`
                  : fmtInt(candidate.muhur)}
              </div>
            </div>
            <div className="drawer-stat">
              <div className="drawer-stat-label">
                {selectedYear === 2009 || selectedYear === 2013 ? 'Tercih / Mühür+Karma' : 'Tercih / Mühür'}
              </div>
              <div className="drawer-stat-value">{fmtPct(candidate.tercihRate, 1)}</div>
            </div>
          </div>
        )}

        {/* 6-District Preference / Personal Vote Breakdown */}
        {personalVotesTotal > 0 && (
          <div className="panel" style={{ marginBottom: '16px' }}>
            <div className="panel-header" style={{ marginBottom: '10px' }}>
              <div>
                <h3 className="panel-title">
                  {isIndependent ? '6 İlçeden Gelen Oylar' : '6 İlçeden Gelen Tercih Oyları'}
                </h3>
                <p className="panel-subtitle">
                  Kendi ilçesi ({candidate.district}) payı: {fmtPct(candidate.homeDistrictShare, 1)}
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {DISTRICT_ORDER.map((d) => {
                const v = candidate.byDistrict[d] ?? 0;
                const w = (v / maxDistVotes) * 100;
                const isHome = d === candidate.district;
                return (
                  <div
                    key={d}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '108px minmax(0, 1fr) 92px',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '0.86rem',
                    }}
                  >
                    <span style={{ fontWeight: isHome ? 800 : 600 }}>
                      {d} {isHome ? '•' : ''}
                    </span>
                    <div
                      style={{
                        height: '16px',
                        background: 'var(--bg-subtle)',
                        borderRadius: '3px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${w}%`,
                          height: '100%',
                          background: pMeta?.color ?? 'var(--vox-teal)',
                          opacity: isHome ? 1 : 0.72,
                        }}
                      />
                    </div>
                    <span className="tabular" style={{ textAlign: 'right', fontWeight: 700 }}>
                      {fmtInt(v)} ({fmtPct(v / personalVotesTotal, 1)})
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 19-Region Breakdown */}
        {regionEntries.length > 0 && (
          <div className="panel" style={{ marginBottom: '16px' }}>
            <div className="panel-header" style={{ marginBottom: '10px' }}>
              <div>
                <h3 className="panel-title">Belediye / Bölge Bazında Tercih Dağılımı</h3>
                <p className="panel-subtitle">19 belediye bölgesinde adayın aldığı tercih oyları</p>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {regionEntries.map((r) => (
                <div
                  key={r.rid}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '165px minmax(0, 1fr) 64px',
                    alignItems: 'center',
                    gap: '10px',
                    fontSize: '0.83rem',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <strong>{r.name}</strong>{' '}
                    <span style={{ color: 'var(--ink-muted)' }}>({r.district})</span>
                  </span>
                  <div style={{ height: '12px', background: 'var(--bg-subtle)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${(r.val / maxRegVotes) * 100}%`,
                        height: '100%',
                        background: pMeta?.color ?? 'var(--vox-teal)',
                      }}
                    />
                  </div>
                  <span className="tabular" style={{ textAlign: 'right', fontWeight: 700 }}>
                    {fmtInt(r.val)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Top 15 Neighborhoods + Lazy Load Full */}
        <div className="panel">
          <div className="panel-header" style={{ marginBottom: '10px' }}>
            <div>
              <h3 className="panel-title">En Çok Tercih Aldığı Mahalleler / Köyler</h3>
              <p className="panel-subtitle">
                {showAllMahalle
                  ? `Tüm ${neighborhoods.length} mahalle/köy ve `
                  : 'İlk 15 yerleşim yeri ve '}
                {isIndependent
                  ? 'oy kullanan seçmen içindeki payı'
                  : selectedYear === 2009 || selectedYear === 2013
                    ? `${candidate.party} seçmen eşdeğeri (oy ÷ ilçe MV) içindeki tercih oranı`
                    : `${candidate.party} mühürleri içindeki tercih oranı`}
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleLoadAllMahalle}
              disabled={loadingAll}
            >
              {loadingAll
                ? 'Yükleniyor...'
                : showAllMahalle
                  ? 'İlk 15’i Göster'
                  : `Tüm ${neighborhoods.length} Mahalleyi Gör`}
            </button>
          </div>

          <div className="table-wrap">
            <table className="data-table drawer-compact-table">
              <thead>
                <tr>
                  <th>Mahalle / Köy</th>
                  <th>İlçe</th>
                  <th className="num">{isIndependent ? 'Oy' : 'Tercih'}</th>
                  <th className="num">
                    {isIndependent
                      ? 'Oy Kullanan'
                      : selectedYear === 2009 || selectedYear === 2013
                        ? `${candidate.party} Seçmen Eşd.`
                        : `${candidate.party} Mühür`}
                  </th>
                  <th className="num">Oran</th>
                </tr>
              </thead>
              <tbody>
                {!showAllMahalle
                  ? candidate.topNeighborhoods.map((m) => {
                      const mObj = mahById.get(m.mahalleId);
                      const castDenom = mObj?.cast2026 ?? 0;
                      return (
                        <tr
                          key={m.mahalleId}
                          className={mObj && onOpenNeighborhood ? 'clickable' : undefined}
                          onClick={() => {
                            if (mObj && onOpenNeighborhood) onOpenNeighborhood(mObj);
                          }}
                        >
                          <td>
                            <strong>{m.name}</strong>
                          </td>
                          <td>{m.district}</td>
                          <td className="num">
                            <strong>{fmtInt(m.tercih)}</strong>
                          </td>
                          <td className="num">
                            {isIndependent ? fmtInt(mObj?.cast2026) : fmtInt(m.partyMuhur)}
                          </td>
                          <td className="num">
                            {isIndependent
                              ? castDenom > 0
                                ? fmtPct(m.tercih / castDenom, 1)
                                : '—'
                              : m.partyMuhur > 0
                                ? fmtPct(m.rate, 1)
                                : '—'}
                          </td>
                        </tr>
                      );
                    })
                  : (allMahalleRows ?? []).map(([mid, val]) => {
                      const mObj = mahById.get(mid);
                      const pm = isIndependent
                        ? mObj?.cast2026
                        : mObj?.partyMuhur?.[candidate.party];
                      const rate = pm !== undefined && pm > 0 ? val / pm : null;
                      return (
                        <tr
                          key={mid}
                          className={mObj && onOpenNeighborhood ? 'clickable' : undefined}
                          onClick={() => {
                            if (mObj && onOpenNeighborhood) onOpenNeighborhood(mObj);
                          }}
                        >
                          <td>
                            <strong>{mObj?.name ?? `#${mid}`}</strong>
                          </td>
                          <td>{mObj?.district ?? ''}</td>
                          <td className="num">
                            <strong>{fmtInt(val)}</strong>
                          </td>
                          <td className="num">{pm !== undefined ? fmtInt(pm) : '—'}</td>
                          <td className="num">{rate !== null ? fmtPct(rate, 1) : '—'}</td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
