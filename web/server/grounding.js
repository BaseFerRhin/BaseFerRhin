// Citations obligatoires : le serveur vérifie la réponse du modèle avant de l'afficher.
// Règles : tout site_id cité doit provenir d'un résultat d'outil du tour ; une réponse
// factuelle porte au moins une citation (site_id ou source) ; sinon « non documenté ».

export const NON_DOCUMENTE = 'Non documenté';

const MAX_CITATIONS_AJOUTEES = 5;
const ID_SITE = /SITE-[0-9a-fA-F]{6,}/g;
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
  }

  get hasData() {
    return this.siteIds.size > 0 || this.sources.size > 0;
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
      const id = typeof output.site_id === 'string' ? output.site_id : output.site?.site_id;
      if (id && output.confiance?.niveau) this.confiance.set(id, output.confiance);
      const nom = output.nom_site ?? output.nom;
      if (id && typeof nom === 'string' && nom.trim().length >= 3) this.parNom.set(norm(nom.trim()), id);
      for (const [k, v] of Object.entries(output)) this.add(v, k);
    }
  }
}

// → {ok, texte, raison?, rejetes[], cites[]}
export function verifier(texte, ledger) {
  const brut = String(texte ?? '').trim();
  const ids = [...new Set(brut.match(ID_SITE) || [])];
  const rejetes = ids.filter((id) => !ledger.siteIds.has(id));
  const rejet = (raison) => ({
    ok: false,
    texte: `**${NON_DOCUMENTE}.** Je ne peux pas répondre de façon fiable : ${raison}.`,
    raison,
    rejetes,
    cites: [],
  });

  if (rejetes.length) {
    return rejet(`identifiant(s) absent(s) des résultats de la base : ${rejetes.join(', ')}`);
  }
  const bas = norm(brut);
  const citeSource = [...ledger.sources].some((s) => s.length >= 3 && bas.includes(norm(s)));
  const factuel =
    ids.length > 0 ||
    /\d/.test(brut) ||
    VOCABULAIRE.test(brut) ||
    [...ledger.noms].some((n) => bas.includes(n));

  if (!factuel || (REFUS.test(brut) && ids.length === 0)) {
    return {ok: true, texte: brut, rejetes: [], cites: []};
  }
  if (ids.length === 0 && !citeSource) {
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
      ajoutees: true,
    };
  }
  return {ok: true, texte: brut, rejetes: [], cites: ids};
}

// ── Flux de messages UI : le texte est retenu, vérifié, puis émis ───────
// Les appels d'outils passent en direct ; le texte n'est montré qu'après vérification.
// Après vérification, on émet un `message-metadata` (confiance des sites cités + verdict).
export function groundUIStream(source, {onResult, metadata} = {}) {
  const ledger = new Ledger();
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
    controller.enqueue({
      type: 'message-metadata',
      messageMetadata: {
        ...(metadata || {}),
        confiance,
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
