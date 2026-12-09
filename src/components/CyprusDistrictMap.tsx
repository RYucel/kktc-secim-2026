import React from 'react';
import { fmtPct } from '../lib/format';
import type { DistrictData, DistrictName, PartyMeta } from '../types/election';

export type DistrictMapMetric =
  | 'winner'
  | 'turnout'
  | 'invalidRate'
  | 'ctpShare'
  | 'ubpShare'
  | 'margin';

interface CyprusDistrictMapProps {
  districts: DistrictData[];
  partiesMap: Record<string, PartyMeta>;
  selectedDistrict: DistrictName;
  metric: DistrictMapMetric;
  onSelectDistrict: (d: DistrictName) => void;
}

// Geographically recognizable stylized polygons of the 6 TRNC districts (North-up)
const DISTRICT_SHAPES: Record<
  DistrictName,
  { path: string; lx: number; ly: number; anchor?: 'start' | 'middle' | 'end' }
> = {
  Lefke: {
    path: 'M 42 152 L 78 134 L 116 140 L 122 184 L 78 198 L 48 182 Z',
    lx: 82,
    ly: 168,
  },
  Güzelyurt: {
    path: 'M 116 140 L 146 112 L 180 124 L 178 178 L 122 184 Z',
    lx: 150,
    ly: 151,
  },
  Girne: {
    path: 'M 146 112 L 185 88 L 265 86 L 348 84 L 368 96 L 350 116 L 245 118 L 180 124 Z',
    lx: 255,
    ly: 103,
  },
  Lefkoşa: {
    path: 'M 180 124 L 245 118 L 350 116 L 342 156 L 288 182 L 222 184 L 178 178 Z',
    lx: 262,
    ly: 152,
  },
  Gazimağusa: {
    path: 'M 350 116 L 405 114 L 444 134 L 446 198 L 390 198 L 342 156 Z',
    lx: 400,
    ly: 158,
  },
  İskele: {
    path: 'M 368 96 L 430 88 L 512 58 L 584 26 L 598 34 L 548 72 L 488 106 L 444 134 L 405 114 L 350 116 Z',
    lx: 472,
    ly: 96,
  },
};

function interpolateHeat(t: number, lowHex: string, highHex: string): string {
  const clamp = Math.max(0, Math.min(1, t));
  const parse = (h: string) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = parse(lowHex);
  const [r2, g2, b2] = parse(highHex);
  const r = Math.round(r1 + (r2 - r1) * clamp);
  const g = Math.round(g1 + (g2 - g1) * clamp);
  const b = Math.round(b1 + (b2 - b1) * clamp);
  return `rgb(${r}, ${g}, ${b})`;
}

export const CyprusDistrictMap: React.FC<CyprusDistrictMapProps> = ({
  districts,
  partiesMap,
  selectedDistrict,
  metric,
  onSelectDistrict,
}) => {
  const getColorAndValue = (d: DistrictData): { fill: string; valueText: string; darkText: boolean } => {
    if (metric === 'winner') {
      const c = partiesMap[d.winner2026]?.color ?? '#2e8b57';
      return {
        fill: c,
        valueText: `${d.winner2026} ${fmtPct(d.parties2026[d.winner2026]?.share, 1)}`,
        darkText: false,
      };
    }
    if (metric === 'turnout') {
      const t = (d.turnout - 0.65) / 0.15;
      return {
        fill: interpolateHeat(t, '#d9ecee', '#1e4e55'),
        valueText: fmtPct(d.turnout, 1),
        darkText: t < 0.52,
      };
    }
    if (metric === 'invalidRate') {
      const t = (d.invalidRate - 0.035) / 0.045;
      return {
        fill: interpolateHeat(t, '#fef3c7', '#b45309'),
        valueText: fmtPct(d.invalidRate, 2),
        darkText: t < 0.55,
      };
    }
    if (metric === 'ctpShare') {
      const s = d.parties2026['CTP']?.share ?? 0;
      const t = (s - 0.34) / 0.1;
      return {
        fill: interpolateHeat(t, '#d8f0e2', '#1c6b3f'),
        valueText: fmtPct(s, 1),
        darkText: t < 0.5,
      };
    }
    if (metric === 'ubpShare') {
      const s = d.parties2026['UBP']?.share ?? 0;
      const t = (s - 0.26) / 0.12;
      return {
        fill: interpolateHeat(t, '#fde8d0', '#c25e07'),
        valueText: fmtPct(s, 1),
        darkText: t < 0.5,
      };
    }
    // margin
    const t = d.marginPts2026 / 16;
    return {
      fill: interpolateHeat(t, '#e2e8f0', '#0f766e'),
      valueText: `+${d.marginPts2026.toFixed(1).replace('.', ',')} p`,
      darkText: t < 0.5,
    };
  };

  return (
    <div>
      <svg
        viewBox="20 12 600 202"
        style={{
          width: '100%',
          height: 'auto',
          display: 'block',
          background: '#eff3f4',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border-hairline)',
        }}
        role="img"
        aria-label="KKTC 6 ilçe interaktif seçim haritası"
      >
        {/* Subtle sea coordinate grid */}
        <line x1="20" y1="60" x2="620" y2="60" stroke="#dfe7e9" strokeWidth="1" />
        <line x1="20" y1="120" x2="620" y2="120" stroke="#dfe7e9" strokeWidth="1" />
        <line x1="20" y1="180" x2="620" y2="180" stroke="#dfe7e9" strokeWidth="1" />
        <text x="34" y="34" fontSize="10" fontWeight="700" fill="#64748b">
          Akdeniz · Kuzey Kıbrıs 6 Seçim İlçesi
        </text>

        {districts.map((d) => {
          const shape = DISTRICT_SHAPES[d.name];
          const isSelected = selectedDistrict === d.name;
          const { fill, valueText, darkText } = getColorAndValue(d);
          const textColor = darkText ? '#1a1a18' : '#ffffff';

          return (
            <g
              key={d.name}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectDistrict(d.name)}
              role="button"
              tabIndex={0}
              aria-label={`${d.name} ilçesini seç`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDistrict(d.name);
                }
              }}
            >
              <path
                d={shape.path}
                fill={fill}
                stroke={isSelected ? '#fff200' : '#ffffff'}
                strokeWidth={isSelected ? 3.5 : 1.75}
                strokeLinejoin="round"
                opacity={isSelected ? 1 : 0.9}
              />
              {isSelected && (
                <path
                  d={shape.path}
                  fill="none"
                  stroke="#1a1a18"
                  strokeWidth={1.3}
                  strokeLinejoin="round"
                />
              )}
              <text
                x={shape.lx}
                y={shape.ly - 4}
                textAnchor={shape.anchor ?? 'middle'}
                fontSize="11.5"
                fontWeight="800"
                fill={textColor}
                style={{ pointerEvents: 'none' }}
              >
                {d.name}
              </text>
              <text
                x={shape.lx}
                y={shape.ly + 11}
                textAnchor={shape.anchor ?? 'middle'}
                fontSize="10.2"
                fontWeight="700"
                fill={textColor}
                opacity={0.95}
                style={{ pointerEvents: 'none' }}
              >
                {valueText}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
