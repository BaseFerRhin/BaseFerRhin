// Confiance d'un site, calculée côté serveur par des règles déterministes (jamais par le modèle).
// Les raisons s'affichent en badge dans l'assistant (voir src/components/Assistant.tsx).
import {cypherObjects} from './neo4j.js';

// Au-delà de cette durée (en années), une phase datée n'est plus considérée comme précise.
export const SEUIL_DATATION_ANS = Number(process.env.CONFIANCE_SEUIL_DATATION_ANS || 150);

// Verdicts du recoupement (graphe) qui laissent un doute sur le site.
const VERDICTS_INCERTAINS = new Set(['à_vérifier', 'incohérent', 'non_recoupé', 'non_géolocalisé']);

function phasePrecise(p) {
  if (!p || !p.periode || p.periode === 'indéterminé') return false;
  const {datation_debut: d, datation_fin: f} = p;
  if (Number.isFinite(d) && Number.isFinite(f)) return Math.abs(f - d) <= SEUIL_DATATION_ANS;
  // Les bornes chiffrées sont absentes du graphe actuel : une sous-période (Ha D, LT C…) fait foi.
  return Boolean(p.sous_periode);
}

// facts : {verdict, precision_loc, variantes_nom, phases[], fusion}
// → {niveau: 'haute'|'moyenne'|'faible', raisons: ['datation_large'|'probable'|'doublon_fusionne']}
export function evaluerConfiance(facts) {
  const f = facts || {};
  const raisons = [];
  if (!(f.phases || []).some(phasePrecise)) raisons.push('datation_large');
  if (VERDICTS_INCERTAINS.has(f.verdict) || f.precision_loc === 'centroïde') raisons.push('probable');
  if (f.fusion || (Array.isArray(f.variantes_nom) && f.variantes_nom.length > 0)) raisons.push('doublon_fusionne');
  const niveau = raisons.length === 0 ? 'haute' : raisons.includes('probable') || raisons.length >= 2 ? 'faible' : 'moyenne';
  return {niveau, raisons};
}

// Un site fusionné porte des phases/sources dont l'identifiant dérive d'un autre site_id.
const FACTS_QUERY = `MATCH (s:Site) WHERE s.site_id IN $ids
OPTIONAL MATCH (s)-[:HAS_PHASE]->(p:Phase)
WITH s, collect(p {.phase_id, .periode, .sous_periode, .datation_debut, .datation_fin}) AS phases
OPTIONAL MATCH (s)-[:HAS_SOURCE]->(x:Source)
WITH s, phases, collect(x.source_id) AS srcs
RETURN s.site_id AS site_id, s.verdict AS verdict, s.precision_loc AS precision_loc,
       s.variantes_nom AS variantes_nom, phases,
       any(p IN phases WHERE NOT p.phase_id STARTS WITH s.site_id)
         OR any(x IN srcs WHERE NOT x STARTS WITH s.site_id) AS fusion`;

export const CONFIDENCE_QUERIES = {facts: FACTS_QUERY};

// Renvoie Map(site_id → {niveau, raisons}) ; les ids inconnus du graphe sont absents.
export async function confianceDesSites(ids) {
  const uniques = [...new Set(ids.filter((i) => typeof i === 'string'))];
  if (!uniques.length) return new Map();
  const rows = await cypherObjects(FACTS_QUERY, {ids: uniques});
  return new Map(rows.map((r) => [r.site_id, evaluerConfiance(r)]));
}

// Ajoute `confiance` à chaque ligne (clé d'identifiant : `cle`, 'site_id' par défaut).
export async function avecConfiance(rows, cle = 'site_id') {
  const map = await confianceDesSites(rows.map((r) => r[cle]));
  return rows.map((r) => ({...r, confiance: map.get(r[cle]) ?? null}));
}
