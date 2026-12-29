//! Chargement des fichiers produits par `cag-extract` + scripts Python (dossier `out/`).
use anyhow::{Context, Result};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::Path;

pub fn read_jsonl(path: &Path) -> Result<Vec<Value>> {
    let txt = fs::read_to_string(path).with_context(|| format!("lecture de {}", path.display()))?;
    txt.lines().filter(|l| !l.trim().is_empty()).map(|l| Ok(serde_json::from_str(l)?)).collect()
}

/// CSV `;` (UTF-8, éventuel BOM) → lignes sous forme de dictionnaire colonne → valeur.
pub fn read_csv(path: &Path, delimiter: u8) -> Result<Vec<HashMap<String, String>>> {
    let txt = fs::read_to_string(path).with_context(|| format!("lecture de {}", path.display()))?;
    let txt = txt.trim_start_matches('\u{feff}');
    let mut rd = csv::ReaderBuilder::new().delimiter(delimiter).flexible(true).from_reader(txt.as_bytes());
    let headers: Vec<String> = rd.headers()?.iter().map(String::from).collect();
    let mut out = vec![];
    for rec in rd.records() {
        let rec = rec?;
        out.push(headers.iter().cloned().zip(rec.iter().map(String::from)).collect());
    }
    Ok(out)
}

fn num<T: std::str::FromStr>(s: Option<&String>) -> Option<T> {
    s.and_then(|x| x.trim().parse().ok())
}

#[derive(Debug, Clone)]
pub struct Site {
    pub id: String,             // 67-001-003
    pub commune_id: String,     // 67-001
    pub commune: String,
    pub name: String,           // SITE_NAME
    pub seq: i64,
    pub code: Option<String>,
    pub index_star: Option<i64>,
    pub text: String,           // texte dé-césuré
    pub raw_text: String,       // lignes brutes du PDF
    pub periods: Vec<String>,   // codes CAG
    pub period_primary: Option<String>,
    pub iron_age: bool,
    pub site_type: String,
    pub confidence: String,
    pub page_start: i64,
    pub page_end: i64,
    pub lon: Option<f64>,
    pub lat: Option<f64>,
    pub centroid: bool,         // vrai = centre de la commune
    pub state: String,          // STATE_OF_KNOWLEDGE
    pub date_debut_fouille: Option<i64>,
    pub date_pub_premiere: Option<i64>,
    pub date_pub_derniere: Option<i64>,
    pub date_site_texte: String,
    pub date_site_debut: Option<i64>,
    pub date_site_fin: Option<i64>,
    pub artefacts: Vec<(String, i64)>, // « CATEGORIE/terme » + occurrences
    pub references: Vec<String>,
    pub duplicate_status: String,
    pub matches: Vec<Value>,
    pub coordinate_origin: String,
    pub altitude: Option<f64>,       // altitude IGN du point (voir altitude_origine)
    pub altitude_origine: String,
    pub figure_ids: Vec<String>,
    pub metadata: Value,
}

pub struct Dataset {
    pub sites: Vec<Site>,
    pub communes: Vec<Value>,
    pub bibliography: Vec<Value>,
    pub citations: Vec<Value>,
    pub figures: Vec<Value>,
    pub index_rows: Vec<HashMap<String, String>>,
    pub index_communes: Vec<HashMap<String, String>>,
}

