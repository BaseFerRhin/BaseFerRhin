// Tests de l'analyse spatiale : les 4 routes /api/spatial/* validées contre
// une instance de serveur ISOLÉE (port dédié 3098 + DATA_OUTPUT temporaire),
// afin de ne jamais polluer les vraies données. DuckDB reste en LECTURE SEULE
// durant tous les tests ; l'invariant « 503 sites » est revérifié à la fin.
//
// Prérequis : aucune dépendance externe — le serveur est démarré par le test lui-même.
// Lancement : cd web && node --test tests/spatial.test.js
import assert from 'node:assert/strict';
import {test, before, after} from 'node:test';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(__dirname, '..');

// Port dédié aux tests spatiaux (les autres suites utilisent d'autres ports :
// e2e = 3099) — pas de conflit quand `npm test` lance tous les fichiers.
const PORT = 3098;
const BASE = `http://127.0.0.1:${PORT}`;

// Dossier temporaire pour les données de test — les vraies données ne sont jamais écrites.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseferrhin-spatial-'));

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

async function getJSON(urlPath) {
  const res = await fetch(`${BASE}${urlPath}`);
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* corps non JSON */
  }
  return {status: res.status, data};
}

before(async () => {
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

// ── Densité (group=region|periode|type) ───────────────────────────────────

test('densité : group=region — comptage par région, trié par densité décroissante', async () => {
  const {status, data} = await getJSON('/api/spatial/density?group=region');
  assert.equal(status, 200);
  assert.equal(data.group, 'region');
  assert.ok(Array.isArray(data.rows) && data.rows.length > 0);
  // Tri par densité décroissante.
  for (let i = 1; i < data.rows.length; i += 1) {
    assert.ok(data.rows[i - 1].count >= data.rows[i].count);
  }
  // Le regroupement région couvre tous les sites : somme des comptes = total.
  const sum = data.rows.reduce((acc, r) => acc + r.count, 0);
  assert.equal(sum, data.total_sites);
});

test('densité : group=periode et group=type renvoient des comptages', async () => {
  const periode = await getJSON('/api/spatial/density?group=periode');
  assert.equal(periode.status, 200);
  assert.ok(periode.data.rows.length > 0);
  assert.ok(periode.data.rows.every((r) => typeof r.count === 'number'));

  const type = await getJSON('/api/spatial/density?group=type');
  assert.equal(type.status, 200);
  assert.ok(type.data.rows.length > 0);
  assert.ok(type.data.rows.every((r) => typeof r.count === 'number'));
});

test('densité : group inconnu → 400', async () => {
  const {status} = await getJSON('/api/spatial/density?group=foo');
  assert.equal(status, 400);
});

test('densité : croisée avec les filtres actifs (pays=DE) → sous-ensemble', async () => {
  const {status, data} = await getJSON('/api/spatial/density?group=region&pays=DE');
  assert.equal(status, 200);
  assert.ok(data.rows.every((r) => r.pays === 'DE'));
  const sum = data.rows.reduce((acc, r) => acc + r.count, 0);
  assert.equal(sum, data.total_sites);
  assert.ok(sum > 0 && sum < 503);
});

// ── Altitude ───────────────────────────────────────────────────────────────

test('altitude : répartition par tranche + sites sans altitude signalés', async () => {
  const {status, data} = await getJSON('/api/spatial/altitude');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 503);
  assert.ok(Array.isArray(data.bins) && data.bins.length > 0);
  // Invariant : avec + sans = total ; somme des tranches = avec altitude.
  assert.equal(data.avec_altitude + data.sans_altitude, data.total_sites);
  const binSum = data.bins.reduce((acc, b) => acc + b.count, 0);
  assert.equal(binSum, data.avec_altitude);
  // État actuel de la base : aucune altitude renseignée → absences explicitement
  // signalées (aucune valeur inventée).
  if (data.avec_altitude === 0) {
    assert.equal(data.sans_altitude, 503);
    assert.ok(data.note);
  }
});

// ── Proxy hydrologique ─────────────────────────────────────────────────────

test('hydro : distance au Rhin (proxy documenté) + sites sans coordonnées signalés', async () => {
  const {status, data} = await getJSON('/api/spatial/hydro');
  assert.equal(status, 200);
  // Le proxy est documenté dans la réponse — aucune donnée hydro inventée.
  assert.match(data.proxy, /proxy/i);
  assert.ok(Array.isArray(data.sites) && data.sites.length > 0);
  assert.ok(
    data.sites.every(
      (s) => typeof s.distance_m === 'number' && s.distance_m >= 0
    )
  );
  // Tri par distance croissante (les plus proches du Rhin d'abord).
  for (let i = 1; i < data.sites.length; i += 1) {
    assert.ok(data.sites[i - 1].distance_m <= data.sites[i].distance_m);
  }
  assert.equal(data.avec_coordonnees, data.sites.length);
  assert.equal(
    data.avec_coordonnees + data.sans_coordonnees,
    data.total_sites
  );
  assert.ok(data.stats.min_m !== null);
});

// ── Voisinage ──────────────────────────────────────────────────────────────

test('voisinage : N sites les plus proches + distance, site exclu', async () => {
  // Un site réel géolocalisé, pris dans le GeoJSON (toujours des coordonnées).
  const geo = await getJSON('/api/sites/geojson');
  assert.equal(geo.status, 200);
  const siteId = geo.data.features[0].properties.site_id;

  const {status, data} = await getJSON(
    `/api/spatial/neighbors?site_id=${encodeURIComponent(siteId)}&n=5`
  );
  assert.equal(status, 200);
  assert.equal(data.site.site_id, siteId);
  assert.equal(data.neighbors.length, 5);
  // Le site lui-même est exclu ; distances croissantes et positives.
  assert.ok(data.neighbors.every((x) => x.site_id !== siteId));
  assert.ok(data.neighbors.every((x) => x.distance_m > 0));
  for (let i = 1; i < data.neighbors.length; i += 1) {
    assert.ok(data.neighbors[i - 1].distance_m <= data.neighbors[i].distance_m);
  }
  // Méthode de distance documentée (Lambert-93 ou haversine).
  assert.match(data.method, /Lambert-93|haversine/i);
});

test('voisinage : site inconnu → 404', async () => {
  const {status} = await getJSON('/api/spatial/neighbors?site_id=SITE-inexistant');
  assert.equal(status, 404);
});

test('voisinage : site_id manquant → 400', async () => {
  const {status} = await getJSON('/api/spatial/neighbors');
  assert.equal(status, 400);
});

// ── Invariant : DuckDB reste en lecture seule ──────────────────────────────

test('invariant : DuckDB inchangé après les analyses spatiales (503 sites)', async () => {
  const {status, data} = await getJSON('/api/stats');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 503);
});
