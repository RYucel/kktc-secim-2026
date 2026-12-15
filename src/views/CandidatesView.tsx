import React, { useMemo, useState } from 'react';
import { ArrowDownUp, Award, Download } from 'lucide-react';
import { PartyBadge } from '../components/PartyBadge';
import { downloadCsv, fmtInt, fmtPct, fmtSignedInt, normalizeTr } from '../lib/format';
import type { CandidateData, ElectionYear, PartyMeta } from '../types/election';

interface CandidatesViewProps {
  selectedYear: ElectionYear;
  hasKarma: boolean;
  candidates: CandidateData[];
  parties: PartyMeta[];
  partiesMap: Record<string, PartyMeta>;
  partyFilter: string;
  onPartyFilterChange: (party: string) => void;
  onOpenCandidate: (c: CandidateData) => void;
}

type CandSortField =
  | 'tercih'
  | 'toplam'
  | 'ballotRank'
  | 'prefRank'
  | 'rankDelta'
  | 'tercihRate'
  | 'outsideShare';

const DISTRICTS = ['Tümü', 'Lefkoşa', 'Gazimağusa', 'Girne', 'İskele', 'Güzelyurt', 'Lefke'];

export const CandidatesView: React.FC<CandidatesViewProps> = ({
  selectedYear,
  hasKarma,
  candidates,
  parties,
  partiesMap,
  partyFilter,
  onPartyFilterChange,
  onOpenCandidate,
}) => {
  const [districtFilter, setDistrictFilter] = useState<string>('Tümü');
  const [electedFilter, setElectedFilter] = useState<'all' | 'elected' | 'unelected'>('all');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<CandSortField>('tercih');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const isDarBolge2013 = selectedYear === 2009 || selectedYear === 2013;

  // Dynamic editorial highlights
  const highlights = useMemo(() => {
    const byTercih = [...candidates].sort((a, b) => b.tercih - a.tercih);
    const byJump = [...candidates]
      .filter((c) => c.party !== 'BAGIMSIZ')
      .sort((a, b) => b.rankDelta - a.rankDelta || b.tercih - a.tercih);
    const byOutside = [...candidates]
      .filter((c) => c.party !== 'BAGIMSIZ' && c.tercih >= 2000)
      .sort((a, b) => a.homeDistrictShare - b.homeDistrictShare);
    const byRate = [...candidates]
      .filter((c) => c.party !== 'BAGIMSIZ' && c.tercih >= 500)
      .sort((a, b) => b.tercihRate - a.tercihRate);
    return {
      topTercih: byTercih[0],
      topJump: byJump[0],
      topOutside: byOutside[0],
      topRate: byRate[0],
    };
  }, [candidates]);

  const q = normalizeTr(search);

  const filtered = useMemo(() => {
    const list = candidates.filter((c) => {
      if (partyFilter !== 'Tümü' && c.party !== partyFilter) return false;
      if (districtFilter !== 'Tümü' && c.district !== districtFilter) return false;
      if (electedFilter === 'elected' && !c.elected) return false;
      if (electedFilter === 'unelected' && c.elected) return false;
      if (q && !normalizeTr(`${c.name} ${c.party} ${c.district}`).includes(q)) return false;
      return true;
    });

    return list.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortField) {
        case 'tercih':
          return mul * (a.tercih - b.tercih);
        case 'toplam':
          return mul * (a.toplam - b.toplam);
        case 'ballotRank':
          return mul * (a.ballotRank - b.ballotRank);
        case 'prefRank':
          return mul * (a.prefRank - b.prefRank);
        case 'rankDelta':
          return mul * (a.rankDelta - b.rankDelta);
        case 'tercihRate':
          return mul * (a.tercihRate - b.tercihRate);
        case 'outsideShare':
          return mul * ((1 - a.homeDistrictShare) - (1 - b.homeDistrictShare));
      }
    });
  }, [candidates, partyFilter, districtFilter, electedFilter, q, sortField, sortDir]);

  const toggleSort = (f: CandSortField) => {
    if (sortField === f) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(f);
      setSortDir(f === 'ballotRank' || f === 'prefRank' ? 'asc' : 'desc');
    }
  };

  const handleExport = () => {
    downloadCsv(
      `kktc_${selectedYear}_adaylar.csv`,
      ['Parti', 'İlçe', 'Aday Adı', 'Seçildi', 'Pusula Sırası', 'Tercih Sırası', 'Sıra Farkı', 'Mühür', 'Karma', 'Tercih', 'Toplam', 'Tercih/Mühür %', 'Kendi İlçesi %'],
      filtered.map((c) => [
        c.rawParty,
        c.district,
        c.name,
        c.elected ? 'Evet' : 'Hayır',
        c.ballotRank,
        c.prefRank,
        c.rankDelta,
        c.muhur,
        c.karma ?? 0,
        c.tercih,
        c.toplam,
        (c.tercihRate * 100).toFixed(2),
        (c.homeDistrictShare * 100).toFixed(2),
      ])
    );
  };

  const SortTh = ({ field, label }: { field: CandSortField; label: string }) => (
    <th className="num">
      <button type="button" className="sort-btn" onClick={() => toggleSort(field)}>
        <span>{label}</span>
        <ArrowDownUp size={12} opacity={sortField === field ? 1 : 0.4} />
      </button>
    </th>
  );

  return (
    <div>
      {/* 3 Factual Highlights */}
      <div className="insight-strip">
        {highlights.topTercih && (
          <div className="insight-item">
            <h4>En Yüksek Tercih Oyu</h4>
            <p>
              <strong>{highlights.topTercih.name}</strong> ({highlights.topTercih.party},{' '}
              {highlights.topTercih.district}) {fmtInt(highlights.topTercih.tercih)} tercih oyu ile
              ülke genelinde 1. sırada yer aldı (toplam {fmtInt(highlights.topTercih.toplam)} oy).
            </p>
          </div>
        )}
        {highlights.topJump && (
          <div className="insight-item">
            <h4>En Büyük Liste Sırası Sıçraması</h4>
            <p>
              <strong>{highlights.topJump.name}</strong> ({highlights.topJump.party},{' '}
              {highlights.topJump.district}) pusulada #{highlights.topJump.ballotRank}. sıradan{' '}
              #{highlights.topJump.prefRank}. sıraya ({fmtSignedInt(highlights.topJump.rankDelta)}{' '}
              sıra) yükseldi.
            </p>
          </div>
        )}
        {isDarBolge2013
          ? highlights.topRate && (
              <div className="insight-item">
                <h4>En Yüksek Tercih / Oy Oranı (Dar Bölge)</h4>
                <p>
                  <strong>{highlights.topRate.name}</strong> ({highlights.topRate.party},{' '}
                  {highlights.topRate.district}){' '}
                  <strong>{fmtPct(highlights.topRate.tercihRate, 1)}</strong> tercih/oy oranına
                  ulaştı ({selectedYear} dar bölge sisteminde seçmen yalnızca kendi ilçesine oy verdi).
                </p>
              </div>
            )
          : highlights.topOutside && (
              <div className="insight-item">
                <h4>En Geniş İlçe Dışı Tercih Çapı</h4>
                <p>
                  <strong>{highlights.topOutside.name}</strong> ({highlights.topOutside.party},{' '}
                  {highlights.topOutside.district}) tercih oylarının{' '}
                  <strong>{fmtPct(1 - highlights.topOutside.homeDistrictShare, 1)}</strong> oranını
                  kendi aday ilçesi dışından topladı.
                </p>
              </div>
            )}
      </div>

      {/* Party Filter Chips with Official Logos */}
      <div className="filter-bar">
        <span className="control-label">Parti:</span>
        <div className="chip-row">
          <button
            type="button"
            className="chip-btn"
            aria-pressed={partyFilter === 'Tümü'}
            onClick={() => onPartyFilterChange('Tümü')}
          >
            Tümü ({candidates.length})
          </button>
          {parties.map((p) => (
            <button
              key={p.code}
              type="button"
              className="chip-btn"
              aria-pressed={partyFilter === p.code}
              onClick={() => onPartyFilterChange(partyFilter === p.code ? 'Tümü' : p.code)}
            >
              <PartyBadge partyCode={p.code} partiesMap={partiesMap} size="xs" />
            </button>
          ))}
        </div>
      </div>

      {/* Secondary Filters */}
      <div className="filter-bar">
        <div className="control-group">
          <label className="control-label" htmlFor="cand-dist-sel">Aday İlçesi:</label>
          <select
            id="cand-dist-sel"
            className="select-input"
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
          >
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div className="segmented" role="group" aria-label="Meclis durumu">
          <button
            type="button"
            aria-pressed={electedFilter === 'all'}
            onClick={() => setElectedFilter('all')}
          >
            Tümü
          </button>
          <button
            type="button"
            aria-pressed={electedFilter === 'elected'}
            onClick={() => setElectedFilter('elected')}
          >
            Seçilen 50 MV
          </button>
          <button
            type="button"
            aria-pressed={electedFilter === 'unelected'}
            onClick={() => setElectedFilter('unelected')}
          >
            Seçilemeyenler
          </button>
        </div>

        <input
          type="search"
          className="text-input"
          placeholder="Aday adı veya ilçe ara..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <button type="button" className="btn-secondary" onClick={handleExport} style={{ marginLeft: 'auto' }}>
          <Download size={15} />
          CSV İndir ({filtered.length})
        </button>
      </div>

      {/* Candidates Table */}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Parti</th>
              <th>Aday Adı</th>
              <th>İlçe</th>
              <SortTh field="ballotRank" label="Pusula #" />
              <SortTh field="prefRank" label="Tercih #" />
              <SortTh field="rankDelta" label="Sıra Farkı" />
              <SortTh field="tercih" label="Tercih" />
              {hasKarma && <th className="num">Karma</th>}
              <SortTh field="toplam" label="Toplam Oy" />
              <SortTh
                field="tercihRate"
                label={isDarBolge2013 ? 'Tercih / Oy' : 'Tercih / Mühür'}
              />
              {!isDarBolge2013 && <SortTh field="outsideShare" label="İlçe Dışı %" />}
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => {
              const deltaClass =
                c.rankDelta > 0 ? 'up' : c.rankDelta < 0 ? 'down' : 'flat';
              const isBag = c.party === 'BAGIMSIZ';
              return (
                <tr
                  key={c.id}
                  className={`clickable ${c.elected ? 'elected-row' : ''}`}
                  onClick={() => onOpenCandidate(c)}
                >
                  <td>
                    <PartyBadge partyCode={c.party} partiesMap={partiesMap} size="xs" />
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong>{c.name}</strong>
                      {c.elected && (
                        <span className="elected-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Award size={11} /> MV
                        </span>
                      )}
                    </div>
                  </td>
                  <td>{c.district}</td>
                  <td className="num">#{c.ballotRank}</td>
                  <td className="num">
                    {isBag ? '—' : `#${c.prefRank}`}
                  </td>
                  <td className="num">
                    {isBag ? (
                      '—'
                    ) : (
                      <span className={`rank-pill ${deltaClass}`}>
                        {fmtSignedInt(c.rankDelta)}
                      </span>
                    )}
                  </td>
                  <td className="num">
                    {isBag && c.tercih === 0 ? '—' : <strong>{fmtInt(c.tercih)}</strong>}
                  </td>
                  {hasKarma && <td className="num">{fmtInt(c.karma ?? 0)}</td>}
                  <td className="num">{fmtInt(c.toplam)}</td>
                  <td className="num">{isBag ? '—' : fmtPct(c.tercihRate, 1)}</td>
                  {!isDarBolge2013 && (
                    <td className="num">
                      {c.toplam === 0 ? '—' : fmtPct(1 - c.homeDistrictShare, 1)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
