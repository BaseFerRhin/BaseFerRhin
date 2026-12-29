#!/usr/bin/env node
// Évaluation de l'assistant BaseFerRhin : `npm run eval [-- options]`.
//   couche A (--tools-only) : exécute l'oracle de chaque question directement sur les outils (sans LLM, déterministe) ;
//   couche B (défaut)       : interroge l'assistant complet (Ollama, llama3.2:3b, temperature 0, seed fixe).
// Lecture seule : aucune écriture dans Neo4j ni DuckDB ; seuls des rapports sous tests/eval/results/ sont créés.
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {
  CATEGORIES, DIR, chargerQuestions, moyenneEcart, noterOutil, noterReponse, resumer,
} from './eval-lib.js';

const {values: opt} = parseArgs({
  options: {
    'tools-only': {type: 'boolean', default: false},
    runs: {type: 'string', default: '1'},
    min: {type: 'string'},
    'min-litterature': {type: 'string', default: '70'},
    model: {type: 'string', default: 'llama3.2:3b'},
    seed: {type: 'string', default: '42'},
    categorie: {type: 'string'},
    only: {type: 'string'},
    timeout: {type: 'string', default: '180'},
    verbose: {type: 'boolean', default: false},
    help: {type: 'boolean', default: false},
  },
});

if (opt.help) {
  console.log(`Usage : npm run eval -- [--tools-only] [--runs N] [--min POURCENT] [--model ID] [--seed N]
                       [--min-litterature POURCENT] [--categorie C] [--only ID] [--timeout SECONDES] [--verbose]
Catégories : ${CATEGORIES.join(', ')}`);
  process.exit(0);
}

process.env.OLLAMA_MODEL = opt.model;
const {definitions} = await import('../../server/assistant-tools.js');
const {health: neoHealth, cypherObjects} = await import('../../server/neo4j.js');

function fail(msg) {
  console.error(`\n✖ ${msg}`);
  process.exit(2);
}

const toolsOnly = opt['tools-only'];
const runs = Math.max(1, Number.parseInt(opt.runs, 10) || 1);
const seed = Number.parseInt(opt.seed, 10);
const min = opt.min != null ? Number(opt.min) : toolsOnly ? 100 : null;
const minLitterature = Number(opt['min-litterature']);

let jeu;
try {
  jeu = chargerQuestions();
} catch (e) {
  fail(e.message);
}
let questions = jeu.questions;
if (opt.categorie) questions = questions.filter((q) => q.categorie === opt.categorie);
if (opt.only) questions = questions.filter((q) => q.id === opt.only);
if (!questions.length) fail('Aucune question sélectionnée.');

// ── Prérequis ─────────────────────────────────────────────────────────
const neo = await neoHealth();
if (!neo.ok) fail(`Neo4j injoignable (${neo.url}) : lancer « python -m src.graph start ».`);
const [{n: nbSites}] = await cypherObjects('MATCH (s:Site) RETURN count(s) AS n');
if (nbSites !== jeu.graphe.sites) {
  fail(`Le graphe contient ${nbSites} sites, le jeu de questions attend ${jeu.graphe.sites} : revoir questions.yaml.`);
}

const OLLAMA = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
let ollamaVersion = null;
if (!toolsOnly) {
  try {
    const v = await fetch(`${OLLAMA}/api/version`, {signal: AbortSignal.timeout(3000)});
    ollamaVersion = (await v.json()).version;
    const tags = await (await fetch(`${OLLAMA}/api/tags`, {signal: AbortSignal.timeout(3000)})).json();
    if (!tags.models.some((m) => m.name === opt.model)) fail(`Modèle absent d'Ollama : « ollama pull ${opt.model} ».`);
  } catch (e) {
    if (e?.code !== undefined || e instanceof TypeError || e?.name === 'TimeoutError') {
      fail(`Ollama injoignable (${OLLAMA}) : lancer « ollama serve ».`);
    }
    throw e;
  }
}

