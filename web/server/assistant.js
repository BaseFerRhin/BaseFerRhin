// Assistant de BaseFerRhin : Ollama (qwen) + outils Neo4j, flux AI SDK.
// Le modèle tourne sur le poste (Ollama, API OpenAI-compatible sous /v1) ; le graphe
// Neo4j dédié (data/neo4j, 127.0.0.1:7476) porte les sites et leurs métadonnées.
import {createOpenAICompatible} from '@ai-sdk/openai-compatible';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  tool,
} from 'ai';
import {z} from 'zod';
import {cypherObjects, health as neoHealth} from './neo4j.js';

const OLLAMA_BASE_URL = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen4:35b-a3b-nvfp4';

// Modèles qwen proposés (liste par défaut ; OLLAMA_MODELS les remplace).
const DEFAULT_MODELS = [
  {id: 'llama3.2:3b', label: 'Llama 3.2 3B', hint: 'rapide, utilisé pour les tests'},
  {id: 'qwen4:35b-a3b-nvfp4', label: 'Qwen4 35B (NVFP4)', hint: 'le plus précis'},
  {id: 'qwen3-coder:30b', label: 'Qwen3 Coder 30B', hint: 'code et appels d’outils'},
  {id: 'qwen3.8:27b', label: 'Qwen3.8 27B', hint: 'le plus léger'},
  {id: 'qwen3.6:35b', label: 'Qwen3.6 35B', hint: 'variante'},
];
const MODELS = (process.env.OLLAMA_MODELS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((id) => ({id, label: id, hint: 'local'}));
const MODEL_LIST = MODELS.length ? MODELS : DEFAULT_MODELS;

const provider = createOpenAICompatible({
  name: 'ollama',
  baseURL: `${OLLAMA_BASE_URL}/v1`,
  apiKey: 'ollama', // Ollama ignore la clé, le SDK AI en exige une.
});

const SYSTEM_PROMPT = `Tu es l'assistant de BaseFerRhin, explorateur des sites archéologiques de l'âge du Fer du Rhin supérieur (Alsace, Bade-Wurtemberg, Rhineland-Palatine).
Tu réponds aux questions en t'appuyant sur un graphe Neo4j. Tu n'inventes JAMAIS de donnée absente du graphe : aucun site_id, aucune méthode, nature ou période qui ne vienne pas du résultat d'un outil. Écrire un site_id que tu n'as pas reçu d'un outil est une faute grave ; sans résultat d'outil, dis que tu ne sais pas.

# Schéma du graphe
- (:Site {site_id, nom_site, variantes_nom, commune, pays, region_admin, latitude, longitude, precision_loc, type_site, description, surface_m2, altitude_m, statut_fouille, verdict, distance_m})
- (:Phase {phase_id, periode, sous_periode, datation_debut, datation_fin, methode_datation})
- (:Source {source_id, reference, type_source, url, niveau_confiance, confiance_ocr})
- (:Ref {ref_id, kind, label, file, distance_m, code, commune, text}) — références de vérification croisée. kind ∈ {cag67, cag68, arkeogis, geo}. text = notice CAG (cag67/cag68 seulement).
- Vocabulaires reliés à une Ref : (:Nature), (:Period), (:Author), (:Method), (:Year {label}), (:Occupation {value}).
- Relations : (Site)-[:HAS_PHASE]->(Phase), (Site)-[:HAS_SOURCE]->(Source), (Site)-[:HAS_REF]->(Ref),
  (Ref)-[:NATURE]->(Nature), (Ref)-[:PERIOD]->(Period), (Ref)-[:AUTHOR]->(Author),
  (Ref)-[:METHOD]->(Method), (Ref)-[:YEAR]->(Year), (Ref)-[:OCCUPATION]->(Occupation).

# Verdicts de vérification (cross-check point stocké vs références)
ok (< 500 m), à_vérifier (500 m – 2 km), incohérent (> 2 km), non_géolocalisé, non_recoupé.

# Outils
- recherche_sites(q) : cherche des sites par nom ou commune ; ils sont aussi mis en évidence sur la carte.
- fiche_site(site_id) : fiche complète (propriétés, phases, sources, références + métadonnées nature/période/auteurs/méthode/années/occupation).
- notice_text(site_id, kind?) : texte intégral des notices CAG d'un site (cage à sortir en citation).
- apercu_graphe() : comptages du graphe et vocabulaires distincts.
- cypher_lecture(cypher) : Cypher en LECTURE SEULE (les écritures sont refusées).
- sites_par_critere(nature?, methode?, periode_ref?, auteur?, verdict?, type_site?, pays?, periode?) : trouve les sites répondant aux critères ET les affiche sur la carte en une seule étape. À préférer pour « montre / où sont les sites qui… ».
- ouvrir_site(site_id) : centre la carte sur un site et ouvre sa fiche dans l'explorateur.
- filtrer_carte(periodes?, types?, pays?) : filtre la carte et le tableau. Valeurs : périodes Hallstatt, La Tène, indéterminé ; pays FR, DE, CH ; types = valeurs de Site.type_site (voir apercu_graphe).

# Règles de réponse
- Réponds en français, de façon concise et factuelle.
- Cite le site_id et le fichier source (Ref.file) quand tu donnes une donnée.
- Appelle d'abord un outil, puis réponds uniquement à partir de son résultat. Si une donnée n'est pas dans le graphe, dis-le clairement ; ne la devine pas.
- Pour montrer ou localiser des sites selon un critère (méthode, nature, période…), utilise sites_par_critere, pas filtrer_carte.
- Pour « où », donne latitude/longitude et la commune.
- Désigne les sites par leur site_id entre accents graves (\`SITE-…\`) : l'interface en fait un lien vers la carte.
- Le contexte de l'interface (site sélectionné, filtres actifs) est donné ci-dessous quand il existe : « ce site » désigne le site sélectionné.`;

function contextBlock(ctx) {
  if (!ctx || typeof ctx !== 'object') return '';
  const lines = [];
  if (ctx.selectedSiteId) lines.push(`- Site sélectionné : ${ctx.selectedSiteId}${ctx.selectedSiteName ? ` (${ctx.selectedSiteName})` : ''}`);
  const f = ctx.filters || {};
  for (const [k, v] of Object.entries({periodes: f.periodes, types: f.types, pays: f.pays})) {
    if (Array.isArray(v) && v.length) lines.push(`- Filtre ${k} : ${v.join(', ')}`);
  }
  if (Number.isFinite(ctx.visibleCount)) lines.push(`- Sites affichés sur la carte : ${ctx.visibleCount}`);
  return lines.length ? `\n\n# Contexte de l'interface\n${lines.join('\n')}` : '';
}

// ── Outils ────────────────────────────────────────────────────────────

async function safeExecute(fn) {
  try {
    return await fn();
  } catch (e) {
    return {erreur: e.message};
  }
}

const tools = {
  recherche_sites: tool({
    description:
      'Recherche des sites par nom ou commune. Renvoie site_id, nom_site, commune, pays et verdict de vérification.',
    inputSchema: z.object({
      q: z.string().describe('Nom de site ou commune à chercher'),
    }),
    execute: ({q}) =>
      safeExecute(() =>
        cypherObjects(
          `MATCH (s:Site)
           WHERE toLower(s.nom_site) CONTAINS toLower($q) OR toLower(s.commune) CONTAINS toLower($q)
           RETURN s.site_id AS site_id, s.nom_site AS nom_site, s.commune AS commune,
                  s.pays AS pays, s.type_site AS type_site, s.verdict AS verdict
           LIMIT 25`,
          {q}
        )
      ),
  }),

  fiche_site: tool({
    description:
      "Fiche complète d'un site : propriétés, phases, sources, et références (CAG 67/68, ArkeoGIS, geo) avec leurs métadonnées (nature, période, auteurs, méthode, années, occupation).",
    inputSchema: z.object({
      site_id: z.string().describe("Identifiant du site (commence par « SITE- »)"),
    }),
    execute: ({site_id}) =>
      safeExecute(async () => {
        const site = await cypherObjects(
          'MATCH (s:Site {site_id: $id}) RETURN s {.*} AS s LIMIT 1',
          {id: site_id}
        );
        if (!site.length) return {erreur: `Site ${site_id} introuvable`};
        const phases = await cypherObjects(
          `MATCH (s:Site {site_id: $id})-[:HAS_PHASE]->(p:Phase)
           RETURN p.phase_id AS phase_id, p.periode AS periode, p.sous_periode AS sous_periode,
                  p.datation_debut AS datation_debut, p.datation_fin AS datation_fin,
                  p.methode_datation AS methode_datation`,
          {id: site_id}
        );
        const sources = await cypherObjects(
          `MATCH (s:Site {site_id: $id})-[:HAS_SOURCE]->(src:Source)
           RETURN src.source_id AS source_id, src.reference AS reference,
                  src.type_source AS type_source, src.niveau_confiance AS niveau_confiance`,
          {id: site_id}
        );
        const refs = await cypherObjects(
          `MATCH (s:Site {site_id: $id})-[:HAS_REF]->(r:Ref)
           OPTIONAL MATCH (r)-[:NATURE]->(n:Nature)
           OPTIONAL MATCH (r)-[:PERIOD]->(p:Period)
           OPTIONAL MATCH (r)-[:AUTHOR]->(a:Author)
           OPTIONAL MATCH (r)-[:METHOD]->(m:Method)
           OPTIONAL MATCH (r)-[:YEAR]->(y:Year)
           OPTIONAL MATCH (r)-[:OCCUPATION]->(o:Occupation)
           WITH r,
                collect(DISTINCT n.name) AS natures,
                collect(DISTINCT p.name) AS periodes,
                collect(DISTINCT a.name) AS auteurs,
                collect(DISTINCT m.name) AS methodes,
                collect(DISTINCT y.label) AS annees,
                collect(DISTINCT o.value) AS occupations
           RETURN r.ref_id AS ref_id, r.kind AS kind, r.label AS label, r.file AS fichier,
                  r.distance_m AS distance_m, r.code AS code, r.commune AS commune,
                  r.text IS NOT NULL AS a_texte,
                  natures, periodes, auteurs, methodes, annees, occupations`,
          {id: site_id}
        );
        return {site: site[0].s, phases, sources, references: refs};
      }),
  }),

  notice_text: tool({
    description:
      "Texte intégral des notices CAG (CAG 67 ou CAG 68) d'un site. Sert à citer la source sur laquelle repose une donnée ou une correction.",
    inputSchema: z.object({
      site_id: z.string(),
      kind: z
        .enum(['cag67', 'cag68', 'arkeogis', 'geo'])
        .optional()
        .describe('Restreindre à un type de référence'),
    }),
    execute: ({site_id, kind}) =>
      safeExecute(async () => {
        let q = `MATCH (s:Site {site_id: $id})-[:HAS_REF]->(r:Ref) WHERE r.text IS NOT NULL`;
        const params = {id: site_id};
        if (kind) {
          q += ' AND r.kind = $kind';
          params.kind = kind;
        }
        q += ' RETURN r.kind AS kind, r.label AS label, r.file AS fichier, r.text AS texte';
        return cypherObjects(q, params);
      }),
  }),

  apercu_graphe: tool({
    description:
      "Aperçu du graphe : nombre de nœuds par type, de relations par type, et vocabulaires distincts (natures, périodes, méthodes, occupations).",
    inputSchema: z.object({}),
    execute: () =>
      safeExecute(async () => {
        const nodes = await cypherObjects('MATCH (n) RETURN labels(n)[0] AS label, count(n) AS c');
        const rels = await cypherObjects('MATCH ()-[r]->() RETURN type(r) AS t, count(r) AS c');
        const natures = await cypherObjects('MATCH (n:Nature) RETURN n.name AS name');
        const periodes = await cypherObjects('MATCH (p:Period) RETURN p.name AS name');
        const methodes = await cypherObjects('MATCH (m:Method) RETURN m.name AS name');
        const occupations = await cypherObjects('MATCH (o:Occupation) RETURN o.value AS value');
        const types = await cypherObjects('MATCH (s:Site) RETURN DISTINCT s.type_site AS t ORDER BY t');
        const pays = await cypherObjects('MATCH (s:Site) RETURN DISTINCT s.pays AS p ORDER BY p');
        return {
          noeuds: Object.fromEntries(nodes.map((r) => [r.label, r.c])),
          relations: Object.fromEntries(rels.map((r) => [r.t, r.c])),
          natures: natures.map((r) => r.name),
          periodes: periodes.map((r) => r.name),
          methodes: methodes.map((r) => r.name),
          occupations: occupations.map((r) => r.value),
          types_site: types.map((r) => r.t),
          pays: pays.map((r) => r.p),
        };
      }),
  }),

  sites_par_critere: tool({
    description:
      "Trouve les sites selon des critères (tous optionnels, cumulables) et les met en évidence sur la carte. nature : habitat, nécropole, oppidum, tumulus, atelier, dépôt, sanctuaire, voie. methode : fouille, prospection, sondage, reconnaissance, littérature, prospection aérienne. periode_ref : Hallstatt, La Tène, Néolithique, Âge du Bronze, Protohistoire, Gallic/Romain (période citée par les références). verdict : ok, à_vérifier, incohérent, non_recoupé, non_géolocalisé.",
    inputSchema: z.object({
      nature: z.string().optional(),
      methode: z.string().optional(),
      periode_ref: z.string().optional(),
      auteur: z.string().optional(),
      verdict: z.string().optional(),
      type_site: z.string().optional(),
      pays: z.string().optional(),
      periode: z.string().optional().describe('Période des phases du site : Hallstatt, La Tène, indéterminé'),
    }),
    execute: (c) =>
      safeExecute(async () => {
        const ref = (rel, label, key, param) =>
          `($${param} IS NULL OR EXISTS { (s)-[:HAS_REF]->(:Ref)-[:${rel}]->(:${label} {${key}: $${param}}) })`;
        const rows = await cypherObjects(
          `MATCH (s:Site)
           WHERE ($verdict IS NULL OR s.verdict = $verdict)
             AND ($type_site IS NULL OR s.type_site = $type_site)
             AND ($pays IS NULL OR s.pays = $pays)
             AND ($periode IS NULL OR EXISTS { (s)-[:HAS_PHASE]->(p:Phase) WHERE p.periode = $periode })
             AND ${ref('NATURE', 'Nature', 'name', 'nature')}
             AND ${ref('METHOD', 'Method', 'name', 'methode')}
             AND ${ref('PERIOD', 'Period', 'name', 'periode_ref')}
             AND ${ref('AUTHOR', 'Author', 'name', 'auteur')}
           RETURN s.site_id AS id, s.nom_site AS nom, s.commune AS commune
           ORDER BY s.nom_site`,
          {
            nature: null, methode: null, periode_ref: null, auteur: null,
            verdict: null, type_site: null, pays: null, periode: null, ...c,
          }
        );
        return {
          action: 'afficher',
          site_ids: rows.map((r) => r.id),
          total: rows.length,
          exemples: rows.slice(0, 10).map((r) => ({site_id: r.id, nom: r.nom, commune: r.commune})),
        };
      }),
  }),

  ouvrir_site: tool({
    description: "Centre la carte sur un site et ouvre sa fiche détaillée.",
    inputSchema: z.object({site_id: z.string()}),
    execute: ({site_id}) =>
      safeExecute(async () => {
        const r = await cypherObjects(
          'MATCH (s:Site {site_id: $id}) RETURN s.nom_site AS nom',
          {id: site_id}
        );
        if (!r.length) return {erreur: `Site ${site_id} introuvable`};
        return {action: 'ouvrir', site_id, nom: r[0].nom};
      }),
  }),

  filtrer_carte: tool({
    description:
      "Applique des filtres à la carte et au tableau. Une liste vide retire le filtre correspondant ; omettre un champ le laisse inchangé.",
    inputSchema: z.object({
      periodes: z.array(z.string()).optional(),
      types: z.array(z.string()).optional(),
      pays: z.array(z.string()).optional(),
    }),
    execute: (patch) => ({action: 'filtrer', ...patch}),
  }),

  cypher_lecture: tool({
    description:
      "Exécute une requête Cypher en LECTURE SEULE sur le graphe. CREATE/MERGE/SET/DELETE/REMOVE/DROP sont refusés.",
    inputSchema: z.object({
      cypher: z.string().describe('Requête Cypher en lecture'),
    }),
    execute: ({cypher}) =>
      safeExecute(async () => {
        const interdits = /\b(CREATE|MERGE|SET|DELETE|DETACH|REMOVE|DROP)\b/i;
        if (interdits.test(cypher)) {
          return {erreur: 'Requête en écriture refusée : le graphe est en lecture seule.'};
        }
        return cypherObjects(cypher);
      }),
  }),
};

// ── Flux de conversation ──────────────────────────────────────────────

function explainError(error) {
  const message = String(error?.message ?? error);
  if (/ECONNREFUSED|fetch failed|Cannot connect/i.test(message)) {
    return `Ollama injoignable (${OLLAMA_BASE_URL}). Le lancer : \`ollama serve\`.`;
  }
  if (/model not found|modèle introuvable/i.test(message)) {
    return `Modèle introuvable dans Ollama : \`ollama pull ${OLLAMA_MODEL}\`, ou en choisir un autre.`;
  }
  return `Erreur de l'assistant : ${message.slice(0, 500)}`;
}

export async function chat(req, res) {
  const {messages} = req.body || {};
  if (!Array.isArray(messages)) {
    return res.status(400).json({error: '« messages » (table) est requis'});
  }
  const requested = req.body.model;
  const model =
    typeof requested === 'string' && MODEL_LIST.some((m) => m.id === requested)
      ? requested
      : OLLAMA_MODEL;
  try {
    const result = streamText({
      model: provider(model),
      instructions: [{role: 'system', content: SYSTEM_PROMPT + contextBlock(req.body.context)}],
      messages: await convertToModelMessages(messages, {tools}),
      tools,
      stopWhen: stepCountIs(10),
      abortSignal: req.signal,
    });
    const response = createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        tools,
        onError: explainError,
        messageMetadata: ({part}) => {
          if (part.type === 'start') return {modele: model};
          return undefined;
        },
      }),
    });
    // Express n'envoie pas un Response web : on recopie statut, en-têtes et flux.
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.flushHeaders();
    const reader = response.body.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      res.write(value);
    }
    return res.end();
  } catch (e) {
    if (res.headersSent) return res.end();
    return res.status(500).json({error: explainError(e)});
  }
}

