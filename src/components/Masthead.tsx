import React, { useState } from 'react';
import {
  BarChart3,
  Database,
  ExternalLink,
  GitCompareArrows,
  Layers,
  Map as MapIcon,
  Users,
} from 'lucide-react';
import { GITHUB_BRANCH, GITHUB_RAW_BASE, GITHUB_REPO, type DataSourceMode } from '../lib/dataClient';
import type { TabKey } from '../types/election';

interface MastheadProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  dataSource: DataSourceMode;
}

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: 'overview', label: 'Genel Bakış', icon: <BarChart3 size={16} /> },
  { key: 'districts', label: 'İlçeler & Meclis', icon: <MapIcon size={16} /> },
  { key: 'regions', label: 'Bölge, Mahalle & Sandık', icon: <Layers size={16} /> },
  { key: 'candidates', label: 'Aday Analizi (407)', icon: <Users size={16} /> },
  { key: 'compare', label: 'Karşılaştırma Stüdyosu', icon: <GitCompareArrows size={16} /> },
];

export const Masthead: React.FC<MastheadProps> = ({ activeTab, onTabChange, dataSource }) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const repoUrl = `https://github.com/${GITHUB_REPO}`;

  return (
    <header className="masthead">
      <div className="container masthead-top">
        <div className="masthead-brand">
          <div className="vox-kicker-row">
            <span className="vox-date-mark">6 ARALIK 2026</span>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              KKTC Milletvekilliği Erken Genel Seçimi · 2013–2026 Karşılaştırmalı Veri Panosu
            </span>
          </div>
          <h1 className="masthead-title">KKTC Seçim Sonuçları Analiz Panosu</h1>
          <p className="masthead-deck">
            998 sandık, 238 mahalle/köy, 19 belediye bölgesi ve 407 milletvekili adayı için resmi YSK
            verilerinden derlenen interaktif seçim ve tercih oyu inceleme aracı.
          </p>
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
                Tüm JSON veri setleri ve resmi YSK parti logoları{' '}
                <strong>{GITHUB_REPO}</strong> ({GITHUB_BRANCH}) deposundan dinamik olarak çekilir.
              </p>
              <div className="source-popover-links">
                <a href={repoUrl} target="_blank" rel="noreferrer">
                  <span>GitHub Deposu</span>
                  <ExternalLink size={12} />
                </a>
                <a href={`${GITHUB_RAW_BASE}/data/meta.json`} target="_blank" rel="noreferrer">
                  <span>data/meta.json</span>
                  <ExternalLink size={12} />
                </a>
                <a href={`${GITHUB_RAW_BASE}/data/candidates.json`} target="_blank" rel="noreferrer">
                  <span>data/candidates.json</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href={`${GITHUB_RAW_BASE}/data/neighborhoods.json`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>data/neighborhoods.json</span>
                  <ExternalLink size={12} />
                </a>
                <a href={`${GITHUB_RAW_BASE}/data/regions.json`} target="_blank" rel="noreferrer">
                  <span>data/regions.json</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      <nav className="nav-bar" aria-label="Ana analiz sekmeleri">
        <div className="container nav-tabs" role="tablist">
          {TABS.map((t) => (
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
