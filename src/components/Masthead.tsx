import React, { useState } from 'react';
import {
  BarChart3,
  Calendar,
  Database,
  ExternalLink,
  GitCompareArrows,
  Layers,
  Map as MapIcon,
  MapPinned,
  Table2,
  Users,
} from 'lucide-react';
import { GITHUB_BRANCH, GITHUB_RAW_BASE, GITHUB_REPO, type DataSourceMode } from '../lib/dataClient';
import { fmtInt } from '../lib/format';
import { ELECTION_YEARS, type ElectionMeta, type ElectionYear, type TabKey } from '../types/election';

interface MastheadProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  selectedYear: ElectionYear;
  onYearChange: (year: ElectionYear) => void;
  meta: ElectionMeta | null;
  candidateCount: number;
  neighborhoodCount: number;
  loadingYear: boolean;
  dataSource: DataSourceMode;
}

export const Masthead: React.FC<MastheadProps> = ({
  activeTab,
  onTabChange,
  selectedYear,
  onYearChange,
  meta,
  candidateCount,
  neighborhoodCount,
  loadingYear,
  dataSource,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const repoUrl = `https://github.com/${GITHUB_REPO}`;
  const el = meta?.election;

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Genel Bakış', icon: <BarChart3 size={16} /> },
    { key: 'districts', label: 'İlçeler & Meclis', icon: <MapIcon size={16} /> },
    { key: 'regions', label: 'Bölge, Mahalle & Sandık', icon: <Layers size={16} /> },
    {
      key: 'candidates',
      label: candidateCount > 0 ? `Aday Analizi (${candidateCount})` : 'Aday Analizi',
      icon: <Users size={16} />,
    },
    { key: 'prefmap', label: 'Tercih Haritası', icon: <MapPinned size={16} /> },
    { key: 'matrix', label: 'Vekil İlçe Matrisi', icon: <Table2 size={16} /> },
    { key: 'compare', label: 'Karşılaştırma Stüdyosu', icon: <GitCompareArrows size={16} /> },
  ];

  return (
    <header className="masthead">
      <div className="container masthead-top">
        <div className="masthead-brand">
          <div className="vox-kicker-row">
            <span className="vox-date-mark">
              {(el?.date ?? `${selectedYear}`).toLocaleUpperCase('tr-TR')}
            </span>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              {el?.system ?? 'KKTC Milletvekilliği Seçimi'} · 2003–2026 Arşivi
            </span>
          </div>
          <h1 className="masthead-title">KKTC Seçim Sonuçları Analiz Panosu</h1>
          <p className="masthead-deck">
            {el ? fmtInt(el.totalSandik) : '—'} sandık, {neighborhoodCount || '—'} mahalle/köy, 19
            belediye bölgesi
            {candidateCount > 0 ? ` ve ${candidateCount} milletvekili adayı` : ''} için resmî YSK
            verilerinden derlenen interaktif seçim inceleme aracı.
          </p>

          {/* Election Year Switcher */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '12px',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--ink-muted)',
              }}
            >
              <Calendar size={14} />
              Seçim Yılı:
            </span>
            <div className="segmented" role="group" aria-label="Seçim yılı seçici">
              {ELECTION_YEARS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  aria-pressed={selectedYear === yr}
                  onClick={() => onYearChange(yr)}
                  style={
                    selectedYear === yr
                      ? { background: 'var(--vox-yellow)', color: 'var(--ink-primary)' }
                      : undefined
                  }
                >
                  {yr}
                </button>
              ))}
            </div>
            {loadingYear && (
              <span style={{ fontSize: '0.8rem', color: 'var(--vox-teal)', fontWeight: 700 }}>
                {selectedYear} yükleniyor...
              </span>
            )}
          </div>
        </div>

        <div className="masthead-actions">
          <button
            type="button"
            className="vox-source-pill"
            onClick={() => setPopoverOpen((v) => !v)}
            aria-expanded={popoverOpen}
          >
            <Database size={14} />
            <span>
              Veri: {dataSource === 'github' ? `GitHub (${GITHUB_REPO})` : 'Yerel Önbellek'}
            </span>
          </button>

          {popoverOpen && (
            <div className="source-popover" role="dialog" aria-label="Veri Kaynağı Bilgisi">
              <p>
                2003, 2005, 2009, 2013, 2018, 2022 ve 2026 seçim JSON veri setleri ile parti logoları{' '}
                <strong>{GITHUB_REPO}</strong> ({GITHUB_BRANCH}) deposundan dinamik olarak
                çekilir.
              </p>
              <div className="source-popover-links">
                <a href={repoUrl} target="_blank" rel="noreferrer">
                  <span>GitHub Deposu</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href={`${GITHUB_RAW_BASE}/data/years/${selectedYear}/meta.json`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>data/years/{selectedYear}/meta.json</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href={`${GITHUB_RAW_BASE}/data/years/${selectedYear}/candidates.json`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>data/years/{selectedYear}/candidates.json</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href={`${GITHUB_RAW_BASE}/data/years/${selectedYear}/neighborhoods.json`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>data/years/{selectedYear}/neighborhoods.json</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href={`${GITHUB_RAW_BASE}/data/cyprus_map.json`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>data/cyprus_map.json</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      <nav className="nav-bar" aria-label="Ana analiz sekmeleri">
        <div className="container nav-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              className="nav-tab"
              onClick={() => {
                setPopoverOpen(false);
                onTabChange(t.key);
              }}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </header>
  );
};
