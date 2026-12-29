// Outils de l'assistant : fonctions pures (params → résultat) + schémas Zod, testables sans LLM.
// Toute requête Cypher est fixe et paramétrée ($param) ; aucune n'écrit dans le graphe.
// assistant.js les enveloppe avec tool() de l'AI SDK. Pas d'outil à Cypher libre.
import {z} from 'zod';
import {cypherObjects} from './neo4j.js';
import {avecConfiance, confianceDesSites} from './confidence.js';
import * as litterature from './literature.js';
import {normaliser} from './periods.js';
import {
  sitesAutourDe,
  sitesLeLongCoursEau,
  sitesEntreLocalites,
  agregerSites,
  coordsDuSite,
} from './spatial.js';

// Vocabulaires du graphe (le test assistant-tools vérifie qu'ils restent à jour).
export const PERIODES = ['Hallstatt', 'La Tène', 'indéterminé'];
export const TYPES_SITE = ['habitat', 'nécropole', 'oppidum', 'dépôt', 'sanctuaire', 'tumulus', 'atelier', 'indéterminé'];
export const PAYS = ['FR', 'DE'];

export const LIMITE_MAX = 100;
export const LIMITE_DEFAUT = 25;

// ── Requêtes (toutes en lecture seule) ─────────────────────────────────

const SITE_COLS = 's {.site_id, .nom_site, .commune, .pays, .type_site, .verdict}';

const liste = (where, extra = '') => `MATCH (s:Site) WHERE ${where}
WITH s ${extra || ''} ORDER BY s.nom_site, s.site_id
WITH collect(${SITE_COLS}) AS tous
RETURN size(tous) AS total, tous[0..$limite] AS sites`;

