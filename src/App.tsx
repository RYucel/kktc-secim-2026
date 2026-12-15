import React, { useEffect, useMemo, useState } from 'react';
import { CandidateDrawer } from './components/CandidateDrawer';
import { Masthead } from './components/Masthead';
import { RegionDetailDrawer } from './components/RegionDetailDrawer';
import {
  GITHUB_REPO,
  loadCandidates,
  loadCyprusMap,
  loadMeta,
  loadNeighborhoods,
  loadRegions,
  type DataSourceMode,
} from './lib/dataClient';
import type {
  CandidateData,
  CyprusMapData,
  ElectionMeta,
  ElectionYear,
  NeighborhoodData,
  PartyMeta,
  RegionData,
  TabKey,
} from './types/election';
import { CandidatesView } from './views/CandidatesView';
import { CompareView } from './views/CompareView';
import { DistrictMatrixView } from './views/DistrictMatrixView';
import { DistrictsView } from './views/DistrictsView';
import { OverviewView } from './views/OverviewView';
import { PreferenceMapView } from './views/PreferenceMapView';
import { RegionsView } from './views/RegionsView';

const TAB_TITLES: Record<TabKey, string> = {
  overview: 'Genel Bakış',
  districts: 'İlçeler & Meclis',
  regions: 'Bölge, Mahalle & Sandık',
  candidates: 'Aday Analizi',
  prefmap: 'Tercih Haritası',
  matrix: 'Vekil İlçe Matrisi',
  compare: 'Karşılaştırma Stüdyosu',
};

