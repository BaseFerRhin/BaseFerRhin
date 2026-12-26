// Tests de l'assistant : outils Neo4j, puis un échange réel avec llama (Ollama).
// Prérequis : instance Neo4j (python -m src.graph start) ; llama3.2:3b pour le test de chat.
import assert from 'node:assert/strict';
import {test} from 'node:test';

process.env.OLLAMA_MODEL = 'llama3.2:3b';
const {health, chat} = await import('../server/assistant.js');
const {cypherObjects} = await import('../server/neo4j.js');

const h = await health();

test('le modèle par défaut des tests est llama', () => {
  assert.equal(h.defaultModel, 'llama3.2:3b');
  assert.ok(h.models.some((m) => m.id === 'llama3.2:3b'));
});

test('graphe : 503 sites', {skip: !h.neo4j.ok && 'Neo4j arrêté'}, async () => {
  const [row] = await cypherObjects('MATCH (s:Site) RETURN count(s) AS n');
  assert.equal(row.n, 503);
});

test('chat llama : appelle recherche_sites et répond', {skip: !(h.neo4j.ok && h.ollama.ok) && 'Neo4j ou Ollama arrêté', timeout: 120000}, async () => {
  const req = {
    body: {
      model: 'llama3.2:3b',
      messages: [{role: 'user', parts: [{type: 'text', text: 'Cherche les sites dont le nom contient Offenburg.'}]}],
    },
    on() {},
    signal: undefined,
  };
  const chunks = [];
  const res = {
    headersSent: false,
    status() { return this; },
    setHeader() {},
    flushHeaders() {},
    write(c) { chunks.push(Buffer.from(c)); },
    end() {},
    json(o) { chunks.push(Buffer.from(JSON.stringify(o))); },
  };
  await chat(req, res);
  const out = Buffer.concat(chunks).toString('utf-8');
  assert.match(out, /recherche_sites/);
  assert.match(out, /SITE-0190165afb6becd9/);
  assert.match(out, /text-delta/);
});

test('suggest : contrat JSON strict — suggestions[] (fixture synthétique)', {skip: !h.ollama.ok && 'Ollama arrêté', timeout: 180000}, async () => {
  const {generateSuggestions} = await import('../server/assistant.js');
  // Fixture clairement synthétique (test de contrat, pas de donnée produit) :
  // sans source étayée, le modèle doit renvoyer une liste vide — rien d'inventé.
  const context = {
    site: {
      site_id: 'SITE-TEST-CONTRAT',
      nom_site: 'Site de contrat',
      commune: 'Test',
      pays: 'FR',
      type_site: 'habitat',
      latitude: null,
      longitude: null,
    },
    phases: [],
    sources: [],
    references: [],
    question: null,
  };
  const out = await generateSuggestions(context, 'llama3.2:3b');
  assert.ok(Array.isArray(out.suggestions), 'suggestions[] attendu');
  assert.equal(typeof out.raw, 'string');
  // Chaque suggestion (le cas échéant) porte field + proposed.
  for (const s of out.suggestions) {
    assert.equal(typeof s.field, 'string');
    assert.ok(s.proposed != null);
  }
});
