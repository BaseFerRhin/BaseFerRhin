//! Fiche de validation pour l'archéologue, et mesure tirée de ses réponses.
use crate::matching::{Pair, Verdict};
use crate::sources::Record;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};

pub struct Decision {
    pub a: String,
    pub b: String,
    pub decision: String,
    pub lot: String,
}

/// Ordre pseudo-aléatoire mais reproductible : un tirage refait donne les mêmes paires.
fn shuffle_key(p: &Pair) -> u64 {
    format!("{}|{}", p.a, p.b).bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| (h ^ b as u64).wrapping_mul(0x100_0000_01b3))
}

fn sample<'a>(pairs: &'a [Pair], n: usize, keep: impl Fn(&Pair) -> bool) -> Vec<&'a Pair> {
    let mut v: Vec<&Pair> = pairs.iter().filter(|p| keep(p)).collect();
    v.sort_by_key(|p| shuffle_key(p));
    v.truncate(n);
    v
}

pub const LOTS: [(&str, &str); 4] = [
    ("controle", "1. Contrôle : paires tirées au sort"),
    ("numero", "2. Même numéro, lieux différents"),
    ("cag", "3. À trancher : CAG et fichiers"),
    ("sources", "4. À trancher : fichiers entre eux"),
];

/// Lot 1 : tirage au sort parmi les fusions proposées (40 par numéro, 80 par lieu), pour mesurer le taux d'erreur.
/// Lots 2 à 4 : toutes les paires que le programme refuse de trancher seul.
pub fn lots(pairs: &[Pair]) -> Vec<(&'static str, &Pair)> {
    let has_cag = |p: &Pair| p.a.starts_with("cag67:") || p.b.starts_with("cag67:");
    let mut out: Vec<(&'static str, &Pair)> = vec![];
    let mut control = sample(pairs, 40, |p| p.verdict == Verdict::Identique);
    control.extend(sample(pairs, 40, |p| p.verdict == Verdict::Probable && has_cag(p)));
    control.extend(sample(pairs, 40, |p| p.verdict == Verdict::Probable && !has_cag(p)));
    control.sort_by_key(|p| shuffle_key(p)); // le relecteur ne doit pas deviner le verdict par l'ordre
    out.extend(control.into_iter().map(|p| ("controle", p)));
    for p in pairs.iter().filter(|p| p.verdict == Verdict::AArbitrer) {
        out.push((if p.same_number { "numero" } else if has_cag(p) { "cag" } else { "sources" }, p));
    }
    out
}

pub fn html(records: &HashMap<&str, &Record>, pairs: &[Pair]) -> String {
    let lots = lots(pairs);
    let fiches: BTreeMap<&str, &Record> = lots.iter().flat_map(|(_, p)| [p.a.as_str(), p.b.as_str()]).map(|id| (id, records[id])).collect();
    let paires: Vec<Value> = lots
        .iter()
        .map(|(lot, p)| {
            // Lot de contrôle : on ne montre pas les motifs, pour ne pas influencer la réponse
            let reasons = if *lot == "controle" { vec![] } else { p.reasons.clone() };
            json!({ "a": p.a, "b": p.b, "lot": lot, "place": p.place, "reasons": reasons })
        })
        .collect();
    let data = json!({
        "lots": LOTS.iter().map(|(id, t)| json!({ "id": id, "titre": t })).collect::<Vec<_>>(),
        "paires": paires,
        "fiches": fiches,
        "sources": {
            "cag67": "CAG 67/1 (notice)", "patriarche": "Patriarche âge du Fer", "ea_fr": "Entités archéologiques (ea_fr)",
            "alsace_bale": "Alsace-Bâle AF", "proto_alsace": "BdD Proto Alsace", "necropoles": "Nécropoles BF IIIb – Ha D3",
            "silos": "Inhumations en silos", "tombes_riches": "Habitats et tombes riches", "mobilier_sepult": "Mobilier des sépultures",
            "tombes_afeaf24": "BDD funéraire AFEAF 2024", "afeaf_2026": "AFEAF 2026 linéaire", "adab_2011": "ADAB 2011 (ArkeoGIS)",
            "loup_bernard": "Âge du Fer en Bade-Wurtemberg (ArkeoGIS)"
        }
    });
    // « </ » fermerait la balise script si un texte source en contenait un
    include_str!("validation.html").replace("/*DONNEES*/", &data.to_string().replace("</", "<\\/"))
}

/// Taux de fusions justes dans le lot de contrôle, avec intervalle de Wilson à 95 %.
pub fn measured(decisions: &[Decision], pairs: &[Pair]) -> Value {
    let verdict: HashMap<(&str, &str), Verdict> = pairs.iter().map(|p| ((p.a.as_str(), p.b.as_str()), p.verdict)).collect();
    let mut by: BTreeMap<String, (usize, usize)> = BTreeMap::new();
    for d in decisions.iter().filter(|d| d.lot == "controle" && d.decision != "NE_SAIT_PAS") {
        if let Some(v) = verdict.get(&(d.a.as_str(), d.b.as_str())) {
            let e = by.entry(serde_json::to_value(v).unwrap().as_str().unwrap().to_lowercase()).or_default();
            e.0 += (d.decision == "MEME_SITE") as usize;
            e.1 += 1;
        }
    }
    json!(by
        .into_iter()
        .map(|(k, (ok, n))| {
            let (lo, hi) = wilson(ok, n);
            (k, json!({ "justes": ok, "relues": n, "taux": ok as f64 / n as f64, "intervalle_95": [lo, hi] }))
        })
        .collect::<BTreeMap<_, _>>())
}

fn wilson(ok: usize, n: usize) -> (f64, f64) {
    let (p, n, z) = (ok as f64 / n as f64, n as f64, 1.96f64);
    let d = 1.0 + z * z / n;
    let c = p + z * z / (2.0 * n);
    let e = z * (p * (1.0 - p) / n + z * z / (4.0 * n * n)).sqrt();
    ((c - e) / d, (c + e) / d)
}

#[cfg(test)]
mod tests {
    #[test]
    fn wilson_connu() {
        let (lo, hi) = super::wilson(38, 40);
        assert!((lo - 0.835).abs() < 0.002 && (hi - 0.986).abs() < 0.002, "{lo} {hi}");
    }
}
