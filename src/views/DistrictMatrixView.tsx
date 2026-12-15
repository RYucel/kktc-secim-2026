import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, Award, Download } from 'lucide-react';
import { PartyBadge } from '../components/PartyBadge';
import { downloadCsv, fmtInt, fmtPct, fmtSignedInt, normalizeTr } from '../lib/format';
import type {
  CandidateData,
  DistrictData,
  DistrictName,
  ElectionMeta,
  ElectionYear,
  PartyMeta,
} from '../types/election';

interface DistrictMatrixViewProps {
  selectedYear: ElectionYear;
  meta: ElectionMeta;
  candidates: CandidateData[];
  partiesMap: Record<string, PartyMeta>;
  onOpenCandidate: (cand: CandidateData) => void;
}

type MatrixScope = 'elected' | 'all' | 'unelected';
type MatrixMetric = 'cast' | 'valid' | 'partyMuhur' | 'raw';
type MatrixSortField = 'overall' | DistrictName;

const DISTRICT_ORDER: DistrictName[] = [
  'Lefkoşa',
  'Gazimağusa',
  'Girne',
  'İskele',
  'Güzelyurt',
  'Lefke',
];

const DISTRICT_SHORT: Record<DistrictName, string> = {
  Lefkoşa: 'Lefkoşa',
  Gazimağusa: 'Mağusa',
  Girne: 'Girne',
  İskele: 'İskele',
  Güzelyurt: 'Güzelyurt',
  Lefke: 'Lefke',
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(46, 139, 87, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const DistrictMatrixView: React.FC<DistrictMatrixViewProps> = ({
  selectedYear,
  meta,
  candidates,
  partiesMap,
  onOpenCandidate,
}) => {
  const [scope, setScope] = useState<MatrixScope>('elected');
  const [metric, setMetric] = useState<MatrixMetric>('cast');
  const [partyFilter, setPartyFilter] = useState<string>('Tümü');
  const [homeDistrictFilter, setHomeDistrictFilter] = useState<string>('Tümü');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<MatrixSortField>('overall');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    setPartyFilter('Tümü');
  }, [selectedYear]);

  const dMap = useMemo(() => {
    const out: Partial<Record<DistrictName, DistrictData>> = {};
    for (const d of meta.districts) {
      out[d.name] = d;
    }
    return out;
  }, [meta.districts]);

  const isDarBolge2013 = selectedYear === 2009 || selectedYear === 2013;

  const getPersonalTotal = (c: CandidateData): number =>
    c.party === 'BAGIMSIZ' ? c.toplam : c.tercih;

  const getDistrictMetric = (
    c: CandidateData,
    d: DistrictName,
    m: MatrixMetric
  ): number | null => {
    const raw = c.byDistrict[d] ?? 0;
    const dObj = dMap[d];
    if (m === 'raw') return raw;
    if (!dObj) return null;
    if (m === 'cast') {
      return dObj.cast > 0 ? raw / dObj.cast : null;
    }
    if (m === 'valid') {
      return dObj.validBallots > 0 ? raw / dObj.validBallots : null;
    }
    if (c.party === 'BAGIMSIZ') return null;
    const pm = dObj.parties2026[c.party]?.muhur ?? 0;
    return pm > 0 ? raw / pm : null;
  };

  const getOverallMetric = (c: CandidateData, m: MatrixMetric): number | null => {
    const total = getPersonalTotal(c);
    if (m === 'raw') return total;
    if (m === 'cast') {
      return meta.election.votersCast > 0 ? total / meta.election.votersCast : null;
    }
    if (m === 'valid') {
      return meta.election.validBallots > 0 ? total / meta.election.validBallots : null;
    }
    if (c.party === 'BAGIMSIZ') return null;
    if (isDarBolge2013) {
      const pm =
        c.district === 'Güzelyurt'
          ? (dMap['Güzelyurt']?.parties2026[c.party]?.muhur ?? 0) +
            (dMap['Lefke']?.parties2026[c.party]?.muhur ?? 0)
          : (dMap[c.district]?.parties2026[c.party]?.muhur ?? 0);
      return pm > 0 ? total / pm : null;
    }
    const natPm = partiesMap[c.party]?.muhur2026 ?? 0;
    return natPm > 0 ? total / natPm : null;
  };

  const scopeFiltered = useMemo(() => {
    return candidates.filter((c) => {
      if (scope === 'elected' && !c.elected) return false;
      if (scope === 'unelected' && c.elected) return false;
      return true;
    });
  }, [candidates, scope]);

  const availableParties = useMemo(() => {
    const present = new Set(scopeFiltered.map((c) => c.party));
    return meta.parties.filter((p) => present.has(p.code));
  }, [meta.parties, scopeFiltered]);

  const q = normalizeTr(search);

  const rows = useMemo(() => {
    const filtered = scopeFiltered.filter((c) => {
      if (partyFilter !== 'Tümü' && c.party !== partyFilter) return false;
      if (homeDistrictFilter !== 'Tümü' && c.district !== homeDistrictFilter) return false;
      if (q && !normalizeTr(`${c.name} ${c.party} ${c.district}`).includes(q)) return false;
      return true;
    });

    const getSortVal = (c: CandidateData): number => {
      const v =
        sortField === 'overall'
          ? getOverallMetric(c, metric)
          : getDistrictMetric(c, sortField, metric);
      return v ?? -1;
    };

    return filtered.sort((a, b) => {
      const va = getSortVal(a);
      const vb = getSortVal(b);
      if (va !== vb) {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      return b.tercih - a.tercih;
    });
  }, [
    scopeFiltered,
    partyFilter,
    homeDistrictFilter,
    q,
    sortField,
    sortDir,
    metric,
    dMap,
    partiesMap,
    selectedYear,
    meta.election.votersCast,
    meta.election.validBallots,
  ]);

  const maxDistrictHeat = useMemo(() => {
    let m = 0;
    for (const c of rows) {
      for (const dn of DISTRICT_ORDER) {
        const val = getDistrictMetric(c, dn, metric);
        if (val !== null && val > m) m = val;
      }
    }
    return m > 0 ? m : 1;
  }, [rows, metric, dMap]);

  const toggleSort = (f: MatrixSortField) => {
    if (sortField === f) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(f);
      setSortDir('desc');
    }
  };

  const getBestDistrict = (
    c: CandidateData,
    m: MatrixMetric
  ): { district: DistrictName; val: number } | null => {
    let best: { district: DistrictName; val: number } | null = null;
    for (const dn of DISTRICT_ORDER) {
      const val = getDistrictMetric(c, dn, m);
      if (val !== null && val > 0 && (!best || val > best.val)) {
        best = { district: dn, val };
      }
    }
    return best;
  };

  const handleExport = () => {
    const headers = [
      'Parti',
      'Aday Adı',
      'Aday İlçesi',
      'Seçildi',
      'Pusula Sırası',
      'Tercih Sırası',
      'Toplam Tercih/Oy',
      'Ülke Oy Kullanan %',
      'Ülke Geçerli Pusula %',
      isDarBolge2013 ? 'Seçim Çevresi Parti Seçmen Eşd. %' : 'Ülke Parti Mühür %',
      ...DISTRICT_ORDER.flatMap((dn) => [
        `${dn} Tercih`,
        `${dn} Kullanılan Oy %`,
        `${dn} Geçerli Pusula %`,
        isDarBolge2013 ? `${dn} Parti Seçmen Eşd. %` : `${dn} Parti Mühür %`,
      ]),
      'En Güçlü İlçe (Kullanılan Oy %)',
    ];

    const dataRows = rows.map((c) => {
      const total = getPersonalTotal(c);
      const ovCast = getOverallMetric(c, 'cast');
      const ovValid = getOverallMetric(c, 'valid');
      const ovPm = getOverallMetric(c, 'partyMuhur');
      const bestCast = getBestDistrict(c, 'cast');

      return [
        c.rawParty,
        c.name,
        c.district,
        c.elected ? 'Evet' : 'Hayır',
        c.ballotRank,
        c.party === 'BAGIMSIZ' ? '' : c.prefRank,
        total,
        ovCast !== null ? (ovCast * 100).toFixed(2) : '',
        ovValid !== null ? (ovValid * 100).toFixed(2) : '',
        ovPm !== null ? (ovPm * 100).toFixed(2) : '',
        ...DISTRICT_ORDER.flatMap((dn) => {
          const raw = c.byDistrict[dn] ?? 0;
          const rCast = getDistrictMetric(c, dn, 'cast');
          const rValid = getDistrictMetric(c, dn, 'valid');
          const rPm = getDistrictMetric(c, dn, 'partyMuhur');
          return [
            raw,
            rCast !== null ? (rCast * 100).toFixed(2) : '',
            rValid !== null ? (rValid * 100).toFixed(2) : '',
            rPm !== null ? (rPm * 100).toFixed(2) : '',
          ];
        }),
        bestCast ? `${bestCast.district} (%${(bestCast.val * 100).toFixed(2)})` : '',
      ];
    });

    downloadCsv(`kktc_${selectedYear}_vekil_ilce_matrisi.csv`, headers, dataRows);
  };

  const SortTh = ({
    field,
    label,
    sublabel,
  }: {
    field: MatrixSortField;
    label: string;
    sublabel?: string;
  }) => (
    <th className="num">
      <button
        type="button"
        className="sort-btn"
        onClick={() => toggleSort(field)}
        style={{ marginLeft: 'auto' }}
      >
        <span>{label}</span>
        <ArrowDownUp size={12} opacity={sortField === field ? 1 : 0.4} />
      </button>
      {sublabel && (
        <div style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--ink-muted)' }}>
          {sublabel}
        </div>
      )}
    </th>
  );

  const isHomeCell = (c: CandidateData, dn: DistrictName) =>
    dn === c.district || (isDarBolge2013 && c.district === 'Güzelyurt' && dn === 'Lefke');

  return (
    <div>
      {/* Top Controls: Scope + Denominator */}
      <div className="filter-bar">
        <div className="segmented" role="group" aria-label="Aday kapsamı">
          <button
            type="button"
            aria-pressed={scope === 'elected'}
            onClick={() => setScope('elected')}
          >
            Seçilen 50 MV
          </button>
          <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
            Tüm Adaylar ({candidates.length})
          </button>
          <button
            type="button"
            aria-pressed={scope === 'unelected'}
            onClick={() => setScope('unelected')}
          >
            Seçilemeyenler
          </button>
        </div>

        <div className="segmented" role="group" aria-label="Oran paydası">
          <button
            type="button"
            aria-pressed={metric === 'cast'}
            onClick={() => setMetric('cast')}
          >
            İlçede Kullanılan Oy (%)
          </button>
          <button
            type="button"
            aria-pressed={metric === 'valid'}
            onClick={() => setMetric('valid')}
          >
            İlçe Geçerli Pusula (%)
          </button>
          <button
            type="button"
            aria-pressed={metric === 'partyMuhur'}
            onClick={() => setMetric('partyMuhur')}
          >
            {isDarBolge2013 ? 'İlçe Parti Seçmen Eşd. (%)' : 'İlçe Parti Mühürü (%)'}
          </button>
          <button
            type="button"
            aria-pressed={metric === 'raw'}
            onClick={() => setMetric('raw')}
          >
            Ham Tercih Sayısı
          </button>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={handleExport}
          style={{ marginLeft: 'auto' }}
        >
          <Download size={15} />
          CSV İndir ({rows.length})
        </button>
      </div>

      {/* Transparent Formula & Denominator Strip */}
      <div className="matrix-denom-bar">
        <div>
          <strong>
            {metric === 'cast'
              ? 'Formül: Adayın o ilçede aldığı tercih oyu ÷ O ilçede oy kullanan toplam seçmen'
              : metric === 'valid'
                ? 'Formül: Adayın o ilçede aldığı tercih oyu ÷ O ilçedeki geçerli oy pusulası sayısı'
                : metric === 'partyMuhur'
                  ? isDarBolge2013
                    ? 'Formül: Adayın o ilçede aldığı tercih oyu ÷ Adayın partisinin o ilçedeki seçmen eşdeğeri'
                    : 'Formül: Adayın o ilçede aldığı tercih oyu ÷ Adayın partisinin o ilçede aldığı mühür sayısı'
                  : 'Gösterim: Adayın ilçelerdeki ham tercih oyu sayısı (alt satırda ilçedeki oy kullanan seçmen %)'}
          </strong>
          {isDarBolge2013 && (
            <span style={{ marginLeft: '8px', color: 'var(--ink-secondary)' }}>
              (Not: {selectedYear} dar bölge sisteminde seçmenler yalnızca kendi seçim çevresinde oy kullandı;
              Güzelyurt ve Lefke ortak 6 MV çevresiydi.)
            </span>
          )}
        </div>
        {metric !== 'partyMuhur' ? (
          <div className="matrix-denom-nums tabular">
            <span>
              <strong>Ülke:</strong>{' '}
              {fmtInt(
                metric === 'valid' ? meta.election.validBallots : meta.election.votersCast
              )}
            </span>
            {DISTRICT_ORDER.map((dn) => {
              const dObj = dMap[dn];
              const denomVal = metric === 'valid' ? dObj?.validBallots : dObj?.cast;
              return (
                <span key={dn}>
                  <strong>{DISTRICT_SHORT[dn]}:</strong> {fmtInt(denomVal)}
                </span>
              );
            })}
          </div>
        ) : (
          <div className="matrix-denom-nums">
            <span>
              Her aday satırı, ilgili ilçede kendi partisinin aldığı resmi mühür toplamına bölünür
              (bağımsız adaylarda parti mühürü olmadığı için — gösterilir).
            </span>
          </div>
        )}
      </div>

      {/* Party Chips + Home District + Search */}
      <div className="filter-bar">
        <div className="chip-row">
          <button
            type="button"
            className="chip-btn"
            aria-pressed={partyFilter === 'Tümü'}
            onClick={() => setPartyFilter('Tümü')}
          >
            Tümü ({scopeFiltered.length})
          </button>
          {availableParties.map((p) => (
            <button
              key={p.code}
              type="button"
              className="chip-btn"
              aria-pressed={partyFilter === p.code}
              onClick={() => setPartyFilter(partyFilter === p.code ? 'Tümü' : p.code)}
            >
              <PartyBadge partyCode={p.code} partiesMap={partiesMap} size="xs" />
            </button>
          ))}
        </div>

        <div className="control-group" style={{ marginLeft: 'auto' }}>
          <label className="control-label" htmlFor="mat-dist-sel">
            Aday İlçesi:
          </label>
          <select
            id="mat-dist-sel"
            className="select-input"
            value={homeDistrictFilter}
            onChange={(e) => setHomeDistrictFilter(e.target.value)}
          >
            <option value="Tümü">Tümü</option>
            {DISTRICT_ORDER.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <input
          type="search"
          className="text-input"
          placeholder="Vekil veya aday ara..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Matrix Table */}
      <div className="table-wrap">
        <table className="data-table matrix-table">
          <thead>
            <tr>
              <th>Parti</th>
              <th>Aday Adı</th>
              <th>Aday İlçesi</th>
              <SortTh
                field="overall"
                label="Ülke Geneli"
                sublabel={
                  metric === 'raw'
                    ? 'Toplam'
                    : metric === 'cast'
                      ? 'Oy Kullanan %'
                      : metric === 'valid'
                        ? 'Geçerli %'
                        : isDarBolge2013
                          ? 'Çevre Eşd. %'
                          : 'Parti Mühür %'
                }
              />
              {DISTRICT_ORDER.map((dn) => (
                <SortTh
                  key={dn}
                  field={dn}
                  label={DISTRICT_SHORT[dn]}
                  sublabel={
                    metric === 'partyMuhur'
                      ? undefined
                      : fmtInt(
                          metric === 'valid' ? dMap[dn]?.validBallots : dMap[dn]?.cast
                        )
                  }
                />
              ))}
              <th>En Güçlü İlçe</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const pMeta = partiesMap[c.party];
              const pColor = pMeta?.color ?? '#2e8b57';
              const overallVal = getOverallMetric(c, metric);
              const overallRaw = getPersonalTotal(c);
              const best = getBestDistrict(c, metric);

              return (
                <tr
                  key={c.id}
                  className={`clickable ${c.elected && scope === 'all' ? 'elected-row' : ''}`}
                  onClick={() => onOpenCandidate(c)}
                >
                  <td>
                    <PartyBadge partyCode={c.party} partiesMap={partiesMap} size="xs" />
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <strong>{c.name}</strong>
                      {c.elected && (
                        <span
                          className="elected-tag"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <Award size={11} /> MV
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }} className="tabular">
                      Pusula #{c.ballotRank}
                      {c.party !== 'BAGIMSIZ' && (
                        <>
                          {' '}
                          → Tercih #{c.prefRank} ({fmtSignedInt(c.rankDelta)})
                        </>
                      )}
                    </div>
                  </td>
                  <td>{c.district}</td>

                  {/* Country-wide column */}
                  <td className="num matrix-cell">
                    <div className="matrix-cell-main">
                      {metric === 'raw'
                        ? fmtInt(overallRaw)
                        : overallVal !== null
                          ? fmtPct(overallVal, 2)
                          : '—'}
                    </div>
                    <div className="matrix-cell-sub">
                      {metric === 'raw'
                        ? meta.election.votersCast > 0
                          ? fmtPct(overallRaw / meta.election.votersCast, 2)
                          : '—'
                        : fmtInt(overallRaw)}
                    </div>
                  </td>

                  {/* 6 District cells */}
                  {DISTRICT_ORDER.map((dn) => {
                    const val = getDistrictMetric(c, dn, metric);
                    const raw = c.byDistrict[dn] ?? 0;
                    const dCast = dMap[dn]?.cast ?? 0;
                    const home = isHomeCell(c, dn);
                    const heatRatio = val !== null && val > 0 ? Math.min(1, val / maxDistrictHeat) : 0;
                    const bgAlpha = heatRatio > 0 ? 0.03 + heatRatio * 0.19 : 0;

                    return (
                      <td
                        key={dn}
                        className="num matrix-cell"
                        style={{
                          backgroundColor: bgAlpha > 0 ? hexToRgba(pColor, bgAlpha) : undefined,
                          boxShadow: home ? `inset 3px 0 0 ${pColor}` : undefined,
                        }}
                        title={`${c.name} · ${dn}: ${fmtInt(raw)} oy`}
                      >
                        <div className="matrix-cell-main">
                          {metric === 'raw'
                            ? fmtInt(raw)
                            : val !== null
                              ? fmtPct(val, 2)
                              : '—'}
                          {home && (
                            <span style={{ color: pColor, marginLeft: '3px' }} title="Adayın kendi ilçesi">
                              •
                            </span>
                          )}
                        </div>
                        <div className="matrix-cell-sub">
                          {metric === 'raw'
                            ? dCast > 0
                              ? fmtPct(raw / dCast, 2)
                              : '—'
                            : fmtInt(raw)}
                        </div>
                      </td>
                    );
                  })}

                  <td>
                    {best ? (
                      <div className="tabular" style={{ lineHeight: 1.25 }}>
                        <strong style={{ fontSize: '0.84rem' }}>{best.district}</strong>
                        <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                          {metric === 'raw' ? fmtInt(best.val) : fmtPct(best.val, 2)}
                        </div>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
