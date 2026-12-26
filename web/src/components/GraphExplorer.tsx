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
 * Deux vues :
 *  - « Carte graphe » (défaut) : le graphe COMPLET rendu sur CANVAS — les sites
 *    à leur position GÉOGRAPHIQUE réelle (le corridor du Rhin émerge), taille
 *    du point ∝ nombre de relations ; vue d'ensemble propre (seuls les sites),
 *    clic sur un Site → sa « fleur » (voisins) s'ouvre + zoom dessus + fiche ;
 *    fondu « Toutes les relations » pour tout tracer ; pan/zoom à la molette.
 *    Un SVG force-directed O(n²) fige l'interface à cette densité.
 *  - « Sous-graphe » : layout de forces simple maison (répulsion + ressorts +
 *    gravité) en SVG pour un site + ses voisins (profondeur 1–2) — aucune
 *    dépendance lourde (pas vis.js / cytoscape).
 */

// ── Types du graphe ────────────────────────────────────────────────────

type GraphMode = 'all' | 'subgraph';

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
  lat: number | null;
  lon: number | null;
}

// Nœud du graphe complet (pas de profondeur : tout le graphe est renvoyé).
interface FullNode {
  id: string;
  label: string;
  props: Record<string, unknown>;
}

interface FullGraph {
  nodes: FullNode[];
  edges: GraphEdge[];
  counts?: {
    nodes: Record<string, number>;
    relations: Record<string, number>;
    total_nodes: number;
    total_relations: number;
  };
  note?: string;
  error?: string;
}

// Nœud positionné par le layout en grappes de la vue complète.
interface PositionedNode {
  id: string;
  label: string;
  x: number;
  y: number;
  r: number;
  props: Record<string, unknown>;
}

interface LayoutEdge {
  source: string;
  target: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface FullLayout {
  nodes: PositionedNode[];
  edges: LayoutEdge[];
  worldW: number;
  worldH: number;
  noGeo: number;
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
function labelFor(node: {id: string; label: string; props: Record<string, unknown>}): string {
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

// ── Layout de forces (SVG maison, déterministe) — vue sous-graphe ──────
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

// ── Layout en grappes (déterministe) — vue « Carte graphe » ─────────────
// Le graphe est une étoile par site (Site → phases/sources/références →
// vocabulaires) : on regroupe les voisins de chaque site autour de lui (BFS
// dans un ordre déterministe ; un nœud partagé va au premier site qui l'atteint).
// Les SITES sont placés à leur position géographique réelle (lon/lat projetées,
// le corridor du Rhin émerge) ; sans coordonnées (ou si le GeoJSON échoue),
// repli en grille — rien n'est inventé, les absents sont signalés (noGeo).
function computeFullLayout(
  nodes: FullNode[],
  edges: GraphEdge[],
  geo: Map<string, {lat: number; lon: number}>
): FullLayout {
  // Dédoublonnage défensif par id (le graphe figé ne devrait pas en contenir).
  const uniq: FullNode[] = [];
  const seenIds = new Set<string>();
  for (const n of nodes) {
    if (seenIds.has(n.id)) continue;
    seenIds.add(n.id);
    uniq.push(n);
  }
  const byId = new Map(uniq.map((n) => [n.id, n]));

  // Adjacence non dirigée (voisins triés par id — déterministe).
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    if (!adj.has(e.source)) adj.set(e.source, []);
    if (!adj.has(e.target)) adj.set(e.target, []);
    adj.get(e.source)!.push(e.target);
    adj.get(e.target)!.push(e.source);
  }
  for (const list of adj.values()) list.sort((a, b) => a.localeCompare(b));

  // Sites triés par id : ordre déterministe d'affectation des grappes.
  const siteIds = uniq
    .filter((n) => n.label === 'Site')
    .map((n) => n.id)
    .sort((a, b) => a.localeCompare(b));

  // BFS depuis chaque site : les nœuds non affectés sont rattachés au premier
  // site qui les atteint (un nœud partagé reste rattaché au premier site).
  const owner = new Map<string, string>();
  for (const sid of siteIds) owner.set(sid, sid);
  for (const sid of siteIds) {
    const queue = [sid];
    const seen = new Set([sid]);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nb of adj.get(cur) ?? []) {
        if (seen.has(nb)) continue;
        seen.add(nb);
        if (!owner.has(nb)) owner.set(nb, sid);
        queue.push(nb);
      }
    }
  }

