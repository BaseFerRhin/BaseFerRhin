// Tests de l'explorateur de graphe : routes /api/graph/* validées contre une
// instance de serveur ISOLÉE (port dédié 3096 + DATA_OUTPUT temporaire), afin
// de ne jamais polluer les vraies données. Neo4j reste en LECTURE SEULE durant
// tous les tests ; l'invariant « graphe inchangé (comptages identiques) » est
// revérifié à la fin.
//
// TESTS CONDITIONNELS : on vérifie d'abord que Neo4j est disponible (port 7689,
// instance dédiée data/neo4j — jamais Homebrew 7687 ni UniversalCdisc 7688) ;
// sinon les tests HTTP sautent proprement (comme assistant.test.js) sans faire
// échouer. La garde lecture seule (assertReadOnly) est une fonction pure : elle
// est testée en toutes circonstances.
//
// Prérequis : aucune dépendance externe — le serveur est démarré par le test.
// Lancement : cd web && node --test tests/graph.test.js
import assert from 'node:assert/strict';
import {test, before, after} from 'node:test';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {assertReadOnly} from '../server/graph.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(__dirname, '..');

// Port dédié aux tests graphe (les autres suites utilisent d'autres ports :
// e2e = 3099, spatial = 3098, dashboard = 3097) — pas de conflit.
const PORT = 3096;
const BASE = `http://127.0.0.1:${PORT}`;

// Dossier temporaire pour les données de test — les vraies données ne sont jamais écrites.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseferrhin-graph-'));

let proc;
let serverLog = '';
let testSiteId = null;

// Neo4j dédié joignable ? (port bolt 7689 de l'instance data/neo4j)
function isNeo4jUp(host = '127.0.0.1', port = 7689, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.connect({host, port});
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, timeoutMs);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

// Disponibilité Neo4j évaluée au chargement du module (avant les hooks).
const neoAvailable = await isNeo4jUp();
const skipNeo = !neoAvailable && 'Neo4j arrêté (instance data/neo4j non démarrée)';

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

  // Un site réel (GeoJSON DuckDB) pour tester sous-graphe + voisinage. Le
  // graphe est reconstruit depuis DuckDB : tout site du GeoJSON y figure.
  if (neoAvailable) {
    const geo = await getJSON('/api/sites/geojson');
    testSiteId = geo.data?.features?.[0]?.properties?.site_id ?? null;
  }
});

after(() => {
  proc?.kill('SIGTERM');
  fs.rmSync(tmp, {recursive: true, force: true});
});

// ── Garde LECTURE SEULE (fonction pure — testée en toutes circonstances) ───

test('garde : rejette toute requête d\'écriture (CREATE/MERGE/SET/DELETE/REMOVE)', () => {
  assert.throws(() => assertReadOnly('MATCH (n) CREATE (n)'));
  assert.throws(() => assertReadOnly('MATCH (n) MERGE (n)'));
  assert.throws(() => assertReadOnly('MATCH (n) SET n.x = 1'));
  assert.throws(() => assertReadOnly('MATCH (n) DELETE n'));
  assert.throws(() => assertReadOnly('MATCH (n) REMOVE n.x'));
  assert.throws(() => assertReadOnly('MATCH (n) DETACH DELETE n'));
});

test('garde : n\'autorise que MATCH/RETURN', () => {
  // Rejets : toute requête qui ne commence pas par MATCH/RETURN.
  assert.throws(() => assertReadOnly('CREATE (n)'));
  assert.throws(() => assertReadOnly('CALL dbms.security.listUsers()'));
  // Accepts : requêtes de lecture.
  assert.doesNotThrow(() => assertReadOnly('MATCH (s:Site) RETURN s LIMIT 1'));
  assert.doesNotThrow(() => assertReadOnly('RETURN 1 AS ok'));
  assert.doesNotThrow(() =>
    assertReadOnly('MATCH (n) RETURN labels(n)[0] AS label, count(n) AS c')
  );
});

// ── Santé du graphe (/api/graph/health) ────────────────────────────────────

test('health : Neo4j disponible — comptages de nœuds et relations', {skip: skipNeo}, async () => {
  const {status, data} = await getJSON('/api/graph/health');
  assert.equal(status, 200);
  assert.equal(data.ok, true);
  assert.ok(data.counts, 'comptages absents');
  assert.ok(data.counts.total_nodes > 0);
  assert.ok(data.counts.total_relations > 0);
  // La somme des nœuds par label = total_nodes (cohérence interne).
  const sum = Object.values(data.counts.nodes).reduce((a, b) => a + b, 0);
  assert.equal(sum, data.counts.total_nodes);
  // Types de nœuds attendus du graphe BaseFerRhin.
  for (const label of ['Site', 'Phase', 'Source', 'Ref']) {
    assert.ok(data.counts.nodes[label] > 0, `nœuds ${label} absents`);
  }
});

// ── Sous-graphe (/api/graph/subgraph) ──────────────────────────────────────

test('subgraph : sous-graphe d\'un site en profondeur 1 (voisins directs)', {skip: skipNeo}, async () => {
  assert.ok(testSiteId, 'aucun site de test disponible');
  const {status, data} = await getJSON(
    `/api/graph/subgraph?site_id=${encodeURIComponent(testSiteId)}&depth=1`
  );
  assert.equal(status, 200);
  assert.equal(data.found, true);
  assert.equal(data.site.site_id, testSiteId);
  assert.ok(Array.isArray(data.nodes) && data.nodes.length > 0);
  assert.ok(Array.isArray(data.edges));
  // Le nœud Site lui-même est présent (profondeur 0).
  assert.ok(data.nodes.some((n) => n.label === 'Site'));
  // Toutes les relations relient des nœuds présents dans le sous-graphe.
  const ids = new Set(data.nodes.map((n) => n.id));
  for (const e of data.edges) {
    assert.ok(ids.has(e.source), `source ${e.source} hors sous-graphe`);
    assert.ok(ids.has(e.target), `cible ${e.target} hors sous-graphe`);
  }
});

