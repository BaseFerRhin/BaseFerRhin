import {useEffect, useMemo, useState} from 'react';
import {FiltersProvider, useFilters} from './state/FiltersContext';
import {colorForPeriode} from './theme';
import SiteMap from './components/SiteMap';
import FiltersSidebar from './components/FiltersSidebar';
import ChronologyStrip from './components/ChronologyStrip';
import SitesTable from './components/SitesTable';
import SiteDetailPanel from './components/SiteDetailPanel';
import QualityReview from './components/QualityReview';
import type {FiltersState, GeoFeature, Stats} from './types';

type View = 'explorer' | 'quality';

function matchesFilters(f: GeoFeature, filters: FiltersState): boolean {
  const p = f.properties;
  if (
    filters.periodes.length > 0 &&
    !filters.periodes.includes(p.periode as string)
  ) {
    return false;
  }
  if (filters.types.length > 0 && !filters.types.includes(p.type_site as string)) {
    return false;
  }
  if (filters.pays.length > 0 && !filters.pays.includes(p.pays as string)) {
    return false;
  }
  return true;
}

function ExplorerLayout() {
  const {filters} = useFilters();
  const [features, setFeatures] = useState<GeoFeature[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);
  const [view, setView] = useState<View>('explorer');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/sites/geojson').then((r) => r.json()),
      fetch('/api/stats').then((r) => r.json()),
    ])
      .then(([geo, statsData]) => {
        if (cancelled) return;
        setFeatures(geo.features ?? []);
        setStats(statsData);
        setLoading(false);
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredFeatures = useMemo(
    () => features.filter((f) => matchesFilters(f, filters)),
    [features, filters]
  );

  return (
    <div className="app">
      <header className="app-header">
        <span className="logo">🏺</span>
        <span className="title">BaseFerRhin</span>
        <span className="subtitle">Sites de l'âge du Fer — Rhin supérieur</span>
        <nav className="view-tabs">
          <button
            className={view === 'explorer' ? 'active' : ''}
            onClick={() => setView('explorer')}
          >
            Explorateur
          </button>
          <button
            className={view === 'quality' ? 'active' : ''}
            onClick={() => setView('quality')}
          >
            Qualité &amp; vérification
          </button>
        </nav>
        <div className="spacer" />
        {stats && (
          <div className="stats">
            <span>
              <strong>{stats.total_sites}</strong> sites
            </span>
            {stats.by_periode.slice(0, 3).map((p) => (
              <span key={p.periode}>
                {p.periode}:{' '}
                <strong style={{color: colorForPeriode(p.periode)}}>{p.count}</strong>
              </span>
            ))}
          </div>
        )}
      </header>

      {view === 'quality' ? (
        <main className="app-main review-main">
          <QualityReview />
        </main>
      ) : (
        <>
          <div className="app-body">
            <FiltersSidebar stats={stats} />
            <main className="app-main">
              {loading && <p>Chargement des sites archéologiques…</p>}
              {error && <p>Erreur de chargement : {error}</p>}
              {!loading && !error && (
                <>
                  <div className="card map-wrap">
                    <SiteMap
                      features={filteredFeatures}
                      colorMode={filters.colorMode}
                      onSiteClick={setSelectedSiteId}
                    />
                  </div>
                  <ChronologyStrip features={filteredFeatures} />
                  <SitesTable
                    features={filteredFeatures}
                    onSiteClick={setSelectedSiteId}
                    selectedSiteId={selectedSiteId}
                  />
                </>
              )}
            </main>
          </div>

          <SiteDetailPanel
            siteId={selectedSiteId}
            onClose={() => setSelectedSiteId(null)}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <FiltersProvider>
      <ExplorerLayout />
    </FiltersProvider>
  );
}