  // Grappes (site + voisins affectés) et orphelins (non rattachés à un site).
  const clusters = new Map<string, string[]>();
  const orphans: string[] = [];
  for (const n of uniq) {
    if (n.label === 'Site') continue;
    const own = owner.get(n.id);
    if (own && own !== n.id) {
      const list = clusters.get(own) ?? [];
      list.push(n.id);
      clusters.set(own, list);
    } else {
      orphans.push(n.id);
    }
  }
  const memberSort = (ids: string[]) =>
    [...ids].sort((a, b) => {
      const la = byId.get(a)?.label ?? '';
      const lb = byId.get(b)?.label ?? '';
      if (la !== lb) return la.localeCompare(lb);
      return a.localeCompare(b);
    });

  // Rayon de spirale : assez grand pour que la plus grande grappe tienne.
  let maxCluster = 1;
  for (const list of clusters.values()) {
    maxCluster = Math.max(maxCluster, list.length);
  }
  const spiralRadius = (i: number) => 14 + 7 * Math.sqrt(i);

  const pos = new Map<string, {x: number; y: number}>();

  // Positions des sites : projection géographique (lon/lat → monde), ou repli
  // en grille si aucune coordonnée n'est disponible. Les ids de nœuds sont
  // « Site:<site_id> » — on strip le préfixe pour croiser avec le GeoJSON.
  const geoKey = (id: string) => (id.startsWith('Site:') ? id.slice(5) : id);
  const geoSites = siteIds.filter((sid) => geo.has(geoKey(sid)));
  const noGeoSites = siteIds.filter((sid) => !geo.has(geoKey(sid)));
  let worldW: number;
  let worldH: number;
  if (geoSites.length > 0) {
    const WORLD_W = 4600;
    const WORLD_H = 1500;
    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const sid of geoSites) {
      const g = geo.get(geoKey(sid))!;
      minLon = Math.min(minLon, g.lon);
      maxLon = Math.max(maxLon, g.lon);
      minLat = Math.min(minLat, g.lat);
      maxLat = Math.max(maxLat, g.lat);
    }
    const sx = WORLD_W / Math.max(maxLon - minLon, 1e-6);
    const sy = WORLD_H / Math.max(maxLat - minLat, 1e-6);
    for (const sid of geoSites) {
      const g = geo.get(geoKey(sid))!;
      pos.set(sid, {x: (g.lon - minLon) * sx, y: (maxLat - g.lat) * sy});
    }
    worldW = WORLD_W + 80;
    worldH = WORLD_H + 120;
  } else {
    // Repli déterministe : grille.
    const cols = Math.max(1, Math.ceil(Math.sqrt(siteIds.length)));
    const rows = Math.max(1, Math.ceil(siteIds.length / cols));
    const cell = 2 * spiralRadius(maxCluster) + 44;
    worldW = cols * cell;
    worldH = rows * cell + 120;
    siteIds.forEach((sid, idx) => {
      pos.set(sid, {
        x: (idx % cols) * cell + cell / 2,
        y: Math.floor(idx / cols) * cell + cell / 2,
      });
    });
  }

  // Sites sans coordonnées : bande sous la carte (signalés, jamais inventés —
  // leurs coordonnées sont absentes des données). PLACÉS AVANT les voisins,
  // sinon les membres de ces grappes resteraient sans position.
  const bandY = worldH - 70;
  noGeoSites.forEach((sid, i) => {
    pos.set(sid, {x: 40 + (i % 60) * 40, y: bandY + Math.floor(i / 60) * 26});
  });

  // Voisins de chaque site : spirale autour de sa position.
  for (const sid of siteIds) {
    const c = pos.get(sid);
    if (!c) continue;
    const members = clusters.get(sid);
    if (!members) continue;
    memberSort(members).forEach((mid, i) => {
      const angle = i * 2.399963; // angle d'or — répartition régulière
      const r = spiralRadius(i);
      pos.set(mid, {x: c.x + r * Math.cos(angle), y: c.y + r * Math.sin(angle)});
    });
  }
  // Orphelins : bande sous la carte (cas dégénéré, normalement vide).
  orphans.sort((a, b) => a.localeCompare(b)).forEach((oid, i) => {
    pos.set(oid, {
      x: 40 + (i % 60) * 40,
      y: bandY + 30 + Math.floor(i / 60) * 26,
    });
  });

  const outNodes: PositionedNode[] = [];
  for (const n of uniq) {
    const p = pos.get(n.id);
    if (!p) continue;
    outNodes.push({
      id: n.id,
      label: n.label,
      x: p.x,
      y: p.y,
      r: radiusFor(n.label),
      props: n.props ?? {},
    });
  }
  const outEdges: LayoutEdge[] = edges
    .filter((e) => pos.has(e.source) && pos.has(e.target))
    .map((e) => ({
      source: e.source,
      target: e.target,
      x1: pos.get(e.source)!.x,
      y1: pos.get(e.source)!.y,
      x2: pos.get(e.target)!.x,
      y2: pos.get(e.target)!.y,
    }));

  return {nodes: outNodes, edges: outEdges, worldW, worldH, noGeo: noGeoSites.length};
}

