// Routes graphe de BaseFerRhin : exploration LECTURE SEULE du graphe Neo4j dédié
// (data/neo4j, 127.0.0.1:7476 — jamais l'instance Homebrew ni celle de
// UniversalCdisc). Le graphe est un artefact reconstruit par
// « python -m src.graph » : il reflète l'état figé des données (les corrections
// proposées mais non appliquées n'y sont pas reflétées). Aucune écriture n'est
// jamais effectuée depuis l'UI.
//
// Décisions (Open Questions du design add-graph-explorer) :
//  - PAS de champ « Cypher libre » côté UI : uniquement la navigation par
//    voisinage (routes paramétrées). Plus sûr : aucune injection possible.
//  - Le graphe reflète l'état figé reconstruit (pas les corrections non appliquées).
import {cypherObjects, health as neoHealth} from './neo4j.js';

// ── Garde LECTURE SEULE ────────────────────────────────────────────────
// Seules les requêtes de lecture (MATCH/RETURN) sont autorisées ; toute
// requête d'écriture (CREATE/MERGE/SET/DELETE/REMOVE/DROP) est refusée.
// Les routes du graphe sont paramétrées (jamais de Cypher arbitraire depuis
// le front) — cette garde est une ceinture de sécurité supplémentaire.
const WRITE_KEYWORDS = /\b(CREATE|MERGE|SET|DELETE|DETACH|REMOVE|DROP)\b/i;

export function assertReadOnly(statement) {
  const s = String(statement).trim();
  if (!/^(MATCH|RETURN)\b/i.test(s)) {
    throw new Error(
      'Requête refusée : seules les requêtes de lecture MATCH/RETURN sont autorisées.'
    );
  }
  if (WRITE_KEYWORDS.test(s)) {
    throw new Error(
      'Requête en écriture refusée : le graphe Neo4j est en lecture seule.'
    );
  }
  return s;
}

// Exécute une requête de lecture après garde ; renvoie des lignes objet.
async function readCypher(statement, parameters = {}) {
  assertReadOnly(statement);
  return cypherObjects(statement, parameters);
}

// ── Identité stable des nœuds ──────────────────────────────────────────
// Clé lisible « Label:clé-métier » pour relier nœuds et relations côté front
// (les identifiants métier sont uniques par label — voir src/graph/load_graph.py).
function nodeIdExpr(v) {
  return `CASE labels(${v})[0]
    WHEN 'Site' THEN 'Site:' + ${v}.site_id
    WHEN 'Phase' THEN 'Phase:' + ${v}.phase_id
    WHEN 'Source' THEN 'Source:' + ${v}.source_id
    WHEN 'Ref' THEN 'Ref:' + ${v}.ref_id
    WHEN 'Year' THEN 'Year:' + toString(${v}.label)
    WHEN 'Occupation' THEN 'Occupation:' + ${v}.value
    ELSE labels(${v})[0] + ':' + coalesce(${v}.name, '')
  END`;
}

// Propriétés de présentation par type de nœud (les champs absents valent null ;
// le texte intégral des notices Ref — champ lourd — est volontairement exclu).
const NODE_PROPS = `
  site_id: n.site_id, nom_site: n.nom_site, commune: n.commune, pays: n.pays,
  type_site: n.type_site, verdict: n.verdict,
  phase_id: n.phase_id, periode: n.periode, sous_periode: n.sous_periode,
  source_id: n.source_id, reference: n.reference, type_source: n.type_source,
  ref_id: n.ref_id, kind: n.kind, file: n.file,
  name: n.name, label: n.label, value: n.value`;

// Propriétés allégées d'un nœud voisin (route neighbors).
const NEIGHBOR_PROPS = `
  site_id: m.site_id, nom_site: m.nom_site, commune: m.commune, pays: m.pays,
  phase_id: m.phase_id, periode: m.periode, sous_periode: m.sous_periode,
  source_id: m.source_id, reference: m.reference, type_source: m.type_source,
  ref_id: m.ref_id, kind: m.kind, file: m.file,
  name: m.name, label: m.label, value: m.value`;

