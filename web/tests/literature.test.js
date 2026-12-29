// Outil chercher_litterature et lecture de l'index : schéma, traçabilité, lecture seule.
// L'index vient de « python -m src.literature index » (+ « link ») ; sans index, les tests de données sont ignorés.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {definitions} from '../server/assistant-tools.js';
import * as litterature from '../server/literature.js';
import {health, cypherObjects} from '../server/neo4j.js';

const dispo = await litterature.disponible();
const skip = !dispo.ok && 'Index de littérature absent';
const ROOT = path.resolve(import.meta.dirname, '../..');
const parse = (v) => definitions.chercher_litterature.inputSchema.safeParse(v);

test('chercher_litterature : schéma strict', () => {
  assert.ok(parse({question: 'nécropole de Brumath'}).success);
  assert.ok(parse({question: 'tumulus', site_id: 'SITE-b9c702ca64c6b072', langue: 'de', limite: 3}).success);
  assert.equal(parse({question: 'ab'}).success, false);
  assert.equal(parse({question: 'x'.repeat(301)}).success, false);
  assert.equal(parse({question: 'tumulus', site_id: 'pas-un-site'}).success, false);
  assert.equal(parse({question: 'tumulus', limite: 11}).success, false);
  assert.equal(parse({question: 'tumulus', langue: 'en'}).success, false);
});

test('chercher_litterature : résultats traçables jusqu\'au document', {skip}, async () => {
  const r = await definitions.chercher_litterature.execute({question: 'nécropole hallstattienne de Brumath', limite: 5});
  assert.equal(r.type, 'litterature');
  assert.match(r.avertissement, /à vérifier/);
  assert.ok(r.passages.length > 0 && r.passages.length <= 5);
  for (const p of r.passages) {
    assert.match(p.passage_id, /^PASS-[0-9a-f]{16}$/);
    assert.ok(p.document && (p.page != null || p.section));
    assert.ok(p.extrait.length <= litterature.EXTRAIT_MAX + 1);
    // le passage complet est identique au texte du fichier source, aux offsets indiqués
    const plein = await litterature.passage(p.passage_id);
    const source = fs.readFileSync(path.resolve(ROOT, plein.source_fichier), 'utf-8');
    assert.equal(source.slice(plein.offset_debut, plein.offset_fin), plein.texte);
    assert.ok(plein.texte.startsWith(p.extrait.replace(/…$/, '')) || plein.texte.includes(p.extrait.slice(0, 40)));
  }
});

test('chercher_litterature : filtre par site (liens avec provenance)', {skip}, async () => {
  const r = await definitions.chercher_litterature.execute({question: 'tumulus', site_id: 'SITE-b9c702ca64c6b072', limite: 4});
  assert.ok(r.total > 0);
  for (const p of r.passages) {
    assert.ok(p.sites.length > 0);
    assert.ok(p.sites.every((s) => ['EXTRACTED', 'INFERRED', 'AMBIGUOUS'].includes(s.provenance)));
  }
});

test('passage : identifiant invalide ou inconnu → null', {skip}, async () => {
  assert.equal(await litterature.passage('x'), null);
  assert.equal(await litterature.passage('PASS-0000000000000000'), null);
});

test('index absent → erreur explicite, jamais de donnée inventée', async () => {
  const avant = process.env.LITERATURE_DIR;
  process.env.LITERATURE_DIR = path.join(ROOT, 'data', 'literature-inexistant');
  try {
    const r = await definitions.chercher_litterature.execute({question: 'nécropole de Brumath'});
    assert.match(r.erreur, /Index de littérature absent/);
    assert.equal(r.passages, undefined);
  } finally {
    if (avant === undefined) delete process.env.LITERATURE_DIR;
    else process.env.LITERATURE_DIR = avant;
  }
});

test('la recherche n\'écrit pas dans le graphe Neo4j', {skip: skip || ((await health()).ok ? false : 'Neo4j arrêté')}, async () => {
  const compte = async () => (await cypherObjects('MATCH (n) RETURN count(n) AS n'))[0].n;
  const avant = await compte();
  await definitions.chercher_litterature.execute({question: 'nécropole de Brumath'});
  assert.equal(await compte(), avant);
});

test('relations inférées : champ séparé, provenance et citation, jamais mêlées aux faits', {skip}, async () => {
  const f = path.join(ROOT, 'data', 'literature', 'relations.sqlite');
  if (!fs.existsSync(f)) return;
  const {DatabaseSync} = await import('node:sqlite');
  const con = new DatabaseSync(f, {readOnly: true});
  const ligne = con.prepare('SELECT passage_id FROM relations LIMIT 1').get();
  con.close();
  if (!ligne) return;
  const plein = await litterature.passage(ligne.passage_id);
  assert.ok(plein.relations_inferees.length > 0);
  for (const r of plein.relations_inferees) {
    assert.ok(['EXTRACTED', 'INFERRED', 'AMBIGUOUS'].includes(r.provenance));
    assert.ok(r.citation && plein.texte.replace(/\s+/g, ' ').includes(r.citation));
  }
  const r = await definitions.chercher_litterature.execute({question: 'nécropole', limite: 3});
  assert.ok(Array.isArray(r.relations_inferees));
  assert.equal(r.sites, undefined); // aucun « fait du graphe » dans la sortie de la littérature
});
