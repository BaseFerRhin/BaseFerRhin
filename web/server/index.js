import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {DuckDBInstance} from '@duckdb/node-api';
import {chat as assistantChat, health as assistantHealth} from './assistant.js';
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
    res.json({
      total_sites: Number(totals[0].n),
      by_type: types.map((r) => ({type_site: r.type_site, count: Number(r.n)})),
      by_periode: periodes.map((r) => ({periode: r.periode, count: Number(r.n)})),
      by_pays: pays.map((r) => ({pays: r.pays, count: Number(r.n)})),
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