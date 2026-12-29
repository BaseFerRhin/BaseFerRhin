// Normalisation chronologique pour l'assistant — miroir Node de
// src/domain/normalizers/periode.py + datation_parser.py.
// Source unique : data/reference/periodes.json (périodes, sous-périodes avec bornes,
// motifs FR/DE, sub_period_regex). Le référentiel n'est PAS modifié ici : siècles et
// accents sont traités en code (le Python les ignore encore — voir test de parité).
// Lecture seule : aucune écriture.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const REF = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../data/reference/periodes.json'
);

// Noms canoniques (mêmes libellés que datation_parser.py).
const CANON = {HALLSTATT: 'Hallstatt', LA_TENE: 'La Tène', TRANSITION: 'Hallstatt/La Tène'};

const data = JSON.parse(fs.readFileSync(REF, 'utf-8'));

// Périodes dans l'ordre de déclaration, avec motifs en minuscules sans accents.
export const PERIODES_REF = Object.entries(data.periodes).map(([code, info]) => ({
  code,
  name: CANON[code],
  debut: info.date_debut,
  fin: info.date_fin,
  motifs: [...(info.patterns_fr || []), ...(info.patterns_de || [])].map(fold),
  sous: Object.entries(info.sous_periodes || {}).map(([nom, s]) => ({
    nom,
    debut: s.date_debut,
    fin: s.date_fin,
  })),
}));

export const SUB_REGEX = new RegExp(data.sub_period_regex, 'i');

// Sous-périodes grossières → expands (miroir de datation_parser._expand_coarse).
const EXPAND_COARSE = {
  'Ha C': ['Ha C'],
  'Ha D': ['Ha D1', 'Ha D2', 'Ha D3'],
  'LT A': ['LT A'],
  'LT B': ['LT B1', 'LT B2'],
  'LT C': ['LT C1', 'LT C2'],
  'LT D': ['LT D1', 'LT D2'],
};

/** Minuscules + sans accents (« âge » → « age »), pour comparer motifs et entrée. */
export function fold(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// Siècles romains ou arabes : « VIe s. av. J.-C. », « 6e siècle », « VIIe s. av. J.-C. ».
const SIECLE_RE = /(\d{1,3}|[ivx]+)(?:e|er|ere)?\s*(?:si[èe]cle|s)\.?\s*(av\.?\s*j\.?-?c\.?|av\.|ap\.?\s*j\.?-?c\.?|j\.?-?c\.?)?/i;
const ROMAIN = {i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10};

/** « VIe s. av. J.-C. » → {debut: -600, fin: -501} ; null si non-siècle. */
export function parseSiecle(texte) {
  const m = SIECLE_RE.exec(texte);
  if (!m) return null;
  let n = ROMAIN[m[1].toLowerCase()];
  if (n === undefined) {
    n = Number.parseInt(m[1], 10);
    if (!Number.isFinite(n) || n < 1 || n > 99) return null;
  }
  const av = !m[2] || /av/i.test(m[2]); // « av. J.-C. » ou absent → avant J.-C.
  const debut = av ? -n * 100 : (n - 1) * 100 + 1;
  const fin = av ? -(n - 1) * 100 - 1 : n * 100;
  return {debut, fin};
}

function sousBounds(nom) {
  for (const p of PERIODES_REF) {
    const s = p.sous.find((x) => x.nom === nom);
    if (s) return s;
    if (EXPAND_COARSE[nom]) {
      const exp = EXPAND_COARSE[nom];
      const all = exp
        .map((e) => p.sous.find((x) => x.nom === e))
        .filter(Boolean);
      if (all.length) {
        return {
          nom,
          debut: Math.min(...all.map((x) => x.debut)),
          fin: Math.max(...all.map((x) => x.fin)),
        };
      }
    }
  }
  return null;
}

function periodeOfSub(nom) {
  if (/^Ha/.test(nom)) return 'Hallstatt';
  if (/^LT/.test(nom)) return 'La Tène';
  return 'indéterminé';
}

/**
 * Normalise un texte chronologique brut.
 * → {periode, sous_periode, debut, fin} (bornes en années, null si inconnues).
 * « Ha D », « Hallstatt final », « VIe s. av. J.-C. », « premier âge du Fer »
 * → même période canonique. Jamais de bornes inventées : indéterminé si inconnu.
 */
export function normaliser(texte) {
  const raw = String(texte ?? '').trim();
  if (!raw || /^(indéterminé|non renseigné|-)$/i.test(raw)) {
    return {periode: 'indéterminé', sous_periode: null, debut: null, fin: null};
  }

  // 1. Sous-période explicite (Ha/LT…) via le regex du référentiel.
  const subMatch = SUB_REGEX.exec(raw);
  const sub = subMatch ? subMatch[0] : null;

  // 2. Motifs du référentiel (accents ignorés), dans l'ordre de déclaration.
  const folded = fold(raw);
  for (const p of PERIODES_REF) {
    for (const motif of p.motifs) {
      if (motif && folded.includes(motif)) {
        const sous = sub ? sousBounds(sub) : null;
        return {
          periode: p.name,
          sous_periode: sub,
          debut: sous ? sous.debut : p.debut,
          fin: sous ? sous.fin : p.fin,
        };
      }
    }
  }

  // 3. Siècle (« VIe s. av. J.-C. ») → intervalle → période contenante.
  const siecle = parseSiecle(raw);
  if (siecle) {
    for (const p of PERIODES_REF) {
      if (p.debut <= siecle.debut && siecle.fin <= p.fin) {
        // Sous-période si le siècle tient dans une seule, sinon pas de sous-période.
        const tenant = p.sous.filter(
          (s) => s.debut <= siecle.debut && siecle.fin <= s.fin
        );
        return {
          periode: p.name,
          sous_periode: tenant.length === 1 ? tenant[0].nom : null,
          debut: siecle.debut,
          fin: siecle.fin,
        };
      }
    }
    // Déborde toute période : intervalle du siècle, période indéterminée.
    return {periode: 'indéterminé', sous_periode: null, debut: siecle.debut, fin: siecle.fin};
  }

  // 4. Repli : sous-période seule (sans motif) → période par préfixe.
  if (sub) {
    const b = sousBounds(sub);
    return {
      periode: periodeOfSub(sub),
      sous_periode: sub,
      debut: b ? b.debut : null,
      fin: b ? b.fin : null,
    };
  }

  return {periode: 'indéterminé', sous_periode: null, debut: null, fin: null};
}