pub fn load(out: &Path, arkeogis_csv: &str) -> Result<Dataset> {
    let rows = read_csv(&out.join(arkeogis_csv), b';')?;
    let sites_json: HashMap<String, Value> = read_jsonl(&out.join("sites.jsonl"))?
        .into_iter()
        .filter_map(|v| v.get("id").and_then(|x| x.as_str()).map(|k| (k.to_string(), v.clone())))
        .collect();
    let mut sites = vec![];
    for r in rows {
        let id = r.get("SITE_SOURCE_ID").cloned().unwrap_or_default();
        let sj = sites_json.get(&id).cloned().unwrap_or(Value::Null);
        let meta: Value = serde_json::from_str(r.get("METADATA").map(String::as_str).unwrap_or("{}")).unwrap_or(Value::Null);
        let strs = |v: &Value, k: &str| -> Vec<String> {
            v.get(k).and_then(|x| x.as_array()).map(|a| a.iter().filter_map(|y| y.as_str().map(String::from)).collect()).unwrap_or_default()
        };
        let artefacts = meta
            .get("artefacts")
            .and_then(|x| x.as_object())
            .map(|o| o.iter().map(|(k, v)| (k.clone(), v.as_i64().unwrap_or(1))).collect())
            .unwrap_or_default();
        sites.push(Site {
            commune_id: sj.get("commune_id").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            commune: r.get("MAIN_CITY_NAME").cloned().unwrap_or_default(),
            name: r.get("SITE_NAME").cloned().unwrap_or_default(),
            seq: sj.get("seq").and_then(|x| x.as_i64()).unwrap_or(0),
            code: sj.get("code").and_then(|x| x.as_str()).map(String::from),
            index_star: sj.get("index_star").and_then(|x| x.as_i64()),
            text: sj.get("text").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            raw_text: r.get("RAW_TEXT").cloned().unwrap_or_default(),
            periods: strs(&sj, "periods"),
            period_primary: sj.get("period_primary").and_then(|x| x.as_str()).map(String::from),
            iron_age: sj.get("iron_age").and_then(|x| x.as_bool()).unwrap_or(false),
            site_type: sj.get("site_type").and_then(|x| x.as_str()).unwrap_or("INDETERMINE").to_string(),
            confidence: sj.get("confidence").and_then(|x| x.as_str()).unwrap_or("LOW").to_string(),
            page_start: meta.get("page_start").and_then(|x| x.as_i64()).unwrap_or(0),
            page_end: meta.get("page_end").and_then(|x| x.as_i64()).unwrap_or(0),
            lon: num(r.get("LONGITUDE")),
            lat: num(r.get("LATITUDE")),
            centroid: r.get("CITY_CENTROID").map(|x| x == "Oui").unwrap_or(true),
            state: r.get("STATE_OF_KNOWLEDGE").cloned().unwrap_or_default(),
            date_debut_fouille: num(r.get("DATE_DEBUT_FOUILLE")),
            date_pub_premiere: num(r.get("DATE_PUBLICATION_PREMIERE")),
            date_pub_derniere: num(r.get("DATE_PUBLICATION_DERNIERE")),
            date_site_texte: r.get("DATE_SITE_TEXTE").cloned().unwrap_or_default(),
            date_site_debut: num(r.get("DATE_SITE_DEBUT")),
            date_site_fin: num(r.get("DATE_SITE_FIN")),
            artefacts,
            references: strs(&meta, "references"),
            duplicate_status: meta.get("duplicate_status").and_then(|x| x.as_str()).unwrap_or("NON_VERIFIE").to_string(),
            matches: meta.get("matches").and_then(|x| x.as_array()).cloned().unwrap_or_default(),
            altitude: num(r.get("ALTITUDE")),
            altitude_origine: meta.get("altitude_origine").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            coordinate_origin: meta.get("coordinate_origin").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            figure_ids: strs(&sj, "figure_ids"),
            metadata: meta,
            id,
        });
    }
    Ok(Dataset {
        sites,
        communes: read_jsonl(&out.join("communes.jsonl"))?,
        bibliography: read_jsonl(&out.join("bibliography.jsonl"))?,
        citations: read_jsonl(&out.join("site_references.jsonl"))?,
        figures: read_jsonl(&out.join("figures.jsonl"))?,
        index_rows: read_csv(&out.join("index.csv"), b';')?,
        index_communes: read_csv(&out.join("index_communes.csv"), b';')?,
    })
}

impl Site {
    pub fn app_id(&self) -> String {
        format!("CAG67-{}", self.id)
    }
}
