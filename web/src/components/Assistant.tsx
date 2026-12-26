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

const Actions = createContext<AssistantActions | null>(null);
// Confiance des sites cités, calculée par le serveur (message.metadata.custom.confiance).
const ConfianceCtx = createContext<Record<string, Confiance>>({});
const SITE_ID = /^SITE-[0-9a-f]+$/;

const RAISONS: Record<string, string> = {
  datation_large: 'Datation large : aucune sous-période précise',
  probable: 'Site probable : localisation approximative ou à vérifier',
  doublon_fusionne: 'Doublon fusionné : plusieurs enregistrements regroupés',
};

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
  sites_par_periode: 'Sites par période',
  sites_par_type: 'Sites par type',
  sites_dans_rayon: 'Sites dans un rayon',
  sources_du_site: 'Sources du site',
  sites_par_critere: 'Sites trouvés et affichés',
  ouvrir_site: 'Ouverture du site',
  filtrer_carte: 'Filtres de la carte',
};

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
      {failed && <span className="as-tool-err">{String(out?.erreur)}</span>}
    </div>
  );
}

const groupBy = groupPartByType({'tool-call': ['group-tool'], reasoning: ['group-reasoning']});

function AssistantMessage() {
  const confiance = useAuiState(
    (s) => ((s.message.metadata as {custom?: {confiance?: Record<string, Confiance>}} | undefined)?.custom?.confiance) ?? null
  );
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
