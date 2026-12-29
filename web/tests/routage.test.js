// Routage d'intention : questions de littérature vs questions du graphe (pur, sans LLM).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {derniereQuestion, intentionLitterature} from '../server/routage.js';
import {chargerQuestions} from './eval/eval-lib.js';

test('questions de littérature du jeu d\'évaluation : routées vers chercher_litterature', () => {
  const {questions} = chargerQuestions();
  for (const q of questions.filter((x) => x.categorie === 'litterature')) {
    assert.equal(intentionLitterature(q.question), true, q.id);
  }
});

test('questions du graphe (hors littérature) : jamais routées', () => {
  const {questions} = chargerQuestions();
  const routees = questions.filter((q) => q.categorie !== 'litterature' && intentionLitterature(q.question));
  // hors_graphe : un routage vers la littérature y est acceptable (réponse « non documenté » si rien de pertinent)
  assert.deepEqual(routees.filter((q) => q.categorie !== 'hors_graphe').map((q) => q.id), []);
});

test('dénombrement, fiche, sources, rayon : au modèle', () => {
  for (const q of [
    'Combien de sites ont une phase Hallstatt ?',
    'Donne la fiche du site de Bâle.',
    'Quelles sont les sources du site de Mulhouse ?',
    'Quels sites sont à moins de 10 km de Colmar ?',
  ]) assert.equal(intentionLitterature(q), false, q);
});

test('derniereQuestion : parts et contenu texte', () => {
  assert.equal(derniereQuestion([{role: 'user', parts: [{type: 'text', text: 'a'}, {type: 'text', text: 'b'}]}]), 'a b');
  assert.equal(derniereQuestion([{role: 'user', content: 'x'}, {role: 'assistant', content: 'y'}]), 'x');
  assert.equal(derniereQuestion([]), '');
});
