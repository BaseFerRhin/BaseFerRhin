//! Normalisation archéologique (périodes, types de site, confiance, statut « âge du Fer »).
//!
//! Les mots-clés sont des expressions régulières bornées (`\b`). La première version cherchait de
//! simples sous-chaînes : « villa » reconnaissait « **villa**ge », ce qui classait à tort 100 notices
//! comme romaines et 62 comme habitats.
use regex::Regex;
use std::sync::OnceLock;

const PERIODS: &[(&str, &str)] = &[
    ("PALEOLITHIQUE", r"pal[ée]olithique"),
    ("MESOLITHIQUE", r"m[ée]solithique"),
    ("NEOLITHIQUE", r"n[ée]olithique"),
    ("BRONZE", r"\b[âa]ge du bronze|\bbronze (?:ancien|moyen|final)"),
    ("HALLSTATT", r"\bhallstatt"),
    ("LA_TENE", r"\bla t[èe]ne\b|\blat[èée]n"),
    ("AGE_DU_FER", r"\b[âa]ge du fer\b"),
    ("PROTOHISTOIRE", r"\bprotohist"),
    ("GALLO_ROMAIN", r"\bgallo-romain"),
    ("ROMAIN", r"\bromaine?s?\b|\bvillae?\b|\bl[ée]gion"),
    ("MEROVINGIEN", r"\bm[ée]rovingien|\bhaut moyen"),
    ("MOYEN_AGE", r"\bmoyen[ -][âa]ge\b|\bm[ée]di[ée]va"),
];

pub const IRON_AGE: &[&str] = &["HALLSTATT", "LA_TENE", "AGE_DU_FER"];

const TYPES: &[(&str, &str)] = &[
    ("OPPIDUM", r"\boppid(?:um|a)\b"),
    ("SANCTUAIRE", r"\bsanctuaires?\b|\btemples?\b|\bfanum\b"),
    // « dépôt » désigne aussi un lieu de conservation (« dépôt de la S.R.A. ») ou un sédiment
    (
        "DEPOT",
        r"\bd[ée]p[ôo]ts? (?:mon[ée]taires?|votifs?|(?:d['’]|de )(?:objets?|outils?|bronzes?|monnaies|haches?|armes?|ex-voto))|\btr[ée]sors? (?:mon[ée]taires?|de monnaies)|\bcachettes?\b",
    ),
    (
        "NECROPOLE",
        r"\bn[ée]cropole|\bs[ée]pultures?\b|\btombes?\b|\btumul|\binhumation|\bincin[ée]ration|\bcimeti[èe]re|\bsarcophage",
    ),
    (
        "HABITAT",
        r"\bhabitats?\b|\bfosses?\b|\bcabanes?\b|\bsilos?\b|\bvillae?\b|\b[ée]tablissement|\boccupation|\bb[âa]timent|\bsubstruction",
    ),
];

