// Règles de confiance : pures, sans Neo4j ni LLM.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evaluerConfiance} from '../server/confidence.js';

const precise = {phase_id: 'SITE-a-PH1', periode: 'Hallstatt', sous_periode: 'Ha D'};
const sain = {verdict: 'ok', precision_loc: 'exact', variantes_nom: [], fusion: false, phases: [precise]};

test('aucune réserve → haute, sans raison', () => {
  assert.deepEqual(evaluerConfiance(sain), {niveau: 'haute', raisons: []});
});

test('datation large : période sans sous-période ou indéterminée', () => {
  const sansSous = evaluerConfiance({...sain, phases: [{periode: 'La Tène'}]});
  assert.deepEqual(sansSous.raisons, ['datation_large']);
  assert.equal(sansSous.niveau, 'moyenne');
  assert.ok(evaluerConfiance({...sain, phases: [{periode: 'indéterminé'}]}).raisons.includes('datation_large'));
  assert.ok(evaluerConfiance({...sain, phases: []}).raisons.includes('datation_large'));
});

test('datation large : bornes chiffrées au-delà du seuil de 150 ans', () => {
  const large = {periode: 'Hallstatt', datation_debut: -800, datation_fin: -450};
  assert.ok(evaluerConfiance({...sain, phases: [large]}).raisons.includes('datation_large'));
  const serree = {periode: 'Hallstatt', datation_debut: -600, datation_fin: -500};
  assert.deepEqual(evaluerConfiance({...sain, phases: [serree]}).raisons, []);
});

test('une seule phase précise suffit à lever la datation large', () => {
  const r = evaluerConfiance({...sain, phases: [{periode: 'indéterminé'}, precise]});
  assert.deepEqual(r.raisons, []);
});

test('probable : verdict douteux ou position au centroïde → faible', () => {
  for (const verdict of ['à_vérifier', 'incohérent', 'non_recoupé', 'non_géolocalisé']) {
    const r = evaluerConfiance({...sain, verdict});
    assert.deepEqual(r.raisons, ['probable']);
    assert.equal(r.niveau, 'faible');
  }
  assert.ok(evaluerConfiance({...sain, precision_loc: 'centroïde'}).raisons.includes('probable'));
});

test('doublon fusionné : variantes de nom ou identifiants issus d\'un autre site', () => {
  assert.deepEqual(evaluerConfiance({...sain, variantes_nom: ['Bâle']}).raisons, ['doublon_fusionne']);
  const r = evaluerConfiance({...sain, fusion: true});
  assert.deepEqual(r, {niveau: 'moyenne', raisons: ['doublon_fusionne']});
});

test('deux réserves ou plus → faible', () => {
  const r = evaluerConfiance({...sain, fusion: true, phases: [{periode: 'La Tène'}]});
  assert.deepEqual(r.raisons, ['datation_large', 'doublon_fusionne']);
  assert.equal(r.niveau, 'faible');
});
