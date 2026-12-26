// Contrôle des citations : pur, sans Neo4j ni LLM.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Ledger, NON_DOCUMENTE, groundUIStream, verifier} from '../server/grounding.js';

const A = 'SITE-0190165afb6becd9';
const B = 'SITE-378ea3620ebed165';

function ledger() {
  const l = new Ledger();
  l.add({
    total: 2,
    sites: [
      {site_id: A, nom_site: 'Offenburg', commune: 'Offenburg', confiance: {niveau: 'faible', raisons: ['probable']}},
      {site_id: B, nom_site: 'Bâle', commune: 'Basel', confiance: {niveau: 'haute', raisons: []}},
    ],
  });
  l.add({sources: [{source_id: `${A}-SRC1`, reference: 'data/sources/golden_sites.csv'}]});
  return l;
}

test('réponse citée par site_id → transmise telle quelle', () => {
  const v = verifier(`Offenburg (\`${A}\`) est un habitat.`, ledger());
  assert.equal(v.ok, true);
  assert.deepEqual(v.cites, [A]);
  assert.match(v.texte, /habitat/);
});

test('réponse citée par source → acceptée', () => {
  const v = verifier('Cette donnée vient de data/sources/golden_sites.csv : 2 sites.', ledger());
  assert.equal(v.ok, true);
});

test('site_id inventé → rejeté, « non documenté »', () => {
  const v = verifier(`Le site \`${A}\` et \`SITE-deadbeefdeadbeef\` sont proches.`, ledger());
  assert.equal(v.ok, false);
  assert.deepEqual(v.rejetes, ['SITE-deadbeefdeadbeef']);
  assert.match(v.texte, new RegExp(NON_DOCUMENTE));
  assert.doesNotMatch(v.texte, /proches/);
});

test('identifiant tronqué → rejeté', () => {
  assert.equal(verifier('Voir `SITE-0190165a…`', ledger()).ok, false);
});

test('factuel sans aucune donnée d\'outil → « non documenté »', () => {
  const v = verifier('Il y a 151 sites Hallstatt.', new Ledger());
  assert.equal(v.ok, false);
  assert.match(v.texte, /Non documenté/);
});

test('factuel sans identifiant mais données existantes → le serveur ajoute les sites renvoyés', () => {
  const v = verifier('Il y a 2 sites : Offenburg et Bâle.', ledger());
  assert.equal(v.ok, true);
  assert.equal(v.ajoutees, true);
  assert.deepEqual(v.cites.sort(), [A, B].sort());
  assert.match(v.texte, /Sources : /);
});

test('résultat vide / erreur d\'outil → pas de donnée, réponse chiffrée rejetée', () => {
  const l = new Ledger();
  l.add({erreur: 'Site SITE-0000 introuvable'});
  l.add({total: 0, sites: []});
  assert.equal(l.hasData, false);
  assert.equal(verifier('Il y a 12 sites.', l).ok, false);
});

test('refus explicite et réponses non factuelles → non bloqués', () => {
  assert.equal(verifier('Non documenté : le graphe ne couvre pas cette question.', new Ledger()).ok, true);
  assert.equal(verifier('Quelle période souhaitez-vous ?', new Ledger()).ok, true);
  assert.equal(verifier('Bonjour, que puis-je faire pour vous ?', new Ledger()).ok, true);
});

test('refus qui cite un identifiant inventé → rejeté malgré tout', () => {
  assert.equal(verifier('Non documenté, mais voyez SITE-deadbeefdeadbeef.', ledger()).ok, false);
});

test('flux : le texte est retenu, vérifié, puis émis avec la confiance des sites cités', async () => {
  const chunks = [
    {type: 'start'},
    {type: 'tool-output-available', toolCallId: 't', output: {sites: [{site_id: A, nom_site: 'Offenburg', confiance: {niveau: 'faible', raisons: ['probable']}}]}},
    {type: 'text-start', id: '1'},
    {type: 'text-delta', id: '1', delta: `Offenburg : \`${A}\``},
    {type: 'text-end', id: '1'},
    {type: 'finish'},
  ];
  const source = new ReadableStream({
    start(c) {
      chunks.forEach((x) => c.enqueue(x));
      c.close();
    },
  });
  const out = [];
  let rapport;
  for await (const c of groundUIStream(source, {onResult: (v) => (rapport = v)})) out.push(c);
  const types = out.map((c) => c.type);
  assert.deepEqual(types, ['start', 'tool-output-available', 'text-start', 'text-delta', 'text-end', 'message-metadata', 'finish']);
  const meta = out.find((c) => c.type === 'message-metadata').messageMetadata;
  assert.equal(meta.confiance[A].niveau, 'faible');
  assert.equal(meta.grounding.ok, true);
  assert.equal(rapport.ok, true);
});

test('flux : un texte avec identifiant inventé n\'est jamais émis', async () => {
  const source = new ReadableStream({
    start(c) {
      c.enqueue({type: 'text-start', id: '1'});
      c.enqueue({type: 'text-delta', id: '1', delta: 'Le site SITE-deadbeefdeadbeef est un oppidum.'});
      c.enqueue({type: 'text-end', id: '1'});
      c.enqueue({type: 'finish'});
      c.close();
    },
  });
  let tout = '';
  for await (const c of groundUIStream(source)) if (c.type === 'text-delta') tout += c.delta;
  assert.doesNotMatch(tout, /deadbeef\w*? est un oppidum/);
  assert.match(tout, /Non documenté/);
});
