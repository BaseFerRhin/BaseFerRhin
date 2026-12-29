//! Comparaison de deux enregistrements : preuves pour, preuves contre, verdict motivé.
use crate::sources::Record;
use crate::text::{chrono, same_word, Chrono};
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet, HashMap};

/// En dessous : même endroit. Au-dessus de `FAR` : sites distincts (seuil donné par l'archéologue).
pub const NEAR: f64 = 150.0;
pub const FAR: f64 = 300.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Verdict {
    /// Même numéro officiel, sans contradiction.
    Identique,
    /// Même lieu nommé, périodes compatibles, rien contre.
    Probable,
    /// Des preuves s'opposent ou l'indice est unique : un humain doit trancher.
    AArbitrer,
    /// Même lieu mais autre opération numérotée ou autre phase : à relier, pas à fusionner.
    MemeLieu,
}

#[derive(Debug, Clone, Serialize)]
pub struct Pair {
    pub a: String,
    pub b: String,
    pub verdict: Verdict,
    pub score: i32,
    pub same_number: bool,
    pub other_number: bool,
    pub place: String,
    /// Le nom de lieu couvre tout le lieu-dit le plus court (et pas un mot sur trois).
    pub place_full: bool,
    pub distance_m: Option<i64>,
    pub chrono: Chrono,
    pub reasons: Vec<String>,
}

/// Fréquence des mots dans les notices : un mot présent partout ne désigne pas un lieu.
/// Un mot porté par quatre entités d'une même source dans une commune désigne un massif ou un
/// quartier (forêt de Koenigsbruck, Magstub), pas un site.
pub struct Lexicon {
    common: BTreeSet<String>,
    vast: BTreeSet<(String, String)>,
}

impl Lexicon {
    pub fn build(records: &[Record]) -> Self {
        let mut communes: HashMap<&str, BTreeSet<&str>> = HashMap::new();
        for r in records.iter().filter(|r| r.source == "cag67") {
            for w in &r.words {
                communes.entry(w).or_default().insert(&r.commune);
            }
        }
        // au-delà de 12 communes, c'est un mot de la langue ou un nom d'auteur
        let mut per: HashMap<(&str, &str, &str), usize> = HashMap::new();
        for r in records.iter().filter(|r| r.source != "cag67") {
            for b in &r.blocks {
                for w in &r.words {
                    *per.entry((r.source, b, w)).or_default() += 1;
                }
            }
        }
        let vast = per.into_iter().filter(|(_, n)| *n >= 4).map(|((_, b, w), _)| (b.to_string(), w.to_string())).collect();
        Lexicon { vast, common: communes.into_iter().filter(|(_, c)| c.len() > 12).map(|(w, _)| w.to_string()).collect() }
    }

    fn is_vast(&self, a: &Record, w: &str) -> bool {
        a.blocks.iter().any(|b| self.vast.contains(&(b.clone(), w.to_string())))
    }

    fn places<'a>(&self, r: &'a Record) -> Vec<&'a String> {
        r.words.iter().filter(|w| !self.common.contains(*w)).collect()
    }
}

