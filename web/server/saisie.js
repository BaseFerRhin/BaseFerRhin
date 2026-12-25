// Saisie de données : dépôt de propositions, validation, import et export.
// Règle du projet : DuckDB reste en LECTURE SEULE. La saisie et l'import produisent
// des propositions auditées (site_proposals.json + audit_trail.json), jamais une écriture.
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_OUTPUT = process.env.DATA_OUTPUT || path.resolve(__dirname, '../../data/output');
const PROPOSALS_FILE = path.join(DATA_OUTPUT, 'site_proposals.json');
const TRAIL_FILE = path.join(DATA_OUTPUT, 'audit_trail.json');

// Zone du Rhin supérieur (bornes larges) pour valider les coordonnées à l'import.
const RHINE_ZONE = {latMin: 47.0, latMax: 50.0, lonMin: 6.5, lonMax: 9.5};

function readJson(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    /* fall through */
  }
  return fallback;
}

export function readProposals() {
  return readJson(PROPOSALS_FILE, []);
}

function appendAudit(entry) {
  const trail = readJson(TRAIL_FILE, null);
  if (trail && Array.isArray(trail.modifications)) {
    trail.modifications.push(entry);
    fs.writeFileSync(TRAIL_FILE, JSON.stringify(trail, null, 2));
  }
}

function proposalId() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8);
  return `PROP-${y}${m}${day}-${rand}`;
}

// Valide un enregistrement de site. Renvoie {ok, errors}.
export function validateSite(site) {
  const errors = [];
  if (!site || !String(site.nom_site ?? '').trim()) errors.push('nom_site requis');
  if (!site || !String(site.commune ?? '').trim()) errors.push('commune requise');
  if (!site || !String(site.pays ?? '').trim()) errors.push('pays requis');
  if (!site || !String(site.type_site ?? '').trim()) errors.push('type_site requis');
  const lat = Number(site?.latitude);
  const lon = Number(site?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    errors.push('coordonnées manquantes');
  } else if (
    lat < RHINE_ZONE.latMin || lat > RHINE_ZONE.latMax ||
    lon < RHINE_ZONE.lonMin || lon > RHINE_ZONE.lonMax
  ) {
    errors.push('coordonnées hors zone du Rhin supérieur');
  }
  return {ok: errors.length === 0, errors};
}

// Construit un enregistrement de proposition (sans l'écrire).
function buildProposal(site, phases, sources, provenance) {
  return {
    proposal_id: proposalId(),
    site,
    phases: phases || [],
    sources: sources || [],
    provenance: String(provenance).trim(),
    status: 'proposée',
    date: new Date().toISOString(),
  };
}

// Enregistre des propositions (nouvelles fiches) + piste d'audit. Renvoie les identifiants.
export function saveProposals(records) {
  const proposals = readProposals();
  const ids = [];
  for (const {site, phases, sources, provenance} of records) {
    const record = buildProposal(site, phases, sources, provenance);
    proposals.push(record);
    ids.push(record.proposal_id);
    appendAudit({
      action: 'saisie:nouveau-site',
      site_id: null,
      before: null,
      after: `${site.nom_site} (${site.commune}) — proposition ${record.proposal_id}`,
      status: 'proposée',
    });
  }
  fs.writeFileSync(PROPOSALS_FILE, JSON.stringify(proposals, null, 2));
  return ids;
}

// Saisie manuelle : valide, exige la provenance, enregistre une proposition.
export function submitSaisie({site, phases, sources, provenance}) {
  const v = validateSite(site);
  if (!v.ok) return {ok: false, errors: v.errors};
  if (!provenance || !String(provenance).trim()) {
    return {ok: false, errors: ['provenance requise (champ « Source de la saisie »)']};
  }
  const [id] = saveProposals([{site, phases, sources, provenance}]);
  return {ok: true, proposal_id: id};
}

// ── Import : analyse CSV / GeoJSON / JSON en enregistrements de sites ──

function splitCsvLine(line, delim) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (c === '"') {
        inQ = false;
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQ = true;
    } else if (c === delim) {
      out.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

function parseCsv(text) {
  const lines = text.split(/\r\n|\n/).filter((l) => l.trim().length);
  if (!lines.length) return [];
  const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const headers = splitCsvLine(lines[0], delim).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line, delim);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = values[i];
    });
    return obj;
  });
}

function fromGeoJson(data) {
  if (data.type === 'FeatureCollection' && Array.isArray(data.features)) {
    return data.features.map((f) => ({
      nom_site: f.properties?.nom_site,
      commune: f.properties?.commune,
      pays: f.properties?.pays,
      region_admin: f.properties?.region_admin,
      type_site: f.properties?.type_site,
      description: f.properties?.description,
      latitude: f.geometry?.coordinates?.[1],
      longitude: f.geometry?.coordinates?.[0],
    }));
  }
  return [];
}

// Analyse un contenu (CSV / GeoJSON / JSON) en enregistrements de sites.
export function parseImport(content, filename) {
  const ext = (filename || '').toLowerCase().split('.').pop();
  const trimmed = String(content).trim();
  if (ext === 'csv' || (ext !== 'geojson' && !trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return parseCsv(content);
  }
  const data = JSON.parse(content);
  if (Array.isArray(data)) return data;
  if (data.type === 'FeatureCollection') return fromGeoJson(data);
  if (Array.isArray(data.sites)) return data.sites;
  throw new Error('structure JSON non reconnue (tableau, « sites » ou FeatureCollection attendu)');
}

// Import complet : analyse, valide, enregistre les lignes valides en propositions.
export function runImport({content, filename, provenance}) {
  let records;
  try {
    records = parseImport(content, filename);
  } catch (e) {
    return {ok: false, error: `format illisible : ${e.message}`};
  }
  const prov = (provenance && String(provenance).trim()) || (filename && String(filename).trim()) || 'import';
  const valid = [];
  const rejected = [];
  for (const r of records) {
    const v = validateSite(r);
    if (v.ok) valid.push({site: r, phases: [], sources: [], provenance: prov});
    else rejected.push({row: r, reason: v.errors.join(', ')});
  }
  const ids = valid.length ? saveProposals(valid) : [];
  return {
    ok: true,
    detected: records.length,
    valid: valid.length,
    rejected,
    proposal_ids: ids,
    provenance: prov,
  };
}

// ── Export : mise en forme GeoJSON / CSV / JSON (lecture seule) ──

export function toGeoJson(rows) {
  return {
    type: 'FeatureCollection',
    features: rows.map((r) => ({
      type: 'Feature',
      geometry: {type: 'Point', coordinates: [Number(r.longitude), Number(r.latitude)]},
      properties: {
        site_id: r.site_id,
        nom_site: r.nom_site,
        commune: r.commune,
        pays: r.pays,
        region_admin: r.region_admin,
        type_site: r.type_site,
        periode: r.periode,
        latitude: r.latitude,
        longitude: r.longitude,
      },
    })),
  };
}

function csvEscape(v) {
  const s = v == null ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows) {
  if (!rows.length) return '';
  const cols = ['site_id', 'nom_site', 'commune', 'pays', 'region_admin', 'type_site', 'periode', 'latitude', 'longitude'];
  const lines = [cols.join(',')];
  for (const r of rows) lines.push(cols.map((c) => csvEscape(r[c])).join(','));
  return lines.join('\n');
}

export function toJson(rows) {
  return rows;
}