// Tests du tableau de bord statistique : routes d'agrégation /api/stats*
// validées contre une instance de serveur ISOLÉE (port dédié 3097 +
// DATA_OUTPUT temporaire), afin de ne jamais polluer les vraies données.
// DuckDB reste en LECTURE SEULE durant tous les tests ; l'invariant
// « 814 sites » est revérifié à la fin.
//
// Prérequis : aucune dépendance externe — le serveur est démarré par le test lui-même.
// Lancement : cd web && node --test tests/dashboard.test.js
import assert from 'node:assert/strict';
import {test, before, after} from 'node:test';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(__dirname, '..');

// Ports dédiés par suite (pas de conflit quand `npm test` lance tous les
// fichiers) : e2e = 3099, spatial = 3098, dashboard = 3097.
const PORT = 3097;
const BASE = `http://127.0.0.1:${PORT}`;

// Dossier temporaire pour les données de test — les vraies données ne sont jamais écrites.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseferrhin-dashboard-'));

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

// ── Répartitions (/api/stats, dont la région administrative) ───────────────

test('stats : /api/stats inclut la répartition par région (somme = 814)', async () => {
  const {status, data} = await getJSON('/api/stats');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 814);
  assert.ok(Array.isArray(data.by_region) && data.by_region.length > 0);
  // Chaque ligne porte région + pays + compte ; la somme couvre tous les sites.
  assert.ok(
    data.by_region.every(
      (r) => r.region_admin && r.pays && typeof r.count === 'number'
    )
  );
  const sum = data.by_region.reduce((acc, r) => acc + r.count, 0);
  assert.equal(sum, 814);
});

test('stats : répartitions par type et par pays complètes (somme = 814)', async () => {
  const {status, data} = await getJSON('/api/stats');
  assert.equal(status, 200);
  const sumType = data.by_type.reduce((acc, t) => acc + t.count, 0);
  assert.equal(sumType, 814);
  const sumPays = data.by_pays.reduce((acc, p) => acc + p.count, 0);
  assert.equal(sumPays, 814);
  // Par période : comptage par phase (un site peut compter dans plusieurs
  // périodes) — simple sanity check, pas d'invariant de somme.
  assert.ok(data.by_periode.length > 0);
  assert.ok(data.by_periode.every((p) => p.count > 0));
});

// ── Richesse en sources (/api/stats/sources) ────────────────────────────────

test('stats : /api/stats/sources — distribution du nombre de sources par site', async () => {
  const {status, data} = await getJSON('/api/stats/sources');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 814);
  assert.ok(data.total_sources > 0);
  assert.ok(Array.isArray(data.distribution) && data.distribution.length > 0);
  // La distribution couvre TOUS les sites (y compris ceux sans source).
  const sum = data.distribution.reduce((acc, d) => acc + d.count, 0);
  assert.equal(sum, 814);
  // Cohérence pondérée : somme(sources × sites) = total des sources.
  const weighted = data.distribution.reduce(
    (acc, d) => acc + d.min * d.count,
    0
  );
  // Les tranches « 6–10 », « 11–20 », « 21 et plus » utilisent leur borne
  // basse pour le minimum ; on borne donc par le total réel.
  assert.ok(weighted <= data.total_sources);
  // Sites avec au moins une source = 814 − (compte du bucket « 0 »).
  const zero = data.distribution.find((d) => d.label === '0');
  assert.ok(zero, 'le bucket « 0 source » doit exister');
  assert.equal(
    data.sites_avec_source,
    814 - zero.count
  );
  // Stats descriptives présentes et cohérentes (min ≤ médiane ≤ max).
  assert.ok(data.stats.min <= data.stats.median);
  assert.ok(data.stats.median <= data.stats.max);
});

// ── Indicateurs de qualité (/api/stats/quality) ─────────────────────────────

test('stats : /api/stats/quality — indicateurs avec dénombrements', async () => {
  const {status, data} = await getJSON('/api/stats/quality');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 814);
  const cles = data.indicateurs.map((i) => i.cle).sort();
  assert.deepEqual(cles, ['avec_source', 'date', 'geolocalise']);
  for (const ind of data.indicateurs) {
    assert.ok(ind.label && ind.formule, `formule manquante pour ${ind.cle}`);
    assert.equal(ind.denominateur, 814);
    assert.ok(ind.numerateur >= 0 && ind.numerateur <= ind.denominateur);
    if (ind.pourcentage != null) {
      // Pourcentage = numérateur / dénominateur (arrondi au dixième).
      const attendu = Math.round((ind.numerateur / ind.denominateur) * 1000) / 10;
      assert.ok(
        Math.abs(ind.pourcentage - attendu) <= 0.05,
        `pourcentage incohérent pour ${ind.cle}`
      );
    }
  }
  // Cohérence avec le GeoJSON : les sites géolocalisés = sites distincts du
  // GeoJSON (le GeoJSON ne liste que les sites avec latitude ET longitude,
  // mais une entité par ligne site × phase — déduplication par site_id).
  const geo = await getJSON('/api/sites/geojson');
  assert.equal(geo.status, 200);
  const geoSites = new Set(
    geo.data.features.map((f) => f.properties.site_id)
  );
  const geoInd = data.indicateurs.find((i) => i.cle === 'geolocalise');
  assert.equal(geoInd.numerateur, geoSites.size);
  // La note rappelle l'état figé de DuckDB (corrections non appliquées exclues).
  assert.match(data.note, /figé|corrections/i);
});

// ── Invariant : DuckDB reste en lecture seule ───────────────────────────────

test('invariant : DuckDB inchangé après le chargement du tableau de bord (814 sites)', async () => {
  const {status, data} = await getJSON('/api/stats');
  assert.equal(status, 200);
  assert.equal(data.total_sites, 814);
});