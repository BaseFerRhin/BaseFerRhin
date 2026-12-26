// Tests de bout en bout (E2E) : valident TOUTES les fonctionnalités de l'onglet
// « Saisie » contre une instance de serveur ISOLÉE (port dédié + DATA_OUTPUT
// temporaire), afin de ne jamais polluer les vraies données (site_proposals.json,
// corrections.json, audit_trail.json). DuckDB reste en lecture seule durant tous les tests.
//
// Prérequis : aucune dépendance externe — le serveur est démarré par le test lui-même.
// Lancement : cd web && npm test   (node --test tests/)
import assert from 'node:assert/strict';
import {test, before, after} from 'node:test';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(__dirname, '..');
const REAL_DUCKDB = path.resolve(WEB, '../src/keplergl/data/sites.duckdb');

const PORT = 3099;
const BASE = `http://127.0.0.1:${PORT}`;

// Dossier temporaire pour les données de test — les vraies données ne sont jamais écrites.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseferrhin-e2e-'));
const PROPOSALS_FILE = path.join(tmp, 'site_proposals.json');
const CORRECTIONS_FILE = path.join(tmp, 'corrections.json');
const TRAIL_FILE = path.join(tmp, 'audit_trail.json');

let proc;
let serverLog = '';

async function waitForServer(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/stats`);
      if (r.ok) return;
    } catch {
      /* pas encore prêt */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Serveur de test non démarré.\n--- log serveur ---\n${serverLog}`);
}

function readJsonSafe(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return fallback;
  }
}

async function postJSON(urlPath, body) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* corps non JSON */
  }
  return {status: res.status, data};
}

async function getJSON(urlPath) {
  const res = await fetch(`${BASE}${urlPath}`);
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* corps non JSON */
  }
  return {status: res.status, data, text: res.status >= 400 ? '' : null};
}

before(async () => {
  // Amorce une piste d'audit vide dans le dossier temporaire (le dépôt réel n'est pas touché).
  fs.writeFileSync(TRAIL_FILE, JSON.stringify({modifications: [], questions: []}, null, 2));

  proc = spawn('node', ['server/index.js'], {
    cwd: WEB,
    env: {...process.env, PORT: String(PORT), DATA_OUTPUT: tmp},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (d) => {
    serverLog += d.toString();
  });
  proc.stderr.on('data', (d) => {
    serverLog += d.toString();
  });
  await waitForServer();
});

after(() => {
  proc?.kill('SIGTERM');
  fs.rmSync(tmp, {recursive: true, force: true});
});

// ── Explorateur (socle lecture seule) ───────────────────────────────────

test('explorateur : /api/stats renvoie 503 sites', async () => {
  const {status, data} = await getJSON('/api/stats');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 503);
});

test('explorateur : /api/sites/geojson renvoie des entités', async () => {
  const {status, data} = await getJSON('/api/sites/geojson');
  assert.equal(status, 200);
  assert.equal(data.type, 'FeatureCollection');
  assert.ok(Array.isArray(data.features));
  assert.ok(data.features.length > 0);
});

// ── Saisie : provenance obligatoire ─────────────────────────────────────

test('saisie : refusée sans provenance (400)', async () => {
  const {status, data} = await postJSON('/api/saisie', {
    site: {
      nom_site: 'Test Sans Provenance',
      commune: 'Obernai',
      pays: 'FR',
      type_site: 'tumulus',
      latitude: 48.46,
      longitude: 7.52,
    },
  });
  assert.equal(status, 400);
  assert.match(data.error, /provenance/i);
});

// ── Saisie : nouveau site valide ────────────────────────────────────────

