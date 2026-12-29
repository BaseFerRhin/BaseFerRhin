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
import {health as neoHealth} from './neo4j.js';
import {definitions} from './assistant-tools.js';
import {groundUIStream} from './grounding.js';
import {blocExtraits, derniereQuestion, intentionLitterature} from './routage.js';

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

# Outils (aucun Cypher libre : n'utilise que ces outils)
- sites_par_periode(periode, pays?, limite?) : sites ayant une phase Hallstatt, La Tène ou indéterminé ; renvoie « total » exact et les sites (affichés sur la carte).
- sites_par_type(type_site, pays?, limite?) : sites d'un type (habitat, nécropole, oppidum, dépôt, sanctuaire, tumulus, atelier, indéterminé).
- sites_dans_rayon(latitude, longitude, rayon_km ≤ 50, limite?) : sites proches d'un point, avec distance_m.
- sources_du_site(site_id) : sources bibliographiques et références (CAG 67/68, ArkeoGIS, geo) d'un site.
- fiche_site(site_id) : fiche complète (propriétés, phases, sources, références + métadonnées nature/période/auteurs/méthode/années/occupation).
- recherche_sites(q) : cherche des sites par nom ou commune ; ils sont aussi mis en évidence sur la carte.
- chercher_litterature(question, site_id?, langue?, limite?) : passages de la littérature (CAG 67/68…) avec passage_id, document, page ; ce sont des EXTRAITS DE TEXTE À VÉRIFIER, pas des faits du graphe.
- notice_text(site_id, kind?) : texte intégral des notices CAG d'un site.
- apercu_graphe() : comptages du graphe et vocabulaires distincts.
- sites_par_critere(nature?, methode?, periode_ref?, auteur?, verdict?, type_site?, pays?, periode?) : sites répondant à des critères croisés (références), affichés sur la carte.
- ouvrir_site(site_id) : centre la carte sur un site et ouvre sa fiche.
- filtrer_carte(periodes?, types?, pays?) : filtre la carte et le tableau. Valeurs : périodes Hallstatt, La Tène, indéterminé ; pays FR, DE.
- normaliser_periode(texte) : normalise un vocabulaire chronologique brut (« Ha D », « Hallstatt final », « VIe s. av. J.-C. », « premier âge du Fer ») vers la période canonique + bornes en années. Utile pour convertir la question d'un archéologue en période exploitable par les autres outils.
- sites_autour_de(latitude?, longitude?, site_id?, rayon_km ≤ 50, limite?) : sites à moins de rayon_km d'un point OU d'un site (site_id) ; triés par distance. Alternatives aux coordonnées.
- sites_le_long_cours_eau(rayon_km ≤ 50, cours_eau?, limite?) : sites proches du proxy DOCUMENTÉ du Rhin (approximation, pas une mesure) ; autre cours d'eau → « Non documenté ».
- sites_entre_localites(a, b, rayon_km ≤ 50, limite?) : sites dans le couloir entre deux localités (a et b : coordonnées ou site_id).
- agreger_sites(groupe) : comptes de sites par « periode » (sites distincts), « type » ou « zone » (region_admin/pays) ; renvoie des lignes {label, n} affichées en mini-graphique.

