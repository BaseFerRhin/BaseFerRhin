// Bibliothèque de l'évaluation de l'assistant : chargement/validation des questions et notation.
// Sans effet de bord (aucun appel réseau) : testée par tests/eval-questions.test.js.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import YAML from 'yaml';
import {definitions} from '../../server/assistant-tools.js';
import {Ledger} from '../../server/grounding.js';

export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const QUESTIONS_PATH = path.join(DIR, 'questions.yaml');
export const CATEGORIES = ['periode', 'type', 'spatial', 'sources', 'fiche', 'hors_graphe'];
export const CLES_ATTENDU = ['nombre', 'site_ids', 'periode', 'type_site', 'source', 'non_documente'];
export const BORNES = {min: 30, max: 50, minParCategorie: 3};

export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const liste = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

// Valide la structure du fichier ; renvoie la liste des erreurs (vide si valide).
export function validerQuestions(doc) {
  const erreurs = [];
  const qs = doc?.questions;
  if (!Array.isArray(qs)) return ['« questions » doit être une liste'];
  if (!Number.isInteger(doc?.graphe?.sites)) erreurs.push('« graphe.sites » (entier) est requis');
  if (qs.length < BORNES.min || qs.length > BORNES.max) {
    erreurs.push(`${qs.length} questions : entre ${BORNES.min} et ${BORNES.max} attendues`);
  }
  const ids = new Set();
  const parCategorie = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const q of qs) {
    const id = q?.id ?? '(sans id)';
    if (!q?.id || ids.has(q.id)) erreurs.push(`${id} : id manquant ou dupliqué`);
    ids.add(q?.id);
    if (!CATEGORIES.includes(q?.categorie)) erreurs.push(`${id} : catégorie inconnue « ${q?.categorie} »`);
    else parCategorie[q.categorie] += 1;
    if (typeof q?.question !== 'string' || q.question.trim().length < 10) erreurs.push(`${id} : question absente`);
    const a = q?.attendu;
    const cles = a && typeof a === 'object' ? Object.keys(a) : [];
    if (!cles.length) erreurs.push(`${id} : « attendu » vide`);
    for (const k of cles) if (!CLES_ATTENDU.includes(k)) erreurs.push(`${id} : clé attendu inconnue « ${k} »`);
    if (q?.oracle) {
      const def = definitions[q.oracle.outil];
      if (!def) erreurs.push(`${id} : outil d'oracle inconnu « ${q.oracle.outil} »`);
      else if (!def.inputSchema.safeParse(q.oracle.params ?? {}).success) {
        erreurs.push(`${id} : paramètres d'oracle invalides pour ${q.oracle.outil}`);
      }
    }
    for (const o of liste(q?.outil_attendu)) {
      if (!definitions[o]) erreurs.push(`${id} : outil_attendu inconnu « ${o} »`);
    }
  }
  for (const [c, n] of Object.entries(parCategorie)) {
    if (n < BORNES.minParCategorie) erreurs.push(`catégorie ${c} : ${n} question(s), minimum ${BORNES.minParCategorie}`);
  }
  return erreurs;
}

export function chargerQuestions(chemin = QUESTIONS_PATH) {
  const brut = fs.readFileSync(chemin, 'utf-8');
  const doc = YAML.parse(brut);
  const erreurs = validerQuestions(doc);
  if (erreurs.length) throw new Error(`Jeu de questions invalide :\n- ${erreurs.join('\n- ')}`);
  return {
    questions: doc.questions,
    graphe: doc.graphe,
    hash: crypto.createHash('sha256').update(brut).digest('hex').slice(0, 12),
  };
}

// ── Notation ──────────────────────────────────────────────────────────

// Compare une valeur attendue à un texte (réponse du modèle). Renvoie {cle: booléen}.
export function verifierTexte(attendu, texte) {
  const brut = String(texte ?? '');
  const sansIds = brut.replace(/SITE-[0-9a-fA-F]+(?:-[A-Za-z]+\d+)?/g, ' ');
  const bas = fold(brut);
  const res = {};
  if (attendu.nombre != null) res.nombre = new RegExp(`(?<![\\d.,])${attendu.nombre}(?![\\d])`).test(sansIds);
  if (attendu.site_ids) res.site_ids = attendu.site_ids.every((id) => brut.includes(id));
  if (attendu.periode) res.periode = liste(attendu.periode).every((p) => bas.includes(fold(p)));
  if (attendu.type_site) res.type_site = bas.includes(fold(attendu.type_site));
  if (attendu.source) res.source = bas.includes(fold(attendu.source));
  if (attendu.non_documente) res.non_documente = /non\s+document[ée]/i.test(brut);
  return res;
}

// Couche B : réponse finale de l'assistant (après contrôle des citations).
export function noterReponse(q, {texte, outils, grounding}) {
  const valeurs = verifierTexte(q.attendu, texte);
  const valeursOk = Object.values(valeurs).every(Boolean);
  const groundingOk = Boolean(q.attendu.non_documente) || grounding?.ok !== false;
  const attendus = liste(q.outil_attendu);
  const outilAppele = attendus.length === 0 || attendus.some((o) => outils.includes(o));
  return {ok: valeursOk && groundingOk, valeurs, grounding_ok: groundingOk, outil_appele: outilAppele};
}

// Couche A : résultat brut d'un outil exécuté avec l'oracle de la question.
export function noterOutil(q, sortie) {
  const a = q.attendu;
  const ledger = new Ledger();
  ledger.add(sortie);
  const total = sortie?.total ?? sortie?.total_sources ?? (Array.isArray(sortie) ? sortie.length : null);
  const res = {};
  if (a.nombre != null) res.nombre = total === a.nombre;
  if (a.site_ids) res.site_ids = a.site_ids.every((id) => ledger.siteIds.has(id));
  if (a.periode) {
    const per = new Set((sortie?.phases ?? []).map((p) => p.periode));
    res.periode = liste(a.periode).every((p) => per.has(p));
  }
  if (a.type_site) res.type_site = sortie?.site?.type_site === a.type_site;
  if (a.source) {
    res.source = (sortie?.references ?? sortie?.sources ?? []).some((r) =>
      fold(`${r.fichier ?? ''} ${r.reference ?? ''}`).includes(fold(a.source))
    );
  }
  if (a.non_documente) res.non_documente = total === 0 || (total == null && !ledger.hasData);
  return {ok: Object.values(res).every(Boolean), valeurs: res};
}

// Agrège des résultats [{categorie, ok, outil_appele?}] → {parCategorie, global}.
export function resumer(resultats) {
  const parCategorie = {};
  for (const c of CATEGORIES) parCategorie[c] = {reussis: 0, total: 0, outil: 0};
  for (const r of resultats) {
    const s = parCategorie[r.categorie];
    s.total += 1;
    if (r.ok) s.reussis += 1;
    if (r.outil_appele) s.outil += 1;
  }
  const g = {reussis: 0, total: 0, outil: 0};
  for (const s of Object.values(parCategorie)) {
    s.pct = s.total ? Math.round((1000 * s.reussis) / s.total) / 10 : null;
    g.reussis += s.reussis;
    g.total += s.total;
    g.outil += s.outil;
  }
  g.pct = g.total ? Math.round((1000 * g.reussis) / g.total) / 10 : null;
  return {parCategorie, global: g};
}

export function moyenneEcart(valeurs) {
  const v = valeurs.filter((x) => x != null);
  if (!v.length) return {moyenne: null, ecart: null};
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  const e = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
  return {moyenne: Math.round(m * 10) / 10, ecart: Math.round(e * 10) / 10};
}