test('saisie : nouveau site valide → proposition « proposée » + audit', async () => {
  const before = readJsonSafe(PROPOSALS_FILE, []).length;
  const {status, data} = await postJSON('/api/saisie', {
    site: {
      nom_site: 'Tumulus du Hochfeld',
      commune: 'Obernai',
      pays: 'FR',
      type_site: 'tumulus',
      latitude: 48.46,
      longitude: 7.52,
    },
    provenance: 'Fouille Inrap 2024 — Hochfeld',
  });
  assert.equal(status, 200);
  assert.match(data.proposal_id, /^PROP-/);

  // La proposition est bien écrite dans le dépôt isolé, au statut « proposée ».
  const proposals = readJsonSafe(PROPOSALS_FILE, []);
  assert.equal(proposals.length, before + 1);
  const saved = proposals[proposals.length - 1];
  assert.equal(saved.status, 'proposée');
  assert.equal(saved.provenance, 'Fouille Inrap 2024 — Hochfeld');
  assert.equal(saved.site.nom_site, 'Tumulus du Hochfeld');

  // La piste d'audit reçoit une entrée.
  const trail = readJsonSafe(TRAIL_FILE, {modifications: []});
  const entry = trail.modifications[trail.modifications.length - 1];
  assert.equal(entry.action, 'saisie:nouveau-site');
  assert.equal(entry.status, 'proposée');
});

// ── Saisie : champs requis manquants ────────────────────────────────────

test('saisie : commune manquante → 400', async () => {
  const {status, data} = await postJSON('/api/saisie', {
    site: {nom_site: 'X', pays: 'FR', type_site: 'habitat', latitude: 48.4, longitude: 7.5},
    provenance: 'source test',
  });
  assert.equal(status, 400);
  assert.match(data.error, /commune/i);
});

test('saisie : coordonnées hors zone du Rhin → 400', async () => {
  const {status, data} = await postJSON('/api/saisie', {
    site: {
      nom_site: 'Paris',
      commune: 'Paris',
      pays: 'FR',
      type_site: 'habitat',
      latitude: 48.85,
      longitude: 2.35,
    },
    provenance: 'source test',
  });
  assert.equal(status, 400);
  assert.match(data.error, /hors zone/i);
});

// ── Correction d'un site existant ───────────────────────────────────────

test('correction : champs requis manquants → 400', async () => {
  const {status} = await postJSON('/api/correction', {site_id: 'SITE-x'});
  assert.equal(status, 400);
});

test('correction : proposition avant/après journalisée', async () => {
  const {status, data} = await postJSON('/api/correction', {
    site_id: 'SITE-2bc9d8cee391cc9e',
    field: 'nom_site',
    after: 'Achenheim (corrigé)',
    note: 'Correction test',
    based_on: 'CAG 67',
  });
  assert.equal(status, 200);
  assert.ok(data.corrections >= 1);

  const corrections = readJsonSafe(CORRECTIONS_FILE, []);
  const last = corrections[corrections.length - 1];
  assert.equal(last.site_id, 'SITE-2bc9d8cee391cc9e');
  assert.equal(last.field, 'nom_site');
  assert.equal(last.after, 'Achenheim (corrigé)');
  assert.equal(last.status, 'proposée');

  const trail = readJsonSafe(TRAIL_FILE, {modifications: []});
  const entry = trail.modifications[trail.modifications.length - 1];
  assert.match(entry.action, /^correction:/);
  assert.equal(entry.status, 'proposée');
});

// ── Import de fichiers ──────────────────────────────────────────────────

test('import : CSV valide → lignes valides + rejetées avec motif', async () => {
  const content = [
    'nom_site;commune;pays;type_site;latitude;longitude',
    'Tumulus Test;Obernai;FR;tumulus;48.46;7.52',
    'SansCommune;;FR;tumulus;48.46;7.52',
    'HorsZone;Paris;FR;tumulus;48.85;2.35',
  ].join('\n');
  const {status, data} = await postJSON('/api/import', {
    content,
    filename: 'import_test.csv',
  });
  assert.equal(status, 200);
  assert.equal(data.detected, 3);
  assert.equal(data.valid, 1);
  assert.equal(data.rejected.length, 2);
  const reasons = data.rejected.map((r) => r.reason).join(' | ');
  assert.match(reasons, /commune/i);
  assert.match(reasons, /hors zone/i);
  // Provenance par défaut = nom du fichier.
  assert.equal(data.provenance, 'import_test.csv');
  assert.equal(data.proposal_ids.length, 1);
});

