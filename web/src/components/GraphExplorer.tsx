import {useEffect, useMemo, useRef, useState} from 'react';
import SiteDetailPanel from './SiteDetailPanel';

/**
 * Onglet « Graphe » : exploration interactive du graphe Neo4j dédié
 * (data/neo4j, ports 7476/7689). Règle du projet : LECTURE SEULE — aucune
 * écriture dans le graphe, aucune donnée inventée.
 *
 * Décisions (Open Questions du design add-graph-explorer) :
 *  - PAS de champ « Cypher libre » : uniquement la navigation par voisinage
 *    (routes serveur paramétrées). Plus sûr — aucune injection possible.
 *  - Le graphe reflète l'état figé reconstruit par « python -m src.graph » ;
 *    les corrections proposées mais non appliquées n'y sont pas reflétées.
 *
 * Visualisation : layout de forces simple maison (répulsion + ressorts +
 * gravité) en SVG — aucune dépendance lourde (pas vis.js / cytoscape). On
 * n'affiche JAMAIS les 5 004 nœuds d'un coup : uniquement le sous-graphe
 * d'un site + ses voisins (profondeur 1–2).
 */

// ── Types du graphe ────────────────────────────────────────────────────

interface GraphNode {
  id: string;
  label: string;
  depth: number;
  props: Record<string, unknown>;
}

interface GraphEdge {
  source: string;
  target: string;
  type: string;
}

interface GraphHealth {
  ok: boolean;
  url?: string;
  error?: string;
  hint?: string;
  counts?: {
    nodes: Record<string, number>;
    relations: Record<string, number>;
    total_nodes: number;
    total_relations: number;
  };
  note?: string;
}

interface Subgraph {
  found: boolean;
  site?: {site_id: string; nom_site: string};
  depth?: number;
  nodes?: GraphNode[];
  edges?: GraphEdge[];
  truncated?: boolean;
  note?: string;
  error?: string;
}

interface SiteOption {
  site_id: string;
  nom_site: string;
}

// Couleur par type de nœud (thème sombre existant ; vocabulaires en gris discret).
const NODE_COLORS: Record<string, string> = {
  Site: '#c47d3b', // accent bronze
  Phase: '#1b9e77', // vert La Tène
  Source: '#1f78b4', // bleu
  Ref: '#6a3d9a', // violet
  Nature: '#8a8fa8',
  Period: '#8a8fa8',
  Author: '#8a8fa8',
  Method: '#8a8fa8',
  Year: '#8a8fa8',
  Occupation: '#8a8fa8',
};

const VOCAB_LABELS = ['Nature', 'Period', 'Author', 'Method', 'Year', 'Occupation'];

const NODE_RADII: Record<string, number> = {
  Site: 11,
  Phase: 7,
  Source: 7,
  Ref: 7,
};

function radiusFor(label: string): number {
  return NODE_RADII[label] ?? 5;
}

// Étiquette courte d'un nœud selon son type (rien d'inventé : valeurs du graphe).
function labelFor(node: GraphNode): string {
  const p = node.props ?? {};
  switch (node.label) {
    case 'Site':
      return (p.nom_site as string) ?? (p.site_id as string) ?? node.id;
    case 'Phase':
      return (p.periode as string) ?? (p.phase_id as string) ?? node.id;
    case 'Source':
      return (p.reference as string) ?? (p.source_id as string) ?? node.id;
    case 'Ref':
      return (p.kind as string) ?? (p.ref_id as string) ?? node.id;
    default:
      return (p.name as string) ?? (p.label as string) ?? (p.value as string) ?? node.id;
  }
}

// ── Layout de forces (SVG maison, déterministe) ───────────────────────
// Répulsion (Coulomb) entre tous les nœuds + ressorts (Hooke) le long des
// relations + gravité vers le centre. Intégration eulérienne amortie.

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface LayoutNode {
  id: string;
  x: number;
  y: number;
}

function computeLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
  width: number,
  height: number
): LayoutNode[] {
  const rand = seededRandom(nodes.length * 7919 + 13);
  const cx = width / 2;
  const cy = height / 2;
  const pos = new Map<string, {x: number; y: number; vx: number; vy: number}>();

  // Position initiale : le site au centre, les autres en spirale (déterministe).
  nodes.forEach((n, i) => {
    if (n.label === 'Site' && n.depth === 0) {
      pos.set(n.id, {x: cx, y: cy, vx: 0, vy: 0});
    } else {
      const angle = i * 2.399963; // angle d'or — répartition régulière
      const radius = 40 + 26 * Math.sqrt(i);
      pos.set(n.id, {
        x: cx + radius * Math.cos(angle) + (rand() - 0.5) * 8,
        y: cy + radius * Math.sin(angle) + (rand() - 0.5) * 8,
        vx: 0,
        vy: 0,
      });
    }
  });

  const REPULSION = 2600;
  const SPRING_K = 0.015;
  const SPRING_LEN = 64;
  const GRAVITY = 0.012;
  const DAMPING = 0.86;
  const ITERATIONS = 220;

  for (let it = 0; it < ITERATIONS; it += 1) {
    // Répulsion entre toutes les paires.
    for (let i = 0; i < nodes.length; i += 1) {
      const a = pos.get(nodes[i].id)!;
      for (let j = i + 1; j < nodes.length; j += 1) {
        const b = pos.get(nodes[j].id)!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 0.01;
        const d = Math.sqrt(d2);
        const f = REPULSION / d2;
        const ux = dx / d;
        const uy = dy / d;
        a.vx += f * ux;
        a.vy += f * uy;
        b.vx -= f * ux;
        b.vy -= f * uy;
      }
    }
    // Ressorts le long des relations.
    for (const e of edges) {
      const a = pos.get(e.source);
      const b = pos.get(e.target);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
      const f = SPRING_K * (d - SPRING_LEN);
      const ux = dx / d;
      const uy = dy / d;
      a.vx += f * ux;
      a.vy += f * uy;
      b.vx -= f * ux;
      b.vy -= f * uy;
    }
    // Gravité vers le centre + intégration amortie.
    for (const n of nodes) {
      const v = pos.get(n.id)!;
      v.vx += (cx - v.x) * GRAVITY;
      v.vy += (cy - v.y) * GRAVITY;
      v.vx *= DAMPING;
      v.vy *= DAMPING;
      // Limite de vitesse pour la stabilité.
      const speed = Math.hypot(v.vx, v.vy);
      const maxSpeed = 14;
      if (speed > maxSpeed) {
        v.vx = (v.vx / speed) * maxSpeed;
        v.vy = (v.vy / speed) * maxSpeed;
      }
      v.x += v.vx;
      v.y += v.vy;
    }
  }

  return nodes.map((n) => {
    const v = pos.get(n.id)!;
    return {id: n.id, x: v.x, y: v.y};
  });
}

// ── Composant ──────────────────────────────────────────────────────────