/// `use_numbers = false` sert à l'évaluation : on cache les numéros et on regarde si le reste suffit.
pub fn compare(a: &Record, b: &Record, lex: &Lexicon, use_numbers: bool) -> Option<Pair> {
    let common: Vec<&String> = a.ea.intersection(&b.ea).collect();
    let same_number = use_numbers && !common.is_empty();
    let other_number = use_numbers && common.is_empty() && !a.ea.is_empty() && !b.ea.is_empty();

    let (wa, wb) = (lex.places(a), lex.places(b));
    let hits: Vec<String> = wa.iter().filter(|w| wb.iter().any(|v| same_word(w, v))).map(|w| w.to_string()).collect();
    // le plus court des deux lieux-dits ; une notice du CAG est un texte, jamais « le plus court »
    let need = match (a.source == "cag67", b.source == "cag67") {
        (true, false) => wb.len(),
        (false, true) => wa.len(),
        _ => wa.len().min(wb.len()),
    };
    let covered = if a.source == "cag67" { wb.iter().filter(|w| wa.iter().any(|v| same_word(w, v))).count() } else { hits.len() };
    let has_place = !hits.is_empty();
    let vast = has_place && hits.iter().all(|w| lex.is_vast(a, w) || lex.is_vast(b, w));
    // un lieu cité au fil du texte (« la voie va vers le Stephansfeld ») ne situe pas la notice
    let leads = |r: &Record| hits.iter().any(|w| r.lead.iter().any(|v| same_word(w, v)));
    let cited = has_place && !(leads(a) && leads(b));
    let place_full = need > 0 && covered >= need && !vast && !cited;
    let other_mark = !a.marks.is_empty() && !b.marks.is_empty() && a.marks.is_disjoint(&b.marks);

    let distance = match (a.xy, b.xy) {
        (Some(p), Some(q)) if a.xy_precise && b.xy_precise => Some(((p.0 - q.0).powi(2) + (p.1 - q.1).powi(2)).sqrt()),
        _ => None,
    };
    let near = distance.is_some_and(|d| d <= NEAR);
    let far = distance.is_some_and(|d| d > FAR);
    if !(same_number || has_place || near) {
        return None;
    }
    let chr = chrono(&a.phases, &b.phases);
    let no_place_clash = has_place || wa.is_empty() || wb.is_empty();

    let mut reasons = vec![];
    let mut score = 0;
    if same_number {
        score += 60;
        reasons.push(format!("même numéro officiel {}", common.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")));
    }
    if has_place {
        score += if place_full { 35 } else { 15 };
        reasons.push(format!("lieu commun « {} »{}", hits.join(" "), if place_full { "" } else if cited { " (seulement cité dans la notice)" } else if vast { " (massif ou quartier, plusieurs sites)" } else { " (partiel)" }));
    }
    if let Some(d) = distance {
        score += if near { 25 } else if far { -40 } else { 5 };
        reasons.push(format!("distance {:.0} m", d));
    }
    match chr {
        Chrono::Compatible => {
            score += 10;
            reasons.push("périodes compatibles".into());
        }
        Chrono::Disjointe => {
            score -= 25;
            reasons.push("périodes disjointes".into());
        }
        Chrono::Inconnue => reasons.push("période absente d'un côté".into()),
    }
    if other_number {
        score -= 40;
        reasons.push("numéros officiels différents".into());
    }
    if other_mark {
        score -= 20;
        reasons.push("groupe, zone ou tranche différents".into());
    }
    // les fichiers bruts ne traitent que la Protohistoire : une notice sans aucun indice doit être relue
    const PROTO: [&str; 7] = ["BRONZE", "HALLSTATT", "LT_ANCIENNE", "LT_MOYENNE", "LT_FINALE", "LA_TENE", "FER"];
    let foreign = |r: &Record| !r.phases.is_empty() && !PROTO.iter().any(|p| r.phases.contains(p));
    let other_era = chr == Chrono::Inconnue && (foreign(a) || foreign(b));
    if other_era {
        reasons.push("une des deux n'indique que d'autres périodes".into());
    }
    if same_number && !no_place_clash {
        reasons.push("lieux-dits différents malgré le numéro".into());
    }

    let verdict = if same_number {
        // une notice sans le lieu-dit de l'inventaire peut décrire autre chose sous le même numéro
        if no_place_clash && !far { Verdict::Identique } else { Verdict::AArbitrer }
    } else if other_number {
        if place_full || near { Verdict::MemeLieu } else { return None }
    } else if far {
        if place_full { Verdict::AArbitrer } else { return None }
    } else if chr == Chrono::Disjointe {
        if place_full || near { Verdict::MemeLieu } else { return None }
    } else if other_mark && !near {
        Verdict::MemeLieu
    } else if other_era {
        if place_full || near { Verdict::AArbitrer } else { return None }
    } else if vast && !near || !has_place && distance.is_some_and(|d| d > 50.0) {
        Verdict::MemeLieu
    } else if place_full {
        Verdict::Probable
    } else {
        Verdict::AArbitrer
    };
    Some(Pair {
        a: a.id.clone(),
        b: b.id.clone(),
        verdict,
        score,
        same_number,
        other_number,
        place: hits.join(" "),
        place_full,
        distance_m: distance.map(|d| d.round() as i64),
        chrono: chr,
        reasons,
    })
}

/// Paires candidates : même commune (actuelle), ou points précis voisins de part et d'autre d'une limite.
pub fn candidates(records: &[Record]) -> BTreeSet<(usize, usize)> {
    let mut by_block: BTreeMap<&str, Vec<usize>> = BTreeMap::new();
    let mut grid: HashMap<(i64, i64), Vec<usize>> = HashMap::new();
    for (i, r) in records.iter().enumerate() {
        for b in &r.blocks {
            by_block.entry(b).or_default().push(i);
        }
        if let (Some((x, y)), true) = (r.xy, r.xy_precise) {
            grid.entry(((x / FAR) as i64, (y / FAR) as i64)).or_default().push(i);
        }
    }
    let mut out = BTreeSet::new();
    let mut add = |i: usize, j: usize| {
        // deux notices du CAG ne sont jamais comparées entre elles : l'auteur les a déjà séparées
        if i != j && !(records[i].source == "cag67" && records[j].source == "cag67") {
            out.insert((i.min(j), i.max(j)));
        }
    };
    for v in by_block.values() {
        for (k, i) in v.iter().enumerate() {
            v[k + 1..].iter().for_each(|j| add(*i, *j));
        }
    }
    for ((gx, gy), v) in &grid {
        for (dx, dy) in [(0, 0), (1, 0), (0, 1), (1, 1), (1, -1)] {
            if let Some(w) = grid.get(&(gx + dx, gy + dy)) {
                v.iter().for_each(|i| w.iter().for_each(|j| add(*i, *j)));
            }
        }
    }
    out
}
