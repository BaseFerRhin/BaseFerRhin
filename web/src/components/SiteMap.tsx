import {useEffect, useRef} from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type {ColoringMode, GeoFeature} from '../types';
import {colorForPeriode, colorForType} from '../theme';

// Basemap resolution.
//
// CARTO's public raster endpoint (basemaps.cartocdn.com/dark_all) now serves
// watermarked "API KEY REQUIRED" tiles to anonymous requests, so the default
// basemap is OpenStreetMap raster — keyless and watermark-free — tinted with a
// semi-transparent dark overlay to blend with the theme. If VITE_CARTO_KEY is
// provided (web/.env.local), clean CARTO dark-matter tiles are used instead.
//
// The style is inline: it loads without any external request, so site points
// ALWAYS render even when the tile CDN is unreachable (graceful degradation:
// solid background + points).
const CARTO_KEY =
  (import.meta.env.VITE_CARTO_KEY as string | undefined)?.trim() ?? '';

function buildMapStyle(): maplibregl.StyleSpecification {
  if (CARTO_KEY) {
    return {
      version: 8,
      sources: {
        basemap: {
          type: 'raster',
          tiles: [
            `https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`,
            `https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`,
          ],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors © CARTO',
        },
      },
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: {'background-color': '#0f0f1a'},
        },
        {id: 'basemap', type: 'raster', source: 'basemap'},
      ],
    };
  }
  return {
    version: 8,
    sources: {
      basemap: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {'background-color': '#0f0f1a'},
      },
      {
        id: 'basemap',
        type: 'raster',
        source: 'basemap',
        paint: {'raster-opacity': 0.9},
      },
      // Semi-transparent dark tint over the raster so the light OSM tiles
      // blend with the dark archaeological theme.
      {
        id: 'dark-tint',
        type: 'background',
        paint: {'background-color': '#0f0f1a', 'background-opacity': 0.55},
      },
    ],
  };
}

const MAP_STYLE = buildMapStyle();
// [longitude, latitude] — Upper Rhine centre.
const CENTER: [number, number] = [7.7, 48.25];
const ZOOM = 7.5;

interface SiteMapProps {
  features: GeoFeature[];
  colorMode: ColoringMode;
  onSiteClick: (siteId: string) => void;
}

function buildData(features: GeoFeature[], colorMode: ColoringMode) {
  return {
    type: 'FeatureCollection' as const,
    features: features.map((f) => {
      const props = f.properties as Record<string, unknown>;
      const color =
        colorMode === 'type'
          ? colorForType(props.type_site as string)
          : colorForPeriode(props.periode as string);
      return {
        ...f,
        properties: {...props, color},
      };
    }),
  };
}

function tooltipHtml(props: Record<string, unknown>): string {
  const name = (props.nom_site as string) ?? '—';
  const type = (props.type_site as string) ?? '—';
  const periode = (props.periode as string) ?? '—';
  const commune = (props.commune as string) ?? '—';
  const pays = (props.pays as string) ?? '—';
  return (
    `<div class="tt-name">${name}</div>` +
    `<div class="tt-row">${type} · ${periode}</div>` +
    `<div class="tt-row">${commune} (${pays})</div>`
  );
}

export default function SiteMap({features, colorMode, onSiteClick}: SiteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const tooltipRef = useRef<maplibregl.Popup | null>(null);
  const onSiteClickRef = useRef(onSiteClick);

  // Keep the latest click callback without re-initialising the map.
  useEffect(() => {
    onSiteClickRef.current = onSiteClick;
  }, [onSiteClick]);

  // Initialise the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: CENTER,
      zoom: ZOOM,
      // OSM tile usage policy requires a visible attribution.
      attributionControl: {compact: true},
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl(), 'top-right');

    tooltipRef.current = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });

    map.on('load', () => {
      map.addSource('sites', {
        type: 'geojson',
        data: {type: 'FeatureCollection', features: []},
      });
      map.addLayer({
        id: 'sites-layer',
        type: 'circle',
        source: 'sites',
        paint: {
          'circle-radius': 6,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.85,
          'circle-stroke-width': 1,
          'circle-stroke-color': '#0f0f1a',
        },
      });

      map.on('mousemove', 'sites-layer', (e) => {
        if (!e.features?.length || !tooltipRef.current) return;
        const props = e.features[0].properties as Record<string, unknown>;
        map.getCanvas().style.cursor = 'pointer';
        tooltipRef.current
          .setLngLat(e.lngLat)
          .setHTML(tooltipHtml(props))
          .addTo(map);
      });

      map.on('mouseleave', 'sites-layer', () => {
        map.getCanvas().style.cursor = '';
        tooltipRef.current?.remove();
      });

      map.on('click', 'sites-layer', (e) => {
        if (!e.features?.length) return;
        const props = e.features[0].properties as Record<string, unknown>;
        const siteId = props.site_id as string;
        if (siteId) onSiteClickRef.current(siteId);
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Push data into the source when features or colouring mode change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const apply = () => {
      const source = map.getSource('sites') as maplibregl.GeoJSONSource | undefined;
      source?.setData(buildData(features, colorMode) as GeoJSON.FeatureCollection);
    };

    if (map.isStyleLoaded()) {
      apply();
    } else {
      map.once('load', apply);
    }
  }, [features, colorMode]);

  return <div ref={containerRef} className="map-container" />;
}