type Rules = Vec<(&'static str, Regex)>;

fn compile(src: &[(&'static str, &str)]) -> Rules {
    src.iter().map(|(n, p)| (*n, Regex::new(p).unwrap())).collect()
}

fn re(cell: &'static OnceLock<Regex>, pat: &str) -> &'static Regex {
    cell.get_or_init(|| Regex::new(pat).unwrap())
}

pub fn periods(text: &str) -> Vec<String> {
    static R: OnceLock<Rules> = OnceLock::new();
    // Nom de rue, pas une datation
    let t = text.to_lowercase().replace("route des romains", "");
    R.get_or_init(|| compile(PERIODS)).iter().filter(|(_, r)| r.is_match(&t)).map(|(n, _)| n.to_string()).collect()
}

/// Statut vis-à-vis de l'âge du Fer, avec le motif lu dans la notice.
///
/// - `LU` : Hallstatt, La Tène ou « âge du Fer » est écrit ;
/// - `PROTOHISTOIRE` : seul « protohistorique » est écrit (Bronze **ou** Fer) ;
/// - `POSSIBLE` : rien n'est écrit, mais le vestige est d'un genre que la carte archéologique
///   nationale range par défaut en « Âge du bronze – Âge du fer » (tumulus non daté, enclos ou fosses
///   « d'époque indéterminée »), ou la notice emploie « gaulois », « celtique » ;
/// - `NON` : aucun indice.
pub fn iron_status(text: &str, periods: &[String]) -> (&'static str, Option<&'static str>) {
    static TUM: OnceLock<Regex> = OnceLock::new();
    static ENC: OnceLock<Regex> = OnceLock::new();
    static IND: OnceLock<Regex> = OnceLock::new();
    static GAU: OnceLock<Regex> = OnceLock::new();
    if periods.iter().any(|p| IRON_AGE.contains(&p.as_str())) {
        return ("LU", Some("période écrite"));
    }
    if periods.iter().any(|p| p == "PROTOHISTOIRE") {
        return ("PROTOHISTOIRE", Some("« protohistorique » seul"));
    }
    let t = text.to_lowercase();
    if re(&TUM, r"\btumul|\btertres?\b").is_match(&t) {
        return ("POSSIBLE", Some("tumulus ou tertre sans datation"));
    }
    // Seulement pour un vestige : « empereurs gaulois », « nom celtique », « lieues gauloises »,
    // amphore « Gauloise 4 » renvoient à l'époque romaine.
    if re(&GAU, r"\b(?:monnaies?(?: d['’]or)?|potins?|[ée]poques?|p[ée]riode|agglom[ée]ration|occupation|oppidum|cimeti[èe]res?|chemin|menhir) (?:gaulois|celti|celte)").is_match(&t) {
        return ("POSSIBLE", Some("« gaulois » ou « celtique »"));
    }
    if re(&ENC, r"\benclos\b|\benceinte|\bfoss[ée]s?\b|\bfosses?\b|\bcercles?\b").is_match(&t)
        && (periods.is_empty() || re(&IND, r"(?:[ée]poque|datation|date)s? (?:reste )?ind[ée]termin").is_match(&t))
    {
        return ("POSSIBLE", Some("enclos, enceinte ou fosses sans datation"));
    }
    ("NON", None)
}

/// Retourne (type, nombre de catégories concurrentes).
pub fn site_type(text: &str) -> (String, usize) {
    static R: OnceLock<Rules> = OnceLock::new();
    let t = text.to_lowercase();
    let hits: Vec<&str> =
        R.get_or_init(|| compile(TYPES)).iter().filter(|(_, r)| r.is_match(&t)).map(|(n, _)| *n).collect();
    match hits.first() {
        Some(first) => (first.to_string(), hits.len()),
        None => ("INDETERMINE".to_string(), 0),
    }
}

pub fn confidence(site_type: &str, n_types: usize, periods: &[String]) -> &'static str {
    match (site_type != "INDETERMINE", !periods.is_empty(), n_types) {
        (true, true, 1) => "HIGH",
        (true, true, _) | (true, false, 1) => "MEDIUM",
        _ => "LOW",
    }
}

/// Période principale : priorité à l'âge du Fer, sinon la première trouvée.
pub fn primary(periods: &[String]) -> Option<String> {
    periods.iter().find(|p| IRON_AGE.contains(&p.as_str())).or_else(|| periods.first()).cloned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hallstatt_habitat() {
        let t = "fosses, fonds de cabane datés du Hallstatt D";
        let p = periods(t);
        assert!(p.contains(&"HALLSTATT".to_string()));
        let (ty, n) = site_type(t);
        assert_eq!(ty, "HABITAT");
        assert_ne!(confidence(&ty, n, &p), "LOW");
    }

    #[test]
    fn village_n_est_pas_une_villa() {
        let t = "Au nord-ouest du village, des tessons ont été ramassés";
        assert!(periods(t).is_empty());
        assert_eq!(site_type(t).0, "INDETERMINE");
        assert_eq!(periods("une villa a été fouillée"), vec!["ROMAIN"]);
    }

    #[test]
    fn depot_de_conservation() {
        assert_eq!(site_type("tessons (dépôt de la S.R.A. Alsace)").0, "INDETERMINE");
        assert_eq!(site_type("un dépôt d’objets en bronze").0, "DEPOT");
        assert_eq!(site_type("un dépôt monétaire de 2000 monnaies").0, "DEPOT");
    }

    #[test]
    fn statut_fer() {
        let s = |t: &str| iron_status(t, &periods(t)).0;
        assert_eq!(s("tessons de La Tène finale"), "LU");
        assert_eq!(s("mobilier protohistorique"), "PROTOHISTOIRE");
        assert_eq!(s("un groupe de trois tumulus a été signalé"), "POSSIBLE");
        assert_eq!(s("des fosses d’époque indéterminée"), "POSSIBLE");
        assert_eq!(s("un sarcophage mérovingien"), "NON");
        assert_eq!(s("deux monnaies gauloises en argent"), "POSSIBLE");
        assert_eq!(s("900 antoniniens des empereurs gaulois Tétricus I et II"), "NON");
    }
}
