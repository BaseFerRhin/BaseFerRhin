import {useCallback, useEffect, useMemo, useState} from 'react';
import {FiltersProvider, useFilters} from './state/FiltersContext';
import {colorForPeriode} from './theme';
import SiteMap from './components/SiteMap';
import FiltersSidebar from './components/FiltersSidebar';
import ChronologyStrip from './components/ChronologyStrip';
import SitesTable from './components/SitesTable';
import SiteDetailPanel from './components/SiteDetailPanel';
import QualityReview from './components/QualityReview';
import Assistant from './components/Assistant';
import Saisie from './components/Saisie';
import SpatialAnalysis from './components/SpatialAnalysis';
import StatisticsDashboard from './components/StatisticsDashboard';
import GraphExplorer from './components/GraphExplorer';
import HelpGuide from './components/HelpGuide';
import type {FiltersState, GeoFeature, Stats} from './types';

type View = 'explorer' | 'quality' | 'saisie' | 'spatial' | 'stats' | 'graph';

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
  const {filters, applyFilters} = useFilters();
  const [features, setFeatures] = useState<GeoFeature[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);
  const [view, setView] = useState<View>('explorer');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [highlightIds, setHighlightIds] = useState<string[]>([]);
  const [focusSiteId, setFocusSiteId] = useState<string | null>(null);

  // Actions de l'assistant sur l'explorateur.
  const knownIds = useMemo(
    () => new Set(features.map((f) => f.properties.site_id as string)),
    [features]
  );
  // Un identifiant inconnu (inventé par le modèle) est ignoré : jamais de fiche 404.
  const openSite = useCallback(
    (id: string) => {
      if (!knownIds.has(id)) return;
      setSelectedSiteId(id);
      setFocusSiteId(id);
    },
    [knownIds]
  );
  const showSites = useCallback(
    (ids: string[]) => setHighlightIds(ids.filter((i) => knownIds.has(i))),
    [knownIds]
  );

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

  const selectedName = useMemo(() => {
    const f = features.find((x) => x.properties.site_id === selectedSiteId);
    return f ? (f.properties.nom_site as string) : null;
  }, [features, selectedSiteId]);

  return (
    <div className={`app${assistantOpen && view === 'explorer' ? ' assistant-open' : ''}`}>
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
          <button
            className={view === 'saisie' ? 'active' : ''}
            onClick={() => setView('saisie')}
          >
            Saisie
          </button>
          <button
            className={view === 'spatial' ? 'active' : ''}
            onClick={() => setView('spatial')}
          >
            Analyse spatiale
          </button>
          <button
            className={view === 'stats' ? 'active' : ''}
            onClick={() => setView('stats')}
          >
            Statistiques
          </button>
          <button
            className={view === 'graph' ? 'active' : ''}
            onClick={() => setView('graph')}
          >
            Graphe
          </button>

        </nav>
        <div className="spacer" />
        <button
          className="help-toggle"
          onClick={() => setHelpOpen(true)}
          title="Guide utilisateur avec copies d'écran"
        >
          ? Aide
        </button>
        {view === 'explorer' && (
          <button
            className={`assistant-toggle${assistantOpen ? ' active' : ''}`}
            onClick={() => setAssistantOpen((o) => !o)}
          >
            ✨ Assistant
          </button>
        )}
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

      {view === 'saisie' ? (
        <main className="app-main review-main">
          <Saisie />
        </main>
      ) : view === 'spatial' ? (
        <main className="app-main review-main">
          <SpatialAnalysis />
        </main>
      ) : view === 'stats' ? (
        <main className="app-main review-main">
          <StatisticsDashboard />
        </main>
      ) : view === 'graph' ? (
        <main className="app-main review-main">
          <GraphExplorer />
        </main>
      ) : view === 'quality' ? (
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
                      highlightIds={highlightIds}
                      focusSiteId={focusSiteId}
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
            {assistantOpen && (
              <Assistant
                context={{
                  selectedSiteId,
                  selectedSiteName: selectedName,
                  filters: {
                    periodes: filters.periodes,
                    types: filters.types,
                    pays: filters.pays,
                  },
                  visibleCount: filteredFeatures.length,
                }}
                onClose={() => setAssistantOpen(false)}
                knownIds={knownIds}
                showSites={showSites}
                openSite={openSite}
                applyFilters={applyFilters}
              />
            )}
          </div>

          <SiteDetailPanel
            siteId={selectedSiteId}
            onClose={() => setSelectedSiteId(null)}
          />

          {/* Menu « ? Aide » : guide utilisateur complet, lecture seule. */}
          <HelpGuide open={helpOpen} onClose={() => setHelpOpen(false)} />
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