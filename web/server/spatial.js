// Outils spatiaux + géo pour l'assistant — DuckDB en LECTURE SEULE (READ_ONLY).
// Source unique pour le proxy hydrologique documenté du Rhin (RHIN_PROXY_LINE) et
// les distances (haversine) : index.js les importe aussi (une seule définition).
// La base ne porte AUCUNE couche rivières : « le long d'un cours d'eau » n'est donc
// qu'un proxy, jamais une donnée hydro mesurée inventée.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DuckDBInstance} from '@duckdb/node-api';

const DB_PATH =
  process.env.DUCKDB_PATH ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/keplergl/data/sites.duckdb');

// Connexion DuckDB paresseuse (ouverte au premier appel ; lecture seule).
let dbPromise = null;
async function getConn() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const instance = await DuckDBInstance.create(DB_PATH, {access_mode: 'READ_ONLY'});
      const conn = await instance.connect();
      return {instance, conn};
    })();
  }
  return dbPromise;
}

function toJS(val) {
  if (typeof val === 'bigint') return Number(val);
  if (Array.isArray(val)) return val.map(toJS);
  return val;
}

async function query(sql, params) {
  const {conn} = await getConn();
  const reader = params
    ? await conn.runAndReadAll(sql, params)
    : await conn.runAndReadAll(sql);
  const columns = reader.columnNames();
  return reader.getRows().map((row) => {
    const obj = {};
    columns.forEach((col, i) => {
      obj[col] = toJS(row[i]);
    });
    return obj;
  });
}

// ── Géo (pur, sans base) — source unique importée par index.js ──────────

/**
 * Proxy hydrologique DOCUMENTÉ : la base ne contient aucune couche rivières.
 * Tracé approximatif du Rhin supérieur (Bâle → Mannheim), sommets WGS84
 * [longitude, latitude] issus de connaissances géographiques publiques. Ce n'est
 * PAS une donnée hydro mesurée : les distances sont des approximations.
 */
export const RHIN_PROXY_LINE = [
  [7.59, 47.56], // Bâle
  [7.5, 47.69], // Kembs
  [7.53, 48.02], // Neuf-Brisach
  [7.54, 48.12], // Marckolsheim
  [7.75, 48.58], // Strasbourg (rive est)
  [7.95, 48.75],
  [8.15, 48.97], // Lauterbourg
  [8.28, 49.03], // Wörth am Rhein
  [8.36, 49.22], // Germersheim
  [8.44, 49.32], // Spire
  [8.47, 49.49], // Mannheim
];

/** Distance haversine (m) entre deux points WGS84 [longitude, latitude]. */
export function haversineM(lon1, lat1, lon2, lat2) {
  const R = 6371008.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Projection équirectangulaire locale (mètres) — suffisante pour un proxy documenté.
function proj(lon, lat) {
  const mPerLat = 110540;
  const k = 111320 * Math.cos((lat * Math.PI) / 180);
  return [lon * k, lat * mPerLat];
}

/** Distance (m) d'un point au tracé proxy du Rhin (approximation équirectangulaire). */
export function distanceAuRhinM(lon, lat) {
  const [px, py] = proj(lon, lat);
  let best = Infinity;
  for (let i = 0; i < RHIN_PROXY_LINE.length - 1; i += 1) {
    const [ax, ay] = proj(...RHIN_PROXY_LINE[i]);
    const [bx, by] = proj(...RHIN_PROXY_LINE[i + 1]);
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

/** Distance (m) d'un point au segment [A, B] (couloir « entre deux localités »). */
export function distanceSegmentM(lon, lat, a, b) {
  const [px, py] = proj(lon, lat);
  const [ax, ay] = proj(...a);
  const [bx, by] = proj(...b);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// ── Requêtes (lecture seule) ─────────────────────────────────────────────

const SITE_GEO = `SELECT site_id, nom_site, commune, pays, type_site, latitude, longitude
FROM sites WHERE latitude IS NOT NULL AND longitude IS NOT NULL`;

/** Coordonnées WGS84 d'un site (paramètre lié, jamais interpolé) ; null si absent. */
export async function coordsDuSite(site_id) {
  const rows = await query(
    'SELECT latitude, longitude FROM sites WHERE site_id = $id LIMIT 1',
    {id: site_id}
  );
  const r = rows[0];
  if (!r || r.latitude == null || r.longitude == null) return null;
  return {latitude: r.latitude, longitude: r.longitude};
}

/** Sites à moins de rayon_m d'un point, triés par distance ; sans coordonnées comptés à part. */
export async function sitesAutourDe({latitude, longitude, rayon_m, limite}) {
  const rows = await query(SITE_GEO);
  const dans = [];
  for (const s of rows) {
    const d = haversineM(s.longitude, s.latitude, longitude, latitude);
    if (d <= rayon_m) dans.push({...s, distance_m: Math.round(d)});
  }
  const [{n: sansCoordonnees}] = await query(
    'SELECT COUNT(*) AS n FROM sites WHERE latitude IS NULL OR longitude IS NULL'
  );
  dans.sort((x, y) => x.distance_m - y.distance_m || String(x.site_id).localeCompare(String(y.site_id)));
  return {total: dans.length, exclus_sans_coordonnees: sansCoordonnees, sites: dans.slice(0, limite)};
}

/** Sites à moins de rayon_m du proxy documenté du Rhin (approximation, jamais mesurée). */
export async function sitesLeLongCoursEau({rayon_m, limite}) {
  const rows = await query(SITE_GEO);
  const dans = [];
  for (const s of rows) {
    const d = distanceAuRhinM(s.longitude, s.latitude);
    if (d <= rayon_m) dans.push({...s, distance_m: Math.round(d)});
  }
  dans.sort((x, y) => x.distance_m - y.distance_m || String(x.site_id).localeCompare(String(y.site_id)));
  return {
    total: dans.length,
    proxy: 'tracé approximatif du Rhin supérieur (Bâle → Mannheim) — donnée documentée, pas une mesure',
    sites: dans.slice(0, limite),
  };
}

/** Sites dans le couloir (buffer autour du segment [A, B]), triés par distance au segment. */
export async function sitesEntreLocalites({a, b, rayon_m, limite}) {
  const rows = await query(SITE_GEO);
  const dans = [];
  for (const s of rows) {
    const d = distanceSegmentM(s.longitude, s.latitude, a, b);
    if (d <= rayon_m) dans.push({...s, distance_m: Math.round(d)});
  }
  dans.sort((x, y) => x.distance_m - y.distance_m || String(x.site_id).localeCompare(String(y.site_id)));
  return {total: dans.length, sites: dans.slice(0, limite)};
}

/** Comptes de sites par période (sites distincts), par type, ou par zone (region_admin/pays). */
export async function agregerSites({groupe}) {
  if (groupe === 'periode') {
    return query(`
      SELECT p.periode AS label, COUNT(DISTINCT s.site_id) AS n
      FROM sites s JOIN phases p ON p.site_id = s.site_id
      GROUP BY p.periode ORDER BY n DESC, label`);
  }
  if (groupe === 'type') {
    return query(`
      SELECT type_site AS label, COUNT(*) AS n
      FROM sites GROUP BY type_site ORDER BY n DESC, label`);
  }
  // zone
  return query(`
    SELECT region_admin AS label, pays, COUNT(*) AS n
    FROM sites GROUP BY region_admin, pays ORDER BY n DESC, label`);
}