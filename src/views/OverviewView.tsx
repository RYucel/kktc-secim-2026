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

export const OverviewView: React.FC<OverviewViewProps> = ({
  meta,
  partiesMap,
  onSelectPartyForCandidates,
}) => {
  const [highlightedParty, setHighlightedParty] = useState<string | null>(null);
  const { election, parties, historicalMacro, trajectories } = meta;

  const macro22 = historicalMacro.find((m) => m.year === 2022);
  const turnoutDeltaPts = macro22 ? (election.turnout - macro22.turnout) * 100 : null;
  const invalidDeltaPts = macro22 ? (election.invalidRate - macro22.invalidRate) * 100 : null;

  const ctp = partiesMap['CTP'];
  const ubp = partiesMap['UBP'];
  const maxShare = Math.max(...parties.map((p) => p.share2026), 0.42);
  const barScaleMax = Math.max(0.45, Math.ceil((maxShare + 0.04) * 20) / 20);

  const trendSeries = useMemo<TrendSeriesItem[]>(
    () =>
      parties
        .filter((p) => p.code !== 'BAGIMSIZ')
        .map((p) => ({
          code: p.code,
          color: p.color,
          values: p.history,
        })),
    [parties]
  );

  return (
    <div>
      {/* KPI Strip */}
      <div className="kpi-strip">
        <div className="kpi-cell">
          <div className="kpi-label">Kayıtlı Seçmen</div>
          <div className="kpi-value">{fmtInt(election.registeredVoters)}</div>
          <div className="kpi-delta">
            {fmtInt(election.totalSandik)} sandık · 2022’ye göre +{fmtInt(election.registeredVoters - (macro22?.registered ?? 0))}
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Katılım Oranı</div>
          <div className="kpi-value">{fmtPct(election.turnout, 2)}</div>
          <div className={`kpi-delta ${turnoutDeltaPts && turnoutDeltaPts >= 0 ? 'pos' : 'neg'}`}>
            {fmtInt(election.votersCast)} seçmen · {fmtPts(turnoutDeltaPts)} (2022)
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Geçersiz Pusula</div>
          <div className="kpi-value">{fmtPct(election.invalidRate, 2)}</div>
          <div className="kpi-delta pos">
            {fmtInt(election.invalidBallots)} pusula · {fmtPts(invalidDeltaPts)} (2022)
          </div>
        </div>
        <div className="kpi-cell" style={{ borderTopColor: ctp?.color }}>
          <div className="kpi-label">1. Parti · CTP</div>
          <div className="kpi-value" style={{ color: ctp?.color }}>
            {fmtPct(ctp?.share2026, 2)}
          </div>
          <div className="kpi-delta pos">
            {ctp?.seats2026} MV · {fmtPts(ctp?.delta22_26)} (2022)
          </div>
        </div>
        <div className="kpi-cell" style={{ borderTopColor: ubp?.color }}>
          <div className="kpi-label">2. Parti · UBP</div>
          <div className="kpi-value" style={{ color: ubp?.color }}>
            {fmtPct(ubp?.share2026, 2)}
          </div>
          <div className="kpi-delta neg">
            {ubp?.seats2026} MV · {fmtPts(ubp?.delta22_26)} (2022)
          </div>
        </div>
      </div>

      {/* National Bars + Parliament Hemicycle */}
      <div className="section-block grid-asymmetric">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Ülke Geneli Oy Dağılımı ve %5 Seçim Barajı</h2>
              <p className="panel-subtitle">
                7.631.614 geçerli oy · %5 baraj sınırı: {fmtInt(election.thresholdVotes)} oy. HP
                %5,06 ile barajı geçse de ilçe d’Hondt bölmelerinde sandalye çıkaramadı.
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
                        style={{ left: `${thresholdLeftPct}%`, bottom: '-260px' }}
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
              <h2 className="panel-title">50 Sandalyeli Meclis Dağılımı</h2>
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
          <h2 className="section-title">13 Yıllık Parti Oy Oranı Seyri (2013 – 2026)</h2>
          <p className="section-deck">
            Dört genel seçimin resmi ülke geneli oranları (partileri açıp kapatabilirsiniz)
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
            Karma oydan saf mühür sistemine geçişin katılım ve geçersiz oy oranlarına yansıması
          </p>
        </div>
        <div className="system-strip">
          {historicalMacro.map((m) => (
            <div key={m.year} className="system-step">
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
          ))}
        </div>
      </div>

      {/* Top 4-Election Neighborhood Trajectories */}
      <div className="section-block">
        <div className="section-header">
          <h2 className="section-title">237 Ortak Mahallede 4 Seçimlik Yörünge Özeti</h2>
          <p className="section-deck">
            2013 → 2018 → 2022 → 2026 sıralamasına göre en yaygın seçmen geçiş hatları
          </p>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>4 Seçim Yörüngesi (13 → 18 → 22 → 26)</th>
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
