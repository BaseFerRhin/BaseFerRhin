// Citations obligatoires : le serveur vérifie la réponse du modèle avant de l'afficher.
// Règles : tout site_id cité doit provenir d'un résultat d'outil du tour ; une réponse
// factuelle porte au moins une citation (site_id ou source) ; sinon « non documenté ».

export const NON_DOCUMENTE = 'Non documenté';

const MAX_CITATIONS_AJOUTEES = 5;
const ID_SITE = /SITE-[0-9a-fA-F]{6,}/g;
const ID_PASSAGE = /PASS-[0-9a-fA-F]{8,}/g;
const ID_ENTITE = /SITE-[0-9a-fA-F]+(?:-[A-Za-z]+\d+)?/g;
const REFUS = /non\s+document[ée]|aucun(?:e)?\s+(?:site|résultat|donnée|information|source)|(?:pas|n'y a)\s+(?:de|d['’])\s*(?:donnée|information|résultat|source)|introuvable/i;
const VOCABULAIRE = /hallstatt|la\s+t[èe]ne|oppidum|nécropole|tumulus|sanctuaire|habitat|atelier|dépôt/i;
const CLES_SOURCE = new Set(['fichier', 'file', 'reference', 'source_id']);
const CLES_NOM = new Set(['nom_site', 'nom', 'commune', 'label']);

const norm = (s) => s.toLowerCase();

// Registre des données renvoyées par les outils pendant un tour.
export class Ledger {
  constructor() {
    this.siteIds = new Set();
    this.sources = new Set();
    this.noms = new Set();
    this.confiance = new Map();
    this.parNom = new Map(); // nom en minuscules → site_id
    this.passages = new Map(); // passage_id → {document, page, section, extrait, qualite_ocr, sites}
  }

  get hasData() {
    return this.siteIds.size > 0 || this.sources.size > 0 || this.passages.size > 0;
  }

  add(output, cle = '') {
    if (output == null) return;
    if (typeof output === 'string') {
      for (const m of output.match(ID_ENTITE) || []) {
        const base = m.match(/^SITE-[0-9a-fA-F]+/)[0];
        this.siteIds.add(base);
        if (m !== base) this.sources.add(m);
      }
      if (CLES_SOURCE.has(cle) && output.trim()) this.sources.add(output.trim());
      if (CLES_NOM.has(cle) && output.trim().length >= 3) this.noms.add(norm(output.trim()));
      return;
    }
    if (Array.isArray(output)) {
      for (const v of output) this.add(v, cle);
      return;
    }
    if (typeof output === 'object') {
      if (output.erreur && Object.keys(output).length === 1) return;
      if (typeof output.passage_id === 'string' && /^PASS-[0-9a-f]+$/.test(output.passage_id)) {
        this.passages.set(output.passage_id, {
          passage_id: output.passage_id,
          document: output.document,
          page: output.page ?? null,
          section: output.section ?? null,
          extrait: output.extrait ?? '',
          qualite_ocr: output.qualite_ocr ?? null,
          sites: Array.isArray(output.sites) ? output.sites : [],
        });
      }
      const id = typeof output.site_id === 'string' ? output.site_id : output.site?.site_id;
      if (id && output.confiance?.niveau) this.confiance.set(id, output.confiance);
      const nom = output.nom_site ?? output.nom;
      if (id && typeof nom === 'string' && nom.trim().length >= 3) this.parNom.set(norm(nom.trim()), id);
      for (const [k, v] of Object.entries(output)) this.add(v, k);
    }
  }
}

const MOTS_LONGS = /[A-Za-zÀ-ÿ]{6,}/g;
const MAX_EXTRAITS_AJOUTES = 3;
const titreCourt = (t) => String(t ?? 'Document').split(' — ')[0];

export function etiquettePassage(p) {
  const lieu = p.page != null ? `p. ${p.page}` : p.section ? `notice « ${p.section} »` : '';
  return `${titreCourt(p.document)}${lieu ? `, ${lieu}` : ''}`;
}

// Passages dont le contenu est repris dans le texte (au moins 3 mots de 6 lettres ou plus en commun).
function passagesRepris(texte, ledger) {
  const mots = new Set((texte.toLowerCase().match(MOTS_LONGS) || []));
  return [...ledger.passages.values()].filter((p) => {
    const communs = new Set((String(p.extrait).toLowerCase().match(MOTS_LONGS) || []).filter((m) => mots.has(m)));
    return communs.size >= 3;
  });
}

