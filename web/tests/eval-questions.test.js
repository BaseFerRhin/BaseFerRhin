// Jeu d'évaluation : structure du fichier et logique de notation (sans Neo4j ni LLM).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import YAML from 'yaml';
import fs from 'node:fs';
import {
  BORNES, CATEGORIES, QUESTIONS_PATH, chargerQuestions, moyenneEcart, noterOutil,
  noterReponse, resumer, validerQuestions, verifierTexte,
} from './eval/eval-lib.js';

const doc = () => YAML.parse(fs.readFileSync(QUESTIONS_PATH, 'utf-8'));

test('questions.yaml : valide, entre 30 et 50 questions, toutes catégories couvertes', () => {
  const {questions, graphe, hash} = chargerQuestions();
  assert.ok(questions.length >= BORNES.min && questions.length <= BORNES.max);
  assert.equal(questions.length, 49);
  assert.equal(graphe.sites, 503);
  assert.match(hash, /^[0-9a-f]{12}$/);
  for (const c of CATEGORIES) {
    assert.ok(questions.filter((q) => q.categorie === c).length >= (c === 'litterature' ? BORNES.minLitterature : BORNES.minParCategorie), c);
  }
});

test('validation : rejette doublons, catégorie inconnue, attendu vide, bornes', () => {
  const d = doc();
  assert.deepEqual(validerQuestions(d), []);
  const doublon = structuredClone(d);
  doublon.questions[1].id = doublon.questions[0].id;
  assert.ok(validerQuestions(doublon).some((e) => /dupliqué/.test(e)));
  const cat = structuredClone(d);
  cat.questions[0].categorie = 'divers';
  assert.ok(validerQuestions(cat).some((e) => /catégorie inconnue/.test(e)));
  const vide = structuredClone(d);
  vide.questions[0].attendu = {};
  assert.ok(validerQuestions(vide).some((e) => /vide/.test(e)));
  const peu = structuredClone(d);
  peu.questions = peu.questions.slice(0, 10);
  assert.ok(validerQuestions(peu).some((e) => /attendues/.test(e)));
  const oracle = structuredClone(d);
  oracle.questions[0].oracle = {outil: 'cypher_lecture', params: {}};
  assert.ok(validerQuestions(oracle).some((e) => /oracle inconnu/.test(e)));
});

test('verifierTexte : nombre isolé, ids ignorés pour les nombres, accents tolérés', () => {
  assert.equal(verifierTexte({nombre: 151}, 'Il y a 151 sites.').nombre, true);
  assert.equal(verifierTexte({nombre: 151}, 'Il y a 1510 sites.').nombre, false);
  assert.equal(verifierTexte({nombre: 151}, 'Voir `SITE-0151abc151de0000`').nombre, false);
  assert.equal(verifierTexte({periode: ['La Tène']}, 'Phase la tene (LT C)').periode, true);
  assert.equal(verifierTexte({non_documente: true}, '**Non documenté.** …').non_documente, true);
  assert.equal(verifierTexte({site_ids: ['SITE-a1', 'SITE-b2']}, '`SITE-a1`').site_ids, false);
});

test('noterReponse : un refus rejeté par le contrôle de citations échoue sauf si « non documenté » est attendu', () => {
  const q = {attendu: {nombre: 5}, outil_attendu: ['sites_par_type']};
  const refus = {texte: 'Non documenté. …', outils: [], grounding: {ok: false}};
  assert.equal(noterReponse(q, refus).ok, false);
  const bon = {texte: 'Il y a 5 sites `SITE-a1b2c3`', outils: ['sites_par_type'], grounding: {ok: true}};
  const n = noterReponse(q, bon);
  assert.equal(n.ok, true);
  assert.equal(n.outil_appele, true);
  const qh = {attendu: {non_documente: true}, outil_attendu: []};
  assert.equal(noterReponse(qh, {...refus}).ok, true);
});

test('noterOutil : nombre, ids, périodes, non documenté', () => {
  const q = {attendu: {nombre: 2, site_ids: ['SITE-aaaaaa']}};
  assert.equal(noterOutil(q, {total: 2, sites: [{site_id: 'SITE-aaaaaa'}]}).ok, true);
  assert.equal(noterOutil(q, {total: 3, sites: [{site_id: 'SITE-aaaaaa'}]}).ok, false);
  assert.equal(noterOutil({attendu: {non_documente: true}}, {total: 0, sites: []}).ok, true);
  assert.equal(noterOutil({attendu: {non_documente: true}}, [{site_id: 'SITE-aaaaaa'}]).ok, false);
  const f = {site: {type_site: 'oppidum'}, phases: [{periode: 'La Tène'}]};
  assert.equal(noterOutil({attendu: {type_site: 'oppidum', periode: ['La Tène']}}, f).ok, true);
});

test('resumer : score par catégorie et global ; moyenneEcart', () => {
  const s = resumer([
    {categorie: 'periode', ok: true, outil_appele: true},
    {categorie: 'periode', ok: false, outil_appele: true},
    {categorie: 'type', ok: true, outil_appele: false},
  ]);
  assert.equal(s.parCategorie.periode.pct, 50);
  assert.equal(s.parCategorie.type.pct, 100);
  assert.equal(s.parCategorie.spatial.pct, null);
  assert.equal(s.global.reussis, 2);
  assert.deepEqual(moyenneEcart([50, 100]), {moyenne: 75, ecart: 25});
  assert.deepEqual(moyenneEcart([null]), {moyenne: null, ecart: null});
});
