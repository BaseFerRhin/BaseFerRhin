import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {DuckDBInstance} from '@duckdb/node-api';
import {
  chat as assistantChat,
  health as assistantHealth,
  generateSuggestions,
  DEFAULT_MODEL as ASSISTANT_DEFAULT_MODEL,
} from './assistant.js';
import {graphHealth, graphSubgraph, graphNeighbors, graphAll} from './graph.js';
import {
  submitSaisie,
  runImport,
  toGeoJson,
  toCsv,
  toJson,
} from './saisie.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// DuckDB returns BigInt for integers — make JSON.stringify handle them
BigInt.prototype.toJSON = function () {
  return Number(this);
};

// ── DuckDB connection ────────────────────────────────────────────────
// Shared database produced by src/keplergl/scripts/build_duckdb.py.
// Override with DUCKDB_PATH if the database lives elsewhere.
const DB_PATH =
  process.env.DUCKDB_PATH ||
  path.resolve(__dirname, '../../src/keplergl/data/sites.duckdb');
const instance = await DuckDBInstance.create(DB_PATH, {access_mode: 'READ_ONLY'});
const conn = await instance.connect();

function toJS(val) {
  if (typeof val === 'bigint') return Number(val);
  if (Array.isArray(val)) return val.map(toJS);
  return val;
}

async function query(sql) {
  const reader = await conn.runAndReadAll(sql);
  const columns = reader.columnNames();
  const rows = reader.getRows();
  return rows.map((row) => {
    const obj = {};
    columns.forEach((col, i) => {
      obj[col] = toJS(row[i]);
    });
    return obj;
  });
}

// ── API Routes ───────────────────────────────────────────────────────

