// Lecture seule de l'index de littérature (data/literature) : passages LanceDB, liens SQLite.
// Écrit par le pipeline Python (python -m src.literature) ; jamais modifié depuis le serveur web.
// Recherche hybride : plein texte (toponymes) + vecteurs Ollama (si un modèle d'embedding est indexé).
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {DatabaseSync} from 'node:sqlite';
import * as lancedb from '@lancedb/lancedb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DIR = () => process.env.LITERATURE_DIR || path.join(PROJECT_ROOT, 'data', 'literature');
const OLLAMA = () => (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');

export const EXTRAIT_MAX = 700;
export const LIMITE_DEFAUT = 5;
export const ID_PASSAGE = /^PASS-[0-9a-f]{16}$/;

const MOTS_VIDES = new Set(
  ('le la les des du de un une et est dans sur par pour au aux que qui avec ce cette ses son sont ou où en à il elle ' +
    'quel quelle quels quelles que dit sait littérature selon der die das und ist von mit den dem ein eine auf für').split(' ')
);

let cache = {dir: null, db: null};

async function ouvrir() {
  const dir = DIR();
  const index = path.join(dir, 'index');
  if (!fs.existsSync(index)) {
    throw new Error("Index de littérature absent : lancer « python -m src.literature index » (puis « embed »).");
  }
  if (cache.dir !== index) cache = {dir: index, db: await lancedb.connect(index)};
  return cache.db;
}

function sqlite(nom) {
  const f = path.join(DIR(), nom);
  return fs.existsSync(f) ? new DatabaseSync(f, {readOnly: true}) : null;
}

export async function disponible() {
  try {
    const db = await ouvrir();
    const t = await db.tableNames();
    return {ok: t.includes('passages'), vecteurs: t.includes('vecteurs')};
  } catch (e) {
    return {ok: false, vecteurs: false, erreur: e.message};
  }
}

const plier = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Noms propres de la question (majuscule hors début de phrase) : un passage doit en contenir au moins un,
// sinon la recherche plein texte renverrait des passages sans rapport (toponyme absent du corpus).
export function termesObligatoires(question) {
  const mots = question.replace(/[«»"“”()?!,;:]/g, ' ').split(/\s+/).filter(Boolean);
  return mots
    .slice(1)
    .filter((m) => /^\p{Lu}/u.test(m) && plier(m).replace(/[^a-z]/g, '').length >= 4)
    .map((m) => plier(m).replace(/[^a-z-]/g, ''));
}

const sansSyntaxe = (q) =>
  q.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((m) => m.length > 1 && !MOTS_VIDES.has(m.toLowerCase())).join(' ');

async function vecteurRequete(db, question) {
  const tables = await db.tableNames();
  if (!tables.includes('vecteurs')) return null;
  const meta = await db.openTable('meta');
  const [m] = await meta.query().where("cle = 'embedding_model'").limit(1).toArray();
  if (!m) return null;
  try {
    const r = await fetch(`${OLLAMA()}/api/embed`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({model: m.valeur, input: [question]}),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return null;
    return (await r.json()).embeddings?.[0] ?? null;
  } catch {
    return null;
  }
}

function liensDe(ids) {
  const out = new Map(ids.map((i) => [i, []]));
  const con = sqlite('liens.sqlite');
  if (!con || !ids.length) return out;
  try {
    const stmt = con.prepare('SELECT site_id, methode, provenance, score FROM liens WHERE passage_id = ? ORDER BY (provenance = \'EXTRACTED\') DESC, score DESC');
    for (const id of ids) out.set(id, stmt.all(id).map((l) => ({site_id: l.site_id, methode: l.methode, provenance: l.provenance, score: l.score})));
  } finally {
    con.close();
  }
  return out;
}

function passagesDuSite(site_id) {
  const con = sqlite('liens.sqlite');
  if (!con) return [];
  try {
    return con.prepare('SELECT DISTINCT passage_id FROM liens WHERE site_id = ?').all(site_id).map((r) => r.passage_id);
  } finally {
    con.close();
  }
}

function relationsDe(ids) {
  const con = sqlite('relations.sqlite');
  if (!con || !ids.length) return [];
  try {
    const q = `SELECT rel_id, sujet, predicat, objet, provenance, confiance, passage_id, citation FROM relations WHERE passage_id IN (${ids.map(() => '?').join(',')})`;
    return con.prepare(q).all(...ids);
  } catch {
    return [];
  } finally {
    con.close();
  }
}

async function documents(db) {
  const rows = await (await db.openTable('documents')).query().limit(1000).toArray();
  return new Map(rows.map((d) => [d.doc_id, d]));
}

const nettoyer = (r, docs, liens) => ({
  passage_id: r.passage_id,
  doc_id: r.doc_id,
  document: docs.get(r.doc_id)?.titre ?? r.doc_id,
  page: r.page_pdf ?? null,
  section: r.section ?? null,
  langue: r.langue,
  qualite_ocr: r.qualite_ocr,
  sites: (liens.get(r.passage_id) ?? []).slice(0, 5),
});

const tronquer = (t) => (t.length > EXTRAIT_MAX ? `${t.slice(0, EXTRAIT_MAX).trimEnd()}…` : t);

// Recherche hybride ; renvoie {mode, total, passages[], relations_inferees[]}.
export async function chercher({question, site_id, langue, limite = LIMITE_DEFAUT}) {
  const db = await ouvrir();
  const docs = await documents(db);
  const passages = await db.openTable('passages');
  const N = Math.max(limite * 4, 20);

  let restreints = null;
  if (site_id) {
    restreints = passagesDuSite(site_id);
    if (!restreints.length) return {mode: 'plein_texte', total: 0, passages: [], relations_inferees: []};
  }
  const filtres = [];
  if (langue) filtres.push(`langue = '${langue === 'de' ? 'de' : 'fr'}'`);
  if (restreints) filtres.push(`passage_id IN (${restreints.map((i) => `'${i.replace(/[^A-Za-z0-9-]/g, '')}'`).join(',')})`);
  const where = filtres.join(' AND ');

  const classements = [];
  const lignes = new Map();
  const texte = sansSyntaxe(question);
  if (texte) {
    let q = passages.search(texte, 'fts').limit(N);
    if (where) q = q.where(where);
    const r = await q.toArray();
    classements.push(r.map((x) => x.passage_id));
    for (const x of r) lignes.set(x.passage_id, x);
  }
  let mode = 'plein_texte';
  const v = await vecteurRequete(db, question);
  if (v) {
    const vt = await db.openTable('vecteurs');
    const proches = await vt.search(v).limit(N * (where ? 5 : 1)).toArray();
    const ids = proches.map((x) => x.passage_id);
    if (ids.length) {
      const q = passages.query().where(`passage_id IN (${ids.map((i) => `'${i}'`).join(',')})${where ? ` AND ${where}` : ''}`).limit(N);
      const lus = await q.toArray();
      const ordre = new Map(ids.map((i, k) => [i, k]));
      lus.sort((a, b) => ordre.get(a.passage_id) - ordre.get(b.passage_id));
      classements.push(lus.map((x) => x.passage_id));
      for (const x of lus) lignes.set(x.passage_id, x);
      mode = 'hybride';
    }
  }
  const obligatoires = termesObligatoires(question);
  if (obligatoires.length) {
    for (const [id, ligne] of lignes) {
      const t = plier(ligne.texte);
      if (!obligatoires.some((o) => t.includes(o))) lignes.delete(id);
    }
    for (let i = 0; i < classements.length; i++) classements[i] = classements[i].filter((id) => lignes.has(id));
  }
  const fusion = new Map();
  for (const c of classements) c.forEach((id, rang) => fusion.set(id, (fusion.get(id) ?? 0) + 1 / (60 + rang + 1)));
  const maxi = classements.length / 61 || 1;
  const choisis = [...fusion.entries()].sort((a, b) => b[1] - a[1]).slice(0, limite);
  const liens = liensDe(choisis.map(([id]) => id));
  const out = choisis.map(([id, s]) => ({
    ...nettoyer(lignes.get(id), docs, liens),
    extrait: tronquer(String(lignes.get(id).texte)),
    score: Math.round((s / maxi) * 1000) / 1000,
  }));
  return {
    mode,
    total: out.length,
    passages: out,
    relations_inferees: relationsDe(out.map((p) => p.passage_id)),
  };
}

// Passage complet (relecture depuis l'interface) ; null si inconnu.
export async function passage(id) {
  if (!ID_PASSAGE.test(id)) return null;
  const db = await ouvrir();
  const [r] = await (await db.openTable('passages')).query().where(`passage_id = '${id}'`).limit(1).toArray();
  if (!r) return null;
  const docs = await documents(db);
  const d = docs.get(r.doc_id);
  const liens = liensDe([id]);
  return {
    ...nettoyer(r, docs, liens),
    texte: r.texte,
    source_fichier: r.source_fichier,
    offset_debut: Number(r.offset_debut),
    offset_fin: Number(r.offset_fin),
    document_chemin: d?.chemin ?? null,
    sites: liens.get(id),
    relations_inferees: relationsDe([id]),
  };
}