export const App: React.FC = () => {
  const [selectedYear, setSelectedYear] = useState<ElectionYear>(2026);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  useEffect(() => {
    document.title = `${selectedYear} ${TAB_TITLES[activeTab]} — KKTC Seçim Analiz Panosu (2009–2026)`;
  }, [selectedYear, activeTab]);
  const [meta, setMeta] = useState<ElectionMeta | null>(null);
  const [regions, setRegions] = useState<RegionData[] | null>(null);
  const [neighborhoods, setNeighborhoods] = useState<NeighborhoodData[] | null>(null);
  const [candidates, setCandidates] = useState<CandidateData[] | null>(null);
  const [mapData, setMapData] = useState<CyprusMapData | null>(null);
  const [loadingYear, setLoadingYear] = useState(false);
  const [dataSource, setDataSource] = useState<DataSourceMode>('github');
  const [error, setError] = useState<string | null>(null);

  const [candPartyFilter, setCandPartyFilter] = useState<string>('Tümü');
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateData | null>(null);
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<NeighborhoodData | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<RegionData | null>(null);
  const [compareCandAId, setCompareCandAId] = useState<string>('');
  const [compareCandBId, setCompareCandBId] = useState<string>('');
  const [prefMapCandId, setPrefMapCandId] = useState<string>('');

  // Load static Cyprus shapefile map once
  useEffect(() => {
    let alive = true;
    loadCyprusMap()
      .then((res) => {
        if (alive) setMapData(res.data);
      })
      .catch(() => {
        // non-fatal, handled gracefully
      });
    return () => {
      alive = false;
    };
  }, []);

  // Load selected election year datasets
  useEffect(() => {
    let alive = true;
    setLoadingYear(true);
    setError(null);
    setSelectedCandidate(null);
    setSelectedNeighborhood(null);
    setSelectedRegion(null);
    setCandPartyFilter('Tümü');

    Promise.all([
      loadMeta(selectedYear),
      loadRegions(selectedYear),
      loadNeighborhoods(selectedYear),
      loadCandidates(selectedYear),
    ])
      .then(([mRes, rRes, nRes, cRes]) => {
        if (!alive) return;
        setMeta(mRes.data);
        setDataSource(mRes.source);
        setRegions(rRes.data);
        setNeighborhoods(nRes.data);
        setCandidates(cRes.data);

        const sorted = [...cRes.data].sort((a, b) => b.tercih - a.tercih || b.toplam - a.toplam);
        const topCtp = sorted.find((c) => c.party === 'CTP') ?? sorted[0];
        const topUbp = sorted.find((c) => c.party === 'UBP' && c.id !== topCtp?.id) ?? sorted[1];
        if (sorted[0]) setPrefMapCandId(sorted[0].id);
        if (topCtp) setCompareCandAId(topCtp.id);
        if (topUbp) setCompareCandBId(topUbp.id);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Veriler yüklenirken hata oluştu.');
      })
      .finally(() => {
        if (alive) setLoadingYear(false);
      });

    return () => {
      alive = false;
    };
  }, [selectedYear]);

  const partiesMap = useMemo<Record<string, PartyMeta>>(() => {
    if (!meta) return {};
    return Object.fromEntries(meta.parties.map((p) => [p.code, p]));
  }, [meta]);

  const regionsMap = useMemo<Record<string, RegionData>>(() => {
    if (!regions) return {};
    return Object.fromEntries(regions.map((r) => [r.id, r]));
  }, [regions]);

  const candidatesMap = useMemo<Record<string, CandidateData>>(() => {
    if (!candidates) return {};
    return Object.fromEntries(candidates.map((c) => [c.id, c]));
  }, [candidates]);

  const handleSelectPartyForCandidates = (code: string) => {
    setCandPartyFilter(code);
    setActiveTab('candidates');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCompareCandidate = (cand: CandidateData) => {
    setCompareCandAId(cand.id);
    if (compareCandBId === cand.id && candidates) {
      const alt = candidates.find((c) => c.id !== cand.id && c.elected) ?? candidates[0];
      if (alt) setCompareCandBId(alt.id);
    }
    setSelectedCandidate(null);
    setActiveTab('compare');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleShowCandidateOnMap = (cand: CandidateData) => {
    setPrefMapCandId(cand.id);
    setSelectedCandidate(null);
    setActiveTab('prefmap');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      <Masthead
        activeTab={activeTab}
        onTabChange={setActiveTab}
        selectedYear={selectedYear}
        onYearChange={setSelectedYear}
        meta={meta}
        candidateCount={candidates?.length ?? 0}
        neighborhoodCount={neighborhoods?.length ?? 0}
        loadingYear={loadingYear}
        dataSource={dataSource}
      />

      <main className="main-content">
        <div className="container">
          {error ? (
            <div className="panel" role="alert">
              <h2 className="panel-title">Veri yükleme hatası</h2>
              <p style={{ marginTop: '8px', color: 'var(--negative)' }}>{error}</p>
            </div>
          ) : !meta || !regions || !neighborhoods || !candidates ? (
            <div className="panel">
              <h2 className="panel-title">Seçim verileri yükleniyor...</h2>
              <p className="panel-subtitle">
                GitHub deposundan {selectedYear} seçim sandık, mahalle ve aday verileri getiriliyor.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  meta={meta}
                  partiesMap={partiesMap}
                  onSelectPartyForCandidates={handleSelectPartyForCandidates}
                />
              )}
              {activeTab === 'districts' && (
                <DistrictsView
                  meta={meta}
                  partiesMap={partiesMap}
                  regions={regions}
                  neighborhoods={neighborhoods}
                  mapData={mapData}
                  candidatesMap={candidatesMap}
                  onOpenCandidate={setSelectedCandidate}
                  onOpenRegion={(reg) => {
                    setSelectedNeighborhood(null);
                    setSelectedRegion(reg);
                  }}
                  onOpenNeighborhood={(mah) => {
                    setSelectedRegion(null);
                    setSelectedNeighborhood(mah);
                  }}
                />
              )}
              {activeTab === 'regions' && (
                <RegionsView
                  selectedYear={selectedYear}
                  election={meta.election}
                  regions={regions}
                  neighborhoods={neighborhoods}
                  districts={meta.districts}
                  mapData={mapData}
                  parties={meta.parties}
                  partiesMap={partiesMap}
                  onOpenRegion={(reg) => {
                    setSelectedNeighborhood(null);
                    setSelectedRegion(reg);
                  }}
                  onOpenNeighborhood={(mah) => {
                    setSelectedRegion(null);
                    setSelectedNeighborhood(mah);
                  }}
                />
              )}
              {activeTab === 'candidates' && (
                <CandidatesView
                  selectedYear={selectedYear}
                  hasKarma={meta.election.hasKarma}
                  candidates={candidates}
                  parties={meta.parties}
                  partiesMap={partiesMap}
                  partyFilter={candPartyFilter}
                  onPartyFilterChange={setCandPartyFilter}
                  onOpenCandidate={setSelectedCandidate}
                />
              )}
              {activeTab === 'prefmap' && (
                <PreferenceMapView
                  selectedYear={selectedYear}
                  meta={meta}
                  candidates={candidates}
                  neighborhoods={neighborhoods}
                  mapData={mapData}
                  partiesMap={partiesMap}
                  candId={prefMapCandId}
                  onChangeCand={setPrefMapCandId}
                  onOpenCandidate={setSelectedCandidate}
                  onOpenNeighborhood={(mah) => {
                    setSelectedRegion(null);
                    setSelectedNeighborhood(mah);
                  }}
                />
              )}
              {activeTab === 'matrix' && (
                <DistrictMatrixView
                  selectedYear={selectedYear}
                  meta={meta}
                  candidates={candidates}
                  partiesMap={partiesMap}
                  onOpenCandidate={setSelectedCandidate}
                />
              )}
              {activeTab === 'compare' && (
                <CompareView
                  selectedYear={selectedYear}
                  meta={meta}
                  partiesMap={partiesMap}
                  regions={regions}
                  neighborhoods={neighborhoods}
                  candidates={candidates}
                  candAId={compareCandAId}
                  candBId={compareCandBId}
                  onChangeCandA={setCompareCandAId}
                  onChangeCandB={setCompareCandBId}
                  onOpenNeighborhood={(mah) => {
                    setSelectedRegion(null);
                    setSelectedNeighborhood(mah);
                  }}
                />
              )}
            </>
          )}
        </div>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <strong>KKTC Seçim Analiz Panosu</strong> · Kaynak: Yüksek Seçim Kurulu (YSK) Resmi
            Kesin Sonuçları (2009, 2013, 2018, 2022, 2026)
          </div>
          <div>
            Açık Veri Deposu:{' '}
            <a href={`https://github.com/${GITHUB_REPO}`} target="_blank" rel="noreferrer">
              github.com/{GITHUB_REPO}
            </a>
          </div>
        </div>
      </footer>

      <CandidateDrawer
        selectedYear={selectedYear}
        hasKarma={meta?.election.hasKarma ?? false}
        candidate={selectedCandidate}
        partiesMap={partiesMap}
        regionsMap={regionsMap}
        neighborhoods={neighborhoods ?? []}
        onClose={() => setSelectedCandidate(null)}
        onCompareCandidate={handleCompareCandidate}
        onShowOnMap={handleShowCandidateOnMap}
        onOpenNeighborhood={(mah) => {
          setSelectedCandidate(null);
          setSelectedRegion(null);
          setSelectedNeighborhood(mah);
        }}
      />

      <RegionDetailDrawer
        selectedYear={selectedYear}
        neighborhood={selectedNeighborhood}
        region={selectedRegion}
        parties={meta?.parties ?? []}
        partiesMap={partiesMap}
        onClose={() => {
          setSelectedNeighborhood(null);
          setSelectedRegion(null);
        }}
      />
    </div>
  );
};
export default App;
