// Routage d'intention : pour une question portant sur ce que disent les publications, le serveur
// exécute lui-même chercher_litterature avant le modèle (le petit modèle local ne choisit pas l'outil,
// et Ollama ignore tool_choice) et lui fournit les extraits.
// Règles prudentes : les questions de dénombrement, de fiche, de sources ou de distance restent au modèle.

const LITTERATURE = new RegExp(
  [
    'litt[ée]rature', 'publi[ée]', 'publication', 'article', '\\brevue\\b', 'ouvrage', 'bibliograph',
    'selon (?:les? |la )?(?:auteurs?|cag|litt)', 'qui a (?:dirig[ée]|fouill[ée]|publi[ée]|d[ée]couvert|[ée]crit)',
    'que (?:dit|montre|d[ée]crit|raconte|rapporte)', 'quelles? (?:monnaies?|voies?|objets?|fibules?|d[ée]couvertes?|structures?|mobilier)',
    'quel (?:objet|mobilier|auteur|d[ée]p[ôo]t de)', 'mobilier', 'monnaies?',
  ].join('|'),
  'i'
);

const GRAPHE = new RegExp(
  [
    '^\\s*combien', 'nombre de', '^\\s*(?:donne|montre)[- ](?:moi )?(?:la )?fiche', '\\bfiche\\b',
    '\\bsources? (?:du|de)\\b', '[àa] moins de \\d', 'quels? sont les (?:sites|sanctuaires|oppida|n[ée]cropoles|d[ée]p[ôo]ts)',
    'quel(?:le)? est le type', 'quel(?:le)? est la nature', 'quel site est class', 'dans quel ouvrage cag',
  ].join('|'),
  'i'
);

export function intentionLitterature(question) {
  const q = String(question ?? '');
  return LITTERATURE.test(q) && !GRAPHE.test(q);
}

// Texte du dernier message utilisateur (format UIMessage de l'AI SDK).
export function derniereQuestion(messages) {
  const dernier = [...(messages ?? [])].reverse().find((m) => m?.role === 'user');
  if (!dernier) return '';
  if (typeof dernier.content === 'string') return dernier.content;
  return (dernier.parts ?? []).filter((p) => p.type === 'text').map((p) => p.text).join(' ');
}

// Bloc de contexte injecté dans le prompt : extraits retrouvés (ou absence d'extrait).
export function blocExtraits(sortie) {
  if (!sortie || sortie.erreur) return '';
  const ps = sortie.passages ?? [];
  if (!ps.length) {
    return "\n\n# Littérature\nLa recherche dans la littérature n'a trouvé aucun passage pertinent : réponds « Non documenté ».";
  }
  const lignes = ps.map((p) => {
    const lieu = p.page != null ? `p. ${p.page}` : p.section ? `notice « ${p.section} »` : '';
    return `[${p.passage_id}] (${p.document}${lieu ? `, ${lieu}` : ''})\n${p.extrait}`;
  });
  return (
    "\n\n# Littérature (extraits de texte, À VÉRIFIER — ce ne sont pas des faits du graphe)\n" +
    "La recherche a déjà été faite : réponds UNIQUEMENT à partir de ces extraits, cite leur identifiant `PASS-…` et le document/la page. " +
    "Si les extraits ne répondent pas à la question, réponds « Non documenté ».\n\n" +
    lignes.join('\n\n')
  );
}
