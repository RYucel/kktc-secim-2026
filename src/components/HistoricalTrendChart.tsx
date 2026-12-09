import React, { useMemo, useState } from 'react';
import { PartyBadge } from './PartyBadge';
import type { PartyMeta } from '../types/election';

export interface TrendSeriesItem {
  code: string;
  color: string;
  values: Record<'2013' | '2018' | '2022' | '2026', number | null>;
}

interface HistoricalTrendChartProps {
  series: TrendSeriesItem[];
  partiesMap: Record<string, PartyMeta>;
  defaultVisible?: string[];
  height?: number;
  title?: string;
}

const YEARS: ('2013' | '2018' | '2022' | '2026')[] = ['2013', '2018', '2022', '2026'];

export const HistoricalTrendChart: React.FC<HistoricalTrendChartProps> = ({
  series,
  partiesMap,
  defaultVisible = ['CTP', 'UBP', 'DP', 'TDP', 'HP', 'YDP'],
  height = 310,
}) => {
  const [visible, setVisible] = useState<Set<string>>(() => new Set(defaultVisible));
  const [hoverYear, setHoverYear] = useState<'2013' | '2018' | '2022' | '2026' | null>(null);

  const toggleParty = (code: string) => {
    setVisible((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        if (next.size > 1) next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const activeSeries = useMemo(
    () => series.filter((s) => visible.has(s.code)),
    [series, visible]
  );

  const maxY = useMemo(() => {
    let m = 0.45;
    for (const s of activeSeries) {
      for (const y of YEARS) {
        const v = s.values[y];
        if (v !== null && v !== undefined && v > m) m = v;
      }
    }
    return Math.ceil((m + 0.04) * 10) / 10; // e.g. 0.50
  }, [activeSeries]);

  const W = 720;
  const H = height;
  const padL = 44;
  const padR = 112;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xForIdx = (i: number) => padL + (i / (YEARS.length - 1)) * plotW;
  const yForVal = (v: number) => padT + plotH - (v / maxY) * plotH;

  // Compute non-overlapping end labels at 2026
  const endLabels = useMemo(() => {
    const items = activeSeries
      .map((s) => {
        const val = s.values['2026'];
        if (val === null || val === undefined) return null;
        return {
          code: s.code,
          color: s.color,
          val,
          y: yForVal(val),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.y - b.y);

    // Push overlapping labels apart vertically
    const minGap = 15;
    for (let i = 1; i < items.length; i++) {
      if (items[i].y - items[i - 1].y < minGap) {
        items[i].y = items[i - 1].y + minGap;
      }
    }
    return items;
  }, [activeSeries, maxY, plotH]);

  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let v = 0; v <= maxY + 0.001; v += 0.1) {
      ticks.push(Math.round(v * 100) / 100);
    }
    return ticks;
  }, [maxY]);

  return (
    <div>
      {/* Party Toggle Pills */}
      <div className="chip-row" style={{ marginBottom: '12px' }}>
        {series.map((s) => {
          const on = visible.has(s.code);
          return (
            <button
              key={s.code}
              type="button"
              className="chip-btn"
              aria-pressed={on}
              onClick={() => toggleParty(s.code)}
            >
              <PartyBadge partyCode={s.code} partiesMap={partiesMap} size="xs" />
            </button>
          );
        })}
      </div>

      <div style={{ position: 'relative' }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
          role="img"
          aria-label="2013-2026 dört seçim oy oranı trend grafiği"
          onMouseLeave={() => setHoverYear(null)}
        >
          {/* Horizontal gridlines */}
          {yTicks.map((t) => {
            const y = yForVal(t);
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke={t === 0 ? '#1a1a18' : '#e2e0d6'}
                  strokeWidth={t === 0 ? 1.4 : 1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#6f6e67"
                  className="tabular"
                >
                  %{Math.round(t * 100)}
                </text>
              </g>
            );
          })}

          {/* 5% Electoral Threshold line */}
          <line
            x1={padL}
            y1={yForVal(0.05)}
            x2={W - padR}
            y2={yForVal(0.05)}
            stroke="#1a1a18"
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.5}
          />
          <text
            x={padL + 4}
            y={yForVal(0.05) - 4}
            fontSize="10"
            fontWeight="700"
            fill="#4a4a44"
          >
            %5 Baraj
          </text>

          {/* Year X-Axis Labels & Hover Columns */}
          {YEARS.map((yr, idx) => {
            const x = xForIdx(idx);
            const active = hoverYear === yr;
            return (
              <g key={yr}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke={active ? '#1a1a18' : '#efede3'}
                  strokeWidth={active ? 1.5 : 1}
                  strokeDasharray={active ? undefined : '2 3'}
                />
                <text
                  x={x}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight={yr === '2026' || active ? '800' : '600'}
                  fill={active ? '#1a1a18' : '#4a4a44'}
                >
                  {yr}
                </text>
              </g>
            );
          })}

          {/* Series Lines & Dots */}
          {activeSeries.map((s) => {
            const pts: { year: (typeof YEARS)[number]; x: number; y: number; val: number }[] = [];
            YEARS.forEach((yr, idx) => {
              const v = s.values[yr];
              if (v !== null && v !== undefined) {
                pts.push({ year: yr, x: xForIdx(idx), y: yForVal(v), val: v });
              }
            });
            if (pts.length === 0) return null;
            const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
            return (
              <g key={s.code}>
                <path
                  d={d}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map((p) => (
                  <circle
                    key={p.year}
                    cx={p.x}
                    cy={p.y}
                    r={hoverYear === p.year ? 5.5 : 4}
                    fill={s.color}
                    stroke="#ffffff"
                    strokeWidth={1.6}
                  />
                ))}
              </g>
            );
          })}

          {/* End-of-line direct labels */}
          {endLabels.map((lbl) => (
            <text
              key={lbl.code}
              x={W - padR + 8}
              y={lbl.y + 4}
              fontSize="11.5"
              fontWeight="800"
              fill={lbl.color}
              className="tabular"
            >
              {lbl.code} %{(lbl.val * 100).toFixed(1).replace('.', ',')}
            </text>
          ))}

          {/* Invisible hover bands for each year */}
          {YEARS.map((yr, idx) => {
            const x = xForIdx(idx);
            const bandW = plotW / 3;
            return (
              <rect
                key={`hit-${yr}`}
                x={x - bandW / 2}
                y={padT}
                width={bandW}
                height={plotH + 22}
                fill="transparent"
                onMouseEnter={() => setHoverYear(yr)}
              />
            );
          })}
        </svg>

        {/* Crosshair Summary Bar under chart */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '12px',
            marginTop: '6px',
            padding: '8px 12px',
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.84rem',
            minHeight: '38px',
          }}
        >
          <strong style={{ color: 'var(--ink-primary)' }}>
            {hoverYear ? `${hoverYear} Seçimi:` : '2026 Özeti (yıllara göre incelemek için grafik üzerine gelin):'}
          </strong>
          {activeSeries
            .map((s) => ({
              code: s.code,
              color: s.color,
              val: s.values[hoverYear ?? '2026'],
            }))
            .filter((x) => x.val !== null && x.val !== undefined)
            .sort((a, b) => (b.val ?? 0) - (a.val ?? 0))
            .map((x) => (
              <span key={x.code} className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}>
                <span className="party-swatch" style={{ backgroundColor: x.color }} />
                {x.code}: %{(x.val! * 100).toFixed(2).replace('.', ',')}
              </span>
            ))}
        </div>
      </div>
    </div>
  );
};