// ── Canvas de la vue complète (pan / zoom / clic) ──────────────────────
// Rendu canvas (et non SVG) : ~14 212 relations tracées en UN seul chemin
// groupé + ~5 004 cercles — fluide à l'affichage comme au pan/zoom, là où un
// SVG force-directed O(n²) fige l'interface.

const CANVAS_W = 1200;
const CANVAS_H = 760;

interface CanvasView {
  scale: number;
  tx: number;
  ty: number;
}

function FullGraphCanvas({
  layout,
  visibleNodeIds,
  selectedId,
  flowerIds,
  showAllRelations,
  onSelect,
}: {
  layout: FullLayout;
  visibleNodeIds: Set<string>;
  selectedId: string | null;
  flowerIds: Set<string>;
  showAllRelations: boolean;
  onSelect: (node: PositionedNode) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [view, setView] = useState<CanvasView | null>(null);
  const drag = useRef<{x: number; y: number; moved: boolean} | null>(null);
  const focusedFor = useRef<string | null>(null);

  const nodeById = useMemo(
    () => new Map(layout.nodes.map((n) => [n.id, n])),
    [layout]
  );

  // Ajuste le monde entier au cadre au premier rendu (déterministe).
  useEffect(() => {
    const scale =
      Math.min(CANVAS_W / layout.worldW, CANVAS_H / layout.worldH) * 0.96;
    setView({
      scale,
      tx: (CANVAS_W - layout.worldW * scale) / 2,
      ty: (CANVAS_H - layout.worldH * scale) / 2,
    });
  }, [layout]);

  // Sélection d'un site → zoome sur sa grappe (la « fleur » devient lisible).
  useEffect(() => {
    if (!selectedId) {
      focusedFor.current = null;
      return;
    }
    if (focusedFor.current === selectedId) return;
    const n = layout.nodes.find((x) => x.id === selectedId);
    if (!n || n.label !== 'Site') return;
    focusedFor.current = selectedId;
    const scale = 2.4;
    setView({scale, tx: CANVAS_W / 2 - n.x * scale, ty: CANVAS_H / 2 - n.y * scale});
  }, [selectedId, layout]);

  // Redessin avec niveaux de détail : au zoom bas, seuls les SITES (vue
  // d'ensemble propre — le corridor du Rhin) ; au zoom élevé ou avec le fondu
  // « Toutes les relations », tous les nœuds + relations ; la « fleur » de la
  // sélection (voisins du site) est toujours dessinée avec ses étiquettes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.save();
    ctx.translate(view.tx, view.ty);
    ctx.scale(view.scale, view.scale);

    const detail = showAllRelations || view.scale > 0.55;
    const isDrawn = (id: string) => {
      if (!visibleNodeIds.has(id)) return false;
      const n = nodeById.get(id);
      return n?.label === 'Site' || detail || flowerIds.has(id);
    };

    // Relations : un seul path groupé (performance — ~14 212 segments).
    ctx.strokeStyle = 'rgba(138, 143, 168, 0.25)';
    ctx.lineWidth = Math.max(0.5 / view.scale, 0.35);
    ctx.beginPath();
    for (const e of layout.edges) {
      if (!detail) continue;
      if (!isDrawn(e.source) || !isDrawn(e.target)) continue;
      ctx.moveTo(e.x1, e.y1);
      ctx.lineTo(e.x2, e.y2);
    }
    ctx.stroke();
    // « Fleur » de la sélection : traits renforcés.
    ctx.strokeStyle = 'rgba(240, 192, 96, 0.55)';
    ctx.lineWidth = Math.max(1 / view.scale, 0.6);
    ctx.beginPath();
    for (const e of layout.edges) {
      if (e.source !== selectedId && e.target !== selectedId) continue;
      if (!isDrawn(e.source) || !isDrawn(e.target)) continue;
      ctx.moveTo(e.x1, e.y1);
      ctx.lineTo(e.x2, e.y2);
    }
    ctx.stroke();

    // Nœuds.
    for (const n of layout.nodes) {
      if (!isDrawn(n.id)) continue;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = NODE_COLORS[n.label] ?? '#888888';
      ctx.fill();
      if (n.label === 'Site') {
        ctx.strokeStyle = '#e8e8f0';
        ctx.lineWidth = 1.2 / view.scale;
        ctx.stroke();
      }
      if (n.id === selectedId) {
        ctx.strokeStyle = '#f0c060';
        ctx.lineWidth = 2 / view.scale;
        ctx.stroke();
      }
    }

    // Étiquettes : sites au zoom suffisant ; fleur de la sélection toujours.
    const showSiteLabels = view.scale > 0.9;
    ctx.font = `${11 / view.scale}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cdd3e0';
    for (const n of layout.nodes) {
      if (!isDrawn(n.id)) continue;
      const inFlower = flowerIds.has(n.id) || n.id === selectedId;
      if (!inFlower && !(n.label === 'Site' && showSiteLabels)) continue;
      ctx.fillText(labelFor(n), n.x, n.y - n.r - 4 / view.scale);
    }
    ctx.restore();
  }, [layout, view, visibleNodeIds, selectedId, flowerIds, showAllRelations, nodeById]);

  // Zoom molette centré sur le curseur (listener natif : passive=false).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      setView((v) => {
        if (!v) return v;
        const rect = canvas.getBoundingClientRect();
        const mx = ((ev.clientX - rect.left) / rect.width) * CANVAS_W;
        const my = ((ev.clientY - rect.top) / rect.height) * CANVAS_H;
        const factor = ev.deltaY < 0 ? 1.18 : 1 / 1.18;
        const scale = Math.min(Math.max(v.scale * factor, 0.02), 12);
        const wx = (mx - v.tx) / v.scale;
        const wy = (my - v.ty) / v.scale;
        return {scale, tx: mx - wx * scale, ty: my - wy * scale};
      });
    };
    canvas.addEventListener('wheel', onWheel, {passive: false});
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  function onPointerDown(ev: React.PointerEvent<HTMLCanvasElement>) {
    canvasRef.current?.setPointerCapture(ev.pointerId);
    drag.current = {x: ev.clientX, y: ev.clientY, moved: false};
  }

  function onPointerMove(ev: React.PointerEvent<HTMLCanvasElement>) {
    if (!drag.current) return;
    const dx = ev.clientX - drag.current.x;
    const dy = ev.clientY - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
    if (!drag.current.moved) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = (dx / rect.width) * CANVAS_W;
    const sy = (dy / rect.height) * CANVAS_H;
    drag.current.x = ev.clientX;
    drag.current.y = ev.clientY;
    setView((v) => (v ? {...v, tx: v.tx + sx, ty: v.ty + sy} : v));
  }

  function onPointerUp(ev: React.PointerEvent<HTMLCanvasElement>) {
    const wasDrag = drag.current?.moved;
    drag.current = null;
    if (wasDrag || !view) return;
    // Clic (sans déplacement) : hit-test du nœud le plus proche.
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((ev.clientX - rect.left) / rect.width) * CANVAS_W;
    const my = ((ev.clientY - rect.top) / rect.height) * CANVAS_H;
    const wx = (mx - view.tx) / view.scale;
    const wy = (my - view.ty) / view.scale;
    let best: PositionedNode | null = null;
    let bestD = Infinity;
    for (const n of layout.nodes) {
      if (!visibleNodeIds.has(n.id)) continue;
      const d = Math.hypot(n.x - wx, n.y - wy);
      const hit = Math.max(n.r + 2 / view.scale, 6 / view.scale);
      if (d < hit && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best) onSelect(best);
  }

  return (
    <canvas
      ref={canvasRef}
      className="graph-canvas"
      width={CANVAS_W}
      height={CANVAS_H}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      role="img"
      aria-label="Graphe complet — tous les sites et toutes les relations"
    />
  );
}

// ── Composant ──────────────────────────────────────────────────────────

export default function GraphExplorer() {
  const [health, setHealth] = useState<GraphHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [siteQuery, setSiteQuery] = useState('');
  const [depth, setDepth] = useState<number>(1);
  const [mode, setMode] = useState<GraphMode>('all');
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
  const [full, setFull] = useState<FullGraph | null>(null);
  const [fullLoading, setFullLoading] = useState(false);
  const [fullError, setFullError] = useState<string | null>(null);
  const [geoLoaded, setGeoLoaded] = useState(false);
  const [showAllRelations, setShowAllRelations] = useState(false);
  const [selectedNode, setSelectedNode] = useState<{
    id: string;
    label: string;
    props: Record<string, unknown>;
  } | null>(null);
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

  // Liste des sites pour le sélecteur + coordonnées géographiques (GeoJSON
  // DuckDB existant, dédupliqué) — la vue « Carte graphe » les projette.
  // Uniquement quand le graphe est disponible (sinon la vue dégrade proprement).
  useEffect(() => {
    if (!health || !health.ok) return;
    let cancelled = false;
    fetch('/api/sites/geojson')
      .then((r) => r.json())
      .then(
        (d: {
          features: {
            properties: Record<string, unknown>;
            geometry?: {type?: string; coordinates?: number[]};
          }[];
        }) => {
          if (cancelled) return;
          const seen = new Map<string, SiteOption>();
          for (const f of d.features ?? []) {
            const id = f.properties.site_id as string;
            if (id && !seen.has(id)) {
              const g = f.geometry;
              const lon = g?.type === 'Point' ? g.coordinates?.[0] : undefined;
              const lat = g?.type === 'Point' ? g.coordinates?.[1] : undefined;
              seen.set(id, {
                site_id: id,
                nom_site: (f.properties.nom_site as string) ?? id,
                lat: typeof lat === 'number' ? lat : null,
                lon: typeof lon === 'number' ? lon : null,
              });
            }
          }
          const list = [...seen.values()].sort((a, b) =>
            a.nom_site.localeCompare(b.nom_site, 'fr')
          );
          setSites(list);
          setGeoLoaded(true);
        }
      )
      .catch(() => {
        /* le sélecteur reste vide — dégradation silencieuse */
        if (!cancelled) setGeoLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [health]);

  // Graphe COMPLET (tous les sites + toutes les relations) en mode « Carte
  // graphe ». Lecture seule ; dégradation propre si la requête échoue.
  useEffect(() => {
    if (mode !== 'all' || !health?.ok) return;
    let cancelled = false;
    setFullLoading(true);
    setFullError(null);
    setSelectedNode(null);
    fetch('/api/graph/all')
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
        return d as FullGraph;
      })
      .then((d: FullGraph) => {
        if (!cancelled) {
          setFull(d);
          setFullLoading(false);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setFullError(e.message);
          setFull(null);
          setFullLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, health]);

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

  // Nœuds / relations affichés après filtre par type (vue sous-graphe).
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

  // Carte graphe : projection géographique des sites + layout en grappes +
  // ids des nœuds visibles (filtre types) + « fleur » de la sélection.
  const geoMap = useMemo(() => {
    const m = new Map<string, {lat: number; lon: number}>();
    for (const s of sites) {
      if (s.lat != null && s.lon != null) {
        m.set(s.site_id, {lat: s.lat, lon: s.lon});
      }
    }
    return m;
  }, [sites]);

  const fullLayout = useMemo(
    () =>
      full && geoLoaded ? computeFullLayout(full.nodes, full.edges, geoMap) : null,
    [full, geoLoaded, geoMap]
  );

  const flowerIds = useMemo(() => {
    const s = new Set<string>();
    if (!selectedNode || selectedNode.label !== 'Site' || !full) return s;
    const sid = selectedNode.id;
    for (const e of full.edges) {
      if (e.source === sid) s.add(e.target);
      if (e.target === sid) s.add(e.source);
    }
    return s;
  }, [selectedNode, full]);

  const visibleFullNodeIds = useMemo(() => {
    if (!fullLayout) return new Set<string>();
    return new Set(
      fullLayout.nodes
        .filter((n) => enabledLabels.has(n.label))
        .map((n) => n.id)
    );
  }, [fullLayout, enabledLabels]);

  const filteredSites = useMemo(() => {
    const q = siteQuery.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      (s) => s.nom_site.toLowerCase().includes(q) || s.site_id.toLowerCase().includes(q)
    );
  }, [sites, siteQuery]);

  function handleNodeClick(node: GraphNode) {
    setSelectedNode({id: node.id, label: node.label, props: node.props});
    // Clic sur un nœud Site → ouvre la fiche du site (SiteDetailPanel réutilisé).
    if (node.label === 'Site') {
      const sid = (node.props.site_id as string) ?? node.id.replace(/^Site:/, '');
      setDetailSiteId(sid);
    }
  }

  function handleFullNodeClick(node: PositionedNode) {
    setSelectedNode({id: node.id, label: node.label, props: node.props});
    if (node.label === 'Site') {
      const sid = (node.props.site_id as string) ?? node.id.replace(/^Site:/, '');
      setDetailSiteId(sid);
    }
  }

  function switchMode(next: GraphMode) {
    if (next === mode) return;
    setMode(next);
    setSelectedNode(null);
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
          {/* Contrôles : mode, site, profondeur, types de nœuds */}
          <div className="card graph-controls">
            <div className="graph-control-row">
              <span className="graph-control-label">Vue</span>
              <div className="graph-mode-toggle" role="group" aria-label="Mode d'affichage">
                <button
                  type="button"
                  className={mode === 'all' ? 'graph-mode-btn active' : 'graph-mode-btn'}
                  onClick={() => switchMode('all')}
                >
                  Carte graphe
                </button>
                <button
                  type="button"
                  className={
                    mode === 'subgraph' ? 'graph-mode-btn active' : 'graph-mode-btn'
                  }
                  onClick={() => switchMode('subgraph')}
                >
                  Sous-graphe (1 site)
                </button>
              </div>
            </div>
            {mode === 'all' && (
              <div className="graph-control-row">
                <label className="graph-check">
                  <input
                    type="checkbox"
                    checked={showAllRelations}
                    onChange={(e) => setShowAllRelations(e.target.checked)}
                  />
                  Toutes les relations
                </label>
                <span className="graph-truncated">
                  zoom bas : seuls les sites · clic : la « fleur » du site
                </span>
              </div>
            )}
            {mode === 'subgraph' && (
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
            )}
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
              {mode === 'subgraph' && subgraph?.truncated && (
                <span className="graph-truncated">
                  sous-graphe tronqué (limite de densité)
                </span>
              )}
            </div>
          </div>

          {/* Visualisation */}
          <div className="card graph-viz">
            {mode === 'all' && (
              <>
                {fullLoading && (
                  <p className="graph-hint">
                    Chargement du graphe complet (tous les sites)…
                  </p>
                )}
                {fullError && (
                  <p className="graph-error">Erreur : {fullError}</p>
                )}
                {!fullLoading && !fullError && fullLayout && (
                  <>
                    <FullGraphCanvas
                      layout={fullLayout}
                      visibleNodeIds={visibleFullNodeIds}
                      selectedId={selectedNode?.id ?? null}
                      flowerIds={flowerIds}
                      showAllRelations={showAllRelations}
                      onSelect={handleFullNodeClick}
                    />
                    <p className="graph-legend-note">
                      {visibleFullNodeIds.size} nœuds · {fullLayout.edges.length}{' '}
                      relations — tous les sites à leur position géographique
                      (graphe figé). Molette : zoom · glisser : déplacer · clic
                      sur un Site : fleur + fiche.
                      {fullLayout.noGeo > 0 &&
                        ` · ${fullLayout.noGeo} sites sans coordonnées : placés sous la carte.`}
                    </p>
                  </>
                )}
              </>
            )}
            {mode === 'subgraph' && (
              <>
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