export const QUERIES = {
  par_periode: liste(
    `($pays IS NULL OR s.pays = $pays)
       AND EXISTS { (s)-[:HAS_PHASE]->(p:Phase) WHERE p.periode = $periode }`
  ),
  par_type: liste('s.type_site = $type_site AND ($pays IS NULL OR s.pays = $pays)'),
  dans_rayon: `MATCH (s:Site) WHERE s.latitude IS NOT NULL AND s.longitude IS NOT NULL
WITH s, point.distance(point({latitude: s.latitude, longitude: s.longitude}),
                       point({latitude: $latitude, longitude: $longitude})) AS d
WHERE d <= $rayon_m
WITH s, d ORDER BY d, s.site_id
WITH collect(s {.site_id, .nom_site, .commune, .pays, .type_site, .verdict, distance_m: round(d)}) AS tous
RETURN size(tous) AS total, tous[0..$limite] AS sites`,
  sans_coordonnees: 'MATCH (s:Site) WHERE s.latitude IS NULL OR s.longitude IS NULL RETURN count(s) AS n',
  site_existe: 'MATCH (s:Site {site_id: $id}) RETURN s.site_id AS site_id LIMIT 1',
  sources: `MATCH (s:Site {site_id: $id})-[:HAS_SOURCE]->(src:Source)
RETURN src.source_id AS source_id, src.reference AS reference,
       src.type_source AS type_source, src.niveau_confiance AS niveau_confiance
ORDER BY src.source_id`,
  references: `MATCH (s:Site {site_id: $id})-[:HAS_REF]->(r:Ref)
RETURN r.ref_id AS ref_id, r.kind AS kind, r.label AS label, r.file AS fichier, r.commune AS commune
ORDER BY r.kind, r.ref_id`,
  recherche: `MATCH (s:Site)
WHERE toLower(s.nom_site) CONTAINS toLower($q) OR toLower(s.commune) CONTAINS toLower($q)
RETURN s.site_id AS site_id, s.nom_site AS nom_site, s.commune AS commune,
       s.pays AS pays, s.type_site AS type_site, s.verdict AS verdict
LIMIT 25`,
  fiche_site: 'MATCH (s:Site {site_id: $id}) RETURN s {.*} AS s LIMIT 1',
  fiche_phases: `MATCH (s:Site {site_id: $id})-[:HAS_PHASE]->(p:Phase)
RETURN p.phase_id AS phase_id, p.periode AS periode, p.sous_periode AS sous_periode,
       p.datation_debut AS datation_debut, p.datation_fin AS datation_fin,
       p.methode_datation AS methode_datation`,
  fiche_refs: `MATCH (s:Site {site_id: $id})-[:HAS_REF]->(r:Ref)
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
  notices: `MATCH (s:Site {site_id: $id})-[:HAS_REF]->(r:Ref)
WHERE r.text IS NOT NULL AND ($kind IS NULL OR r.kind = $kind)
RETURN r.kind AS kind, r.label AS label, r.file AS fichier, r.text AS texte`,
  apercu_noeuds: 'MATCH (n) RETURN labels(n)[0] AS label, count(n) AS c',
  apercu_relations: 'MATCH ()-[r]->() RETURN type(r) AS t, count(r) AS c',
  apercu_natures: 'MATCH (n:Nature) RETURN n.name AS name',
  apercu_periodes: 'MATCH (p:Period) RETURN p.name AS name',
  apercu_methodes: 'MATCH (m:Method) RETURN m.name AS name',
  apercu_occupations: 'MATCH (o:Occupation) RETURN o.value AS value',
  apercu_types: 'MATCH (s:Site) RETURN DISTINCT s.type_site AS t ORDER BY t',
  apercu_pays: 'MATCH (s:Site) RETURN DISTINCT s.pays AS p ORDER BY p',
  par_critere: `MATCH (s:Site)
WHERE ($verdict IS NULL OR s.verdict = $verdict)
  AND ($type_site IS NULL OR s.type_site = $type_site)
  AND ($pays IS NULL OR s.pays = $pays)
  AND ($periode IS NULL OR EXISTS { (s)-[:HAS_PHASE]->(p:Phase) WHERE p.periode = $periode })
  AND ($nature IS NULL OR EXISTS { (s)-[:HAS_REF]->(:Ref)-[:NATURE]->(:Nature {name: $nature}) })
  AND ($methode IS NULL OR EXISTS { (s)-[:HAS_REF]->(:Ref)-[:METHOD]->(:Method {name: $methode}) })
  AND ($periode_ref IS NULL OR EXISTS { (s)-[:HAS_REF]->(:Ref)-[:PERIOD]->(:Period {name: $periode_ref}) })
  AND ($auteur IS NULL OR EXISTS { (s)-[:HAS_REF]->(:Ref)-[:AUTHOR]->(:Author {name: $auteur}) })
RETURN s.site_id AS id, s.nom_site AS nom, s.commune AS commune
ORDER BY s.nom_site, s.site_id`,
  ouvrir: 'MATCH (s:Site {site_id: $id}) RETURN s.nom_site AS nom',
};

// Garde-fou d'exécution : une requête d'outil ne doit jamais contenir de mot-clé d'écriture.
export const MOTS_ECRITURE = /\b(CREATE|MERGE|SET|DELETE|DETACH|REMOVE|DROP|CALL|FOREACH|LOAD\s+CSV)\b/i;

async function lire(nom, params = {}) {
  const q = QUERIES[nom];
  if (!q) throw new Error(`Requête inconnue : ${nom}`);
  if (MOTS_ECRITURE.test(q)) throw new Error(`Requête « ${nom} » refusée : le graphe est en lecture seule.`);
  return cypherObjects(q, params);
}

async function safeExecute(fn) {
  try {
    return await fn();
  } catch (e) {
    return {erreur: e.message};
  }
}

// ── Schémas ───────────────────────────────────────────────────────────

export const siteId = z
  .string()
  .regex(/^SITE-[0-9a-f]+$/, 'Identifiant de site invalide (attendu « SITE- » suivi de caractères hexadécimaux)')
  .describe('Identifiant du site, par exemple SITE-0190165afb6becd9');
const pays = z.enum(PAYS).optional().describe('FR ou DE');
const limite = z
  .number()
  .int()
  .min(1)
  .max(LIMITE_MAX)
  .optional()
  .describe(`Nombre maximum de sites listés (défaut ${LIMITE_DEFAUT}, maximum ${LIMITE_MAX}) ; « total » reste exact`);

// ── Résultats de liste (affichage carte + confiance) ───────────────────

async function resultatListe(rows, extra = {}) {
  const row = rows[0] || {total: 0, sites: []};
  const sites = await avecConfiance(row.sites || []);
  return {
    action: 'afficher',
    // `total` est le nombre réel de sites ; `sites` n'en liste qu'une partie (limite)
    total: row.total,
    affiches: sites.length,
    site_ids: sites.map((s) => s.site_id),
    sites,
    ...extra,
  };
}

// ── Géo : point ou site, résultat avec confiance ────────────────────────

// Une localité : coordonnées directes OU site existant (résolu en coordonnées).
const pointOuSite = z.object({
  site_id: siteId.optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

/** Résout {site_id} ou {latitude, longitude} en coordonnées ; null si impossible. */
async function resoudrePoint(p) {
  if (p.site_id) return coordsDuSite(p.site_id);
  if (p.latitude != null && p.longitude != null) {
    return {latitude: p.latitude, longitude: p.longitude};
  }
  return null;
}

/** Résultat géo (sites + confiance + carte), comme resultatListe mais pour DuckDB. */
async function resultatGeo(r, extra = {}) {
  const sites = await avecConfiance(r.sites || []);
  return {
    action: 'afficher',
    total: r.total,
    affiches: sites.length,
    site_ids: sites.map((s) => s.site_id),
    sites,
    ...extra,
    ...(r.proxy ? {proxy: r.proxy} : {}),
    ...(r.exclus_sans_coordonnees != null
      ? {exclus_sans_coordonnees: r.exclus_sans_coordonnees}
      : {}),
  };
}

// ── Outils ────────────────────────────────────────────────────────────

export const definitions = {
  sites_par_periode: {
    description:
      'Sites ayant au moins une phase de la période donnée (Hallstatt, La Tène ou indéterminé). Renvoie le total exact et une liste de sites, affichés sur la carte.',
    inputSchema: z.object({
      periode: z.enum(PERIODES),
      pays,
      limite,
    }),
    execute: ({periode, pays: p, limite: l}) =>
      safeExecute(async () =>
        resultatListe(await lire('par_periode', {periode, pays: p ?? null, limite: l ?? LIMITE_DEFAUT}))
      ),
  },

  sites_par_type: {
    description:
      'Sites d\'un type donné (habitat, nécropole, oppidum, dépôt, sanctuaire, tumulus, atelier, indéterminé). Renvoie le total exact et une liste de sites, affichés sur la carte.',
    inputSchema: z.object({
      type_site: z.enum(TYPES_SITE),
      pays,
      limite,
    }),
    execute: ({type_site, pays: p, limite: l}) =>
      safeExecute(async () =>
        resultatListe(await lire('par_type', {type_site, pays: p ?? null, limite: l ?? LIMITE_DEFAUT}))
      ),
  },

  sites_dans_rayon: {
    description:
      'Sites situés à moins de rayon_km (maximum 50) d\'un point (latitude, longitude en degrés décimaux), triés par distance. Les sites sans coordonnées sont exclus et comptés à part.',
    inputSchema: z.object({
      // coerce : le modèle fournit parfois « 48.5 » (chaîne) ; on normalise en
      // nombre sans rien inventer (les bornes rejettent toujours le hors-zone).
      latitude: z.coerce.number().min(-90).max(90),
      longitude: z.coerce.number().min(-180).max(180),
      rayon_km: z.coerce.number().gt(0).max(50),
      limite,
    }),
    execute: ({latitude, longitude, rayon_km, limite: l}) =>
      safeExecute(async () => {
        const rows = await lire('dans_rayon', {
          latitude,
          longitude,
          rayon_m: rayon_km * 1000,
          limite: l ?? LIMITE_DEFAUT,
        });
        const [{n}] = await lire('sans_coordonnees');
        return resultatListe(rows, {rayon_km, exclus_sans_coordonnees: n});
      }),
  },

  sources_du_site: {
    description:
      "Sources bibliographiques (Source) et références de vérification (Ref : CAG 67/68, ArkeoGIS, geo, avec leur fichier) d'un site. Listes vides si le site n'en a pas.",
    inputSchema: z.object({site_id: siteId}),
    execute: ({site_id}) =>
      safeExecute(async () => {
        const ok = await lire('site_existe', {id: site_id});
        if (!ok.length) return {erreur: `Site ${site_id} introuvable`};
        const sources = await lire('sources', {id: site_id});
        const references = await lire('references', {id: site_id});
        return {site_id, total_sources: sources.length, sources, total_references: references.length, references};
      }),
  },

  fiche_site: {
    description:
      "Fiche complète d'un site : propriétés, phases, sources, références (CAG 67/68, ArkeoGIS, geo) avec leurs métadonnées, et indicateur de confiance.",
    inputSchema: z.object({site_id: siteId}),
    execute: ({site_id}) =>
      safeExecute(async () => {
        const site = await lire('fiche_site', {id: site_id});
        if (!site.length) return {erreur: `Site ${site_id} introuvable`};
        const phases = await lire('fiche_phases', {id: site_id});
        const sources = await lire('sources', {id: site_id});
        const refs = await lire('fiche_refs', {id: site_id});
        const confiance = (await confianceDesSites([site_id])).get(site_id) ?? null;
        return {site: site[0].s, confiance, phases, sources, references: refs};
      }),
  },

  // ── Chronologie : normaliser_periode ──────────────────────────────────

  normaliser_periode: {
    description:
      "Normalise un vocabulaire chronologique brut vers une période canonique (Hallstatt, La Tène, Hallstatt/La Tène) avec bornes en années. Gère les sous-périodes (« Ha D », « LT C »), les siècles (« VIe s. av. J.-C. ») et les accents ; « premier âge du Fer » = Hallstatt. Renvoie « indéterminé » (sans bornes inventées) si le texte n'est pas documenté.",
    inputSchema: z.object({
      texte: z
        .string()
        .min(1)
        .max(120)
        .describe('Texte chronologique brut : période, sous-période, siècle ou âge'),
    }),
    execute: ({texte}) => safeExecute(async () => normaliser(texte)),
  },

  // ── Spatial : DuckDB en lecture seule ─────────────────────────────────

  sites_autour_de: {
    description:
      "Sites à moins de rayon_km d'un point (latitude/longitude) OU d'un site existant (site_id), triés par distance croissante. Les sites sans coordonnées sont exclus du tri mais comptés à part. DuckDB en lecture seule.",
    inputSchema: z.object({
      latitude: z.coerce.number().min(-90).max(90).optional(),
      longitude: z.coerce.number().min(-180).max(180).optional(),
      site_id: siteId.optional().describe('Rayon autour de ce site (alternative aux coordonnées)'),
      rayon_km: z.coerce.number().gt(0).max(50),
      limite,
    }),
    execute: ({latitude, longitude, site_id, rayon_km, limite: l}) =>
      safeExecute(async () => {
        let lat = latitude;
        let lon = longitude;
        if (site_id) {
          const c = await coordsDuSite(site_id);
          if (!c) return {erreur: `Site ${site_id} introuvable (ou sans coordonnées)`};
          lat = c.latitude;
          lon = c.longitude;
        }
        if (lat == null || lon == null) {
          return {erreur: 'Indiquer latitude/longitude ou site_id'};
        }
        const r = await sitesAutourDe({
          latitude: lat,
          longitude: lon,
          rayon_m: rayon_km * 1000,
          limite: l ?? LIMITE_DEFAUT,
        });
        return resultatGeo(r, {rayon_km});
      }),
  },

  sites_le_long_cours_eau: {
    description:
      "Sites à moins de rayon_km du proxy DOCUMENTÉ du Rhin supérieur (Bâle → Mannheim). ATTENTION : la base ne contient aucune couche rivières — c'est une approximation, pas une donnée hydro mesurée. Pour un autre cours d'eau (Ill, Neckar…) : « non documenté », aucun tracé inventé.",
    inputSchema: z.object({
      rayon_km: z.coerce.number().gt(0).max(50),
      cours_eau: z
        .string()
        .optional()
        .describe("Cours d'eau demandé — seul le Rhin est documenté (proxy)"),
      limite,
    }),
    execute: ({rayon_km, cours_eau, limite: l}) =>
      safeExecute(async () => {
        if (cours_eau && !/rhin/i.test(cours_eau)) {
          return {
            non_documente: true,
            erreur: `Aucune donnée hydro pour « ${cours_eau} » — seul le Rhin (proxy documenté) existe dans la base.`,
          };
        }
        const r = await sitesLeLongCoursEau({
          rayon_m: rayon_km * 1000,
          limite: l ?? LIMITE_DEFAUT,
        });
        return resultatGeo(r, {rayon_km});
      }),
  },

  sites_entre_localites: {
    description:
      "Sites dans le couloir (buffer autour du segment [A, B]) entre deux localités, triés par distance au segment. Chaque localité est un point (latitude/longitude) ou un site (site_id).",
    inputSchema: z.object({
      a: pointOuSite,
      b: pointOuSite,
      rayon_km: z.coerce.number().gt(0).max(50),
      limite,
    }),
    execute: ({a, b, rayon_km, limite: l}) =>
      safeExecute(async () => {
        const pa = await resoudrePoint(a);
        const pb = await resoudrePoint(b);
        if (!pa) return {erreur: 'Localité A introuvable (coordonnées ou site_id)'};
        if (!pb) return {erreur: 'Localité B introuvable (coordonnées ou site_id)'};
        const r = await sitesEntreLocalites({
          a: [pa.longitude, pa.latitude],
          b: [pb.longitude, pb.latitude],
          rayon_m: rayon_km * 1000,
          limite: l ?? LIMITE_DEFAUT,
        });
        return resultatGeo(r, {rayon_km});
      }),
  },

  // ── Agrégation : mini-graphique ───────────────────────────────────────

  agreger_sites: {
    description:
      "Comptes de sites groupés par période (sites distincts), par type, ou par zone (region_admin/pays). Renvoie des lignes {label, n} pour mini-graphique dans l'assistant. DuckDB en lecture seule.",
    inputSchema: z.object({
      groupe: z.enum(['periode', 'type', 'zone']).describe('Clé de groupement'),
    }),
    execute: ({groupe}) =>
      safeExecute(async () => {
        const lignes = await agregerSites({groupe});
        return {type: 'agregat', groupe, lignes};
      }),
  },

  chercher_litterature: {
    description:
      "À UTILISER pour toute question sur ce que disent les publications : qui a fouillé ou publié, découvertes, mobilier, monnaies, voies, articles, revues, bibliographie. Cherche dans la littérature indexée (CAG 67 Bas-Rhin, CAG 68 Haut-Rhin, textes OCR) des passages. Renvoie des extraits avec passage_id, document, page ou notice, et les sites liés avec leur provenance. Ce sont des extraits de texte À VÉRIFIER, distincts des faits du graphe : cite toujours le passage_id et le document.",
    inputSchema: z.object({
      question: z.string().min(3).max(300).describe('Question ou mots-clés (toponymes, mobilier, période)'),
      site_id: siteId.optional().describe('Restreindre aux passages liés à ce site'),
      langue: z.enum(['fr', 'de']).optional(),
      limite: z.number().int().min(1).max(10).optional().describe('Nombre de passages (défaut 5, maximum 10)'),
    }),
    execute: ({question, site_id, langue, limite}) =>
      safeExecute(async () => ({
        type: 'litterature',
        avertissement: 'Extraits de texte, à vérifier : ne sont pas des faits du graphe.',
        ...(await litterature.chercher({question, site_id, langue, limite})),
      })),
  },

  recherche_sites: {
    description:
      'Recherche des sites par nom ou commune. Renvoie site_id, nom_site, commune, pays, verdict et confiance.',
    inputSchema: z.object({q: z.string().min(2).describe('Nom de site ou commune à chercher')}),
    execute: ({q}) => safeExecute(async () => avecConfiance(await lire('recherche', {q}))),
  },

  notice_text: {
    description:
      "Texte intégral des notices CAG (CAG 67 ou CAG 68) d'un site. Sert à citer la source sur laquelle repose une donnée.",
    inputSchema: z.object({
      site_id: siteId,
      kind: z.enum(['cag67', 'cag68', 'arkeogis', 'geo']).optional().describe('Restreindre à un type de référence'),
    }),
    execute: ({site_id, kind}) => safeExecute(() => lire('notices', {id: site_id, kind: kind ?? null})),
  },

  apercu_graphe: {
    description:
      'Aperçu du graphe : nombre de nœuds par type, de relations par type, et vocabulaires distincts (natures, périodes, méthodes, occupations).',
    inputSchema: z.object({}),
    execute: () =>
      safeExecute(async () => {
        const [nodes, rels, natures, periodes, methodes, occupations, types, pays] = await Promise.all([
          lire('apercu_noeuds'), lire('apercu_relations'), lire('apercu_natures'), lire('apercu_periodes'),
          lire('apercu_methodes'), lire('apercu_occupations'), lire('apercu_types'), lire('apercu_pays'),
        ]);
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
  },

  sites_par_critere: {
    description:
      'Trouve les sites selon des critères cumulables (nature, méthode, période citée par les références, auteur, verdict, type, pays, période des phases) et les affiche sur la carte. nature : habitat, nécropole, oppidum, tumulus, atelier, dépôt, sanctuaire, voie. methode : fouille, prospection, sondage, reconnaissance, littérature, prospection aérienne. periode_ref : Hallstatt, La Tène, Néolithique, Âge du Bronze, Protohistoire, Gallic/Romain. verdict : ok, à_vérifier, incohérent, non_recoupé, non_géolocalisé.',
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
        const rows = await lire('par_critere', {
          nature: null, methode: null, periode_ref: null, auteur: null,
          verdict: null, type_site: null, pays: null, periode: null, ...c,
        });
        const exemples = await avecConfiance(
          rows.slice(0, 10).map((r) => ({site_id: r.id, nom: r.nom, commune: r.commune}))
        );
        return {action: 'afficher', site_ids: rows.map((r) => r.id), total: rows.length, exemples};
      }),
  },

  ouvrir_site: {
    description: 'Centre la carte sur un site et ouvre sa fiche détaillée.',
    inputSchema: z.object({site_id: siteId}),
    execute: ({site_id}) =>
      safeExecute(async () => {
        const r = await lire('ouvrir', {id: site_id});
        if (!r.length) return {erreur: `Site ${site_id} introuvable`};
        return {action: 'ouvrir', site_id, nom: r[0].nom};
      }),
  },

  filtrer_carte: {
    description:
      'Applique des filtres à la carte et au tableau. Une liste vide retire le filtre correspondant ; omettre un champ le laisse inchangé.',
    inputSchema: z.object({
      periodes: z.array(z.string()).optional(),
      types: z.array(z.string()).optional(),
      pays: z.array(z.string()).optional(),
    }),
    execute: (patch) => ({action: 'filtrer', ...patch}),
  },
};