export default function GraphExplorer() {
  const [health, setHealth] = useState<GraphHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [siteQuery, setSiteQuery] = useState('');
  const [depth, setDepth] = useState<number>(1);
  const [showTypes, setShowTypes] = useState({
    Site: true,
    Phase: true,
    Source: true,
    Ref: true,
    vocab: true,
  });
  const [subgraph, setSubgraph] = useState<Subgraph | null>(null);
  const [loading, setLoading] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [detailSiteId, setDetailSiteId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const WIDTH = 900;
  const HEIGHT = 620;

  // Santé du graphe au montage (dégradation propre si Neo4j est arrêté).
  useEffect(() => {
    let cancelled = false;
    fetch('/api/graph/health')
      .then((r) => r.json())
      .then((d: GraphHealth) => {
        if (!cancelled) setHealth(d);
      })
      .catch((e: Error) => {
        if (!cancelled) setHealthError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Liste des sites pour le sélecteur (GeoJSON DuckDB existant, dédupliqué).
  // Uniquement quand le graphe est disponible (sinon la vue dégrade proprement).
  useEffect(() => {
    if (!health || !health.ok) return;
    let cancelled = false;
    fetch('/api/sites/geojson')
      .then((r) => r.json())
      .then((d: {features: {properties: Record<string, unknown>}[]}) => {
        if (cancelled) return;
        const seen = new Map<string, SiteOption>();
        for (const f of d.features ?? []) {
          const id = f.properties.site_id as string;
          if (id && !seen.has(id)) {
            seen.set(id, {site_id: id, nom_site: (f.properties.nom_site as string) ?? id});
          }
        }
        const list = [...seen.values()].sort((a, b) =>
          a.nom_site.localeCompare(b.nom_site, 'fr')
        );
        setSites(list);
      })
      .catch(() => {
        /* le sélecteur reste vide — dégradation silencieuse */
      });
    return () => {
      cancelled = true;
    };
  }, [health]);

  // Sous-graphe du site sélectionné (profondeur 1–2), en lecture seule.
  useEffect(() => {
    if (!siteId || !health?.ok) {
      setSubgraph(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setGraphError(null);
    setSelectedNode(null);
    fetch(
      `/api/graph/subgraph?site_id=${encodeURIComponent(siteId)}&depth=${depth}`
    )
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
        return d as Subgraph;
      })
      .then((d: Subgraph) => {
        if (!cancelled) {
          setSubgraph(d);
          setLoading(false);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setGraphError(e.message);
          setSubgraph(null);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [siteId, depth, health]);

  // Types de nœuds activés (la case « vocabulaires » couvre les 6 vocabulaires).
  const enabledLabels = useMemo(() => {
    const s = new Set<string>();
    if (showTypes.Site) s.add('Site');
    if (showTypes.Phase) s.add('Phase');
    if (showTypes.Source) s.add('Source');
    if (showTypes.Ref) s.add('Ref');
    if (showTypes.vocab) VOCAB_LABELS.forEach((l) => s.add(l));
    return s;
  }, [showTypes]);

  // Nœuds / relations affichés après filtre par type.
  const {visibleNodes, visibleEdges} = useMemo(() => {
    const nodes = (subgraph?.nodes ?? []).filter((n) => enabledLabels.has(n.label));
    const ids = new Set(nodes.map((n) => n.id));
    const edges = (subgraph?.edges ?? []).filter(
      (e) => ids.has(e.source) && ids.has(e.target)
    );
    return {visibleNodes: nodes, visibleEdges: edges};
  }, [subgraph, enabledLabels]);

  const layout = useMemo(
    () => computeLayout(visibleNodes, visibleEdges, WIDTH, HEIGHT),
    [visibleNodes, visibleEdges]
  );

  const positions = useMemo(() => {
    const m = new Map<string, LayoutNode>();
    for (const l of layout) m.set(l.id, l);
    return m;
  }, [layout]);

  const filteredSites = useMemo(() => {
    const q = siteQuery.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      (s) => s.nom_site.toLowerCase().includes(q) || s.site_id.toLowerCase().includes(q)
    );
  }, [sites, siteQuery]);

  function handleNodeClick(node: GraphNode) {
    setSelectedNode(node);
    // Clic sur un nœud Site → ouvre la fiche du site (SiteDetailPanel réutilisé).
    if (node.label === 'Site') {
      const sid = (node.props.site_id as string) ?? node.id.replace(/^Site:/, '');
      setDetailSiteId(sid);
    }
  }

  const neoUp = health?.ok === true;

  return (
    <div className="graph">
      <div className="graph-head">
        <h1>Graphe</h1>
        <p>
          Exploration des relations entre sites, phases, sources et références —
          <strong> lecture seule</strong>. Le graphe Neo4j dédié est reconstruit
          par « python -m src.graph » et reflète l'état figé des données ; les
          corrections proposées mais non appliquées n'y sont pas reflétées.
        </p>
      </div>

      {/* Dégradation propre si Neo4j est arrêté (comme l'assistant). */}
      {health && !health.ok && (
        <div className="card graph-unavailable">
          <p className="graph-unavailable-title">⚠️ Graphe indisponible</p>
          <p className="graph-unavailable-msg">
            {health.error ?? 'Neo4j injoignable.'}
          </p>
          {health.hint && <p className="graph-unavailable-hint">{health.hint}</p>}
        </div>
      )}
      {healthError && (
        <div className="card graph-unavailable">
          <p className="graph-unavailable-title">⚠️ Graphe indisponible</p>
          <p className="graph-unavailable-msg">{healthError}</p>
        </div>
      )}

      {neoUp && (
        <>
          {/* Contrôles : site, profondeur, types de nœuds */}
          <div className="card graph-controls">
            <div className="graph-control-row">
              <label className="graph-control">
                <span>Site</span>
                <input
                  type="search"
                  className="graph-search"
                  placeholder="Rechercher un site…"
                  value={siteQuery}
                  onChange={(e) => setSiteQuery(e.target.value)}
                />
                <select
                  className="graph-select"
                  value={siteId ?? ''}
                  onChange={(e) => setSiteId(e.target.value || null)}
                >
                  <option value="">— Choisir un site —</option>
                  {filteredSites.map((s) => (
                    <option key={s.site_id} value={s.site_id}>
                      {s.nom_site} ({s.site_id})
                    </option>
                  ))}
                </select>
              </label>
              <label className="graph-control">
                <span>Profondeur</span>
                <select
                  className="graph-select"
                  value={depth}
                  onChange={(e) => setDepth(Number(e.target.value))}
                >
                  <option value={1}>1 saut (voisins directs)</option>
                  <option value={2}>2 sauts (+ vocabulaires)</option>
                </select>
              </label>
            </div>
            <div className="graph-control-row">
              <span className="graph-control-label">Types de nœuds</span>
              {(
                [
                  ['Site', 'Site'],
                  ['Phase', 'Phase'],
                  ['Source', 'Source'],
                  ['Ref', 'Référence'],
                  ['vocab', 'Vocabulaires'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="graph-check">
                  <input
                    type="checkbox"
                    checked={showTypes[key]}
                    onChange={(e) =>
                      setShowTypes((s) => ({...s, [key]: e.target.checked}))
                    }
                  />
                  <span
                    className="graph-swatch"
                    style={
                      key === 'vocab'
                        ? {background: NODE_COLORS.Nature}
                        : {background: NODE_COLORS[key]}
                    }
                  />
                  {label}
                </label>
              ))}
              {subgraph?.truncated && (
                <span className="graph-truncated">
                  sous-graphe tronqué (limite de densité)
                </span>
              )}
            </div>
          </div>

          {/* Visualisation force-directed SVG */}
          <div className="card graph-viz">
            {!siteId && (
              <p className="graph-hint">
                Sélectionnez un site pour afficher son sous-graphe (sites ↔
                phases ↔ sources ↔ références).
              </p>
            )}
            {siteId && loading && <p className="graph-hint">Chargement…</p>}
            {siteId && graphError && (
              <p className="graph-error">Erreur : {graphError}</p>
            )}
            {siteId && !loading && !graphError && subgraph && (
              <>
                <svg
                  ref={svgRef}
                  className="graph-svg"
                  viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                  role="img"
                  aria-label="Sous-graphe Neo4j d'un site"
                >
                  {/* Relations */}
                  {visibleEdges.map((e, i) => {
                    const a = positions.get(e.source);
                    const b = positions.get(e.target);
                    if (!a || !b) return null;
                    return (
                      <line
                        key={`${e.source}-${e.target}-${i}`}
                        className="graph-edge"
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                      />
                    );
                  })}
                  {/* Nœuds */}
                  {visibleNodes.map((n) => {
                    const p = positions.get(n.id);
                    if (!p) return null;
                    const r = radiusFor(n.label);
                    const isSite = n.label === 'Site';
                    return (
                      <g
                        key={n.id}
                        className="graph-node-group"
                        onClick={() => handleNodeClick(n)}
                      >
                        <circle
                          className="graph-node"
                          cx={p.x}
                          cy={p.y}
                          r={r}
                          fill={NODE_COLORS[n.label] ?? '#888888'}
                          stroke={isSite ? '#e8e8f0' : 'none'}
                          strokeWidth={isSite ? 1.5 : 0}
                        />
                        <text
                          className="graph-node-label"
                          x={p.x}
                          y={p.y - r - 4}
                          textAnchor="middle"
                        >
                          {labelFor(n)}
                        </text>
                        <title>
                          {`${n.label} — ${labelFor(n)}`}
                          {isSite ? ' (clic : ouvrir la fiche)' : ''}
                        </title>
                      </g>
                    );
                  })}
                </svg>
                <p className="graph-legend-note">
                  {visibleNodes.length} nœuds · {visibleEdges.length} relations
                  {subgraph.site ? ` — ${subgraph.site.nom_site}` : ''}
                </p>
              </>
            )}
          </div>

          {/* Métadonnées du nœud sélectionné (clic) */}
          {selectedNode && (
            <div className="card graph-node-info">
              <div className="graph-node-info-head">
                <span
                  className="graph-swatch"
                  style={{background: NODE_COLORS[selectedNode.label] ?? '#888'}}
                />
                <strong>
                  {selectedNode.label} — {labelFor(selectedNode)}
                </strong>
                <button
                  className="graph-node-info-close"
                  onClick={() => setSelectedNode(null)}
                  aria-label="Fermer"
                >
                  ×
                </button>
              </div>
              <dl className="graph-node-info-body">
                {Object.entries(selectedNode.props ?? {})
                  .filter(([, v]) => v != null && v !== '')
                  .slice(0, 12)
                  .map(([k, v]) => (
                    <div key={k} className="graph-info-field">
                      <dt>{k}</dt>
                      <dd>
                        {Array.isArray(v) ? v.join(', ') : String(v)}
                      </dd>
                    </div>
                  ))}
              </dl>
            </div>
          )}
        </>
      )}

      {/* Fiche du site (réutilise le panneau de détail existant) */}
      <SiteDetailPanel
        siteId={detailSiteId}
        onClose={() => setDetailSiteId(null)}
      />
    </div>
  );
}