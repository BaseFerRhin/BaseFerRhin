## ADDED Requirements

### Requirement: React explorer application

The system SHALL provide a complete archaeological site explorer as a React 18 + Vite + TypeScript application in `web/`, serving the full Dash explorer feature set (map, filters, chronology, table, detail panel) on http://localhost:3001. The application SHALL be launchable with `npm run dev` (development) and `npm start` (production build served by the Express server).

#### Scenario: Application startup

- **WHEN** running `npm run dev` inside `web/`
- **THEN** the Vite dev server serves the explorer on http://localhost:5177 (proxying `/api` to the Express server on http://localhost:3001) showing the map, filters sidebar, chronology strip, sites table and header with global stats; in production (`npm start`) the same explorer is served by Express on http://localhost:3001

#### Scenario: Dash replacement

- **WHEN** the explorer is validated
- **THEN** `src/ui/` (Dash) is marked deprecated and the README and `docs/UI.md` point to the React explorer as the main interface

### Requirement: Interactive map with MapLibre GL JS

The system SHALL display an interactive map powered by MapLibre GL JS with a native GeoJSON circle layer, centered on the Upper Rhine (48.25°N, 7.7°E, zoom 7.5), using a free CARTO dark-matter style or OSM tiles without any API key. Each site SHALL be rendered as a point colored according to the active coloring mode (site type or period) using the defined palettes. The map SHALL support zoom, pan and hover.

#### Scenario: Map rendering with data

- **WHEN** the explorer loads with site data from the API
- **THEN** all geolocated sites are plotted as points on the map, colored by the active coloring mode

#### Scenario: Hover tooltip

- **WHEN** the user hovers over a site point
- **THEN** a tooltip displays the site name, type, period, commune and country

#### Scenario: Click opens detail

- **WHEN** the user clicks a site point on the map
- **THEN** the site detail panel opens showing the full site record

### Requirement: Filters

The system SHALL provide a filters sidebar with: a multi-select period filter, a multi-select site type filter, a country checklist (FR, DE, CH), and a radio control to color the map by site type or by period. Changing any filter SHALL update the map, the chronology strip and the sites table synchronously.

#### Scenario: Type filter

- **WHEN** the user selects "nécropole" in the site type filter
- **THEN** only nécropole sites are displayed on the map, counted in the chronology and listed in the table

#### Scenario: Country filter

- **WHEN** the user unchecks "DE" in the country checklist
- **THEN** all sites with country DE are removed from the map, chronology and table

#### Scenario: Coloring mode

- **WHEN** the user switches the coloring radio from "type" to "période"
- **THEN** map points are recolored using the period palette (Hallstatt `#D95F02`, La Tène `#1B9E77`, transition `#7570B3`, indéterminé `#999999`)

### Requirement: Chronology strip

The system SHALL display a chronological strip with horizontal bars for the Iron Age sub-periods (Ha C, Ha D, LT A, LT B, LT C, LT D), bar widths proportional to sub-period duration, colors distinguishing Hallstatt from La Tène, and a site count annotation per sub-period reflecting the current filters.

#### Scenario: Chronology with data

- **WHEN** the explorer loads
- **THEN** the strip displays one bar per sub-period with the count of sites currently matching the filters

#### Scenario: Chronology follows filters

- **WHEN** the user activates a period filter
- **THEN** the sub-period counts in the strip update accordingly

### Requirement: Sites table

The system SHALL display a sortable and filterable table of sites with columns name, type, period, commune and country, paginated at 12 rows per page. Clicking a row SHALL open the site detail panel.

#### Scenario: Table sorting

- **WHEN** the user clicks the "nom_site" column header
- **THEN** the table rows are reordered by site name

#### Scenario: Row click opens detail

- **WHEN** the user clicks a table row
- **THEN** the detail panel opens for that site

### Requirement: Site detail panel

The system SHALL provide a side detail panel (offcanvas, ~380px) opened by a map point click or a table row click. It SHALL display all site fields: name, variants, type, commune, country, L93 coordinates, precision, description, surface, altitude, excavation status, external identifiers, phases (period, sub-period, datation) and bibliographic sources with cleaned references.

#### Scenario: Detail display

- **WHEN** the user opens the detail of a site with phases and sources
- **THEN** the panel shows every site field plus the list of phases and the cleaned source references

### Requirement: Archaeological dark theme

The system SHALL apply the existing archaeological dark theme: background `#0f0f1a`, surface `#16182d`, borders `#2a2d50`, bronze accent `#C47D3B`, Inter font. Site type colors SHALL follow the defined palette: oppidum `#E31A1C`, habitat `#1F78B4`, nécropole `#6A3D9A`, dépôt `#FF7F00`, sanctuaire `#33A02C`, atelier `#B15928`, tumulus `#FB9A99`, voie `#A6CEE3`, indéterminé `#B2DF8A`.

#### Scenario: Theme application

- **WHEN** the explorer loads
- **THEN** the background is `#0f0f1a`, surfaces use `#16182d`, and map point colors match the TypeSite palette

### Requirement: Data access via REST API

The system SHALL consume site data exclusively through a REST API served by an Express server backed by DuckDB, exposing at least: `GET /api/sites`, `GET /api/sites/geojson`, `GET /api/stats`, `GET /api/phases`, `GET /api/sources` and `GET /api/site/:siteId`. The DuckDB file SHALL be generated from `data/processed/VALIDATE.json` by the existing `build_duckdb.py` script.

#### Scenario: Geojson consumption

- **WHEN** the explorer starts
- **THEN** it fetches `GET /api/sites/geojson` and renders the returned FeatureCollection on the map

#### Scenario: Site detail fetch

- **WHEN** the detail panel opens for a site
- **THEN** the explorer fetches `GET /api/site/:siteId` and renders the site with its phases and sources