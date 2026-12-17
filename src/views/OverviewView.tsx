import React, { useMemo, useState } from 'react';
import { HistoricalTrendChart, type TrendSeriesItem } from '../components/HistoricalTrendChart';
import { ParliamentHemicycle } from '../components/ParliamentHemicycle';
import { PartyBadge } from '../components/PartyBadge';
import { fmtInt, fmtPct, fmtPts } from '../lib/format';
import type { ElectionMeta, PartyMeta } from '../types/election';

interface OverviewViewProps {
  meta: ElectionMeta;
  partiesMap: Record<string, PartyMeta>;
  onSelectPartyForCandidates: (partyCode: string) => void;
}

const TREND_CORE_PARTIES: { code: string; color: string; histKey: string }[] = [
  { code: 'CTP', color: '#2E8B57', histKey: 'CTP' },
  { code: 'UBP', color: '#E67E22', histKey: 'UBP' },
  { code: 'DP', color: '#0891B2', histKey: 'DP' },
  { code: 'TDP', color: '#2563EB', histKey: 'TDP' },
  { code: 'HP', color: '#7C3AED', histKey: 'HP' },
  { code: 'YDP', color: '#B91C1C', histKey: 'YDP' },
  { code: 'TAM PARTİ', color: '#D97706', histKey: 'TAM PARTİ' },
  { code: 'BY', color: '#BE185D', histKey: 'BY' },
  { code: 'ÖRP', color: '#0F766E', histKey: 'ÖRP' },
  { code: 'BDH', color: '#0369A1', histKey: 'BDH' },
];