// Nombre maximum de nœuds d'un sous-graphe (anti-densité : un site peut porter
// 67 références × vocabulaires ; au-delà, le troncature est signalée).
const MAX_SUBGRAPH_NODES = 250;

// ── Santé du graphe ────────────────────────────────────────────────────
// Disponibilité Neo4j + comptages (nœuds par label, relations par type).
// Dégradation propre si l'instance est arrêtée : {ok:false, ...} sans erreur.
export async function graphHealth() {
  const neo = await neoHealth();
  if (!neo.ok) {
    return {
      ok: false,
      url: neo.url,
      error: neo.error ?? 'Neo4j injoignable',
      hint:
        "Graphe indisponible — lancez « python -m src.graph start » " +
        '(instance dédiée data/neo4j, ports 7476/7689).',
    };
  }
  const nodes = await readCypher(
    'MATCH (n) RETURN labels(n)[0] AS label, count(n) AS c ORDER BY label'
  );
  const rels = await readCypher(
    'MATCH ()-[r]->() RETURN type(r) AS t, count(r) AS c ORDER BY t'
  );
  const byLabel = Object.fromEntries(nodes.map((r) => [r.label, Number(r.c)]));
  const byType = Object.fromEntries(rels.map((r) => [r.t, Number(r.c)]));
  return {
    ok: true,
    url: neo.url,
    counts: {
      nodes: byLabel,
      relations: byType,
      total_nodes: nodes.reduce((acc, r) => acc + Number(r.c), 0),
      total_relations: rels.reduce((acc, r) => acc + Number(r.c), 0),
    },
    note:
      'Graphe reconstruit par « python -m src.graph » : il reflète l’état figé ' +
      'des données (les corrections proposées mais non appliquées n’y sont pas ' +
      'reflétées). Lecture seule.',
  };
}

// ── Sous-graphe d'un site ──────────────────────────────────────────────
// Le site + ses voisins (phases, sources, références, puis vocabulaires des
// références) jusqu'à la profondeur choisie (1–2 sauts). MATCH/RETURN uniquement.
// Renvoie {found:false} si le site est inconnu ; sinon {found, site, depth,
// nodes, edges, truncated}.
export async function graphSubgraph(siteId, depth) {
  const d = Math.min(Math.max(Number(depth) || 1, 1), 2);
  const site = await readCypher(
    `MATCH (s:Site {site_id: $id})
     RETURN s.site_id AS site_id, s.nom_site AS nom_site, s.commune AS commune,
            s.pays AS pays, s.type_site AS type_site
     LIMIT 1`,
    {id: siteId}
  );
  if (!site.length) return {found: false};

  // Nœuds atteignables en 1 à d sauts, avec leur profondeur minimale.
  const rows = await readCypher(
    `MATCH (s:Site {site_id: $id})
     MATCH p = (s)-[*1..${d}]-(n)
     WITH n, min(length(p)) AS depth
     RETURN ${nodeIdExpr('n')} AS id, labels(n)[0] AS label, depth,
            {${NODE_PROPS}} AS props
     ORDER BY depth, label, id`,
    {id: siteId}
  );

  // Relations le long des mêmes chemins (extrémités identifiées comme les nœuds).
  const edges = await readCypher(
    `MATCH (s:Site {site_id: $id})
     MATCH p = (s)-[*1..${d}]-(n)
     UNWIND relationships(p) AS r
     WITH DISTINCT r
     RETURN ${nodeIdExpr('startNode(r)')} AS source,
            ${nodeIdExpr('endNode(r)')} AS target,
            type(r) AS type`,
    {id: siteId}
  );

  // Troncature : le site d'abord, puis les voisins de plus en plus loin.
  let nodes = rows.map((r) => ({
    id: r.id,
    label: r.label,
    depth: Number(r.depth),
    props: r.props ?? {},
  }));
  const siteNode = {
    id: `Site:${site[0].site_id}`,
    label: 'Site',
    depth: 0,
    props: {
      site_id: site[0].site_id,
      nom_site: site[0].nom_site,
      commune: site[0].commune,
      pays: site[0].pays,
      type_site: site[0].type_site,
    },
  };
  let truncated = false;
  if (nodes.length + 1 > MAX_SUBGRAPH_NODES) {
    nodes = nodes.slice(0, MAX_SUBGRAPH_NODES - 1);
    truncated = true;
  }
  nodes = [siteNode, ...nodes];
  const keep = new Set(nodes.map((n) => n.id));
  const keptEdges = edges.filter((e) => keep.has(e.source) && keep.has(e.target));
  if (keptEdges.length < edges.length) truncated = true;

  return {
    found: true,
    site: {site_id: site[0].site_id, nom_site: site[0].nom_site},
    depth: d,
    nodes,
    edges: keptEdges,
    truncated,
    note:
      'Sous-graphe en lecture seule — le graphe reflète l’état figé reconstruit ' +
      '(corrections non appliquées exclues).',
  };
}

