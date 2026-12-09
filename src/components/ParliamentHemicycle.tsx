import React, { useMemo } from 'react';
import { PartyBadge } from './PartyBadge';
import type { PartyMeta } from '../types/election';

interface ParliamentHemicycleProps {
  parties: PartyMeta[];
  partiesMap: Record<string, PartyMeta>;
  highlightedParty: string | null;
  onHoverParty: (code: string | null) => void;
  onSelectParty: (code: string) => void;
}

interface SeatDot {
  x: number;
  y: number;
  angle: number;
  party: string;
  color: string;
}

const SPECTRUM_ORDER = ['CTP', 'TDP', 'BKP', 'TKP-YG', 'TKP', 'BY', 'TAM PARTİ', 'HP', 'DP', 'YDP', 'UBP', 'MDP'];

export const ParliamentHemicycle: React.FC<ParliamentHemicycleProps> = ({
  parties,
  partiesMap,
  highlightedParty,
  onHoverParty,
  onSelectParty,
}) => {
  const seatedParties = useMemo(
    () => parties.filter((p) => p.seats2026 > 0),
    [parties]
  );

  const zeroSeatBarajParties = useMemo(
    () => parties.filter((p) => p.passedThreshold && p.seats2026 === 0),
    [parties]
  );

  const seats = useMemo<SeatDot[]>(() => {
    const rowCounts = [12, 17, 21];
    const radii = [108, 146, 184];
    const cx = 220;
    const cy = 212;

    const rawSlots: { x: number; y: number; angle: number }[] = [];
    rowCounts.forEach((count, rIdx) => {
      const r = radii[rIdx];
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const angle = Math.PI - t * Math.PI;
        const x = cx + r * Math.cos(angle);
        const y = cy - r * Math.sin(angle);
        rawSlots.push({ x, y, angle });
      }
    });

    rawSlots.sort((a, b) => b.angle - a.angle || a.x - b.x);

    const orderedCodes = [
      ...SPECTRUM_ORDER.filter((c) => (partiesMap[c]?.seats2026 ?? 0) > 0),
      ...seatedParties.map((p) => p.code).filter((c) => !SPECTRUM_ORDER.includes(c)),
    ];

    const seatStream: { party: string; color: string }[] = [];
    for (const code of orderedCodes) {
      const p = partiesMap[code];
      if (!p || p.seats2026 <= 0) continue;
      for (let k = 0; k < p.seats2026; k++) {
        seatStream.push({ party: code, color: p.color });
      }
    }

    return rawSlots.map((slot, idx) => ({
      ...slot,
      party: seatStream[idx]?.party ?? 'CTP',
      color: seatStream[idx]?.color ?? '#999',
    }));
  }, [partiesMap, seatedParties]);

  const activeMeta = highlightedParty ? partiesMap[highlightedParty] : null;

  return (
    <div>
      <svg
        viewBox="0 0 440 240"
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="50 sandalyeli KKTC Cumhuriyet Meclisi dağılımı"
      >
        <line
          x1={220}
          y1={16}
          x2={220}
          y2={120}
          stroke="#1a1a18"
          strokeWidth={1.2}
          strokeDasharray="3 3"
          opacity={0.45}
        />
        <text x={220} y={12} textAnchor="middle" fontSize="10" fontWeight="700" fill="#6f6e67">
          Salt çoğunluk: 26 sandalye
        </text>

        {seats.map((s, idx) => {
          const dimmed = highlightedParty !== null && highlightedParty !== s.party;
          return (
            <circle
              key={idx}
              cx={s.x}
              cy={s.y}
              r={highlightedParty === s.party ? 10.5 : 9}
              fill={s.color}
              opacity={dimmed ? 0.22 : 1}
              stroke="#ffffff"
              strokeWidth={1.5}
              style={{ cursor: 'pointer', transition: 'opacity 140ms ease' }}
              onMouseEnter={() => onHoverParty(s.party)}
              onMouseLeave={() => onHoverParty(null)}
              onClick={() => onSelectParty(s.party)}
            >
              <title>{`${s.party} (${partiesMap[s.party]?.seats2026 ?? 0} MV)`}</title>
            </circle>
          );
        })}

        <text
          x={220}
          y={178}
          textAnchor="middle"
          fontSize={activeMeta ? '26' : '32'}
          fontWeight="900"
          fill={activeMeta ? activeMeta.color : '#1a1a18'}
        >
          {activeMeta ? activeMeta.seats2026 : '50'}
        </text>
        <text x={220} y={200} textAnchor="middle" fontSize="12" fontWeight="700" fill="#4a4a44">
          {activeMeta
            ? `${activeMeta.code} · %${(activeMeta.share2026 * 100).toFixed(2).replace('.', ',')}`
            : 'Toplam Milletvekili'}
        </text>
        <text x={220} y={217} textAnchor="middle" fontSize="10.5" fill="#6f6e67">
          {activeMeta
            ? 'Aday listesi için tıklayın'
            : zeroSeatBarajParties.length > 0
              ? `${zeroSeatBarajParties.map((p) => p.code).join(', ')} barajı geçse de 0 MV`
              : '%5 barajını geçen partiler d’Hondt ile dağıldı'}
        </text>
      </svg>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          marginTop: '10px',
          paddingTop: '12px',
          borderTop: '1px solid var(--border-hairline)',
        }}
      >
        {seatedParties.map((p) => {
          const isActive = highlightedParty === p.code;
          return (
            <button
              key={p.code}
              type="button"
              className="chip-btn"
              aria-pressed={isActive}
              onMouseEnter={() => onHoverParty(p.code)}
              onMouseLeave={() => onHoverParty(null)}
              onClick={() => onSelectParty(p.code)}
              style={{ height: '34px', paddingInline: '10px' }}
            >
              <PartyBadge partyCode={p.code} partiesMap={partiesMap} size="xs" />
              <strong className="tabular">{p.seats2026} MV</strong>
            </button>
          );
        })}
      </div>
    </div>
  );
};