app.get('/api/sites', async (_req, res) => {
  try {
    const rows = await query(`
      SELECT s.*, p.periode, p.sous_periode, p.phase_id,
             p.datation_debut, p.datation_fin
      FROM sites s
      LEFT JOIN phases p ON s.site_id = p.site_id
      ORDER BY s.nom_site
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

app.get('/api/sites/geojson', async (_req, res) => {
  try {
    const rows = await query(`
      SELECT s.site_id, s.nom_site, s.commune, s.pays, s.region_admin,
             s.latitude, s.longitude, s.precision_loc, s.type_site,
             s.description, s.surface_m2, s.altitude_m,
             p.periode, p.sous_periode,
             (SELECT COUNT(*) FROM sources src WHERE src.site_id = s.site_id) AS sources_count
      FROM sites s
      LEFT JOIN phases p ON s.site_id = p.site_id
      WHERE s.latitude IS NOT NULL AND s.longitude IS NOT NULL
      ORDER BY s.nom_site
    `);

    const features = rows.map((r) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [Number(r.longitude), Number(r.latitude)],
      },
      properties: {
        site_id: r.site_id,
        nom_site: r.nom_site,
        commune: r.commune,
        pays: r.pays,
        region_admin: r.region_admin,
        precision_localisation: r.precision_loc,
        type_site: r.type_site,
        description: r.description,
        surface_m2: r.surface_m2 ? Number(r.surface_m2) : null,
        altitude_m: r.altitude_m ? Number(r.altitude_m) : null,
        periode: r.periode,
        sous_periode: r.sous_periode,
        sources_count: Number(r.sources_count),
      },
    }));

    res.json({type: 'FeatureCollection', features});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

app.get('/api/phases', async (_req, res) => {
  try {
    const rows = await query('SELECT * FROM phases ORDER BY site_id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

app.get('/api/sources', async (_req, res) => {
  try {
    const rows = await query('SELECT * FROM sources ORDER BY site_id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

app.get('/api/stats', async (_req, res) => {
  try {
    const totals = await query('SELECT COUNT(*) as n FROM sites');
    const types = await query(
      'SELECT type_site, COUNT(*) as n FROM sites GROUP BY type_site ORDER BY n DESC'
    );
    const periodes = await query(
      'SELECT periode, COUNT(*) as n FROM phases GROUP BY periode ORDER BY n DESC'
    );
    const pays = await query(
      'SELECT pays, COUNT(*) as n FROM sites GROUP BY pays ORDER BY n DESC'
    );
    const regions = await query(
      'SELECT region_admin, pays, COUNT(*) as n FROM sites GROUP BY region_admin, pays ORDER BY n DESC, region_admin'
    );
    res.json({
      total_sites: Number(totals[0].n),
      by_type: types.map((r) => ({type_site: r.type_site, count: Number(r.n)})),
      by_periode: periodes.map((r) => ({periode: r.periode, count: Number(r.n)})),
      by_pays: pays.map((r) => ({pays: r.pays, count: Number(r.n)})),
      by_region: regions.map((r) => ({
        region_admin: r.region_admin,
        pays: r.pays,
        count: Number(r.n),
      })),
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

app.get('/api/site/:siteId', async (req, res) => {
  try {
    const id = req.params.siteId.replace(/'/g, "''");
    const sites = await query(`SELECT * FROM sites WHERE site_id = '${id}'`);
    if (!sites.length) return res.status(404).json({error: 'Site non trouvé'});
    const phases = await query(`SELECT * FROM phases WHERE site_id = '${id}'`);
    const sources = await query(`SELECT * FROM sources WHERE site_id = '${id}'`);

    // Attach verification metadata (CAG notices, geo, ArkeoGIS) when available.
    let verification = null;
    try {
      const vf = path.join(DATA_OUTPUT, 'verification_report.json');
      if (fs.existsSync(vf)) {
        const v = JSON.parse(fs.readFileSync(vf, 'utf-8'));
        const entry = (v.sites || []).find((s) => s.site_id === id);
        if (entry) verification = entry;
      }
    } catch {
      /* optional — degrade silently */
    }

    res.json({...sites[0], phases, sources, verification});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// ── Quality / verification review + audit trail ──────────────────────
// Read-only JSON reports produced by `python -m src.quality --review`.
const DATA_OUTPUT = process.env.DATA_OUTPUT || path.resolve(__dirname, '../../data/output');

function readJsonReport(fileName, res) {
  const file = path.join(DATA_OUTPUT, fileName);
  if (!fs.existsSync(file)) {
    res.status(404).json({
      error: `Rapport ${fileName} absent — lancez « python -m src.quality --review »`,
    });
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (err) {
    res.status(500).json({error: err.message});
    return null;
  }
}

app.get('/api/review', (_req, res) => {
  const data = readJsonReport('review_report.json', res);
  if (data) res.json(data);
});

app.get('/api/audit-trail', (_req, res) => {
  const data = readJsonReport('audit_trail.json', res);
  if (data) res.json(data);
});

// ── Correction workflow (auditable, no live DB mutation) ─────────────
// Records a proposed correction into corrections.json and appends it to the
// audit trail (status "proposée"). The authoritative DuckDB is never mutated
// from here; applying corrections is a separate deterministic step.
const CORRECTIONS_FILE = path.join(DATA_OUTPUT, 'corrections.json');

function readJsonArray(file) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    /* fall through */
  }
  return [];
}

app.post('/api/correction', async (req, res) => {
  try {
    const {site_id, category, field, after, note, based_on} = req.body || {};
    if (!site_id || !field || after == null) {
      return res
        .status(400)
        .json({error: 'site_id, field et after sont requis'});
    }

    // Capture the "before" value from the authoritative store when possible.
    let before = null;
    const safeId = String(site_id).replace(/'/g, "''");
    if (field === 'coordonnées') {
      const rows = await query(
        `SELECT x_l93, y_l93 FROM sites WHERE site_id = '${safeId}'`
      );
      if (rows.length && rows[0].x_l93 != null && rows[0].y_l93 != null) {
        before = `x=${Math.round(rows[0].x_l93)}, y=${Math.round(rows[0].y_l93)}`;
      }
    } else if (['x_l93', 'y_l93', 'latitude', 'longitude'].includes(field)) {
      const rows = await query(
        `SELECT ${field} FROM sites WHERE site_id = '${safeId}'`
      );
      if (rows.length) before = rows[0][field];
    }

    const record = {
      site_id,
      category: category || null,
      field,
      before,
      after,
      note: note || null,
      based_on: based_on || null,
      status: 'proposée',
      date: new Date().toISOString(),
    };

    const corrections = readJsonArray(CORRECTIONS_FILE);
    corrections.push(record);
    fs.writeFileSync(CORRECTIONS_FILE, JSON.stringify(corrections, null, 2));

    // Append to the audit trail as a proposed modification.
    const trailFile = path.join(DATA_OUTPUT, 'audit_trail.json');
    if (fs.existsSync(trailFile)) {
      const trail = JSON.parse(fs.readFileSync(trailFile, 'utf-8'));
      trail.modifications.push({
        action: `correction:${field}`,
        site_id,
        before: before == null ? null : String(before),
        after: String(after),
        status: 'proposée',
      });
      fs.writeFileSync(trailFile, JSON.stringify(trail, null, 2));
    }

    res.json({ok: true, corrections: corrections.length});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// ── Guide utilisateur (lecture seule) ─────────────────────────────────
// Le guide est un document Markdown (docs/guide.md) + ses captures
// (docs/guide/). Servi au menu « ? Aide » de l'application : aucune écriture.
const GUIDE_MD = path.resolve(__dirname, '../../docs/guide.md');
const GUIDE_ASSETS = path.resolve(__dirname, '../../docs/guide');

app.get('/api/guide', (_req, res) => {
  if (!fs.existsSync(GUIDE_MD)) {
    return res.status(404).json({error: 'Guide absent (docs/guide.md)'});
  }
  res.type('text/markdown; charset=utf-8').send(fs.readFileSync(GUIDE_MD, 'utf-8'));
});

app.use('/guide-assets', express.static(GUIDE_ASSETS));

// ── Assistant (Ollama qwen + graphe Neo4j) ───────────────────────────
// Flux de conversation (AI SDK) et santé des dépendances, sans appel au modèle.
app.post('/api/assistant/chat', assistantChat);
app.get('/api/assistant/health', async (_req, res) => {
  try {
    res.json(await assistantHealth());
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// POST /api/suggest — suggestions de données par l'assistant (Ollama).
// LECTURE SEULE : la ligne brute (DuckDB) + les références de vérification ne
// servent que de sources au modèle. Rien n'est écrit ici : une suggestion
// n'est enregistrée que si l'utilisateur la valide via POST /api/correction
// (circuit audité, statut « proposée »). Aucune donnée inventée.
app.post('/api/suggest', async (req, res) => {
  try {
    const {site_id, question, model} = req.body || {};
    if (!site_id) return res.status(400).json({error: 'site_id requis'});
    const safeId = String(site_id).replace(/'/g, "''");
    const sites = await query(`SELECT * FROM sites WHERE site_id = '${safeId}'`);
    if (!sites.length) {
      return res.status(404).json({error: 'Site non trouvé dans DuckDB'});
    }
    const phases = await query(`SELECT * FROM phases WHERE site_id = '${safeId}'`);
    const sources = await query(`SELECT * FROM sources WHERE site_id = '${safeId}'`);

    // Références de vérification croisée (rapport lecture seule ; le texte
    // intégral des notices est exclu pour alléger le contexte du modèle).
    let references = [];
    try {
      const vf = path.join(DATA_OUTPUT, 'verification_report.json');
      if (fs.existsSync(vf)) {
        const v = JSON.parse(fs.readFileSync(vf, 'utf-8'));
        const entry = (v.sites || []).find((s) => s.site_id === site_id);
        references = (entry?.references ?? []).map((r) => ({
          kind: r.kind,
          label: r.label,
          file: r.file,
          distance_m: r.distance_m,
          metadata: r.metadata ?? null,
        }));
      }
    } catch {
      /* optionnel — dégradation silencieuse */
    }

    const usedModel =
      typeof model === 'string' && model ? model : ASSISTANT_DEFAULT_MODEL;
    const {suggestions} = await generateSuggestions(
      {
        site: sites[0],
        phases,
        sources,
        references,
        question: question ?? null,
      },
      usedModel
    );
    res.json({
      ok: true,
      site_id,
      modele: usedModel,
      suggestions,
      note:
        "Suggestions étayées par les sources seules — l'assistant n'écrit rien ; " +
        'valider une suggestion enregistre une correction proposée (audit).',
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// ── Saisie de données (propositions auditées, DuckDB en lecture seule) ──
// Nouvelle fiche de site : proposition dans site_proposals.json + piste d'audit.
app.post('/api/saisie', (req, res) => {
  try {
    const {site, phases, sources, provenance} = req.body || {};
    const result = submitSaisie({site, phases, sources, provenance});
    if (!result.ok) return res.status(400).json({error: result.errors.join(' ; ')});
    res.json({ok: true, proposal_id: result.proposal_id});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// Import d'un fichier (CSV / GeoJSON / JSON) : validation puis propositions.
app.post('/api/import', (req, res) => {
  try {
    const {content, filename, provenance} = req.body || {};
    if (!content) return res.status(400).json({error: 'content requis'});
    const result = runImport({content, filename, provenance});
    if (!result.ok) return res.status(400).json({error: result.error});
    res.json(result);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// Export en lecture seule des sites (GeoJSON / CSV / JSON), périmètre all ou filtered.
app.get('/api/export', async (req, res) => {
  try {
    const format = (req.query.format || 'geojson').toLowerCase();
    const scope = (req.query.scope || 'all').toLowerCase();
    const periodes = splitList(req.query.periodes);
    const types = splitList(req.query.types);
    const pays = splitList(req.query.pays);

    const where = [];
    if (scope === 'filtered') {
      if (periodes.length) where.push(`p.periode IN (${sqlList(periodes)})`);
      if (types.length) where.push(`s.type_site IN (${sqlList(types)})`);
      if (pays.length) where.push(`s.pays IN (${sqlList(pays)})`);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(`
      SELECT s.site_id, s.nom_site, s.commune, s.pays, s.region_admin,
             s.type_site, s.latitude, s.longitude, p.periode
      FROM sites s
      LEFT JOIN phases p ON s.site_id = p.site_id
      ${clause}
      ORDER BY s.nom_site
    `);

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="sites.csv"');
      return res.send(toCsv(rows));
    }
    if (format === 'json') {
      res.setHeader('Content-Disposition', 'attachment; filename="sites.json"');
      return res.json(toJson(rows));
    }
    res.setHeader('Content-Disposition', 'attachment; filename="sites.geojson"');
    res.json(toGeoJson(rows));
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

function splitList(v) {
  if (!v) return [];
  return String(v).split(',').map((s) => s.trim()).filter(Boolean);
}
function sqlList(arr) {
  return arr.map((s) => `'${s.replace(/'/g, "''")}'`).join(', ');
}

// ── Analyse spatiale (LECTURE SEULE) ─────────────────────────────────
// Agrégations spatiales sur DuckDB : densité, altitude, proxy hydrologique,
// voisinage. Aucune écriture dans la base (règle du projet) ; les valeurs
// absentes sont signalées, jamais inventées.

/**
 * Proxy hydrologique DOCUMENTÉ : la base ne contient aucune couche rivières.
 * RHIN_PROXY_LINE est une approximation grossière du tracé du Rhin supérieur
 * (Bâle → Mannheim), sommets WGS84 [longitude, latitude] issus de connaissances
 * géographiques publiques. Ce n'est PAS une donnée hydro mesurée : les distances
 * calculées sont des approximations, affichées comme telles dans l'UI.
 */
const RHIN_PROXY_LINE = [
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
function haversineM(lon1, lat1, lon2, lat2) {
  const R = 6371008.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Distance (m) d'un point WGS84 au tracé proxy du Rhin (RHIN_PROXY_LINE).
 * Approximation équirectangulaire — suffisante pour un proxy documenté.
 */
function distanceAuRhinM(lon, lat) {
  const mPerLat = 110540;
  const k = 111320 * Math.cos((lat * Math.PI) / 180); // m par degré de longitude
  const px = lon * k;
  const py = lat * mPerLat;
  let best = Infinity;
  for (let i = 0; i < RHIN_PROXY_LINE.length - 1; i += 1) {
    const [x1, y1] = RHIN_PROXY_LINE[i];
    const [x2, y2] = RHIN_PROXY_LINE[i + 1];
    const ax = x1 * k;
    const ay = y1 * mPerLat;
    const bx = x2 * k;
    const by = y2 * mPerLat;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    best = Math.min(best, Math.hypot(px - cx, py - cy));
  }
  return best;
}

// GET /api/spatial/density?group=region|periode|type[&periodes=&types=&pays=]
// Comptage de sites par région administrative (region_admin/pays), période ou
// type, trié par densité décroissante. Lecture seule ; filtres optionnels
// (période/type/pays) pour croiser avec les filtres actifs de l'explorateur.
app.get('/api/spatial/density', async (req, res) => {
  try {
    const group = String(req.query.group || 'region').toLowerCase();
    if (!['region', 'periode', 'type'].includes(group)) {
      return res.status(400).json({
        error: "group doit valoir « region », « periode » ou « type »",
      });
    }
    const periodes = splitList(req.query.periodes);
    const types = splitList(req.query.types);
    const pays = splitList(req.query.pays);

    const where = [];
    if (group === 'periode') {
      if (periodes.length) where.push(`p.periode IN (${sqlList(periodes)})`);
    } else if (periodes.length) {
      where.push(
        `EXISTS (SELECT 1 FROM phases ph WHERE ph.site_id = s.site_id AND ph.periode IN (${sqlList(periodes)}))`
      );
    }
    if (types.length) where.push(`s.type_site IN (${sqlList(types)})`);
    if (pays.length) where.push(`s.pays IN (${sqlList(pays)})`);
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const join =
      group === 'periode' ? 'JOIN phases p ON p.site_id = s.site_id' : '';

    let rows;
    if (group === 'region') {
      rows = await query(`
        SELECT s.region_admin AS label, s.pays, COUNT(*) AS n
        FROM sites s
        ${clause}
        GROUP BY s.region_admin, s.pays
        ORDER BY n DESC, label
      `);
    } else if (group === 'periode') {
      rows = await query(`
        SELECT p.periode AS label, COUNT(DISTINCT s.site_id) AS n
        FROM sites s
        ${join}
        ${clause}
        GROUP BY p.periode
        ORDER BY n DESC, label
      `);
    } else {
      rows = await query(`
        SELECT s.type_site AS label, COUNT(*) AS n
        FROM sites s
        ${clause}
        GROUP BY s.type_site
        ORDER BY n DESC, label
      `);
    }

    const totals = await query(`
      SELECT COUNT(DISTINCT s.site_id) AS n
      FROM sites s
      ${join}
      ${clause}
    `);

    res.json({
      group,
      total_sites: Number(totals[0].n),
      filters: {periodes, types, pays},
      rows: rows.map((r) => ({
        label: r.label,
        pays: r.pays ?? null,
        count: Number(r.n),
      })),
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// GET /api/spatial/altitude
// Répartition des sites par tranche d'altitude (pas de 100 m). Les sites sans
// altitude sont EXPLICITEMENT signalés (compte dédié) — aucune valeur inventée.
app.get('/api/spatial/altitude', async (_req, res) => {
  try {
    const rows = await query(
      'SELECT altitude_m FROM sites WHERE altitude_m IS NOT NULL'
    );
    const totals = await query('SELECT COUNT(*) AS n FROM sites');
    const total = Number(totals[0].n);
    const avec = rows.length;

    const bins = [];
    const push = (label, min, max) => bins.push({label, min, max, count: 0});
    if (rows.some((r) => Number(r.altitude_m) < 0)) push('< 0 m', null, 0);
    for (let min = 0; min < 1000; min += 100) {
      push(`${min}–${min + 100} m`, min, min + 100);
    }
    push('≥ 1 000 m', 1000, null);
    for (const r of rows) {
      const a = Number(r.altitude_m);
      const bin = bins.find(
        (b) =>
          (b.min === null || a >= b.min) && (b.max === null || a < b.max)
      );
      if (bin) bin.count += 1;
    }

    res.json({
      total_sites: total,
      avec_altitude: avec,
      sans_altitude: total - avec,
      bins,
      note:
        avec === 0
          ? "Aucun site de la base ne dispose d'une altitude renseignée — les absences sont signalées, aucune valeur n'est inventée."
          : null,
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// GET /api/spatial/hydro
// Distance de chaque site au Rhin — PROXY documenté (voir RHIN_PROXY_LINE) :
// la base ne contient aucune donnée hydrologique ; aucune n'est inventée.
// Les sites sans coordonnées sont explicitement signalés.
app.get('/api/spatial/hydro', async (_req, res) => {
  try {
    const rows = await query(`
      SELECT site_id, nom_site, latitude, longitude
      FROM sites
      WHERE latitude IS NOT NULL AND longitude IS NOT NULL
    `);
    const sites = rows.map((r) => ({
      site_id: r.site_id,
      nom_site: r.nom_site,
      distance_m: Math.round(
        distanceAuRhinM(Number(r.longitude), Number(r.latitude))
      ),
    }));
    sites.sort((a, b) => a.distance_m - b.distance_m);

    const sans = await query(`
      SELECT site_id, nom_site
      FROM sites
      WHERE latitude IS NULL OR longitude IS NULL
    `);

    const distances = sites.map((s) => s.distance_m);
    const median = distances.length
      ? distances.length % 2
        ? distances[(distances.length - 1) / 2]
        : Math.round(
            (distances[distances.length / 2 - 1] +
              distances[distances.length / 2]) /
              2
          )
      : null;

    res.json({
      proxy:
        "Distance au Rhin — proxy documenté : la base ne contient aucune couche hydrologique. " +
        "La distance est calculée vis-à-vis d'une approximation grossière du tracé du Rhin supérieur " +
        "(Bâle → Mannheim, sommets WGS84 documentés dans server/index.js). " +
        "Ce n'est pas une donnée hydro mesurée.",
      total_sites: sites.length + sans.length,
      avec_coordonnees: sites.length,
      sans_coordonnees: sans.length,
      sites,
      sites_sans_coordonnees: sans.map((r) => ({
        site_id: r.site_id,
        nom_site: r.nom_site,
      })),
      stats: {
        min_m: distances.length ? Math.min(...distances) : null,
        median_m: median,
        max_m: distances.length ? Math.max(...distances) : null,
      },
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// GET /api/spatial/neighbors?site_id=&n=
// N sites les plus proches d'un site + distance. Distance en Lambert-93
// (x_l93/y_l93, projection métrique) si disponible, sinon haversine WGS84.
// Lecture seule ; le site lui-même est exclu.
app.get('/api/spatial/neighbors', async (req, res) => {
  try {
    const id = String(req.query.site_id || '').replace(/'/g, "''");
    if (!id) return res.status(400).json({error: 'site_id requis'});
    const nRaw = parseInt(req.query.n, 10);
    const n = Number.isFinite(nRaw) ? Math.min(Math.max(nRaw, 1), 50) : 5;

    const target = await query(`
      SELECT site_id, nom_site, x_l93, y_l93, latitude, longitude
      FROM sites
      WHERE site_id = '${id}'
    `);
    if (!target.length) {
      return res.status(404).json({error: 'Site non trouvé'});
    }
    const t = target[0];

    const candidates = await query(`
      SELECT site_id, nom_site, x_l93, y_l93, latitude, longitude
      FROM sites
      WHERE site_id <> '${id}'
    `);

    const useL93 = t.x_l93 != null && t.y_l93 != null;
    const useWgs = t.latitude != null && t.longitude != null;
    let neighbors = [];
    let method = null;
    if (useL93 || useWgs) {
      method = useL93
        ? 'Lambert-93 (EPSG:2154) — distance euclidienne en mètres'
        : 'haversine WGS84';
      neighbors = candidates
        .map((r) => {
          let d = null;
          if (useL93 && r.x_l93 != null && r.y_l93 != null) {
            d = Math.hypot(
              Number(t.x_l93) - Number(r.x_l93),
              Number(t.y_l93) - Number(r.y_l93)
            );
          } else if (
            useWgs &&
            r.latitude != null &&
            r.longitude != null
          ) {
            d = haversineM(
              Number(t.longitude),
              Number(t.latitude),
              Number(r.longitude),
              Number(r.latitude)
            );
          }
          return {
            site_id: r.site_id,
            nom_site: r.nom_site,
            distance_m: d == null ? null : Math.round(d),
          };
        })
        .filter((r) => r.distance_m != null)
        .sort((a, b) => a.distance_m - b.distance_m)
        .slice(0, n);
    }

    res.json({
      site: {site_id: t.site_id, nom_site: t.nom_site},
      n,
      method,
      neighbors,
      note:
        method == null
          ? "Ce site ne dispose d'aucune coordonnée : aucune distance n'est calculée (rien n'est inventé)."
          : null,
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// ── Tableau de bord statistique (LECTURE SEULE) ───────────────────────
// Agrégations additionnelles pour l'onglet « Statistiques ». DuckDB n'est
// jamais muté ; les valeurs absentes sont comptées et signalées, jamais
// inventées.

// GET /api/stats/sources
// Richesse en sources : distribution du nombre de sources bibliographiques
// par site (table sources). Lecture seule.
app.get('/api/stats/sources', async (_req, res) => {
  try {
    const totals = await query(`
      SELECT
        (SELECT COUNT(*) FROM sites)  AS total_sites,
        (SELECT COUNT(*) FROM sources) AS total_sources
    `);
    const perSite = await query(`
      SELECT s.site_id, s.nom_site,
             (SELECT COUNT(*) FROM sources src WHERE src.site_id = s.site_id) AS n
      FROM sites s
      ORDER BY s.nom_site
    `);

    // Histogramme : « 0 », « 1 », … comptes exacts jusqu'à 5, puis tranches.
    const counts = perSite.map((r) => Number(r.n));
    const exact = [0, 1, 2, 3, 4, 5].map((k) => ({
      label: String(k),
      min: k,
      max: k,
      count: counts.filter((c) => c === k).length,
    }));
    const buckets = [
      {label: '6–10', min: 6, max: 10},
      {label: '11–20', min: 11, max: 20},
      {label: '21 et plus', min: 21, max: null},
    ];
    const grouped = buckets.map((b) => ({
      ...b,
      count: counts.filter(
        (c) => c >= b.min && (b.max === null || c <= b.max)
      ).length,
    }));

    const sorted = [...counts].sort((a, b) => a - b);
    const median = sorted.length
      ? sorted.length % 2
        ? sorted[(sorted.length - 1) / 2]
        : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : null;

    res.json({
      total_sites: Number(totals[0].total_sites),
      total_sources: Number(totals[0].total_sources),
      sites_avec_source: counts.filter((c) => c >= 1).length,
      distribution: [...exact, ...grouped],
      stats: {
        min: sorted.length ? sorted[0] : null,
        median,
        max: sorted.length ? sorted[sorted.length - 1] : null,
        moyenne: sorted.length
          ? Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 10) /
            10
          : null,
      },
      sites: perSite.map((r) => ({
        site_id: r.site_id,
        nom_site: r.nom_site,
        sources_count: Number(r.n),
      })),
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// GET /api/stats/quality
// Indicateurs de qualité dérivés — calculés sur l'état FIGÉ de DuckDB (les
// corrections proposées mais non appliquées n'y sont PAS reflétées). Chaque
// métrique porte son dénombrement : numérateur / dénominateur.
//   • géolocalisé : sites avec latitude ET longitude non nulles ;
//   • daté        : sites avec au moins une phase dont datation_debut ou
//                   datation_fin est non nulle ;
//   • avec source : sites avec au moins une source bibliographique.
app.get('/api/stats/quality', async (_req, res) => {
  try {
    const totals = await query(`
      SELECT
        (SELECT COUNT(*) FROM sites) AS total_sites,
        (SELECT COUNT(*) FROM sites
          WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS geolocalises,
        (SELECT COUNT(DISTINCT site_id) FROM phases
          WHERE datation_debut IS NOT NULL OR datation_fin IS NOT NULL) AS dates,
        (SELECT COUNT(DISTINCT site_id) FROM sources) AS avec_source
    `);
    const t = totals[0];
    const total = Number(t.total_sites);
    const pct = (n) =>
      total > 0 ? Math.round((Number(n) / total) * 1000) / 10 : null;

    res.json({
      total_sites: total,
      note:
        'Indicateurs calculés sur l’état figé de DuckDB — les corrections ' +
        'proposées mais non appliquées n’y sont pas reflétées.',
      indicateurs: [
        {
          cle: 'geolocalise',
          label: 'Sites géolocalisés',
          formule:
            'sites avec latitude ET longitude non nulles / total des sites',
          numerateur: Number(t.geolocalises),
          denominateur: total,
          pourcentage: pct(t.geolocalises),
        },
        {
          cle: 'date',
          label: 'Sites datés',
          formule:
            'sites avec au moins une phase dont datation_debut ou datation_fin est non nulle / total des sites',
          numerateur: Number(t.dates),
          denominateur: total,
          pourcentage: pct(t.dates),
        },
        {
          cle: 'avec_source',
          label: 'Sites avec au moins une source',
          formule: 'sites avec ≥ 1 source bibliographique / total des sites',
          numerateur: Number(t.avec_source),
          denominateur: total,
          pourcentage: pct(t.avec_source),
        },
      ],
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// ── Explorateur de graphe (Neo4j — LECTURE SEULE) ──────────────────────
// Navigation du voisinage (sites ↔ phases ↔ sources ↔ références ↔ vocabulaires)
// du graphe dédié data/neo4j. Aucune écriture : seules des requêtes
// MATCH/RETURN sont exécutées (garde dans server/graph.js). Pas de Cypher
// libre exposé au front — uniquement la navigation par voisinage.
app.get('/api/graph/health', async (_req, res) => {
  try {
    res.json(await graphHealth());
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// GET /api/graph/subgraph?site_id=&depth= — sous-graphe d'un site + voisins
// (profondeur 1–2), en lecture seule.
app.get('/api/graph/subgraph', async (req, res) => {
  try {
    const id = String(req.query.site_id || '');
    if (!id) return res.status(400).json({error: 'site_id requis'});
    const result = await graphSubgraph(id, req.query.depth);
    if (!result.found) {
      return res.status(404).json({error: 'Site non trouvé dans le graphe'});
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// GET /api/graph/neighbors?site_id=&n= — N nœuds voisins d'un site, en
// lecture seule.
app.get('/api/graph/neighbors', async (req, res) => {
  try {
    const id = String(req.query.site_id || '');
    if (!id) return res.status(400).json({error: 'site_id requis'});
    const result = await graphNeighbors(id, req.query.n);
    if (!result.found) {
      return res.status(404).json({error: 'Site non trouvé dans le graphe'});
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// GET /api/graph/all — graphe COMPLET (tous les sites + toutes les relations),
// en lecture seule. La vue « Tous les sites » du front encaisse la densité
// (~5 004 nœuds / 14 212 relations) via un layout en grappes sur canvas.
app.get('/api/graph/all', async (_req, res) => {
  try {
    res.json(await graphAll());
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// ── Serve static frontend in production ──────────────────────────────
if (isProduction) {
  const distPath = path.resolve(__dirname, '../dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`\n  🏺 BaseFerRhin API  →  http://localhost:${PORT}/api/sites`);
  console.log(`  📊 Stats           →  http://localhost:${PORT}/api/stats`);
  console.log(`  🗄️  DuckDB          →  ${DB_PATH}`);
  if (isProduction) {
    console.log(`  🗺️  Explorateur     →  http://localhost:${PORT}\n`);
  } else {
    console.log(`  🗺️  Explorateur dev →  http://localhost:5177\n`);
  }
});