// ── Suggestions de données (Ollama — circuit audité) ───────────────────
// L'assistant propose des corrections de données UNIQUEMENT à partir des
// sources fournies (ligne brute DuckDB + références de vérification). Il
// n'invente jamais et n'écrit jamais rien : une suggestion n'est enregistrée
// que si l'utilisateur la valide (POST /api/correction — statut « proposée »).
export const DEFAULT_MODEL = OLLAMA_MODEL;

const SUGGEST_SYSTEM = `Tu es l'assistant de qualité de BaseFerRhin, explorateur des sites de l'âge du Fer du Rhin supérieur.
Tu reçois en JSON : la ligne brute d'un site (table DuckDB « sites »), ses phases, ses sources bibliographiques et ses références de vérification croisée (CAG 67/68, ArkeoGIS, geo).
Propose des suggestions de correction de DONNÉES étayées par ces sources uniquement : chaque suggestion cite sa source (Ref.file ou champ DuckDB) et justifie en reprenant l'élément de la source.
Champs plausibles : nom_site, commune, pays, region_admin, type_site, latitude, longitude, x_l93, y_l93, precision_loc, description, surface_m2, statut_fouille ; pour les coordonnées, field = « coordonnées » avec proposed au format « x=…, y=… ».
Tu n'inventes JAMAIS de valeur : si aucune correction n'est étayée par les sources, renvoie une liste vide.
Réponds UNIQUEMENT par un JSON strict, sans texte autour :
{"suggestions": [{"field": "...", "current": "..." , "proposed": "...", "justification": "...", "source": "..."}]}`;