test('subgraph : profondeur 2 inclut les vocabulaires des références', {skip: skipNeo}, async () => {
  assert.ok(testSiteId, 'aucun site de test disponible');
  const {status, data} = await getJSON(
    `/api/graph/subgraph?site_id=${encodeURIComponent(testSiteId)}&depth=2`
  );
  assert.equal(status, 200);
  const labels = new Set(data.nodes.map((n) => n.label));
  // En profondeur 2, on atteint au moins les références et leurs vocabulaires.
  assert.ok(labels.has('Ref'), 'références absentes en profondeur 2');
  const vocab = ['Nature', 'Period', 'Author', 'Method', 'Year', 'Occupation'];
  assert.ok(
    vocab.some((v) => labels.has(v)),
    'aucun vocabulaire atteint en profondeur 2'
  );
});

test('subgraph : site inconnu → 404', {skip: skipNeo}, async () => {
  const {status} = await getJSON('/api/graph/subgraph?site_id=SITE-inexistant');
  assert.equal(status, 404);
});

test('subgraph : site_id manquant → 400', {skip: skipNeo}, async () => {
  const {status} = await getJSON('/api/graph/subgraph');
  assert.equal(status, 400);
});

// ── Voisinage (/api/graph/neighbors) ───────────────────────────────────────

test('neighbors : N nœuds voisins d\'un site, en lecture seule', {skip: skipNeo}, async () => {
  assert.ok(testSiteId, 'aucun site de test disponible');
  const {status, data} = await getJSON(
    `/api/graph/neighbors?site_id=${encodeURIComponent(testSiteId)}&n=5`
  );
  assert.equal(status, 200);
  assert.equal(data.found, true);
  assert.equal(data.site.site_id, testSiteId);
  assert.ok(Array.isArray(data.neighbors));
  assert.ok(data.neighbors.length <= 5);
  // Voisins directs : le site luimême est exclu, chaque voisin porte une relation.
  assert.ok(data.neighbors.every((x) => x.id !== `Site:${testSiteId}`));
  assert.ok(data.neighbors.every((x) => typeof x.relation === 'string'));
});

test('neighbors : site inconnu → 404', {skip: skipNeo}, async () => {
  const {status} = await getJSON('/api/graph/neighbors?site_id=SITE-inexistant');
  assert.equal(status, 404);
});

test('neighbors : site_id manquant → 400', {skip: skipNeo}, async () => {
  const {status} = await getJSON('/api/graph/neighbors');
  assert.equal(status, 400);
});

// ── Graphe complet (/api/graph/all) ────────────────────────────────────────

test('all : graphe complet — tous les sites et toutes les relations (lecture seule)', {skip: skipNeo}, async () => {
  const {status, data} = await getJSON('/api/graph/all');
  assert.equal(status, 200);
  assert.ok(Array.isArray(data.nodes) && data.nodes.length > 0);
  assert.ok(Array.isArray(data.edges) && data.edges.length > 0);
  // Tous les sites de DuckDB (503) figurent dans le graphe.
  const sites = data.nodes.filter((n) => n.label === 'Site');
  assert.ok(sites.length >= 500, `attendu ≥ 500 nœuds Site, obtenu ${sites.length}`);
  // Intégrité référentielle : chaque relation relie deux nœuds présents.
  const ids = new Set(data.nodes.map((n) => n.id));
  assert.equal(ids.size, data.nodes.length, 'ids de nœuds dupliqués');
  for (const e of data.edges) {
    assert.ok(ids.has(e.source), `source ${e.source} absente du graphe`);
    assert.ok(ids.has(e.target), `cible ${e.target} absente du graphe`);
  }
  // Cohérence interne : somme par label = total_nodes ; par type = total_relations.
  const sumNodes = Object.values(data.counts.nodes).reduce((a, b) => a + b, 0);
  const sumRels = Object.values(data.counts.relations).reduce((a, b) => a + b, 0);
  assert.equal(sumNodes, data.counts.total_nodes);
  assert.equal(sumRels, data.counts.total_relations);
  assert.equal(data.counts.total_nodes, data.nodes.length);
  assert.equal(data.counts.total_relations, data.edges.length);
});

// ── Invariant : le graphe reste inchangé (lecture seule) ───────────────────

test('invariant : graphe inchangé après sous-graphe + voisinage + graphe complet (comptages identiques)', {skip: skipNeo}, async () => {
  const before = await getJSON('/api/graph/health');
  assert.equal(before.status, 200);

  // Déclenche des requêtes de lecture (sous-graphe + voisinage + graphe complet).
  if (testSiteId) {
    await getJSON(
      `/api/graph/subgraph?site_id=${encodeURIComponent(testSiteId)}&depth=2`
    );
    await getJSON(
      `/api/graph/neighbors?site_id=${encodeURIComponent(testSiteId)}&n=5`
    );
  }
  await getJSON('/api/graph/all');

  const after = await getJSON('/api/graph/health');
  assert.equal(after.status, 200);
  // Comptages strictement identiques avant/après : aucune écriture.
  assert.deepEqual(after.data.counts, before.data.counts);
});