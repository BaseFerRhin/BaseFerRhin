// Outils spatiaux + géo : fonctions pures (distances sur jeu de données connu),
// schémas des nouveaux outils, puis requêtes DuckDB réelles (lecture seule),
// sautées si la base est absente.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {
  haversineM,
  distanceAuRhinM,
  distanceSegmentM,
  sitesAutourDe,
  agregerSites,
} from '../server/spatial.js';
import {definitions} from '../server/assistant-tools.js';

// — Fonctions géo pures (jeu de données connu, distances recalculées à part) —

test('haversineM : Marckolsheim → Strasbourg ~53 km, symétrique, nul sur le même point', () => {
  const d = haversineM(7.75, 48.58, 7.54, 48.12);
  assert.ok(d > 53000 && d < 54000, `distance ${d} m hors 53–54 km`);
  assert.equal(haversineM(7.5, 48.0, 7.6, 48.1), haversineM(7.6, 48.1, 7.5, 48.0));
  assert.ok(haversineM(7.5, 48.0, 7.5, 48.0) < 1);
});

test('distanceAuRhinM : un sommet du proxy est à ~0, Paris est loin', () => {
  assert.ok(distanceAuRhinM(7.54, 48.12) < 100, 'Marckolsheim est un sommet du proxy');
  assert.ok(distanceAuRhinM(2.35, 48.85) > 100000, 'Paris est loin du Rhin');
});

test('distanceSegmentM : point sur le segment ~0, orthogonal proche, loin > 0', () => {
  const a = [7.54, 48.12];
  const b = [7.75, 48.58];
  assert.ok(distanceSegmentM(7.54, 48.12, a, b) < 1, 'point A');
  assert.ok(distanceSegmentM(7.645, 48.35, a, b) < 2000, 'milieu du segment');
  assert.ok(distanceSegmentM(2.35, 48.85, a, b) > 100000, 'Paris');
});

// — Schémas des nouveaux outils —

test('schémas : les 5 outils existent et valident / rejettent leurs entrées', () => {
  for (const n of [
    'normaliser_periode',
    'sites_autour_de',
    'sites_le_long_cours_eau',
    'sites_entre_localites',
    'agreger_sites',
  ]) {
    assert.ok(definitions[n], n);
  }
  assert.ok(definitions.normaliser_periode.inputSchema.safeParse({texte: 'Ha D'}).success);
  assert.equal(definitions.normaliser_periode.inputSchema.safeParse({}).success, false);
  assert.ok(
    definitions.sites_autour_de.inputSchema
      .safeParse({site_id: 'SITE-0190165afb6becd9', rayon_km: 10})
      .success,
  );
  assert.equal(
    definitions.sites_autour_de.inputSchema
      .safeParse({latitude: 48, longitude: 7, rayon_km: 51})
      .success,
    false,
  );
  assert.ok(definitions.sites_entre_localites.inputSchema.safeParse({
    a: {latitude: 48, longitude: 7}, b: {site_id: 'SITE-0190165afb6becd9'}, rayon_km: 8,
  }).success);
  assert.ok(definitions.agreger_sites.inputSchema.safeParse({groupe: 'periode'}).success);
  assert.equal(definitions.agreger_sites.inputSchema.safeParse({groupe: 'inconnu'}).success, false);
});

// — Requêtes DuckDB réelles (lecture seule), sautées si base absente —

let duck = true;
try {
  await sitesAutourDe({latitude: 48.12, longitude: 7.54, rayon_m: 1000, limite: 1});
} catch {
  duck = false;
}
const skipDuck = !duck && 'DuckDB absent';

test('sitesAutourDe : trié par distance, total exact, sans coordonnées comptés à part', {skip: skipDuck}, async () => {
  const r = await sitesAutourDe({latitude: 48.12, longitude: 7.54, rayon_m: 10000, limite: 5});
  assert.ok(r.total >= r.sites.length, 'total ≥ affichés');
  for (let i = 1; i < r.sites.length; i += 1) {
    assert.ok(r.sites[i].distance_m >= r.sites[i - 1].distance_m, 'tri par distance croissante');
  }
  assert.equal(typeof r.exclus_sans_coordonnees, 'number');
});

test('agregerSites : par période, sites distincts — Hallstatt 151 (jeu de données connu)', {skip: skipDuck}, async () => {
  const rows = await agregerSites({groupe: 'periode'});
  const ha = rows.find((x) => x.label === 'Hallstatt');
  assert.ok(ha, 'période Hallstatt présente');
  assert.equal(ha.n, 151);
  const lt = rows.find((x) => x.label === 'La Tène');
  assert.ok(lt && lt.n > 0);
});

test('agregerSites : par type et par zone renvoient des lignes {label, n}', {skip: skipDuck}, async () => {
  const types = await agregerSites({groupe: 'type'});
  assert.ok(types.length > 0 && types.every((t) => 'label' in t && 'n' in t));
  const zones = await agregerSites({groupe: 'zone'});
  assert.ok(zones.length > 0 && zones.every((z) => 'label' in z && 'n' in z));
});

test('lecture seule : DuckDB ouvert en READ_ONLY, aucune écriture SQL dans spatial.js', async () => {
  const src = fs.readFileSync(new URL('../server/spatial.js', import.meta.url), 'utf-8');
  assert.match(src, /access_mode:\s*'READ_ONLY'/);
  assert.ok(
    !/\b(INSERT\s+INTO|DELETE\s+FROM|DROP\s+TABLE|CREATE\s+TABLE|ALTER\s+TABLE|UPDATE\s+\w+\s+SET)\b/i.test(src),
    "écriture SQL dans spatial.js",
  );
});