// Appelle Ollama (endpoint OpenAI-compatible, non-streamé) et extrait le JSON
// des suggestions. Renvoie {suggestions, raw} — suggestions [] si rien d'étayé
// ou si la réponse du modèle n'est pas un JSON exploitable (rien d'inventé).
export async function generateSuggestions(context, model) {
  const res = await fetch(`${OLLAMA_BASE_URL}/v1/chat/completions`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      model: model || OLLAMA_MODEL,
      messages: [
        {role: 'system', content: SUGGEST_SYSTEM},
        {role: 'user', content: JSON.stringify(context)},
      ],
      temperature: 0.1,
      stream: false,
    }),
    signal: AbortSignal.timeout(300000),
  });
  if (!res.ok) {
    throw new Error(`Ollama a répondu ${res.status} — suggestions indisponibles.`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? '';
  const block = text.match(/\{[\s\S]*\}/);
  if (!block) return {suggestions: [], raw: text};
  try {
    const parsed = JSON.parse(block[0]);
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.filter(
          (s) => s && typeof s.field === 'string' && s.proposed != null
        )
      : [];
    return {suggestions, raw: text};
  } catch {
    return {suggestions: [], raw: text};
  }
}

// ── Santé des dépendances (sans appel au modèle) ──────────────────────

async function ollamaUp() {
  try {
    const res = await fetch(`${OLLAMA_BASE_URL}/api/version`, {
      signal: AbortSignal.timeout(3000),
    });
    return !!res.ok;
  } catch {
    return false;
  }
}

export async function health() {
  const [neo, up] = await Promise.all([neoHealth(), ollamaUp()]);
  return {
    neo4j: neo,
    ollama: {
      url: OLLAMA_BASE_URL,
      ok: up,
      model: OLLAMA_MODEL,
      hint: up ? null : `Ollama injoignable (${OLLAMA_BASE_URL}) — lancer \`ollama serve\`.`,
    },
    models: MODEL_LIST,
    defaultModel: OLLAMA_MODEL,
  };
}