//! Vocabulaire du site React (voir `src/keplergl/scripts/build_duckdb.py`) à partir des codes CAG.
use serde_json::Value;

pub fn type_site(cag: &str) -> &'static str {
    match cag {
        "OPPIDUM" => "oppidum",
        "HABITAT" => "habitat",
        "NECROPOLE" => "nécropole",
        "DEPOT" => "dépôt",
        "SANCTUAIRE" => "sanctuaire",
        _ => "indéterminé",
    }
}

pub fn niveau_confiance(c: &str) -> &'static str {
    match c {
        "HIGH" => "haut",
        "MEDIUM" => "moyen",
        _ => "faible",
    }
}

/// Libellé de période (jeu du site React : Hallstatt, La Tène, indéterminé…).
pub fn periode(code: &str) -> &'static str {
    match code {
        "HALLSTATT" => "Hallstatt",
        "LA_TENE" => "La Tène",
        "AGE_DU_FER" => "indéterminé",
        "BRONZE" => "Âge du Bronze",
        "NEOLITHIQUE" => "Néolithique",
        "MESOLITHIQUE" => "Mésolithique",
        "PALEOLITHIQUE" => "Paléolithique",
        "GALLO_ROMAIN" | "ROMAIN" => "Gallo-romain",
        "MEROVINGIEN" => "Mérovingien",
        "MOYEN_AGE" => "Moyen Âge",
        _ => "indéterminé",
    }
}

/// Sous-période lue dans un libellé de datation du texte (« Hallstatt D1 » → « Ha D1 »). Aucune date n'est calculée.
pub fn sous_periodes(date_site_texte: &str) -> Vec<(&'static str, String)> {
    let mut out: Vec<(&'static str, String)> = vec![];
    for raw in date_site_texte.split(" ; ") {
        let t = raw.trim().to_lowercase().replace("hallstatt", "ha").replace("la tène", "lt").replace("  ", " ");
        let t = t.replace("ha ", "ha ").replace("had", "ha d").replace("hac", "ha c");
        let compact: String = t.chars().filter(|c| !c.is_whitespace()).collect();
        let sub = match compact.as_str() {
            "hac" => Some(("Hallstatt", "Ha C".to_string())),
            "had" => Some(("Hallstatt", "Ha D".to_string())),
            "had1" => Some(("Hallstatt", "Ha D1".to_string())),
            "had2" => Some(("Hallstatt", "Ha D2".to_string())),
            "had3" => Some(("Hallstatt", "Ha D3".to_string())),
            "lta" => Some(("La Tène", "LT A".to_string())),
            "ltb" => Some(("La Tène", "LT B".to_string())),
            "ltb1" => Some(("La Tène", "LT B1".to_string())),
            "ltb2" => Some(("La Tène", "LT B2".to_string())),
            "ltc" => Some(("La Tène", "LT C".to_string())),
            "ltc1" => Some(("La Tène", "LT C1".to_string())),
            "ltc2" => Some(("La Tène", "LT C2".to_string())),
            "ltd" | "ltfinale" => Some(("La Tène", "LT D".to_string())),
            "ltd1" => Some(("La Tène", "LT D1".to_string())),
            "ltd2" => Some(("La Tène", "LT D2".to_string())),
            _ => None,
        };
        if let Some(s) = sub {
            if !out.contains(&s) {
                out.push(s);
            }
        }
    }
    out
}

pub fn s(v: &Value, k: &str) -> Option<String> {
    v.get(k).and_then(|x| x.as_str()).filter(|x| !x.is_empty()).map(String::from)
}
pub fn i(v: &Value, k: &str) -> Option<i64> {
    v.get(k).and_then(|x| x.as_i64())
}
pub fn f(v: &Value, k: &str) -> Option<f64> {
    v.get(k).and_then(|x| x.as_f64())
}
