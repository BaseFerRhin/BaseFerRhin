// Outils paramétrés : schémas et lecture seule (purs), puis requêtes réelles (Neo4j).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  MOTS_ECRITURE, PAYS, PERIODES, QUERIES, TYPES_SITE, definitions,
} from '../server/assistant-tools.js';
import {CONFIDENCE_QUERIES} from '../server/confidence.js';
import {health, cypherObjects} from '../server/neo4j.js';

const neo = (await health()).ok;
const skip = !neo && 'Neo4j arrêté';
const parse = (nom, v) => definitions[nom].inputSchema.safeParse(v);

test('les cinq outils paramétrés existent, pas de Cypher libre', () => {
  for (const n of ['sites_par_periode', 'sites_par_type', 'sites_dans_rayon', 'sources_du_site', 'fiche_site']) {
    assert.ok(definitions[n], n);
  }
  assert.equal(definitions.cypher_lecture, undefined);
  for (const [nom, d] of Object.entries(definitions)) {
    const champs = Object.keys(d.inputSchema.shape);
    assert.ok(!champs.some((c) => /cypher|query|requete/i.test(c)), `${nom} accepte du texte de requête`);
  }
});

test('schémas : entrées valides', () => {
  assert.ok(parse('sites_par_periode', {periode: 'La Tène', pays: 'FR', limite: 10}).success);
  assert.ok(parse('sites_par_type', {type_site: 'oppidum'}).success);
  assert.ok(parse('sites_dans_rayon', {latitude: 48.57, longitude: 7.75, rayon_km: 10}).success);
  assert.ok(parse('sources_du_site', {site_id: 'SITE-0190165afb6becd9'}).success);
  assert.ok(parse('fiche_site', {site_id: 'SITE-0190165afb6becd9'}).success);
});

test('schémas : entrées invalides refusées', () => {
  assert.equal(parse('sites_par_periode', {periode: 'Néolithique'}).success, false);
  assert.equal(parse('sites_par_periode', {periode: 'Hallstatt', limite: 1000}).success, false);
  assert.equal(parse('sites_par_type', {type_site: 'château'}).success, false);
  assert.equal(parse('sites_dans_rayon', {latitude: 48, longitude: 7, rayon_km: -1}).success, false);
  assert.equal(parse('sites_dans_rayon', {latitude: 48, longitude: 7, rayon_km: 51}).success, false);
  assert.equal(parse('sites_dans_rayon', {latitude: 120, longitude: 7, rayon_km: 5}).success, false);
  assert.equal(parse('fiche_site', {site_id: "x' OR 1=1"}).success, false);
  assert.equal(parse('sources_du_site', {site_id: 'SITE-ZZZ'}).success, false);
  assert.equal(parse('sources_du_site', {}).success, false);
});

test('lecture seule : aucune requête d\'outil ne contient de mot-clé d\'écriture', () => {
  const toutes = {...QUERIES, ...CONFIDENCE_QUERIES};
  for (const [nom, q] of Object.entries(toutes)) {
    assert.doesNotMatch(q, MOTS_ECRITURE, `la requête « ${nom} » contient un mot-clé d'écriture`);
  }
  assert.match('MATCH (n) DETACH DELETE n', MOTS_ECRITURE);
  assert.match('CALL apoc.periodic.iterate()', MOTS_ECRITURE);
});

test('vocabulaires : alignés sur le graphe', {skip}, async () => {
  const periodes = (await cypherObjects('MATCH (p:Phase) RETURN DISTINCT p.periode AS v')).map((r) => r.v).sort();
  const types = (await cypherObjects('MATCH (s:Site) RETURN DISTINCT s.type_site AS v')).map((r) => r.v).sort();
  const pays = (await cypherObjects('MATCH (s:Site) RETURN DISTINCT s.pays AS v')).map((r) => r.v).sort();
  assert.deepEqual(periodes, [...PERIODES].sort());
  assert.deepEqual(types, [...TYPES_SITE].sort());
  assert.deepEqual(pays, [...PAYS].sort());
});

test('sites_par_periode : total exact, liste tronquée, confiance jointe', {skip}, async () => {
  const r = await definitions.sites_par_periode.execute({periode: 'Hallstatt', limite: 3});
  const [{n}] = await cypherObjects(
    "MATCH (s:Site) WHERE EXISTS { (s)-[:HAS_PHASE]->(p:Phase) WHERE p.periode = 'Hallstatt' } RETURN count(s) AS n"
  );
  assert.equal(r.total, n);
  assert.equal(r.sites.length, 3);
  assert.equal(r.affiches, 3);
  assert.ok(r.sites.every((s) => s.confiance && s.confiance.niveau));
  assert.deepEqual(r.site_ids, r.sites.map((s) => s.site_id));
});

test('sites_par_type : filtre par pays', {skip}, async () => {
  const r = await definitions.sites_par_type.execute({type_site: 'oppidum', pays: 'FR'});
  assert.equal(r.total, r.sites.length);
  assert.ok(r.sites.every((s) => s.type_site === 'oppidum' && s.pays === 'FR'));
});

test('sites_dans_rayon : triés par distance, bornés, sans coordonnées comptés à part', {skip}, async () => {
  const r = await definitions.sites_dans_rayon.execute({latitude: 48.5734, longitude: 7.7521, rayon_km: 10});
  assert.ok(r.total > 0);
  const d = r.sites.map((s) => s.distance_m);
  assert.deepEqual(d, [...d].sort((a, b) => a - b));
  assert.ok(d.every((x) => x <= 10000));
  assert.equal(typeof r.exclus_sans_coordonnees, 'number');
  const vide = await definitions.sites_dans_rayon.execute({latitude: 48.8566, longitude: 2.3522, rayon_km: 50});
  assert.equal(vide.total, 0);
});

test('sources_du_site : sources et références ; site inconnu → erreur', {skip}, async () => {
  const r = await definitions.sources_du_site.execute({site_id: 'SITE-b9c702ca64c6b072'});
  assert.ok(r.total_sources > 0 && r.total_references > 0);
  assert.ok(r.references.every((x) => x.kind));
  const inconnu = await definitions.sources_du_site.execute({site_id: 'SITE-0000000000000000'});
  assert.match(inconnu.erreur, /introuvable/);
});

test('fiche_site : propriétés, phases, confiance', {skip}, async () => {
  const r = await definitions.fiche_site.execute({site_id: 'SITE-d1f92d0f055dc602'});
  assert.equal(r.site.site_id, 'SITE-d1f92d0f055dc602');
  assert.ok(Array.isArray(r.phases) && r.phases.length > 0);
  assert.ok(['haute', 'moyenne', 'faible'].includes(r.confiance.niveau));
});

test('le graphe n\'est pas modifié par les outils', {skip}, async () => {
  const compte = async () => (await cypherObjects('MATCH (n) RETURN count(n) AS n'))[0].n;
  const avant = await compte();
  await definitions.sites_par_type.execute({type_site: 'habitat'});
  await definitions.fiche_site.execute({site_id: 'SITE-d1f92d0f055dc602'});
  assert.equal(await compte(), avant);
});
