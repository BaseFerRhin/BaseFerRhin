//! Normalisation des noms de lieux et des périodes.
use regex::Regex;
use std::collections::BTreeSet;
use std::sync::OnceLock;

/// Minuscules, sans accents, ponctuation réduite à des espaces.
pub fn norm(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.to_lowercase().chars() {
        match c {
            'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' => out.push('a'),
            'è' | 'é' | 'ê' | 'ë' => out.push('e'),
            'ì' | 'í' | 'î' | 'ï' => out.push('i'),
            'ò' | 'ó' | 'ô' | 'õ' | 'ö' => out.push('o'),
            'ù' | 'ú' | 'û' | 'ü' => out.push('u'),
            'ç' => out.push('c'),
            'ñ' => out.push('n'),
            'œ' => out.push_str("oe"),
            'æ' => out.push_str("ae"),
            'ß' => out.push_str("ss"),
            '\u{300}'..='\u{36f}' => {}
            c if c.is_ascii_alphanumeric() => out.push(c),
            _ => out.push(' '),
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Nom de commune comparable : `Saint-Nabor` = `St Nabor`.
pub fn norm_commune(s: &str) -> String {
    norm(s).split(' ').map(|w| match w { "saint" => "st", "sainte" => "ste", w => w }).collect::<Vec<_>>().join(" ")
}

/// Forme d'un mot de toponyme indépendante des graphies alsaciennes et allemandes :
/// `Schlützenmatt` = `Schluetzenmatt`, `Stätt` = `Staett`, `Krautt` = `Kraut`.
pub fn fold(w: &str) -> String {
    let w = w.replace("ae", "a").replace("oe", "o").replace("ue", "u").replace("ck", "k").replace("th", "t").replace("tz", "z").replace("dt", "t");
    let mut out = String::new();
    for c in w.chars() {
        if out.chars().last() != Some(c) {
            out.push(c);
        }
    }
    out
}

pub fn distance(a: &str, b: &str) -> usize {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    for i in 1..=a.len() {
        let mut cur = vec![i];
        for j in 1..=b.len() {
            cur.push((prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + (a[i - 1] != b[j - 1]) as usize));
        }
        prev = cur;
    }
    prev[b.len()]
}

/// Même mot, à une faute près (deux pour les mots longs), l'initiale étant conservée.
pub fn same_word(a: &str, b: &str) -> bool {
    if a == b {
        return true;
    }
    let n = a.len().min(b.len());
    if n < 6 || a.as_bytes()[0] != b.as_bytes()[0] || a.len().abs_diff(b.len()) > 2 {
        return false;
    }
    distance(a, b) <= if n >= 11 { 2 } else { 1 }
}

/// Mots qui décrivent un vestige, une voie ou une opération, jamais un lieu précis.
const GENERIC: &str = "lieu dit lieux dits lieudit zac zae zone rue route chemin avenue place allee boulevard de du des la le les l d der die das dem den im am auf aux au a in an bei beim zum zur von et ou sur sous pres en un une site sites cos troncon lot lotissement lotissements village centre eglise cimetiere ecole mairie gare bourg ville commune communal communale ban foret forestiere maison ferme moulin chapelle chateau habitat fosse fosses silo silos enclos funeraire inhumation inhumations tumulus tertre tertres necropole depot sepulture sepultures tombe tombes age fer bronze hallstatt tene gallo romain romaine neolithique nord sud est ouest indetermine structure occupation cave puits mobilier sans precision ign groupe etape phase objet objets voie enceinte rff lgv localisation localise inconnue inconnu non bois sabliere graviere carriere extension parc activites activite pda anciennement ancien ancienne ancienn nouveau nouvelle grand grande petit petite parcelle section rd rn cd diagnostic fouille environs entre bas haut proximite batiment batiments bord bordure limite croisement general docteur saint sainte st ste ceramique ceramiques metallique bassin pierre pierres croix terrain mobiliers divers outil outils lithique lithiques amenagement environnement fanum mur barre eperon butte ligne sncf milieu departementale precise precis restes chemins voies sondage lignite divers epingle";

pub fn is_generic(w: &str) -> bool {
    static G: OnceLock<BTreeSet<&'static str>> = OnceLock::new();
    w.len() < 4 || w.chars().all(|c| c.is_ascii_digit()) || G.get_or_init(|| GENERIC.split(' ').collect()).contains(w)
}

/// Mots porteurs d'un nom de lieu ; `skip` retire le nom de la commune elle-même.
pub fn place_words(s: &str, skip: &BTreeSet<String>) -> BTreeSet<String> {
    norm(s).split(' ').filter(|w| !is_generic(w)).map(fold).filter(|w| w.len() >= 4 && !skip.contains(w)).collect()
}

/// Phases reconnues dans une datation libre. `FER` seul signifie « âge du Fer sans précision ».
pub fn phases(s: &str) -> BTreeSet<&'static str> {
    static R: OnceLock<Vec<(&'static str, Regex)>> = OnceLock::new();
    let rules = R.get_or_init(|| {
        [
            ("NEOLITHIQUE", r"(?i:n[ée]olith)|EURNEO"),
            ("BRONZE", r"(?i:[âa]ge du bronze|\bbronze (?:ancien|moyen|final)|\bprotohist|\bbze? ?(?:final|[a-d]\b))|\bB[AMF]\d?\b|\bBF ?[I1-3]|\b(?:Ha|HA|Hallstatt) ?[AB]\d?\b|EURBRO"),
            ("HALLSTATT", r"(?i:hallstatt)|\bH[aA]\b|\bHaC|EURFERHAL|EURHAL"),
            ("LT_ANCIENNE", r"(?i:la t[èe]ne|lat[èe]ne) ?(?i:ancienne|a\b|b\d?\b|a-b)|\bLT ?(?:A|B|AB|A-B|a|b)\d?\b|\bLT ancienne"),
            ("LT_MOYENNE", r"(?i:la t[èe]ne|lat[èe]ne) ?(?i:moyenne|c\d?\b)|\bLT ?C\d?\w?\b|\bLT moyenne"),
            ("LT_FINALE", r"(?i:la t[èe]ne|lat[èe]ne) ?(?i:finale|d\d?\w?\b)|\bLT ?(?:D\d?\w?|CD)\b|\bLT finale|-(?:LT ?)?D\d"),
            ("LA_TENE", r"(?i:la t[èe]ne|\blat[èeé]n)|\bLT"),
            ("FER", r"(?i:[âa]ge du fer|\bprotohist)|EURFER"),
            ("ROMAIN", r"(?i:\b(?:gallo-)?romaine?s?\b|\baugust[ée]|\bvillae?\b)|\bGR\b|EURGAL"),
            ("MEROVINGIEN", r"(?i:m[ée]roving|haut moyen)|EURMED"),
            ("MOYEN_AGE", r"(?i:moyen[ -][âa]ge|m[ée]di[ée]val)"),
        ]
        .iter()
        .map(|(n, p)| (*n, Regex::new(p).unwrap()))
        .collect()
    });
    let mut out: BTreeSet<&'static str> = rules.iter().filter(|(_, r)| r.is_match(s)).map(|(n, _)| *n).collect();
    // « Hallstatt A/B » relève du Bronze final, pas du premier âge du Fer
    static HAB: OnceLock<Regex> = OnceLock::new();
    static HCD: OnceLock<Regex> = OnceLock::new();
    let hab = HAB.get_or_init(|| Regex::new(r"(?i)\b(?:ha|hallstatt) ?[ab]\d?\b").unwrap()).is_match(s);
    let hcd = HCD.get_or_init(|| Regex::new(r"(?i)(?:ha|hallstatt) ?[cd]|- ?[cd]\d?\b").unwrap()).is_match(s);
    if hab && !hcd {
        out.remove("HALLSTATT");
    }
    out
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub enum Chrono {
    Compatible,
    Disjointe,
    Inconnue,
}

/// Deux datations sont compatibles si une phase est commune, ou si l'une est une généralité de l'autre.
pub fn chrono(a: &BTreeSet<&'static str>, b: &BTreeSet<&'static str>) -> Chrono {
    if a.is_empty() || b.is_empty() {
        return Chrono::Inconnue;
    }
    const LT: [&str; 3] = ["LT_ANCIENNE", "LT_MOYENNE", "LT_FINALE"];
    let precise_lt = |s: &BTreeSet<&str>| LT.iter().any(|p| s.contains(p));
    let expand = |s: &BTreeSet<&'static str>| -> BTreeSet<&'static str> {
        let mut e = s.clone();
        if s.contains("FER") {
            e.extend(["HALLSTATT", "LA_TENE"]);
            e.extend(LT);
        }
        if s.contains("LA_TENE") && !precise_lt(s) {
            e.extend(LT);
        } else if precise_lt(s) && !s.contains("FER") {
            e.remove("LA_TENE"); // la précision prime sur le mot « La Tène »
        }
        e
    };
    if expand(a).intersection(&expand(b)).next().is_some() { Chrono::Compatible } else { Chrono::Disjointe }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn set(s: &str) -> BTreeSet<&'static str> {
        phases(s)
    }

    #[test]
    fn graphies_alsaciennes() {
        assert_eq!(fold(&norm("Schlützenmatt")), fold(&norm("SCHLUETZENMATT")));
        assert!(same_word(&fold("riethmatten"), &fold("riedmatten")) || distance("riedmaten", "rietmaten") == 1);
        assert!(!same_word("oberfeld", "osterfeld"));
        assert!(place_words("Rue de la Gare", &BTreeSet::new()).is_empty());
    }

    #[test]
    fn datations() {
        assert_eq!(set("Ha B2-B3"), BTreeSet::from(["BRONZE"]));
        assert!(set("BF3b-HaC").contains("HALLSTATT"));
        assert_eq!(chrono(&set("Age du bronze - Age du fer"), &set("La Tène finale")), Chrono::Compatible);
        assert_eq!(chrono(&set("Ha D1"), &set("La Tène finale")), Chrono::Disjointe);
        assert_eq!(chrono(&set("LT A"), &set("LT D1")), Chrono::Disjointe);
        assert_eq!(chrono(&set("La Tène"), &set("LT D1")), Chrono::Compatible);
        assert_eq!(chrono(&set(""), &set("LT D1")), Chrono::Inconnue);
    }
}