# Règles de réponse
- Réponds en français, de façon concise et factuelle.
- CITATIONS OBLIGATOIRES : toute donnée que tu donnes renvoie à au moins un site_id (entre accents graves, \`SITE-…\`, tel que reçu d'un outil) ou à sa source (Ref.file / Source.reference). Pour un dénombrement, donne le « total » de l'outil et cite quelques site_id exemples.
- Appelle d'abord un outil, puis réponds uniquement à partir de son résultat. Si l'outil ne renvoie rien ou ne couvre pas la question, réponds exactement « Non documenté » et explique en une phrase ce qui manque ; ne devine jamais.
- Un site marqué avec une confiance « faible » ou « moyenne » (champ confiance.raisons : datation_large, probable, doublon_fusionne) : signale la réserve en une phrase. L'interface affiche aussi un badge.
- QUESTION SUR LES PUBLICATIONS (qui a fouillé/dirigé/publié, ce qui a été découvert ou décrit, mobilier, monnaies, voies, articles, revues, bibliographie, « selon la littérature ») : appelle d'abord chercher_litterature avec les mots-clés de la question, puis réponds uniquement à partir des extraits reçus.
- Littérature : présente séparément (a) les faits du graphe (fiche_site, sites_par_*) et (b) les extraits de texte, en citant leur passage_id (\`PASS-…\`) et le document/la page. Ne mélange jamais un extrait à un fait du graphe sans le dire ; ne recopie rien qui ne soit dans un extrait reçu.
- CHRONOLOGIE : si la question emploie un vocabulaire chronologique (« Ha D », « Hallstatt final », « VIe s. av. J.-C. », « premier âge du Fer »…), appelle d'abord normaliser_periode pour obtenir la période canonique, puis utilise les autres outils avec cette période. Ne devine pas la période d'un texte que normaliser_periode ne normalise pas.
- SPATIAL : pour « proches de », « le long de », « entre deux localités », appelle sites_autour_de / sites_le_long_cours_eau / sites_entre_localites. Le « cours d'eau » n'est qu'un PROXY documenté du Rhin : dis-le explicitement ; pour un autre cours d'eau, réponds « Non documenté ».
- AGRÉGATION : pour « combien par période / type / zone », appelle agreger_sites et présente les comptes (le mini-graphique est affiché par l'interface) ; cite le total.
- Pour « où », donne latitude/longitude et la commune.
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
// Définis dans assistant-tools.js (schémas Zod, requêtes fixes en lecture seule).

const tools = Object.fromEntries(Object.entries(definitions).map(([name, def]) => [name, tool(def)]));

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

function choisirModele(requested) {
  return typeof requested === 'string' && MODEL_LIST.some((m) => m.id === requested)
    ? requested
    : OLLAMA_MODEL;
}

// Lance un tour de conversation : renvoie une Response web (flux AI SDK) dont le texte
// n'est émis qu'après vérification des citations (grounding.js).
// `temperature` et `seed` servent à l'évaluation reproductible (npm run eval).
export async function runChat({messages, model, context, temperature, seed, signal, onResult}) {
  const modele = choisirModele(model);
  // Question sur les publications : le serveur interroge l'index avant le modèle et lui donne les extraits.
  const question = derniereQuestion(messages);
  let prealable = null;
  if (intentionLitterature(question)) {
    const input = {question, limite: 5};
    const output = await definitions.chercher_litterature.execute(input);
    if (!output.erreur) {
      prealable = {toolCallId: `pre-${Date.now().toString(36)}`, toolName: 'chercher_litterature', input, output};
    }
  }
  const result = streamText({
    model: provider(modele),
    instructions: [{role: 'system', content: SYSTEM_PROMPT + contextBlock(context) + (prealable ? blocExtraits(prealable.output) : '')}],
    messages: await convertToModelMessages(messages, {tools}),
    tools,
    stopWhen: stepCountIs(10),
    abortSignal: signal,
    ...(Number.isFinite(temperature) ? {temperature} : {}),
    ...(Number.isInteger(seed) ? {seed} : {}),
  });
  const brut = toUIMessageStream({
    stream: result.stream,
    tools,
    onError: explainError,
    messageMetadata: ({part}) => (part.type === 'start' ? {modele} : undefined),
  });
  return createUIMessageStreamResponse({
    stream: groundUIStream(brut, {metadata: {modele}, onResult, prealable}),
  });
}

export async function chat(req, res) {
  const {messages} = req.body || {};
  if (!Array.isArray(messages)) {
    return res.status(400).json({error: '« messages » (table) est requis'});
  }
  try {
    const response = await runChat({
      messages,
      model: req.body.model,
      context: req.body.context,
      signal: req.signal,
      onResult: (v) => {
        if (!v.ok) console.warn(`[assistant] réponse rejetée (${v.raison})`);
      },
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