// → {ok, texte, raison?, rejetes[], cites[] (site_id), passages[] (passage_id), ajoutees?}
export function verifier(texte, ledger) {
  const brut = String(texte ?? '').trim();
  const ids = [...new Set(brut.match(ID_SITE) || [])];
  const idsPassages = [...new Set(brut.match(ID_PASSAGE) || [])];
  const rejetes = [
    ...ids.filter((id) => !ledger.siteIds.has(id)),
    ...idsPassages.filter((id) => !ledger.passages.has(id)),
  ];
  const rejet = (raison) => ({
    ok: false,
    texte: `**${NON_DOCUMENTE}.** Je ne peux pas répondre de façon fiable : ${raison}.`,
    raison,
    rejetes,
    cites: [],
    passages: [],
  });

  if (rejetes.length) {
    return rejet(`identifiant(s) absent(s) des résultats de la base : ${rejetes.join(', ')}`);
  }
  const bas = norm(brut);
  const citeSource = [...ledger.sources].some((s) => s.length >= 3 && bas.includes(norm(s)));
  const reprises = passagesRepris(brut, ledger);
  const factuel =
    ids.length > 0 ||
    idsPassages.length > 0 ||
    reprises.length > 0 ||
    /\d/.test(brut) ||
    VOCABULAIRE.test(brut) ||
    [...ledger.noms].some((n) => bas.includes(n));

  if (!factuel || (REFUS.test(brut) && ids.length === 0 && idsPassages.length === 0)) {
    return {ok: true, texte: brut, rejetes: [], cites: [], passages: []};
  }

  const aCiteUnPassage = idsPassages.length > 0;
  // Passages utilisés mais non identifiés par le modèle : le serveur les ajoute (jamais d'autres).
  const aAjouter = aCiteUnPassage ? [] : reprises.slice(0, MAX_EXTRAITS_AJOUTES);
  const passagesCites = aCiteUnPassage ? idsPassages : aAjouter.map((p) => p.passage_id);
  let sortie = brut;
  let ajoutees = false;

  if (aAjouter.length) {
    ajoutees = true;
    sortie += `\n\nExtraits cités (extraits de texte, à vérifier) :\n${aAjouter
      .map((p) => `- ${etiquettePassage(p)} — \`${p.passage_id}\``)
      .join('\n')}`;
  }
  if (ids.length === 0 && !citeSource && passagesCites.length === 0) {
    if (!ledger.hasData) return rejet('aucune donnée de la base ne soutient cette réponse');
    // Des données existent mais le modèle n'a pas écrit leurs identifiants : le serveur
    // ajoute les sites réellement renvoyés par les outils (ceux nommés dans le texte, sinon les premiers).
    const nommes = [...ledger.parNom].filter(([nom]) => bas.includes(nom)).map(([, id]) => id);
    const ajoutes = [...new Set(nommes.length ? nommes : [...ledger.siteIds])].slice(0, MAX_CITATIONS_AJOUTEES);
    if (!ajoutes.length) return rejet('la réponse ne cite aucun site ni aucune source');
    return {
      ok: true,
      texte: `${brut}\n\nSources : ${ajoutes.map((id) => `\`${id}\``).join(', ')}`,
      rejetes: [],
      cites: ajoutes,
      passages: [],
      ajoutees: true,
    };
  }
  return {ok: true, texte: sortie, rejetes: [], cites: ids, passages: passagesCites, ...(ajoutees ? {ajoutees} : {})};
}

// ── Flux de messages UI : le texte est retenu, vérifié, puis émis ───────
// Les appels d'outils passent en direct ; le texte n'est montré qu'après vérification.
// Après vérification, on émet un `message-metadata` (confiance des sites cités + verdict).
export function groundUIStream(source, {onResult, metadata, prealable} = {}) {
  const ledger = new Ledger();
  // appel d'outil exécuté par le serveur avant le modèle : visible dans le flux et compté comme source
  if (prealable) ledger.add(prealable.output);
  let prealableEmis = !prealable;
  const textes = [];
  let ouvert = null; // id du bloc de texte en cours
  let fini = false;

  const emettre = (controller) => {
    if (fini) return;
    fini = true;
    const brut = textes.join('').trim();
    const v = verifier(brut, ledger);
    const confiance = Object.fromEntries(
      v.cites.filter((id) => ledger.confiance.has(id)).map((id) => [id, ledger.confiance.get(id)])
    );
    if (brut || !v.ok) {
      const id = 'grounded-text';
      controller.enqueue({type: 'text-start', id});
      controller.enqueue({type: 'text-delta', id, delta: v.texte});
      controller.enqueue({type: 'text-end', id});
    }
    const passages = v.passages.map((id) => ledger.passages.get(id)).filter(Boolean);
    controller.enqueue({
      type: 'message-metadata',
      messageMetadata: {
        ...(metadata || {}),
        confiance,
        // faits du graphe (sites) et extraits de texte (passages) restent deux listes distinctes
        sites: v.cites,
        passages,
        grounding: {ok: v.ok, raison: v.raison ?? null, rejetes: v.rejetes},
      },
    });
    onResult?.({...v, original: brut}, ledger);
  };

  return source.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        switch (chunk?.type) {
          case 'text-start':
            ouvert = chunk.id;
            return;
          case 'text-delta':
            if (chunk.id === ouvert || ouvert === null) textes.push(chunk.delta ?? '');
            return;
          case 'text-end':
            ouvert = null;
            textes.push('\n\n');
            return;
          case 'tool-output-available':
            ledger.add(chunk.output);
            break;
          case 'finish':
            emettre(controller);
            break;
          case 'start':
            if (!prealableEmis) {
              prealableEmis = true;
              controller.enqueue(chunk);
              controller.enqueue({type: 'tool-input-available', toolCallId: prealable.toolCallId, toolName: prealable.toolName, input: prealable.input});
              controller.enqueue({type: 'tool-output-available', toolCallId: prealable.toolCallId, output: prealable.output});
              return;
            }
            break;
          default:
        }
        controller.enqueue(chunk);
      },
      flush(controller) {
        emettre(controller);
      },
    })
  );
}