export const OverviewView: React.FC<OverviewViewProps> = ({
  meta,
  partiesMap,
  onSelectPartyForCandidates,
}) => {
  const [highlightedParty, setHighlightedParty] = useState<string | null>(null);
  const { election, parties, historicalMacro, trajectories } = meta;

  const macroPrev = election.prevYear
    ? historicalMacro.find((m) => m.year === election.prevYear)
    : undefined;
  const turnoutDeltaPts = macroPrev ? (election.turnout - macroPrev.turnout) * 100 : null;
  const invalidDeltaPts = macroPrev ? (election.invalidRate - macroPrev.invalidRate) * 100 : null;

  const rankedParties = useMemo(
    () => [...parties].sort((a, b) => b.share2026 - a.share2026),
    [parties]
  );
  const p1 = rankedParties[0];
  const p2 = rankedParties[1];

  const maxShare = Math.max(...parties.map((p) => p.share2026), 0.42);
  const barScaleMax = Math.max(0.45, Math.ceil((maxShare + 0.04) * 20) / 20);

  // Build 4-election national series from complete nationalPartyHistory (or current year parties fallback)
  const trendSeries = useMemo<TrendSeriesItem[]>(() => {
    const byCode = new Map<string, PartyMeta['history']>(
      parties.map((p) => [p.code, p.history])
    );
    return TREND_CORE_PARTIES.map((c) => {
      const h =
        meta.nationalPartyHistory?.[c.code] ??
        byCode.get(c.code) ??
        { '2003': null, '2005': null, '2009': null, '2013': null, '2018': null, '2022': null, '2026': null };
      return {
        code: c.code,
        color: c.color,
        values: h,
      };
    }).filter((s) => Object.values(s.values).some((v) => v !== null));
  }, [parties, meta.nationalPartyHistory]);

  const prevLabel = election.prevYear ? `(${election.prevYear})` : '';

  return (
    <div>
      {/* KPI Strip */}
      <div className="kpi-strip">
        <div className="kpi-cell">
          <div className="kpi-label">Kayıtlı Seçmen ({election.year})</div>
          <div className="kpi-value">{fmtInt(election.registeredVoters)}</div>
          <div className="kpi-delta">
            {fmtInt(election.totalSandik)} sandık
            {macroPrev
              ? (() => {
                  const diff = election.registeredVoters - macroPrev.registered;
                  return ` · ${election.prevYear}’e göre ${diff >= 0 ? '+' : '−'}${fmtInt(Math.abs(diff))}`;
                })()
              : ` · ${election.system}`}
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Katılım Oranı</div>
          <div className="kpi-value">{fmtPct(election.turnout, 2)}</div>
          <div
            className={`kpi-delta ${
              turnoutDeltaPts !== null ? (turnoutDeltaPts >= 0 ? 'pos' : 'neg') : ''
            }`}
          >
            {fmtInt(election.votersCast)} seçmen
            {turnoutDeltaPts !== null ? ` · ${fmtPts(turnoutDeltaPts)} ${prevLabel}` : ''}
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Geçersiz Pusula</div>
          <div className="kpi-value">{fmtPct(election.invalidRate, 2)}</div>
          <div
            className={`kpi-delta ${
              invalidDeltaPts !== null ? (invalidDeltaPts <= 0 ? 'pos' : 'neg') : ''
            }`}
          >
            {fmtInt(election.invalidBallots)} pusula
            {invalidDeltaPts !== null ? ` · ${fmtPts(invalidDeltaPts)} ${prevLabel}` : ''}
          </div>
        </div>
        {p1 && (
          <div className="kpi-cell" style={{ borderTopColor: p1.color }}>
            <div className="kpi-label">1. Parti · {p1.code}</div>
            <div className="kpi-value" style={{ color: p1.color }}>
              {fmtPct(p1.share2026, 2)}
            </div>
            <div className="kpi-delta">
              {p1.seats2026} MV
              {p1.delta22_26 !== null ? ` · ${fmtPts(p1.delta22_26)} ${prevLabel}` : ''}
            </div>
          </div>
        )}
        {p2 && (
          <div className="kpi-cell" style={{ borderTopColor: p2.color }}>
            <div className="kpi-label">2. Parti · {p2.code}</div>
            <div className="kpi-value" style={{ color: p2.color }}>
              {fmtPct(p2.share2026, 2)}
            </div>
            <div className="kpi-delta">
              {p2.seats2026} MV
              {p2.delta22_26 !== null ? ` · ${fmtPts(p2.delta22_26)} ${prevLabel}` : ''}
            </div>
          </div>
        )}
      </div>

      {/* National Bars + Parliament Hemicycle */}
      <div className="section-block grid-asymmetric">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                {election.year} Ülke Geneli Oy Dağılımı ve %5 Seçim Barajı
              </h2>
              <p className="panel-subtitle">
                {fmtInt(election.totalValidVotes)} geçerli oy · %5 baraj sınırı:{' '}
                {fmtInt(election.thresholdVotes)} oy · {election.system}
              </p>
            </div>
          </div>

          <div className="result-bars" style={{ marginTop: '22px' }}>
            {parties.map((p, idx) => {
              const barPct = (p.share2026 / barScaleMax) * 100;
              const thresholdLeftPct = (0.05 / barScaleMax) * 100;
              const isHighlighted = highlightedParty === p.code;
              return (
                <div
                  key={p.code}
                  className={`result-bar-row ${isHighlighted ? 'is-highlighted' : ''}`}
                  onMouseEnter={() => setHighlightedParty(p.code)}
                  onMouseLeave={() => setHighlightedParty(null)}
                  onClick={() => onSelectPartyForCandidates(p.code)}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectPartyForCandidates(p.code);
                    }
                  }}
                >
                  <PartyBadge partyCode={p.code} partiesMap={partiesMap} size="sm" />

                  <div className="result-bar-track">
                    {idx === 0 && (
                      <div
                        className="threshold-marker"
                        style={{ left: `${thresholdLeftPct}%`, bottom: `${-(parties.length * 36)}px` }}
                      >
                        <span className="threshold-label">%5 Baraj</span>
                      </div>
                    )}
                    <div
                      className="result-bar-fill"
                      style={{
                        width: `${Math.max(barPct, p.share2026 > 0 ? 1 : 0)}%`,
                        backgroundColor: p.color,
                        opacity: p.passedThreshold || p.seats2026 > 0 ? 1 : 0.65,
                      }}
                    />
                  </div>

                  <div className="result-bar-nums">
                    <div className="result-bar-pct">
                      {fmtPct(p.share2026, 2)}{' '}
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                        · {p.seats2026} MV
                      </span>
                    </div>
                    <div className="result-bar-meta">
                      {fmtInt(p.votes2026)} oy
                      {p.delta22_26 !== null && (
                        <span
                          style={{
                            marginLeft: '5px',
                            color: p.delta22_26 >= 0 ? 'var(--positive)' : 'var(--negative)',
                            fontWeight: 700,
                          }}
                        >
                          ({p.delta22_26 >= 0 ? '+' : ''}
                          {p.delta22_26.toFixed(2).replace('.', ',')})
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">{election.year} Meclis Dağılımı (50 Sandalye)</h2>
              <p className="panel-subtitle">
                Üzerine gelerek partiyi vurgulayın, aday listesini açmak için tıklayın
              </p>
            </div>
          </div>
          <ParliamentHemicycle
            parties={parties}
            partiesMap={partiesMap}
            highlightedParty={highlightedParty}
            onHoverParty={setHighlightedParty}
            onSelectParty={onSelectPartyForCandidates}
          />
        </div>
      </div>

      {/* 13-Year Historical Trend */}
      <div className="section-block">
        <div className="section-header">
          <h2 className="section-title">23 Yıllık Parti Oy Oranı Seyri (2003 – 2026)</h2>
          <p className="section-deck">
            Yedi genel seçimin resmî ülke geneli oranları (partileri açıp kapatabilirsiniz)
          </p>
        </div>
        <div className="panel">
          <HistoricalTrendChart series={trendSeries} partiesMap={partiesMap} />
        </div>
      </div>

      {/* Electoral System Evolution */}
      <div className="section-block">
        <div className="section-header">
          <h2 className="section-title">Seçim Sistemi Evrimi ve Geçersiz Pusula Etkisi</h2>
          <p className="section-deck">
            7 seçim boyunca sandık, katılım ve geçersiz oy değişimi (aktif yıl vurgulanmıştır)
          </p>
        </div>
        <div className="system-strip">
          {historicalMacro.map((m) => {
            const isSelected = m.year === election.year;
            return (
              <div
                key={m.year}
                className="system-step"
                style={
                  isSelected
                    ? {
                        borderColor: 'var(--ink-primary)',
                        borderTop: '4px solid var(--vox-yellow)',
                        background: 'var(--bg-surface)',
                      }
                    : undefined
                }
              >
                <div className="system-step-year">{m.year}</div>
                <div className="system-step-sub">{m.system}</div>
                <div className="system-kv">
                  <span>Sandık</span>
                  <strong>{fmtInt(m.sandik)}</strong>
                </div>
                <div className="system-kv">
                  <span>Kayıtlı Seçmen</span>
                  <strong>{fmtInt(m.registered)}</strong>
                </div>
                <div className="system-kv">
                  <span>Katılım Oranı</span>
                  <strong>{fmtPct(m.turnout, 2)}</strong>
                </div>
                <div className="system-kv">
                  <span>Geçersiz Pusula</span>
                  <strong
                    style={{
                      color: m.invalidRate > 0.09 ? 'var(--negative)' : 'var(--positive)',
                    }}
                  >
                    {fmtPct(m.invalidRate, 2)} ({fmtInt(m.invalidBallots)})
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top 4-Election Neighborhood Trajectories */}
      <div className="section-block">
        <div className="section-header">
          <h2 className="section-title">236 Ortak Mahallede 7 Seçimlik Yörünge Özeti</h2>
          <p className="section-deck">
            2003 → 2005 → 2009 → 2013 → 2018 → 2022 → 2026 sıralamasına göre en yaygın seçmen geçiş hatları
          </p>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>7 Seçim Yörüngesi (03 → 05 → 09 → 13 → 18 → 22 → 26)</th>
                <th className="num">Mahalle</th>
                <th className="num">2026 Seçmen</th>
                <th className="num">Seçmen Payı</th>
                <th className="num">Lefkoşa</th>
                <th className="num">Mağusa</th>
                <th className="num">Girne</th>
                <th className="num">Güzelyurt</th>
                <th className="num">İskele</th>
                <th className="num">Lefke</th>
              </tr>
            </thead>
            <tbody>
              {trajectories.slice(0, 10).map((t) => (
                <tr key={t.trajectory}>
                  <td>
                    <span className="mono" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                      {t.trajectory}
                    </span>
                    {t.isStronghold && (
                      <span className="elected-tag" style={{ marginLeft: '8px' }}>
                        Kale
                      </span>
                    )}
                  </td>
                  <td className="num">
                    <strong>{t.mahalleCount}</strong>
                  </td>
                  <td className="num">{fmtInt(t.registered2026)}</td>
                  <td className="num">{fmtPct(t.voterShare, 1)}</td>
                  <td className="num">{t.byDistrict['Lefkoşa']}</td>
                  <td className="num">{t.byDistrict['Gazimağusa']}</td>
                  <td className="num">{t.byDistrict['Girne']}</td>
                  <td className="num">{t.byDistrict['Güzelyurt']}</td>
                  <td className="num">{t.byDistrict['İskele']}</td>
                  <td className="num">{t.byDistrict['Lefke']}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