test('import : GeoJSON valide → propositions créées', async () => {
  const geojson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {type: 'Point', coordinates: [7.52, 48.46]},
        properties: {
          nom_site: 'Site GeoJSON',
          commune: 'Obernai',
          pays: 'FR',
          type_site: 'habitat',
        },
      },
    ],
  };
  const {status, data} = await postJSON('/api/import', {
    content: JSON.stringify(geojson),
    filename: 'sites.geojson',
  });
  assert.equal(status, 200);
  assert.equal(data.detected, 1);
  assert.equal(data.valid, 1);
  assert.equal(data.proposal_ids.length, 1);
});

test('import : sans content → 400', async () => {
  const {status} = await postJSON('/api/import', {filename: 'x.csv'});
  assert.equal(status, 400);
});

test('import : format illisible → 400', async () => {
  const {status, data} = await postJSON('/api/import', {
    content: '{"pas": "une", "structure": "reconnue"}',
    filename: 'mauvais.json',
  });
  assert.equal(status, 400);
  assert.match(data.error, /illisible|reconnu/i);
});

// ── Export (lecture seule) ──────────────────────────────────────────────

test('export : GeoJSON complet', async () => {
  const res = await fetch(`${BASE}/api/export?format=geojson&scope=all`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.type, 'FeatureCollection');
  assert.ok(data.features.length > 0);
  assert.equal(data.features[0].geometry.type, 'Point');
});

test('export : CSV complet (en-tête + lignes)', async () => {
  const res = await fetch(`${BASE}/api/export?format=csv&scope=all`);
  assert.equal(res.status, 200);
  const text = await res.text();
  const lines = text.trim().split('\n');
  assert.match(lines[0], /site_id,nom_site,commune/);
  assert.ok(lines.length > 1);
});

test('export : JSON complet (tableau)', async () => {
  const {status, data} = await getJSON('/api/export?format=json&scope=all');
  assert.equal(status, 200);
  assert.ok(Array.isArray(data));
  assert.ok(data.length > 0);
});

test('export : périmètre filtré (types=habitat) → uniquement des habitats', async () => {
  const {status, data} = await getJSON(
    '/api/export?format=json&scope=filtered&types=habitat'
  );
  assert.equal(status, 200);
  assert.ok(Array.isArray(data));
  assert.ok(data.length > 0);
  assert.ok(data.every((r) => r.type_site === 'habitat'));
});

test('export : ne crée aucune proposition', async () => {
  const before = readJsonSafe(PROPOSALS_FILE, []).length;
  await fetch(`${BASE}/api/export?format=geojson&scope=all`);
  const after = readJsonSafe(PROPOSALS_FILE, []).length;
  assert.equal(after, before);
});

// ── Guide utilisateur (lecture seule) ────────────────────────────────────

test('guide : /api/guide renvoie le Markdown du guide', async () => {
  const res = await fetch(`${BASE}/api/guide`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /^# Guide utilisateur/);
  assert.match(text, /guide\/01-explorateur\.png/);
});

test('guide : lecture seule — aucune proposition créée', async () => {
  const before = readJsonSafe(PROPOSALS_FILE, []).length;
  await fetch(`${BASE}/api/guide`);
  const after = readJsonSafe(PROPOSALS_FILE, []).length;
  assert.equal(after, before);
});

// ── Invariant : DuckDB reste en lecture seule ───────────────────────────

test('invariant : DuckDB inchangé après saisie + import + correction (503 sites)', async () => {
  const {status, data} = await getJSON('/api/stats');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 503);
});