import {createContext, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {AssistantChatTransport, useChatRuntime} from '@assistant-ui/ai-sdk';
import {
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  groupPartByType,
  useAui,
  useAuiState,
} from '@assistant-ui/react';
import {MarkdownTextPrimitive, useIsMarkdownCodeBlock} from '@assistant-ui/react-markdown';
import remarkGfm from 'remark-gfm';
import type {ComponentProps} from 'react';
import type {FiltersState} from '../types';

type Health = {
  neo4j: {ok: boolean; error?: string};
  ollama: {ok: boolean; hint: string | null};
  models: {id: string; label: string; hint: string}[];
  defaultModel: string;
};

export interface AssistantContextInfo {
  selectedSiteId: string | null;
  selectedSiteName: string | null;
  filters: Pick<FiltersState, 'periodes' | 'types' | 'pays'>;
  visibleCount: number;
}

export interface AssistantActions {
  showSites: (ids: string[]) => void;
  openSite: (id: string) => void;
  applyFilters: (patch: Partial<FiltersState>) => void;
  isKnown: (id: string) => boolean;
}

type Confiance = {niveau: 'haute' | 'moyenne' | 'faible'; raisons: string[]};

type LienSite = {site_id: string; methode: string; provenance: 'EXTRACTED' | 'INFERRED' | 'AMBIGUOUS'; score: number};
type PassageCite = {
  passage_id: string;
  document: string;
  page: number | null;
  section: string | null;
  extrait: string;
  qualite_ocr: string | null;
  sites: LienSite[];
};
type PassageComplet = PassageCite & {
  texte: string;
  document_chemin: string | null;
  source_fichier: string;
  offset_debut: number;
  offset_fin: number;
  relations_inferees: {rel_id: string; sujet: string; predicat: string; objet: string; provenance: string; citation: string}[];
};
type MetaCustom = {confiance?: Record<string, Confiance>; passages?: PassageCite[]; sites?: string[]};

const Actions = createContext<AssistantActions | null>(null);
// Confiance des sites cités, calculée par le serveur (message.metadata.custom.confiance).
const ConfianceCtx = createContext<Record<string, Confiance>>({});
const SITE_ID = /^SITE-[0-9a-f]+$/;
const PASS_ID = /^PASS-[0-9a-f]+$/;

const RAISONS: Record<string, string> = {
  datation_large: 'Datation large : aucune sous-période précise',
  probable: 'Site probable : localisation approximative ou à vérifier',
  doublon_fusionne: 'Doublon fusionné : plusieurs enregistrements regroupés',
};

const PROVENANCES: Record<string, string> = {
  EXTRACTED: 'EXTRACTED : lien établi par une règle du texte',
  INFERRED: 'INFERRED : lien déduit, non vérifié',
  AMBIGUOUS: 'AMBIGUOUS : plusieurs sites candidats, aucun choisi',
};

function ProvenanceBadge({p}: {p: string}) {
  return (
    <span className={`as-prov as-prov-${p.toLowerCase()}`} tabIndex={0} role="note" title={PROVENANCES[p] ?? p} aria-label={PROVENANCES[p] ?? p}>
      {p}
    </span>
  );
}

const lieu = (p: {page: number | null; section: string | null}) =>
  p.page != null ? `p. ${p.page}` : p.section ? `notice « ${p.section} »` : '';
const titreCourt = (t: string) => t.split(' — ')[0];

// Extrait de texte : visuellement distinct d'un fait du graphe (pointillés, pictogramme, mention « à vérifier »).
function PassageCard({p}: {p: PassageCite}) {
  const actions = useContext(Actions);
  const [plein, setPlein] = useState<PassageComplet | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);

  const voir = () => {
    setOuvert((o) => !o);
    if (plein || erreur) return;
    fetch(`/api/literature/passages/${p.passage_id}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject(new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`))))
      .then(setPlein)
      .catch((e: Error) => setErreur(e.message));
  };
  const ambigus = p.sites.filter((s) => s.provenance === 'AMBIGUOUS');

  return (
    <aside className="as-passage" aria-label="Extrait de texte, à vérifier">
      <div className="as-passage-head">
        <span aria-hidden="true">📄</span>
        <strong>Extrait de texte, à vérifier</strong>
      </div>
      <div className="as-passage-src">
        {titreCourt(p.document)}
        {lieu(p) && `, ${lieu(p)}`} <code className="as-pass-ref">{p.passage_id}</code>
      </div>
      <blockquote className="as-passage-text">{p.extrait}</blockquote>
      {p.qualite_ocr === 'faible' && <div className="as-passage-warn">OCR de qualité faible : relire la source.</div>}
      {p.sites.length > 0 && (
        <div className="as-passage-sites">
          Sites liés :{' '}
          {p.sites.map((s) => (
            <span key={`${s.site_id}-${s.methode}`} className="as-passage-site">
              {actions?.isKnown(s.site_id) ? (
                <button className="as-chip" onClick={() => actions.openSite(s.site_id)} title="Voir sur la carte">
                  {s.site_id.slice(0, 13)}…
                </button>
              ) : (
                <code>{s.site_id.slice(0, 13)}…</code>
              )}
              <ProvenanceBadge p={s.provenance} />
            </span>
          ))}
          {ambigus.length > 1 && <div className="as-passage-warn">{ambigus.length} sites candidats : lien ambigu, aucun n'est présenté comme certain.</div>}
        </div>
      )}
      <button className="as-passage-voir" onClick={voir} aria-expanded={ouvert}>
        {ouvert ? 'Masquer le passage' : 'Voir le passage'}
      </button>
      {ouvert && (
        <div className="as-passage-plein">
          {erreur && <div className="as-passage-warn">{erreur}</div>}
          {!plein && !erreur && <span className="as-typing">…</span>}
          {plein && (
            <>
              <div className="as-passage-meta">
                {plein.document} — {lieu(plein)} — {plein.source_fichier} [{plein.offset_debut}–{plein.offset_fin}]
              </div>
              <pre>{plein.texte}</pre>
              {plein.relations_inferees.length > 0 && (
                <ul className="as-passage-rels">
                  {plein.relations_inferees.map((r) => (
                    <li key={r.rel_id}>
                      {r.sujet} — {r.predicat} — {r.objet} <ProvenanceBadge p={r.provenance} /> « {r.citation} »
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}

// Badge de confiance : libellé texte (pas la couleur seule) ; focusable pour l'infobulle clavier.
function ConfianceBadge({id}: {id: string}) {
  const c = useContext(ConfianceCtx)[id];
  if (!c || c.niveau === 'haute') return null;
  const raisons = c.raisons.map((r) => RAISONS[r] ?? r).join(' · ');
  return (
    <span
      className={`as-badge as-badge-${c.niveau}`}
      tabIndex={0}
      role="note"
      title={raisons}
      aria-label={`Confiance ${c.niveau} : ${raisons}`}
    >
      {c.niveau === 'faible' ? 'confiance faible' : 'confiance moyenne'}
    </span>
  );
}

// Un site_id cité par l'assistant devient un lien : il ouvre le site sur la carte.
function Code({children, ...rest}: ComponentProps<'code'>) {
  const block = useIsMarkdownCodeBlock();
  const actions = useContext(Actions);
  const text = typeof children === 'string' ? children.trim() : '';
  if (!block && PASS_ID.test(text)) {
    return <code className="as-pass-ref" title="Passage de la littérature (extrait de texte, à vérifier)">📄 {text.slice(0, 13)}…</code>;
  }
  if (!block && SITE_ID.test(text) && actions && !actions.isKnown(text)) {
    return (
      <code className="as-unknown" title="Identifiant absent des données : probablement inventé par le modèle">
        {text.slice(0, 13)}… ?
      </code>
    );
  }
  if (!block && SITE_ID.test(text) && actions) {
    return (
      <>
        <button className="as-chip" onClick={() => actions.openSite(text)} title="Voir sur la carte">
          {text.slice(0, 13)}…
        </button>
        <ConfianceBadge id={text} />
      </>
    );
  }
  return <code {...rest}>{children}</code>;
}

function MarkdownText() {
  return <MarkdownTextPrimitive remarkPlugins={[remarkGfm]} className="as-md" components={{code: Code}} />;
}

const TOOL_LABELS: Record<string, string> = {
  recherche_sites: 'Recherche de sites',
  fiche_site: 'Fiche du site',
  notice_text: 'Notices CAG',
  apercu_graphe: 'Aperçu du graphe',
  chercher_litterature: 'Recherche dans la littérature',
  sites_par_periode: 'Sites par période',
  sites_par_type: 'Sites par type',
  sites_dans_rayon: 'Sites dans un rayon',
  sources_du_site: 'Sources du site',
  sites_par_critere: 'Sites trouvés et affichés',
  ouvrir_site: 'Ouverture du site',
  filtrer_carte: 'Filtres de la carte',
  normaliser_periode: 'Chronologie normalisée',
  sites_autour_de: 'Sites autour de',
  sites_le_long_cours_eau: 'Sites le long du Rhin (proxy)',
  sites_entre_localites: 'Sites entre deux localités',
  agreger_sites: 'Comptes par période / type / zone',
};

// Mini-graphique (barres SVG) des comptes d'agrégation — aucune dépendance,
// lisible sans la couleur seule (compte en texte) et accessible au clavier.
function MiniChart({
  groupe,
  lignes,
}: {
  groupe: string;
  lignes: {label: string; n: number}[];
}) {
  if (!lignes?.length) return null;
  const max = Math.max(...lignes.map((l) => l.n), 1);
  const labelW = 96;
  const numW = 36;
  const W = 280;
  const barH = 16;
  const gap = 6;
  const H = lignes.length * (barH + gap);
  return (
    <svg
      className="as-agregat"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Comptes de sites par ${groupe} : ${lignes
        .map((l) => `${l.label} ${l.n}`)
        .join(', ')}`}
    >
      {lignes.map((l, i) => {
        const w = Math.max(2, Math.round((l.n / max) * (W - labelW - numW)));
        const y = i * (barH + gap);
        return (
          <g key={l.label}>
            <text x={0} y={y + barH - 4} className="as-agregat-label">
              {l.label}
            </text>
            <rect x={labelW} y={y} width={w} height={barH} rx={3} className="as-agregat-bar" />
            <text x={labelW + w + 5} y={y + barH - 4} className="as-agregat-n">
              {l.n}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

type ToolPartProps = {
  toolName: string;
  toolCallId: string;
  result?: unknown;
  status?: {type: string};
};

// Applique une seule fois l'action renvoyée par un outil (carte, fiche, filtres).
function ToolPart({toolName, toolCallId, result, status}: ToolPartProps) {
  const actions = useContext(Actions);
  const done = useRef(false);
  const out = result as Record<string, unknown> | undefined;
  useEffect(() => {
    if (done.current || (!out && !result) || !actions) return;
    if (Array.isArray(result) && toolName === 'recherche_sites') {
      actions.showSites((result as {site_id: string}[]).map((r) => r.site_id));
    } else if (!out) {
      return;
    } else if (out.action === 'afficher' && Array.isArray(out.site_ids)) actions.showSites(out.site_ids as string[]);
    else if (out.action === 'ouvrir' && typeof out.site_id === 'string') actions.openSite(out.site_id);
    else if (out.action === 'filtrer') {
      const {periodes, types, pays} = out as Record<string, string[] | undefined>;
      actions.applyFilters({
        ...(periodes ? {periodes} : {}),
        ...(types ? {types} : {}),
        ...(pays ? {pays} : {}),
      });
    } else return;
    done.current = true;
  }, [out, result, toolName, actions]);

  const running = !out && status?.type !== 'incomplete';
  const failed = Boolean(out && 'erreur' in out);
  const sites = Array.isArray(result) && toolName === 'recherche_sites'
    ? (result as {site_id: string; nom_site: string; commune: string}[])
    : null;
  return (
    <div className={`as-tool ${failed ? 'ko' : ''}`} key={toolCallId}>
      <span className="as-tool-label">
        {running ? '⏳' : failed ? '⚠️' : '✓'} {TOOL_LABELS[toolName] ?? toolName}
      </span>
      {sites && sites.length > 0 && (
        <span className="as-tool-sites">
          {sites.slice(0, 8).map((s) => (
            <button key={s.site_id} className="as-chip" onClick={() => actions?.openSite(s.site_id)}>
              {s.nom_site}
              {s.commune && s.commune !== s.nom_site ? ` · ${s.commune}` : ''}
            </button>
          ))}
          {sites.length > 8 && <span className="as-more">+{sites.length - 8}</span>}
        </span>
      )}
      {out?.type === 'agregat' && Array.isArray(out.lignes) && (
        <MiniChart
          groupe={String(out.groupe)}
          lignes={out.lignes as {label: string; n: number}[]}
        />
      )}
      {failed && <span className="as-tool-err">{String(out?.erreur)}</span>}
    </div>
  );
}

const groupBy = groupPartByType({'tool-call': ['group-tool'], reasoning: ['group-reasoning']});

function AssistantMessage() {
  const custom = useAuiState((s) => (s.message.metadata as {custom?: MetaCustom} | undefined)?.custom ?? null);
  const confiance = custom?.confiance ?? null;
  const passages = custom?.passages ?? [];
  const running = useAuiState((s) => s.message.status?.type === 'running');
  const value = useMemo(() => confiance ?? {}, [confiance]);
  return (
    <ConfianceCtx.Provider value={value}>
    <MessagePrimitive.Root className="as-msg as-assistant">
      <MessagePrimitive.GroupedParts groupBy={groupBy}>
        {({part, children}) => {
          switch (part.type) {
            case 'group-tool':
              return <div className="as-tools">{children}</div>;
            case 'group-reasoning':
              return null;
            case 'text':
              return <MarkdownText />;
            case 'tool-call':
              return part.toolUI ?? <ToolPart {...part} />;
            case 'indicator':
              return <span className="as-typing">…</span>;
            default:
              return null;
          }
        }}
      </MessagePrimitive.GroupedParts>
      {running && <span className="as-verif">Vérification des sources en cours…</span>}
      {passages.length > 0 && (
        <div className="as-passages" aria-label="Extraits de texte cités">
          {passages.map((p) => (
            <PassageCard key={p.passage_id} p={p} />
          ))}
        </div>
      )}
    </MessagePrimitive.Root>
    </ConfianceCtx.Provider>
  );
}

function UserMessage() {
  return (
    <MessagePrimitive.Root className="as-msg as-user">
      <MessagePrimitive.Parts />
    </MessagePrimitive.Root>
  );
}

const SUGGESTIONS = [
  'Quelles natures de sites contient le graphe ?',
  'Montre sur la carte les sites avec une méthode de fouille.',
  'Filtre la carte sur Hallstatt en Alsace.',
];

function Thread({selectedSiteId, selectedSiteName}: {selectedSiteId: string | null; selectedSiteName: string | null}) {
  const aui = useAui();
  return (
    <ThreadPrimitive.Root className="as-thread">
      <ThreadPrimitive.Viewport className="as-viewport">
        <ThreadPrimitive.Empty>
          <div className="as-empty">
            <p>Interrogez le graphe : l'assistant agit sur la carte et le tableau.</p>
            {selectedSiteId && (
              <button
                className="as-suggest as-suggest-site"
                onClick={() =>
                  aui.thread().append({
                    role: 'user',
                    content: [{type: 'text', text: `Donne-moi la fiche et les métadonnées du site sélectionné (${selectedSiteName ?? selectedSiteId}).`}],
                  })
                }
              >
                À propos de « {selectedSiteName ?? selectedSiteId} »
              </button>
            )}
            {SUGGESTIONS.map((s) => (
              <ThreadPrimitive.Suggestion key={s} prompt={s} method="replace" autoSend asChild>
                <button className="as-suggest">{s}</button>
              </ThreadPrimitive.Suggestion>
            ))}
          </div>
        </ThreadPrimitive.Empty>
        <ThreadPrimitive.Messages components={{UserMessage, AssistantMessage}} />
      </ThreadPrimitive.Viewport>
      <ComposerPrimitive.Root className="as-composer">
        <ComposerPrimitive.Input className="as-input" placeholder="Posez une question…" rows={1} />
        <ComposerPrimitive.Send className="as-send">Envoyer</ComposerPrimitive.Send>
      </ComposerPrimitive.Root>
    </ThreadPrimitive.Root>
  );
}

interface AssistantProps extends Omit<AssistantActions, 'isKnown'> {
  knownIds: Set<string>;
  context: AssistantContextInfo;
  onClose: () => void;
}

export default function Assistant({context, onClose, knownIds, showSites, openSite, applyFilters}: AssistantProps) {
  const [health, setHealth] = useState<Health | null>(null);
  const [model, setModel] = useState('');
  const modelRef = useRef('');
  const contextRef = useRef(context);
  modelRef.current = model;
  contextRef.current = context;

  useEffect(() => {
    fetch('/api/assistant/health')
      .then((r) => r.json())
      .then((h: Health) => {
        setHealth(h);
        setModel((m) => m || h.defaultModel);
      })
      .catch(() => setHealth(null));
  }, []);

  const transport = useMemo(
    () =>
      new AssistantChatTransport({
        api: '/api/assistant/chat',
        body: () => ({model: modelRef.current, context: contextRef.current}),
      }),
    []
  );
  const runtime = useChatRuntime({transport});
  const actions = useMemo(
    () => ({showSites, openSite, applyFilters, isKnown: (id: string) => knownIds.has(id)}),
    [showSites, openSite, applyFilters, knownIds]
  );
  const down = health && (!health.ollama.ok || !health.neo4j.ok);

  return (
    <aside className="as-panel" aria-label="Assistant">
      <div className="as-head">
        <strong>Assistant</strong>
        <span className={`as-dot ${health?.ollama.ok ? 'ok' : 'ko'}`} title="Ollama" />
        <span className={`as-dot ${health?.neo4j.ok ? 'ok' : 'ko'}`} title="Neo4j" />
        <select value={model} onChange={(e) => setModel(e.target.value)} aria-label="Modèle">
          {(health?.models ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <button className="as-close" onClick={onClose} aria-label="Fermer l'assistant">
          ×
        </button>
      </div>
      {down && (
        <div className="as-warn">
          Indisponible : {health?.ollama.hint ?? health?.neo4j.error ?? 'Neo4j'}. Lancez{' '}
          <code>python -m src.graph start</code> et <code>ollama serve</code>.
        </div>
      )}
      <Actions.Provider value={actions}>
        <AssistantRuntimeProvider runtime={runtime}>
          <Thread selectedSiteId={context.selectedSiteId} selectedSiteName={context.selectedSiteName} />
        </AssistantRuntimeProvider>
      </Actions.Provider>
    </aside>
  );
}