// ── Couche A : outils seuls ───────────────────────────────────────────
async function coucheA() {
  const res = [];
  for (const q of questions) {
    if (!q.oracle) continue;
    const def = definitions[q.oracle.outil];
    const params = def.inputSchema.parse(q.oracle.params ?? {});
    const sortie = await def.execute(params);
    const note = noterOutil(q, sortie);
    res.push({id: q.id, categorie: q.categorie, ok: note.ok, valeurs: note.valeurs});
  }
  return res;
}

// ── Couche B : assistant complet ──────────────────────────────────────
function lireSSE(texte) {
  const out = [];
  for (const bloc of texte.split('\n\n')) {
    const l = bloc.split('\n').find((x) => x.startsWith('data:'));
    if (!l) continue;
    const d = l.slice(5).trim();
    if (d === '[DONE]') continue;
    try {
      out.push(JSON.parse(d));
    } catch {
      /* ligne partielle ignorée */
    }
  }
  return out;
}

async function poser(runChat, q, graine) {
  const debut = Date.now();
  let verdict = null;
  try {
    const response = await runChat({
      messages: [{role: 'user', parts: [{type: 'text', text: q.question}]}],
      model: opt.model,
      temperature: 0,
      seed: graine,
      signal: AbortSignal.timeout(Number(opt.timeout) * 1000),
      onResult: (v) => {
        verdict = v;
      },
    });
    const chunks = lireSSE(await response.text());
    const outils = chunks.filter((c) => c.type === 'tool-input-available').map((c) => c.toolName);
    const texte = chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join('');
    const erreur = chunks.find((c) => c.type === 'error')?.errorText;
    const meta = chunks.findLast((c) => c.type === 'message-metadata')?.messageMetadata;
    const note = noterReponse(q, {texte, outils, grounding: meta?.grounding, passages_cites: meta?.passages ?? []});
    return {
      id: q.id, categorie: q.categorie, ...note, outils, ms: Date.now() - debut,
      reponse: texte.slice(0, 600), brut: verdict?.original?.slice(0, 600), erreur,
    };
  } catch (e) {
    return {id: q.id, categorie: q.categorie, ok: false, outil_appele: false, outils: [], ms: Date.now() - debut, erreur: String(e?.message ?? e)};
  }
}

async function coucheB() {
  const {runChat} = await import('../../server/assistant.js');
  const parRun = [];
  for (let r = 0; r < runs; r++) {
    const res = [];
    for (const q of questions) {
      const x = await poser(runChat, q, seed + r);
      res.push(x);
      process.stderr.write(`  [run ${r + 1}/${runs}] ${x.ok ? '✓' : '✗'} ${q.id} (${Math.round(x.ms / 1000)} s)${x.erreur ? ` — ${x.erreur.slice(0, 80)}` : ''}\n`);
      if (opt.verbose && !x.ok) process.stderr.write(`      attendu ${JSON.stringify(q.attendu)}\n      réponse ${JSON.stringify(x.reponse)}\n`);
    }
    parRun.push(res);
  }
  return parRun;
}

// ── Exécution et rapport ──────────────────────────────────────────────
const t0 = Date.now();
const rapport = {
  date: new Date().toISOString(),
  mode: toolsOnly ? 'outils' : 'bout-en-bout',
  modele: toolsOnly ? null : opt.model,
  ollama: ollamaVersion,
  seed: toolsOnly ? null : seed,
  temperature: toolsOnly ? null : 0,
  runs: toolsOnly ? 1 : runs,
  questions_hash: jeu.hash,
  questions: questions.length,
  sites_graphe: nbSites,
};

const ligne = (nom, s) =>
  `${nom.padEnd(12)} ${String(s.reussis).padStart(3)}/${String(s.total).padEnd(3)} ${s.pct == null ? '  -  ' : `${s.pct.toFixed(1).padStart(5)} %`}`;

