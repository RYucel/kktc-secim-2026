import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Expand, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { fmtInt, fmtPct, fmtPts } from '../lib/format';
import type {
  CyprusMapData,
  DistrictData,
  DistrictName,
  NeighborhoodData,
  PartyMeta,
  RegionData,
} from '../types/election';
import { PartyBadge } from './PartyBadge';

export type MapLayerMode = 'districts' | 'regions' | 'villages';

export type MapMetricMode =
  | 'winner'
  | 'turnout'
  | 'invalidRate'
  | 'ctpDelta'
  | 'ubpDelta'
  | `party:${string}`;

interface CyprusElectionMapProps {
  year: number;
  prevYear: number | null;
  mapData: CyprusMapData;
  districts: DistrictData[];
  regions: RegionData[];
  neighborhoods: NeighborhoodData[];
  parties: PartyMeta[];
  partiesMap: Record<string, PartyMeta>;
  layer: MapLayerMode;
  onLayerChange: (l: MapLayerMode) => void;
  metric: MapMetricMode;
  onMetricChange: (m: MapMetricMode) => void;
  selectedDistrict?: DistrictName | 'Tümü';
  onSelectDistrict?: (d: DistrictName) => void;
  onOpenRegion?: (r: RegionData) => void;
  onOpenNeighborhood?: (n: NeighborhoodData) => void;
  height?: number;
}

function lerpColor(t: number, hexLow: string, hexHigh: string): string {
  const c = Math.max(0, Math.min(1, t));
  const parse = (h: string) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = parse(hexLow);
  const [r2, g2, b2] = parse(hexHigh);
  const r = Math.round(r1 + (r2 - r1) * c);
  const g = Math.round(g1 + (g2 - g1) * c);
  const b = Math.round(b1 + (b2 - b1) * c);
  return `rgb(${r}, ${g}, ${b})`;
}

function divergingColor(pts: number | null): string {
  if (pts === null || Number.isNaN(pts)) return '#dcdad0';
  const clamped = Math.max(-18, Math.min(18, pts));
  if (clamped >= 0) {
    return lerpColor(clamped / 18, '#f4f4f0', '#15803d');
  }
  return lerpColor(Math.abs(clamped) / 18, '#f4f4f0', '#b91c1c');
}

interface FeatureStats {
  title: string;
  subtitle: string;
  winner: string;
  registered: number;
  turnout: number;
  invalidRate: number;
  marginPts: number;
  shares: Record<string, number>;
  ctpDelta: number | null;
  ubpDelta: number | null;
  linkedNames?: string[];
}