// ── Graphe complet (tous les sites + toutes les relations) ─────────────
// Renvoie l'intégralité des nœuds et relations du graphe dédié, pour la vue
// « Tous les sites ». LECTURE SEULE (MATCH/RETURN). Le graphe étant un artefact
// figé reconstruit par « python -m src.graph » (~5 004 nœuds / 14 212
// relations), aucune troncature n'est nécessaire ici : la vue canvas du front
// encaisse la densité (layout en grappes déterministe, pan/zoom).
export async function graphAll() {
  const nodes = await readCypher(
    `MATCH (n)
     RETURN ${nodeIdExpr('n')} AS id, labels(n)[0] AS label,
            {${NODE_PROPS}} AS props
     ORDER BY label, id`
  );
  const edges = await readCypher(
    `MATCH (a)-[r]->(b)
     RETURN ${nodeIdExpr('startNode(r)')} AS source,
            ${nodeIdExpr('endNode(r)')} AS target, type(r) AS type
     ORDER BY source, target, type`
  );
  const byLabel = {};
  const byType = {};
  for (const n of nodes) byLabel[n.label] = (byLabel[n.label] ?? 0) + 1;
  for (const e of edges) byType[e.type] = (byType[e.type] ?? 0) + 1;
  return {
    nodes,
    edges,
    counts: {
      nodes: byLabel,
      relations: byType,
      total_nodes: nodes.length,
      total_relations: edges.length,
    },
    note:
      'Graphe complet en lecture seule — le graphe reflète l’état figé ' +
      'reconstruit (corrections non appliquées exclues).',
  };
}

// ── Voisins d'un site ──────────────────────────────────────────────────
// N nœuds voisins directs d'un site (phases, sources, références), en lecture
// seule. Renvoie {found:false} si le site est inconnu.
export async function graphNeighbors(siteId, n) {
  const limit = Math.min(Math.max(Number(n) || 5, 1), 50);
  const site = await readCypher(
    `MATCH (s:Site {site_id: $id})
     RETURN s.site_id AS site_id, s.nom_site AS nom_site
     LIMIT 1`,
    {id: siteId}
  );
  if (!site.length) return {found: false};

  const rows = await readCypher(
    `MATCH (s:Site {site_id: $id})-[r]-(m)
     RETURN ${nodeIdExpr('m')} AS id, labels(m)[0] AS label,
            {${NEIGHBOR_PROPS}} AS props, type(r) AS relation
     ORDER BY label, id
     LIMIT ${limit}`,
    {id: siteId}
  );

  return {
    found: true,
    site: {site_id: site[0].site_id, nom_site: site[0].nom_site},
    n: limit,
    neighbors: rows.map((r) => ({
      id: r.id,
      label: r.label,
      props: r.props ?? {},
      relation: r.relation,
    })),
    note:
      'Voisins directs en lecture seule — le graphe reflète l’état figé ' +
      'reconstruit (corrections non appliquées exclues).',
  };
}