let scoreGlobal;
console.log(`\nÉvaluation ${rapport.mode} — ${questions.length} questions, graphe ${nbSites} sites, questions@${jeu.hash}`);
if (toolsOnly) {
  const res = await coucheA();
  const s = resumer(res);
  rapport.resultats = res;
  rapport.score = s;
  // barrière stricte hors littérature ; la littérature a son propre seuil de rappel@5
  const hors = resumer(res.filter((x) => x.categorie !== 'litterature')).global;
  scoreGlobal = hors.total ? hors.pct : s.global.pct;
  rapport.score_hors_litterature = hors;
  const lit = s.parCategorie.litterature;
  if (lit.total && lit.pct < minLitterature) {
    console.error(`✖ rappel@5 de litterature ${lit.pct} % inférieur au seuil --min-litterature ${minLitterature} %`);
    process.exitCode = 1;
  }
  console.log(`Couche A — outils seuls (${res.length} questions avec oracle)\n`);
  for (const c of CATEGORIES) if (s.parCategorie[c].total) console.log(ligne(c, s.parCategorie[c]));
  console.log(`${'-'.repeat(26)}\n${ligne('GLOBAL', s.global)}`);
  if (lit.total) console.log(`\nrappel@5 de chercher_litterature : ${lit.reussis}/${lit.total} = ${lit.pct.toFixed(1)} %`);
  for (const r of res.filter((x) => !x.ok)) console.log(`  ✗ ${r.id} ${JSON.stringify(r.valeurs)}`);
} else {
  console.log(`Couche B — ${opt.model}, temperature 0, seed ${seed}${runs > 1 ? `, ${runs} runs` : ''}\n`);
  const parRun = await coucheB();
  const sommaires = parRun.map(resumer);
  rapport.resultats = parRun;
  rapport.score = sommaires[0];
  rapport.par_categorie = {};
  console.log('\ncatégorie    réussites   score' + (runs > 1 ? '        écart  outil appelé' : '   outil appelé'));
  for (const c of CATEGORIES) {
    if (!sommaires[0].parCategorie[c].total) continue; // catégorie non sélectionnée (--categorie)
    const pcts = sommaires.map((s) => s.parCategorie[c].pct);
    const outil = sommaires.map((s) => (s.parCategorie[c].total ? (100 * s.parCategorie[c].outil) / s.parCategorie[c].total : null));
    const me = moyenneEcart(pcts);
    const mo = moyenneEcart(outil);
    rapport.par_categorie[c] = {score: me, outil_appele: mo};
    const s = sommaires[0].parCategorie[c];
    console.log(`${c.padEnd(12)} ${String(s.reussis).padStart(3)}/${String(s.total).padEnd(3)}   ${me.moyenne.toFixed(1).padStart(5)} %${runs > 1 ? `   ± ${me.ecart.toFixed(1)}` : ''}   ${mo.moyenne.toFixed(0)} %`);
  }
  const globaux = moyenneEcart(sommaires.map((s) => s.global.pct));
  rapport.global = globaux;
  scoreGlobal = globaux.moyenne;
  console.log(`${'-'.repeat(40)}\nGLOBAL       ${sommaires[0].global.reussis}/${sommaires[0].global.total}      ${globaux.moyenne.toFixed(1)} %${runs > 1 ? `   ± ${globaux.ecart.toFixed(1)}` : ''}`);
}

rapport.duree_s = Math.round((Date.now() - t0) / 1000);
const dossier = path.join(DIR, 'results');
fs.mkdirSync(dossier, {recursive: true});
const nom = `eval-${rapport.mode}-${rapport.date.replace(/[:.]/g, '-')}.json`;
fs.writeFileSync(path.join(dossier, nom), JSON.stringify(rapport, null, 2));
console.log(`\nRapport : tests/eval/results/${nom} (${rapport.duree_s} s)`);

if (process.exitCode === 1) process.exit(1);
if (min != null && scoreGlobal < min) {
  console.error(`✖ Score global ${scoreGlobal} % inférieur au seuil --min ${min} %`);
  process.exit(1);
}
process.exit(0);