export const CyprusElectionMap: React.FC<CyprusElectionMapProps> = ({
  year,
  prevYear,
  mapData,
  districts,
  regions,
  neighborhoods,
  parties,
  partiesMap,
  layer,
  onLayerChange,
  metric,
  onMetricChange,
  selectedDistrict = 'Tümü',
  onSelectDistrict,
  onOpenRegion,
  onOpenNeighborhood,
}) => {
  const metricOptions = useMemo<{ key: MapMetricMode; label: string }[]>(() => {
    const pChips: { key: MapMetricMode; label: string }[] = parties
      .filter((p) => p.code !== 'BAGIMSIZ')
      .slice(0, 7)
      .map((p) => ({ key: `party:${p.code}` as MapMetricMode, label: `${p.code} %` }));
    const base: { key: MapMetricMode; label: string }[] = [
      { key: 'winner', label: 'Kazanan Parti' },
      ...pChips,
      { key: 'turnout', label: 'Katılım %' },
      { key: 'invalidRate', label: 'Geçersiz %' },
    ];
    if (prevYear) {
      const pShort = String(prevYear).slice(2);
      const yShort = String(year).slice(2);
      base.push({ key: 'ctpDelta', label: `CTP ${pShort}→${yShort}` });
      base.push({ key: 'ubpDelta', label: `UBP ${pShort}→${yShort}` });
    }
    return base;
  }, [parties, prevYear, year]);
  const [vbX, vbY, vbW, vbH] = mapData.viewBox;
  const [viewBox, setViewBox] = useState<[number, number, number, number]>([vbX, vbY, vbW, vbH]);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [focusDist, setFocusDist] = useState<DistrictName | 'Tümü'>('Tümü');
  const [isExpanded, setIsExpanded] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origVb: [number, number, number, number];
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origVb: [vbX, vbY, vbW, vbH],
    moved: false,
  });

  useEffect(() => {
    if (!isExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Only close modal if no RegionDetailDrawer dialog is mounted above it
        if (!document.querySelector('.drawer-backdrop')) {
          setIsExpanded(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isExpanded]);

  const districtByName = useMemo(
    () => new Map(districts.map((d) => [d.name, d])),
    [districts]
  );
  const regionById = useMemo(
    () => new Map(regions.map((r) => [r.id, r])),
    [regions]
  );
  const mahById = useMemo(
    () => new Map(neighborhoods.map((n) => [n.id, n])),
    [neighborhoods]
  );

  // Compute aggregated FeatureStats for every entity in active layer
  const statsByKey = useMemo(() => {
    const out = new Map<string, FeatureStats>();

    if (layer === 'districts') {
      for (const d of districts) {
        const shares: Record<string, number> = {};
        Object.entries(d.parties2026).forEach(([k, v]) => {
          shares[k] = v.share;
        });
        out.set(d.name, {
          title: `${d.name} İlçesi`,
          subtitle: `${d.seatsTotal} MV · ${d.sandikCount} sandık · ${d.mahalleCount} mahalle`,
          winner: d.winner2026,
          registered: d.registered,
          turnout: d.turnout,
          invalidRate: d.invalidRate,
          marginPts: d.marginPts2026,
          shares,
          ctpDelta: d.parties2026['CTP']?.delta22_26 ?? null,
          ubpDelta: d.parties2026['UBP']?.delta22_26 ?? null,
        });
      }
      return out;
    }

    if (layer === 'regions') {
      for (const r of regions) {
        const shares: Record<string, number> = {};
        Object.entries(r.parties).forEach(([k, v]) => {
          shares[k] = v.share;
        });
        const ctpDelta = prevYear ? r.parties['CTP']?.deltaPrev ?? null : null;
        const ubpDelta = prevYear ? r.parties['UBP']?.deltaPrev ?? null : null;

        out.set(r.id, {
          title: r.name,
          subtitle: `${r.district} İlçesi · ${r.sandikCount} sandık · ${r.mahalleCount} mahalle`,
          winner: r.winner,
          registered: r.registered,
          turnout: r.turnout,
          invalidRate: r.invalidRate,
          marginPts: r.marginPts,
          shares,
          ctpDelta,
          ubpDelta,
        });
      }
      return out;
    }

    for (const v of mapData.villages) {
      const linked = v.mahalleIds
        .map((id) => mahById.get(id))
        .filter((x): x is NeighborhoodData => Boolean(x));
      if (linked.length === 0) continue;

      const totalReg = linked.reduce((s, m) => s + m.registered2026, 0);
      const totalCast = linked.reduce((s, m) => s + m.cast2026, 0);
      const totalValidBallots = linked.reduce(
        (s, m) => s + m.cast2026 * (1 - m.invalidRate2026),
        0
      );
      const totalInvalidBallots = linked.reduce(
        (s, m) => s + m.cast2026 * m.invalidRate2026,
        0
      );

      const shares: Record<string, number> = {};
      const partyKeys = parties.map((p) => p.code);
      for (const pk of partyKeys) {
        if (totalValidBallots > 0) {
          shares[pk] =
            linked.reduce(
              (s, m) => s + (m.shares2026[pk] ?? 0) * m.cast2026 * (1 - m.invalidRate2026),
              0
            ) / totalValidBallots;
        } else {
          shares[pk] = linked[0].shares2026[pk] ?? 0;
        }
      }

      const ranked = Object.entries(shares).sort((a, b) => b[1] - a[1]);
      const winner = ranked[0]?.[0] ?? linked[0].winner2026;
      const marginPts =
        ranked.length >= 2 ? (ranked[0][1] - ranked[1][1]) * 100 : linked[0].marginPts2026;

      const computePolygonDelta = (pcode: string): number | null => {
        if (!prevYear) return null;
        if (linked.length === 1) {
          return linked[0].deltas22_26[pcode] ?? null;
        }
        const prevKey = String(prevYear) as '2003' | '2005' | '2009' | '2013' | '2018' | '2022' | '2026';
        let prevValid = 0;
        let prevPartyWeighted = 0;
        for (const m of linked) {
          const h = m.history[prevKey];
          if (!h) continue;
          const vBal = h.cast * (1 - h.invalidRate);
          prevValid += vBal;
          prevPartyWeighted += (h.shares[pcode] ?? 0) * vBal;
        }
        if (prevValid <= 0) return null;
        const prevShare = prevPartyWeighted / prevValid;
        return ((shares[pcode] ?? 0) - prevShare) * 100;
      };

      const ctpDelta = computePolygonDelta('CTP');
      const ubpDelta = computePolygonDelta('UBP');

      const regName = regionById.get(v.regionId)?.name ?? '';
      out.set(v.id, {
        title: v.label,
        subtitle: `${v.district} · ${regName}`,
        winner,
        registered: totalReg,
        turnout: totalReg > 0 ? totalCast / totalReg : linked[0].turnout2026,
        invalidRate: totalCast > 0 ? totalInvalidBallots / totalCast : linked[0].invalidRate2026,
        marginPts,
        shares,
        ctpDelta,
        ubpDelta,
        linkedNames: linked.length > 1 ? linked.map((m) => m.name) : undefined,
      });
    }
    return out;
  }, [layer, districts, regions, neighborhoods, mapData.villages, mahById, regionById]);

  const getFill = (st: FeatureStats | undefined): { fill: string; fillOpacity: number } => {
    if (!st) return { fill: '#dcdad0', fillOpacity: 0.7 };
    if (metric === 'winner') {
      const c = partiesMap[st.winner]?.color ?? '#2e8b57';
      const op = Math.max(0.68, Math.min(0.98, 0.65 + st.marginPts / 42));
      return { fill: c, fillOpacity: op };
    }
    if (metric.startsWith('party:')) {
      const pcode = metric.slice(6);
      const v = st.shares[pcode] ?? 0;
      const pColor = partiesMap[pcode]?.color ?? '#2e8b57';
      const ceil = pcode === 'CTP' || pcode === 'UBP' ? 0.55 : 0.25;
      return { fill: lerpColor(v / ceil, '#f3f2ec', pColor), fillOpacity: 0.95 };
    }
    if (metric === 'turnout') {
      return { fill: lerpColor((st.turnout - 0.5) / 0.35, '#e1f0f2', '#174e54'), fillOpacity: 0.95 };
    }
    if (metric === 'invalidRate') {
      return {
        fill: lerpColor((st.invalidRate - 0.025) / 0.11, '#fef8e7', '#b45309'),
        fillOpacity: 0.95,
      };
    }
    if (metric === 'ctpDelta') {
      return { fill: divergingColor(st.ctpDelta), fillOpacity: 0.95 };
    }
    return { fill: divergingColor(st.ubpDelta), fillOpacity: 0.95 };
  };

  // Zoom / Pan helpers
  const zoomRatio = vbW / viewBox[2];

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    setViewBox(([x, y, w, h]) => {
      const nextW = Math.max(vbW / 10, Math.min(vbW, w / factor));
      const nextH = nextW * (vbH / vbW);
      const anchorX = cx ?? x + w / 2;
      const anchorY = cy ?? y + h / 2;
      const rx = (anchorX - x) / w;
      const ry = (anchorY - y) / h;
      const nx = Math.max(vbX - 40, Math.min(vbX + vbW - nextW + 40, anchorX - rx * nextW));
      const ny = Math.max(vbY - 40, Math.min(vbY + vbH - nextH + 40, anchorY - ry * nextH));
      return [nx, ny, nextW, nextH];
    });
  };

  const resetZoom = () => {
    setFocusDist('Tümü');
    setViewBox([vbX, vbY, vbW, vbH]);
  };

  const focusOnDistrict = (dname: DistrictName | 'Tümü') => {
    setFocusDist(dname);
    if (dname === 'Tümü') {
      setViewBox([vbX, vbY, vbW, vbH]);
      return;
    }
    const shape = mapData.districts.find((d) => d.name === dname);
    if (!shape) return;
    const [bx1, by1, bx2, by2] = shape.bbox;
    const bw = Math.max(80, bx2 - bx1);
    const bh = Math.max(60, by2 - by1);
    const pad = 0.24;
    let targetW = bw * (1 + pad * 2);
    let targetH = bh * (1 + pad * 2);
    const aspect = vbW / vbH;
    if (targetW / targetH > aspect) {
      targetH = targetW / aspect;
    } else {
      targetW = targetH * aspect;
    }
    const cx = (bx1 + bx2) / 2;
    const cy = (by1 + by2) / 2;
    setViewBox([cx - targetW / 2, cy - targetH / 2, targetW, targetH]);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    e.preventDefault();
    const rect = svgRef.current.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const svgX = viewBox[0] + rx * viewBox[2];
    const svgY = viewBox[1] + ry * viewBox[3];
    const factor = e.deltaY < 0 ? 1.25 : 0.8;
    zoomAt(factor, svgX, svgY);
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origVb: [...viewBox] as [number, number, number, number],
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current.active || !svgRef.current) return;
    const dxPx = e.clientX - dragRef.current.startX;
    const dyPx = e.clientY - dragRef.current.startY;
    if (Math.abs(dxPx) > 3 || Math.abs(dyPx) > 3) {
      dragRef.current.moved = true;
    }
    const rect = svgRef.current.getBoundingClientRect();
    const [ox, oy, ow, oh] = dragRef.current.origVb;
    const dxSvg = (dxPx / rect.width) * ow;
    const dySvg = (dyPx / rect.height) * oh;
    setViewBox([ox - dxSvg, oy - dySvg, ow, oh]);
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  const hoveredStats = hoveredKey ? statsByKey.get(hoveredKey) ?? null : null;
  const hoveredFallbackVillage =
    !hoveredStats && layer === 'villages' && hoveredKey
      ? mapData.villages.find((v) => v.id === hoveredKey) ?? null
      : null;

  const renderMapBody = (expandedView: boolean) => (
    <>
      {/* Top Toolbar: Layer Switcher + District Focus + Expand Button */}
      <div className="map-toolbar">
        <div className="segmented" role="group" aria-label="Harita katmanı">
          <button
            type="button"
            aria-pressed={layer === 'districts'}
            onClick={() => onLayerChange('districts')}
          >
            6 İlçe
          </button>
          <button
            type="button"
            aria-pressed={layer === 'regions'}
            onClick={() => onLayerChange('regions')}
          >
            19 Bölge
          </button>
          <button
            type="button"
            aria-pressed={layer === 'villages'}
            onClick={() => onLayerChange('villages')}
          >
            Köy / Mahalle ({mapData.villages.length})
          </button>
        </div>

        <div className="chip-row" style={{ gap: '4px' }}>
          <button
            type="button"
            className="chip-btn"
            style={{ height: '28px', fontSize: '0.78rem', paddingInline: '9px' }}
            aria-pressed={focusDist === 'Tümü'}
            onClick={resetZoom}
          >
            Ada Geneli
          </button>
          {mapData.districts.map((d) => (
            <button
              key={d.name}
              type="button"
              className="chip-btn"
              style={{ height: '28px', fontSize: '0.78rem', paddingInline: '9px' }}
              aria-pressed={focusDist === d.name}
              onClick={() => {
                focusOnDistrict(d.name);
                onSelectDistrict?.(d.name);
              }}
            >
              {d.name}
            </button>
          ))}
        </div>

        {!expandedView && (
          <button
            type="button"
            className="btn-primary"
            style={{ height: '32px', fontSize: '0.82rem', paddingInline: '11px' }}
            onClick={() => setIsExpanded(true)}
          >
            <Expand size={14} />
            Büyük Harita
          </button>
        )}
      </div>

      {/* Metric Chips */}
      <div className="chip-row" style={{ gap: '5px' }}>
        {metricOptions.map((m) => (
          <button
            key={m.key}
            type="button"
            className="chip-btn"
            style={{ height: '28px', fontSize: '0.78rem', paddingInline: '9px' }}
            aria-pressed={metric === m.key}
            onClick={() => onMetricChange(m.key)}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Map Viewport */}
      <div className={expandedView ? 'map-stage map-stage-expanded' : 'map-stage'}>
        <svg
          ref={svgRef}
          viewBox={`${viewBox[0]} ${viewBox[1]} ${viewBox[2]} ${viewBox[3]}`}
          className="map-svg"
          role="img"
          aria-label="Kuzey Kıbrıs resmi idari sınır haritası"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            handleMouseUp();
            setHoveredKey(null);
          }}
        >
          {/* Full Cyprus Island Backdrop Silhouette */}
          <path
            d={mapData.islandPath}
            fill="#e8e5db"
            stroke="#c8c5b8"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />

          {/* LAYER 1: DISTRICTS */}
          {layer === 'districts' &&
            mapData.districts.map((d) => {
              const st = statsByKey.get(d.name);
              const { fill, fillOpacity } = getFill(st);
              const isSelected = selectedDistrict === d.name;
              const isHover = hoveredKey === d.name;
              return (
                <path
                  key={d.name}
                  d={d.d}
                  fill={fill}
                  fillOpacity={fillOpacity}
                  stroke={isSelected ? '#fff200' : isHover ? '#1a1a18' : '#ffffff'}
                  strokeWidth={isSelected ? 3 : isHover ? 2.2 : 1.4}
                  vectorEffect="non-scaling-stroke"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredKey(d.name)}
                  onClick={() => {
                    if (dragRef.current.moved) return;
                    onSelectDistrict?.(d.name);
                  }}
                />
              );
            })}

          {/* LAYER 2: REGIONS (19 Municipalities) */}
          {layer === 'regions' &&
            mapData.regions.map((r) => {
              const st = statsByKey.get(r.id);
              const { fill, fillOpacity } = getFill(st);
              const isHover = hoveredKey === r.id;
              const dimmed = focusDist !== 'Tümü' && r.district !== focusDist;
              return (
                <path
                  key={r.id}
                  d={r.d}
                  fill={fill}
                  fillOpacity={dimmed ? 0.35 : fillOpacity}
                  stroke={isHover ? '#1a1a18' : '#ffffff'}
                  strokeWidth={isHover ? 2.2 : 1.1}
                  vectorEffect="non-scaling-stroke"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredKey(r.id)}
                  onClick={() => {
                    if (dragRef.current.moved) return;
                    const regObj = regionById.get(r.id);
                    if (regObj && onOpenRegion) onOpenRegion(regObj);
                    else onSelectDistrict?.(r.district);
                  }}
                />
              );
            })}

          {/* LAYER 3: VILLAGES & QUARTERS (251 polygons) */}
          {layer === 'villages' &&
            mapData.villages.map((v) => {
              const st = statsByKey.get(v.id);
              const { fill, fillOpacity } = getFill(st);
              const isHover = hoveredKey === v.id;
              const dimmed = focusDist !== 'Tümü' && v.district !== focusDist;
              return (
                <path
                  key={v.id}
                  d={v.d}
                  fill={fill}
                  fillOpacity={dimmed ? 0.32 : fillOpacity}
                  stroke={isHover ? '#1a1a18' : '#ffffff'}
                  strokeWidth={isHover ? 2.2 : 0.7}
                  vectorEffect="non-scaling-stroke"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredKey(v.id)}
                  onClick={() => {
                    if (dragRef.current.moved) return;
                    const firstId = v.mahalleIds[0];
                    const nObj = firstId !== undefined ? mahById.get(firstId) : undefined;
                    if (nObj && onOpenNeighborhood) onOpenNeighborhood(nObj);
                    else onSelectDistrict?.(v.district);
                  }}
                />
              );
            })}

          {/* District Outlines Overlay when in Region or Village Mode */}
          {layer !== 'districts' &&
            mapData.districts.map((d) => (
              <path
                key={`border-${d.name}`}
                d={d.d}
                fill="none"
                stroke="#1a1a18"
                strokeWidth={selectedDistrict === d.name ? 2.2 : 1.1}
                strokeOpacity={selectedDistrict === d.name ? 0.95 : 0.55}
                vectorEffect="non-scaling-stroke"
                style={{ pointerEvents: 'none' }}
              />
            ))}

          {/* Direct Cartographic Labels */}
          {layer === 'districts' &&
            mapData.districts.map((d) => {
              const st = statsByKey.get(d.name);
              const dObj = districtByName.get(d.name);
              const fontSz = 12 / Math.sqrt(zoomRatio);
              return (
                <g key={`lbl-${d.name}`} style={{ pointerEvents: 'none' }}>
                  <text
                    x={d.lx}
                    y={d.ly - fontSz * 0.2}
                    textAnchor="middle"
                    fontSize={fontSz}
                    fontWeight="800"
                    fill="#1a1a18"
                    stroke="#ffffff"
                    strokeWidth={fontSz * 0.28}
                    paintOrder="stroke"
                  >
                    {d.name}
                  </text>
                  {st && dObj && (
                    <text
                      x={d.lx}
                      y={d.ly + fontSz * 0.95}
                      textAnchor="middle"
                      fontSize={fontSz * 0.82}
                      fontWeight="700"
                      fill="#1a1a18"
                      stroke="#ffffff"
                      strokeWidth={fontSz * 0.25}
                      paintOrder="stroke"
                    >
                      {metric === 'winner'
                        ? `${st.winner} ${fmtPct(st.shares[st.winner], 1)}`
                        : metric === 'turnout'
                          ? fmtPct(st.turnout, 1)
                          : metric === 'invalidRate'
                            ? fmtPct(st.invalidRate, 2)
                            : metric === 'ctpDelta'
                              ? fmtPts(st.ctpDelta)
                              : metric === 'ubpDelta'
                                ? fmtPts(st.ubpDelta)
                                : fmtPct(st.shares[metric.slice(6)], 1)}
                    </text>
                  )}
                </g>
              );
            })}

          {layer === 'regions' &&
            mapData.regions.map((r) => {
              const fontSz = 9.5 / Math.sqrt(zoomRatio);
              return (
                <text
                  key={`rlbl-${r.id}`}
                  x={r.lx}
                  y={r.ly}
                  textAnchor="middle"
                  fontSize={fontSz}
                  fontWeight="800"
                  fill="#1a1a18"
                  stroke="#ffffff"
                  strokeWidth={fontSz * 0.28}
                  paintOrder="stroke"
                  style={{ pointerEvents: 'none' }}
                >
                  {r.name}
                </text>
              );
            })}

          {layer === 'villages' &&
            zoomRatio >= 1.8 &&
            mapData.villages.map((v) => {
              const fontSz = (expandedView ? 10.5 : 9) / zoomRatio;
              return (
                <text
                  key={`vlbl-${v.id}`}
                  x={v.lx}
                  y={v.ly}
                  textAnchor="middle"
                  fontSize={fontSz * 1.35}
                  fontWeight="700"
                  fill="#1a1a18"
                  stroke="#ffffff"
                  strokeWidth={fontSz * 0.45}
                  paintOrder="stroke"
                  style={{ pointerEvents: 'none' }}
                >
                  {v.label.split(' · ')[0]}
                </text>
              );
            })}
        </svg>

        {/* Zoom Controls Overlay */}
        <div className="map-zoom-controls" aria-label="Harita yakınlaştırma kontrolleri">
          <button type="button" onClick={() => zoomAt(1.45)} title="Yakınlaştır" aria-label="Yakınlaştır">
            <ZoomIn size={15} />
          </button>
          <button type="button" onClick={() => zoomAt(0.7)} title="Uzaklaştır" aria-label="Uzaklaştır">
            <ZoomOut size={15} />
          </button>
          <button type="button" onClick={resetZoom} title="Ada Geneline Sıfırla" aria-label="Ada Geneline Sıfırla">
            <RotateCcw size={15} />
          </button>
          {selectedDistrict !== 'Tümü' && (
            <button
              type="button"
              onClick={() => focusOnDistrict(selectedDistrict)}
              title={`${selectedDistrict} ilçesine odaklan`}
              aria-label={`${selectedDistrict} ilçesine odaklan`}
            >
              <Maximize2 size={15} />
            </button>
          )}
          {!expandedView && (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              title="Büyük Pencerede Aç"
              aria-label="Büyük Pencerede Aç"
            >
              <Expand size={15} />
            </button>
          )}
        </div>

        {/* Compact Scale Bar */}
        <div className="map-scale-bar">
          <div
            className="map-scale-line"
            style={{ width: `${Math.min(110, (mapData.scale20km / 1000) * 100 * zoomRatio * 0.6)}px` }}
          />
          <span>{zoomRatio >= 3 ? '5 km' : '20 km'}</span>
        </div>
      </div>

      {/* Hover Readout Bar */}
      <div className="map-readout">
        {hoveredStats ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <PartyBadge partyCode={hoveredStats.winner} partiesMap={partiesMap} size="xs" />
              <div>
                <strong>{hoveredStats.title}</strong>{' '}
                <span style={{ color: 'var(--ink-muted)', fontSize: '0.82rem' }}>
                  ({hoveredStats.subtitle})
                </span>
                {hoveredStats.linkedNames && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                    Bağlı mahalleler: {hoveredStats.linkedNames.join(', ')}
                  </div>
                )}
              </div>
            </div>
            <div className="tabular" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '0.83rem' }}>
              <span>Seçmen: <strong>{fmtInt(hoveredStats.registered)}</strong></span>
              <span>Katılım: <strong>{fmtPct(hoveredStats.turnout, 1)}</strong></span>
              {parties
                .filter((p) => p.code !== 'BAGIMSIZ')
                .slice(0, 4)
                .map((p) => (
                  <span key={p.code}>
                    {p.code}: <strong>{fmtPct(hoveredStats.shares[p.code], 1)}</strong>
                  </span>
                ))}
            </div>
          </div>
        ) : hoveredFallbackVillage ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', width: '100%' }}>
            <div>
              <strong>{hoveredFallbackVillage.label}</strong>{' '}
              <span style={{ color: 'var(--ink-muted)', fontSize: '0.82rem' }}>
                ({hoveredFallbackVillage.district} · {regionById.get(hoveredFallbackVillage.regionId)?.name ?? hoveredFallbackVillage.regionId})
              </span>
            </div>
            <span style={{ color: 'var(--ink-muted)', fontSize: '0.83rem' }}>
              Bu seçimde ({year}) ayrı sandık kaydı bulunmuyor
            </span>
          </div>
        ) : (
          <span style={{ color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
            {layer === 'villages'
              ? 'Köy veya mahalle istatistiklerini görmek için harita üzerine gelin; sandık detayları için tıklayın. Sürükleyerek kaydırabilir, tekerlekle yakınlaşabilirsiniz.'
              : layer === 'regions'
                ? '19 belediye bölgesinden birinin üzerine gelerek özetini görün; sandık ve mahalle detayı için tıklayın.'
                : '6 ilçeden birine tıklayarak d’Hondt bölme hesabını, milletvekillerini ve belediyelerini inceleyin.'}
          </span>
        )}
      </div>

      <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
        Harita Kaynağı: Kıbrıs Tapu ve Kadastro Dairesi (DLS, Ağustos 2024 İdari Sınırlar) ·
        Seçim Verisi: KKTC YSK ({year})
      </div>
    </>
  );

  return (
    <div className="map-container-wrap">
      {!isExpanded && renderMapBody(false)}

      {isExpanded && (
        <div
          className="map-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Kuzey Kıbrıs İnteraktif Seçim Haritası — Büyük Görünüm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsExpanded(false);
          }}
        >
          <div className="map-modal-dialog">
            <div className="map-modal-header">
              <div>
                <h2 style={{ fontSize: '1.22rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
                  Kuzey Kıbrıs İnteraktif Seçim Haritası ({year})
                </h2>
                <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
                  6 ilçe, 19 belediye bölgesi ve {mapData.villages.length} köy/mahalle poligonu · Köy veya bölgeye
                  tıklayarak sandık detaylarını açabilirsiniz
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsExpanded(false)}
              >
                <X size={16} />
                Kapat
              </button>
            </div>

            {renderMapBody(true)}
          </div>
        </div>
      )}
    </div>
  );
};
