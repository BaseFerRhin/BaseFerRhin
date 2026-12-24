// Client Neo4j de BaseFerRhin : API HTTP transactionnelle, instance dédiée du projet.
// Jamais l'instance Homebrew (7474/7687) ni celle de UniversalCdisc (7475/7688) :
// on ne parle qu'à 127.0.0.1:7476, l'instance de data/neo4j (voir src/graph/neo4j_local.py).
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');

const NEO4J_HTTP_URL = (process.env.NEO4J_HTTP_URL || 'http://127.0.0.1:7476').replace(/\/+$/, '');
const NEO4J_DB = process.env.NEO4J_DB || 'neo4j';
const PASSWORD_FILE = path.join(PROJECT_ROOT, 'data', 'neo4j', 'password.txt');

function password() {
  if (!fs.existsSync(PASSWORD_FILE)) {
    throw new Error(
      'Neo4j : mot de passe absent (data/neo4j/password.txt). Lancez « python -m src.graph all ».'
    );
  }
  return fs.readFileSync(PASSWORD_FILE, 'utf-8').trim();
}

// Exécute une requête Cypher ; renvoie {columns, rows}. Lève une Error sur erreur Cypher/HTTP.
export async function cypher(statement, parameters = {}) {
  const body = JSON.stringify({statements: [{statement, parameters}]});
  const auth = Buffer.from(`neo4j:${password()}`).toString('base64');
  const res = await fetch(`${NEO4J_HTTP_URL}/db/${NEO4J_DB}/tx/commit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Neo4j HTTP ${res.status} : ${text.slice(0, 300)}`);
  }
  const json = await res.json();
  if (json.errors && json.errors.length) {
    throw new Error(json.errors.map((e) => `${e.code}: ${e.message}`).join('; '));
  }
  const r = json.results[0];
  return {columns: r.columns, rows: r.data.map((d) => d.row)};
}

// Idem cypher mais chaque ligne est un objet {colonne: valeur}.
export async function cypherObjects(statement, parameters = {}) {
  const {columns, rows} = await cypher(statement, parameters);
  return rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
}

// Sonde de l'instance (sans appel au LLM) : {ok, url} ou {ok:false, url, error}.
export async function health() {
  try {
    await cypher('RETURN 1 AS ok');
    return {ok: true, url: NEO4J_HTTP_URL};
  } catch (e) {
    return {ok: false, url: NEO4J_HTTP_URL, error: e.message};
  }
}