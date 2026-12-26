import {useEffect, useMemo, useRef, useState} from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {useFilters} from '../state/FiltersContext';
import {colorForType} from '../theme';
import {CENTER, MAP_STYLE, ZOOM} from './SiteMap';
import type {FiltersState, GeoFeature} from '../types';

/**
 * Onglet « Analyse spatiale » : distribution des sites de l'âge du Fer.
 * Règle du projet : DuckDB reste en LECTURE SEULE — aucune écriture.
 * Les valeurs absentes (altitude, coordonnées) sont signalées, jamais inventées.
 */

type DensityGroup = 'region' | 'periode' | 'type';

interface DensityRow {
  label: string;
  pays: string | null;
  count: number;
}

interface AltitudeBin {
  label: string;
  min: number | null;
  max: number | null;
  count: number;
}

interface HydroSite {
  site_id: string;
  nom_site: string;
  distance_m: number;
}

interface NeighborRow {
  site_id: string;
  nom_site: string;
  distance_m: number;
}

/** Même predicat de filtrage que l'explorateur (période / type / pays). */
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

function formatDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`;
}

export default function SpatialAnalysis() {
  const {filters} = useFilters();

  const [features, setFeatures] = useState<GeoFeature[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Heatmap (couche MapLibre superposable aux points).
  const [heatmapOn, setHeatmapOn] = useState(true);
  const [radius, setRadius] = useState(14);
  const [intensity, setIntensity] = useState(0.8);

  // Densité par région / période / type — croisée avec les filtres actifs.
  const [densityGroup, setDensityGroup] = useState<DensityGroup>('region');
  const [density, setDensity] = useState<{
    total_sites: number;
    rows: DensityRow[];
  } | null>(null);
  const [densityError, setDensityError] = useState<string | null>(null);

  // Altitude — répartition par tranche + sites sans altitude (signalés).
  const [altitude, setAltitude] = useState<{
    total_sites: number;
    avec_altitude: number;
    sans_altitude: number;
    bins: AltitudeBin[];
    note: string | null;
  } | null>(null);

  // Proxy hydrologique — distance au Rhin (proxy documenté).
  const [hydro, setHydro] = useState<{
    proxy: string;
    total_sites: number;
    avec_coordonnees: number;
    sans_coordonnees: number;
    sites: HydroSite[];
    sites_sans_coordonnees: {site_id: string; nom_site: string}[];
    stats: {min_m: number | null; median_m: number | null; max_m: number | null};
  } | null>(null);
  const [hydroError, setHydroError] = useState<string | null>(null);

  // Voisinage — N sites les plus proches d'un site sélectionné.
  const [neighborSiteId, setNeighborSiteId] = useState('');
  const [neighborN, setNeighborN] = useState(5);
  const [neighbors, setNeighbors] = useState<{
    site: {site_id: string; nom_site: string};
    method: string | null;
    note: string | null;
    neighbors: NeighborRow[];
  } | null>(null);
  const [neighborError, setNeighborError] = useState<string | null>(null);

  // ── Chargement des données ──────────────────────────────────────────
  useEffect(() => {
    fetch('/api/sites/geojson')
      .then((r) => r.json())
      .then((geo) => setFeatures(geo.features ?? []))
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  // Densité : recalcule quand le groupe ou les filtres actifs changent.
  useEffect(() => {
    const params = new URLSearchParams({group: densityGroup});
    if (filters.periodes.length) params.set('periodes', filters.periodes.join(','));
    if (filters.types.length) params.set('types', filters.types.join(','));
    if (filters.pays.length) params.set('pays', filters.pays.join(','));
    fetch(`/api/spatial/density?${params.toString()}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
        setDensity(data);
        setDensityError(null);
      })
      .catch((e: Error) => setDensityError(e.message));
  }, [densityGroup, filters]);

  // Altitude + proxy hydrologique : chargés une fois (lecture seule).
  useEffect(() => {
    fetch('/api/spatial/altitude')
      .then((r) => r.json())
      .then(setAltitude)
      .catch(() => setAltitude(null));
    fetch('/api/spatial/hydro')
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
        setHydro(data);
        setHydroError(null);
      })
      .catch((e: Error) => setHydroError(e.message));
  }, []);

  // Voisinage : recalculé à la sélection du site / de N.
  useEffect(() => {
    if (!neighborSiteId) {
      setNeighbors(null);
      setNeighborError(null);
      return;
    }
    const params = new URLSearchParams({
      site_id: neighborSiteId,
      n: String(neighborN),
    });
    fetch(`/api/spatial/neighbors?${params.toString()}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
        setNeighbors(data);
        setNeighborError(null);
      })
      .catch((e: Error) => setNeighborError(e.message));
  }, [neighborSiteId, neighborN]);

  // ── Carte + heatmap ─────────────────────────────────────────────────
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const filtered = useMemo(
    () => features.filter((f) => matchesFilters(f, filters)),
    [features, filters]
  );

  // Le GeoJSON émet une entité par ligne site × phase : on dédoublonne par
  // site_id pour ne compter/afficher qu'un point par site (sinon densité et
  // compteur gonflés, et clés React dupliquées dans la liste de voisinage).
  const dedupBySite = (list: GeoFeature[]): GeoFeature[] => {
    const seen = new Set<string>();
    return list.filter((f) => {
      const id = f.properties.site_id as string;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  };
  const uniqueAll = useMemo(() => dedupBySite(features), [features]);
  const uniqueFiltered = useMemo(() => dedupBySite(filtered), [filtered]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: MAP_STYLE,
      center: CENTER,
      zoom: ZOOM,
      attributionControl: {compact: true},
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl(), 'top-right');

    map.on('load', () => {
      map.addSource('sites', {
        type: 'geojson',
        data: {type: 'FeatureCollection', features: []},
      });
      // Heatmap d'abord (sous les points), puis les points en cercles.
      map.addLayer({
        id: 'heatmap',
        type: 'heatmap',
        source: 'sites',
        paint: {
          'heatmap-weight': 1,
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 6, intensity * 0.6, 10, intensity],
          'heatmap-radius': radius,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(0,0,0,0)',
            0.2, 'rgba(60,60,140,0.45)',
            0.4, 'rgba(27,158,119,0.55)',
            0.6, 'rgba(196,125,59,0.7)',
            0.8, 'rgba(217,95,2,0.85)',
            1, 'rgba(227,26,28,0.95)',
          ],
          'heatmap-opacity': 0.85,
        },
      });
      map.addLayer({
        id: 'sites-layer',
        type: 'circle',
        source: 'sites',
        paint: {
          'circle-radius': 4,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.85,
          'circle-stroke-width': 1,
          'circle-stroke-color': '#0f0f1a',
        },
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pousse les points (filtrés) dans la source.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      const source = map.getSource('sites') as maplibregl.GeoJSONSource | undefined;
      source?.setData(
        {
          type: 'FeatureCollection',
          features: uniqueFiltered.map((f) => {
            const props = f.properties as Record<string, unknown>;
            return {
              ...f,
              properties: {
                ...props,
                color: colorForType(props.type_site as string),
              },
            };
          }),
        } as GeoJSON.FeatureCollection
      );
    };
    if (map.isStyleLoaded()) {
      apply();
    } else {
      map.once('load', apply);
    }
  }, [uniqueFiltered]);

  // Rayon / intensité / visibilité de la heatmap — recalcul immédiat, sans requête.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    map.setPaintProperty('heatmap', 'heatmap-radius', radius);
    map.setPaintProperty('heatmap', 'heatmap-intensity', intensity);
    map.setLayoutProperty('heatmap', 'visibility', heatmapOn ? 'visible' : 'none');
  }, [radius, intensity, heatmapOn]);

  // La carte se redimensionne quand son conteneur change.
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => mapRef.current?.resize());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ── Rendu ───────────────────────────────────────────────────────────
  const activeFilters = [
    ...filters.periodes.map((p) => `période : ${p}`),
    ...filters.types.map((t) => `type : ${t}`),
    ...filters.pays.map((p) => `pays : ${p}`),
  ];
  const maxDensity = density ? Math.max(...density.rows.map((r) => r.count), 1) : 1;
  const maxBin = altitude ? Math.max(...altitude.bins.map((b) => b.count), 1) : 1;

  return (
    <div className="spatial">
      <div className="spatial-head">
        <h1>Analyse spatiale</h1>
        <p>
          Distribution des sites de l'âge du Fer du Rhin supérieur — densité,
          altitude, hydrologie (proxy) et voisinage. DuckDB en lecture seule :
          aucune écriture, aucune donnée inventée.
        </p>
      </div>

      {loadError && <p className="spatial-error">Erreur de chargement : {loadError}</p>}

      {/* ── Heatmap de densité ── */}
      <section className="saisie-card spatial-card">
        <h2>🔥 Heatmap de densité</h2>
        <div className="spatial-controls">
          <label className="spatial-check">
            <input
              type="checkbox"
              checked={heatmapOn}
              onChange={(e) => setHeatmapOn(e.target.checked)}
            />
            Couche densité
          </label>
          <label className="spatial-slider">
            Rayon
            <input
              type="range"
              min={4}
              max={40}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
            <span className="spatial-slider-value">{radius} px</span>
          </label>
          <label className="spatial-slider">
            Intensité
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={intensity}
              onChange={(e) => setIntensity(Number(e.target.value))}
            />
            <span className="spatial-slider-value">{intensity.toFixed(2)}</span>
          </label>
          <div className="spatial-legend">
            <span>densité faible</span>
            <span className="spatial-legend-scale" />
            <span>forte</span>
          </div>
        </div>
        <div ref={mapContainerRef} className="spatial-map" />
        <p className="spatial-hint">
          {uniqueFiltered.length} site{uniqueFiltered.length > 1 ? 's' : ''} affiché
          {uniqueFiltered.length > 1 ? 's' : ''}
          {activeFilters.length > 0 && (
            <> — filtres actifs : {activeFilters.join(' · ')}</>
          )}
          . Les points sont colorés par type de site.
        </p>
      </section>

      <div className="spatial-grid">
        {/* ── Densité par région ── */}
        <section className="saisie-card spatial-card">
          <h2>
            Densité par région
            <span className="spatial-group-switch">
              {(['region', 'periode', 'type'] as const).map((g) => (
                <button
                  key={g}
                  className={densityGroup === g ? 'on' : ''}
                  onClick={() => setDensityGroup(g)}
                >
                  {g === 'region' ? 'Région' : g === 'periode' ? 'Période' : 'Type'}
                </button>
              ))}
            </span>
          </h2>
          {densityError && <p className="spatial-error">{densityError}</p>}
          {!density && !densityError && <p className="spatial-hint">Chargement…</p>}
          {density && (
            <>
              <p className="spatial-hint">
                {density.total_sites} site{density.total_sites > 1 ? 's' : ''}
                {activeFilters.length > 0
                  ? ' (croisé avec les filtres actifs)'
                  : ' (base entière)'}
                {densityGroup === 'periode' &&
                  ' — un site peut compter dans plusieurs périodes.'}
              </p>
              <div className="spatial-bars">
                {density.rows.map((r) => (
                  <div key={`${r.label}-${r.pays ?? ''}`} className="spatial-bar-row">
                    <span className="spatial-bar-label">
                      {r.label}
                      {r.pays ? ` (${r.pays})` : ''}
                    </span>
                    <span className="spatial-bar-track">
                      <span
                        className="spatial-bar-fill"
                        style={{width: `${(r.count / maxDensity) * 100}%`}}
                      />
                    </span>
                    <span className="spatial-bar-count">{r.count}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* ── Altitude ── */}
        <section className="saisie-card spatial-card">
          <h2>Répartition par altitude</h2>
          {!altitude && <p className="spatial-hint">Chargement…</p>}
          {altitude && (
            <>
              {altitude.sans_altitude > 0 && (
                <p className="spatial-callout">
                  ⚠ {altitude.sans_altitude} site
                  {altitude.sans_altitude > 1 ? 's' : ''} sur {altitude.total_sites} sans
                  altitude renseignée — absences signalées, aucune valeur inventée.
                </p>
              )}
              <div className="spatial-bars">
                {altitude.bins.map((b) => (
                  <div key={b.label} className="spatial-bar-row">
                    <span className="spatial-bar-label">{b.label}</span>
                    <span className="spatial-bar-track">
                      <span
                        className="spatial-bar-fill"
                        style={{width: `${(b.count / maxBin) * 100}%`}}
                      />
                    </span>
                    <span className="spatial-bar-count">{b.count}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* ── Proxy hydrologique ── */}
        <section className="saisie-card spatial-card">
          <h2>Hydrologie — distance au Rhin (proxy)</h2>
          {hydroError && <p className="spatial-error">{hydroError}</p>}
          {!hydro && !hydroError && <p className="spatial-hint">Chargement…</p>}
          {hydro && (
            <>
              <p className="spatial-callout">{hydro.proxy}</p>
              <p className="spatial-hint">
                {hydro.avec_coordonnees} site{hydro.avec_coordonnees > 1 ? 's' : ''} gé
                localisé{hydro.avec_coordonnees > 1 ? 's' : ''}
                {hydro.sans_coordonnees > 0 && (
                  <>
                    {' '}
                    — {hydro.sans_coordonnees} sans coordonnées (
                    {hydro.sites_sans_coordonnees.map((s) => s.nom_site).join(', ')})
                  </>
                )}
                {hydro.stats.min_m != null && (
                  <>
                    {' '}
                    — le plus proche du Rhin : {formatDist(hydro.stats.min_m)}, médiane{' '}
                    {formatDist(hydro.stats.median_m ?? 0)}
                  </>
                )}
                .
              </p>
              <div className="spatial-scroll">
                <table className="spatial-table">
                  <thead>
                    <tr>
                      <th>Site</th>
                      <th>Distance au Rhin (proxy)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hydro.sites.map((s) => (
                      <tr key={s.site_id}>
                        <td>{s.nom_site}</td>
                        <td>{formatDist(s.distance_m)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* ── Voisinage ── */}
        <section className="saisie-card spatial-card">
          <h2>Voisinage — N sites les plus proches</h2>
          <div className="spatial-controls">
            <select
              className="spatial-select"
              value={neighborSiteId}
              onChange={(e) => setNeighborSiteId(e.target.value)}
            >
              <option value="">— Choisir un site —</option>
              {[...uniqueAll]
                .sort((a, b) =>
                  String(a.properties.nom_site).localeCompare(
                    String(b.properties.nom_site)
                  )
                )
                .map((f) => (
                  <option key={f.properties.site_id as string} value={f.properties.site_id as string}>
                    {f.properties.nom_site as string}
                  </option>
                ))}
            </select>
            <select
              className="spatial-select"
              value={neighborN}
              onChange={(e) => setNeighborN(Number(e.target.value))}
            >
              {[3, 5, 10, 20].map((n) => (
                <option key={n} value={n}>
                  {n} plus proches
                </option>
              ))}
            </select>
          </div>
          {neighborError && <p className="spatial-error">{neighborError}</p>}
          {!neighborSiteId && (
            <p className="spatial-hint">
              Sélectionnez un site pour afficher ses voisins les plus proches.
            </p>
          )}
          {neighbors && (
            <>
              {neighbors.note && <p className="spatial-callout">{neighbors.note}</p>}
              {neighbors.method && (
                <p className="spatial-hint">Distance : {neighbors.method}.</p>
              )}
              <div className="spatial-bars">
                {neighbors.neighbors.map((nb) => (
                  <div key={nb.site_id} className="spatial-bar-row">
                    <span className="spatial-bar-label">{nb.nom_site}</span>
                    <span className="spatial-bar-count">
                      {formatDist(nb.distance_m)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
