mod cluster;
mod geo;
mod matching;
mod pages;
mod sources;
mod text;
mod validation;

use anyhow::Result;
use clap::Parser;
use matching::{candidates, compare, Lexicon, Pair, Verdict};
use serde_json::json;
use sources::Record;
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Parser)]
#[command(about = "Rapproche les fichiers bruts et le CAG 67/1. Ne supprime rien : propose et explique.")]
struct Args {
    #[arg(long, default_value = "data/input")]
    raw: PathBuf,
    #[arg(long, default_value = "data/cag67/sites.jsonl")]
    cag: PathBuf,
    #[arg(long, default_value = "data/reference/communes_insee_67_68.csv")]
    communes: PathBuf,
    #[arg(long, default_value = "data/dedup")]
    out: PathBuf,
    /// Décisions de l'archéologue (CSV exporté de la fiche de validation)
    #[arg(long, default_value = "data/dedup/decisions.csv")]
    decisions: PathBuf,
    /// Pages lisibles sur GitHub, régénérées à chaque exécution
    #[arg(long, default_value = "fiches")]
    pages: PathBuf,
}

type Keys = HashSet<(String, String)>;

/// `a;b;decision;remarque;relecteur;date;lot` ; decision = MEME_SITE, DISTINCT ou NE_SAIT_PAS.
fn read_decisions(p: &Path) -> Result<(Keys, Keys, Vec<validation::Decision>)> {
    let (mut same, mut split, mut all) = (Keys::new(), Keys::new(), vec![]);
    if p.exists() {
        let mut r = csv::ReaderBuilder::new().delimiter(b';').flexible(true).from_path(p)?;
        for row in r.records() {
            let row = row?;
            let (a, b) = (row[0].trim_start_matches('\u{feff}').to_string(), row[1].to_string());
            all.push(validation::Decision { a: a.clone(), b: b.clone(), decision: row[2].into(), lot: row.get(6).unwrap_or("").into() });
            match &row[2] {
                "MEME_SITE" => same.insert((a, b)),
                "DISTINCT" => split.insert((a, b)),
                "NE_SAIT_PAS" => false,
                d => anyhow::bail!("décision inconnue « {d} » pour {a} / {b}"),
            };
        }
    }
    Ok((same, split, all))
}

/// Les numéros officiels servent d'étalon : on les cache, on juge sur le lieu, la distance et la période,
/// puis on compare au numéro.
fn evaluate(records: &[Record], cand: &BTreeSet<(usize, usize)>, lex: &Lexicon) -> serde_json::Value {
    let mut by: BTreeMap<String, [usize; 4]> = BTreeMap::new();
    let mut false_pos = vec![];
    for &(i, j) in cand {
        let (a, b) = (&records[i], &records[j]);
        if a.source == b.source || a.ea.is_empty() || b.ea.is_empty() {
            continue;
        }
        let truth = !a.ea.is_disjoint(&b.ea);
        let said = compare(a, b, lex, false).is_some_and(|p| p.verdict == Verdict::Probable);
        for k in [format!("{} × {}", a.source, b.source), "total".into()] {
            by.entry(k).or_default()[match (truth, said) { (true, true) => 0, (false, true) => 1, (true, false) => 2, _ => 3 }] += 1;
        }
        if said && !truth {
            false_pos.push(json!({ "a": a.id, "b": b.id, "ea_a": a.ea, "ea_b": b.ea }));
        }
    }
    let ratio = |n: usize, d: usize| if d == 0 { serde_json::Value::Null } else { json!((1000.0 * n as f64 / d as f64).round() / 1000.0) };
    let table: BTreeMap<_, _> = by
        .into_iter()
        .map(|(k, [tp, fp, fneg, _])| {
            (k, json!({ "meme_numero_retrouve": tp, "autre_numero_propose": fp, "meme_numero_manque": fneg,
                        "precision": ratio(tp, tp + fp), "rappel": ratio(tp, tp + fneg) }))
        })
        .collect();
    json!({ "methode": "numéros officiels cachés au programme puis utilisés comme étalon", "resultats": table, "faux_positifs": false_pos })
}

fn main() -> Result<()> {
    let a = Args::parse();
    fs::create_dir_all(&a.out)?;
    let communes = sources::Communes::load(&a.communes)?;
    let mut records = sources::load_cag(&a.cag, &communes)?;
    records.extend(sources::load_raw(&a.raw, &communes)?);
    let lex = Lexicon::build(&records);
    let cand = candidates(&records);
    let mut pairs: Vec<Pair> = cand.iter().filter_map(|&(i, j)| compare(&records[i], &records[j], &lex, true)).collect();
    pairs.sort_by(|p, q| p.verdict.cmp(&q.verdict).then(q.score.cmp(&p.score)).then(p.a.cmp(&q.a)).then(p.b.cmp(&q.b)));

    let (same, split, decisions) = read_decisions(&a.decisions)?;
    let known: HashSet<&str> = records.iter().map(|r| r.id.as_str()).collect();
    for d in &decisions {
        // une décision orpheline signale un identifiant changé : on arrête plutôt que de l'ignorer
        anyhow::ensure!(known.contains(d.a.as_str()) && known.contains(d.b.as_str()), "décision sur une fiche inconnue : {} / {}", d.a, d.b);
    }
    let n_dec = decisions.len();
    let c = cluster::build(&records, &pairs, &same, &split);

    let mut f = String::new();
    for r in &records {
        f.push_str(&serde_json::to_string(r)?);
        f.push('\n');
    }
    fs::write(a.out.join("records.jsonl"), f)?;

    let by_id: HashMap<&str, &Record> = records.iter().map(|r| (r.id.as_str(), r)).collect();
    let mut w = csv::WriterBuilder::new().delimiter(b';').from_path(a.out.join("pairs.csv"))?;
    w.write_record(["verdict", "score", "a", "b", "commune", "lieu_a", "lieu_b", "datation_a", "datation_b", "distance_m", "motifs"])?;
    for p in &pairs {
        let (x, y) = (by_id[p.a.as_str()], by_id[p.b.as_str()]);
        let lieu = |r: &Record| if r.source == "cag67" { r.text.chars().take(120).collect() } else { r.label.clone() };
        w.write_record([
            serde_json::to_value(p.verdict)?.as_str().unwrap(), &p.score.to_string(), &p.a, &p.b, &x.commune, &lieu(x), &lieu(y),
            &x.dating, &y.dating, &p.distance_m.map(|d| d.to_string()).unwrap_or_default(), &p.reasons.join(" ; "),
        ])?;
    }
    w.flush()?;

    // Fusion proposée : chaque valeur garde l'identifiant de l'enregistrement d'où elle vient
    let mut f = String::new();
    for (n, g) in c.groups.iter().enumerate() {
        let m: Vec<&Record> = g.iter().map(|i| &records[*i]).collect();
        let field = |get: &dyn Fn(&Record) -> String| -> Vec<serde_json::Value> {
            m.iter().map(|r| (get(r), &r.id)).filter(|(v, _)| !v.is_empty()).map(|(v, id)| json!({ "valeur": v, "source": id })).collect()
        };
        let line = json!({
            "id": format!("V2-{:04}", n + 1),
            "commune": m[0].commune,
            "numeros_officiels": m.iter().flat_map(|r| r.ea.clone()).collect::<BTreeSet<_>>(),
            "membres": m.iter().map(|r| &r.id).collect::<Vec<_>>(),
            "sources": m.iter().map(|r| r.source).collect::<BTreeSet<_>>(),
            "lieux_dits": field(&|r| r.label.clone()),
            "datations": field(&|r| r.dating.clone()),
            "natures": field(&|r| r.kind.clone()),
            "points_l93": m.iter().filter(|r| r.xy_precise).map(|r| json!({ "xy": r.xy, "source": r.id })).collect::<Vec<_>>(),
            "notices_cag": m.iter().filter(|r| r.source == "cag67").map(|r| json!({ "source": r.id, "page_pdf": r.page, "texte": r.text })).collect::<Vec<_>>(),
        });
        f.push_str(&serde_json::to_string(&line)?);
        f.push('\n');
    }
    fs::write(a.out.join("sites_fusionnes.jsonl"), f)?;

    let count = |v: Verdict| pairs.iter().filter(|p| p.verdict == v).count();
    let mut per_source: BTreeMap<&str, [usize; 4]> = BTreeMap::new();
    let grouped: HashSet<usize> = c.groups.iter().flatten().copied().collect();
    for (i, r) in records.iter().enumerate() {
        let e = per_source.entry(r.source).or_default();
        e[0] += r.rows;
        e[1] += 1;
        e[2] += grouped.contains(&i) as usize;
        e[3] += (r.xy.is_some() && r.xy_precise) as usize;
    }
    let with_cag = c.groups.iter().filter(|g| g.iter().any(|i| records[*i].source == "cag67")).count();
    let summary = json!({
        "enregistrements": records.len(),
        "par_source": per_source.iter().map(|(k, v)| (k.to_string(), json!({ "lignes_lues": v[0], "enregistrements": v[1], "regroupes": v[2], "points_precis": v[3] }))).collect::<BTreeMap<_, _>>(),
        "paires_comparees": cand.len(),
        "paires": { "identique": count(Verdict::Identique), "probable": count(Verdict::Probable), "a_arbitrer": count(Verdict::AArbitrer), "meme_lieu": count(Verdict::MemeLieu) },
        "groupes": c.groups.len(),
        "groupes_avec_cag": with_cag,
        "enregistrements_regroupes": grouped.len(),
        "plus_grand_groupe": c.groups.iter().map(Vec::len).max(),
        "entites_apres_fusion": records.len() - grouped.len() + c.groups.len(),
        "liens_refuses": c.refused.iter().map(|(i, j, w)| json!({ "a": records[*i].id, "b": records[*j].id, "motif": w })).collect::<Vec<_>>(),
        "decisions_humaines_appliquees": n_dec,
    });
    fs::write(a.out.join("summary.json"), serde_json::to_string_pretty(&summary)?)?;
    let mut eval = evaluate(&records, &cand, &lex);
    eval["relecture_humaine"] = validation::measured(&decisions, &pairs);
    fs::write(a.out.join("evaluation.json"), serde_json::to_string_pretty(&eval)?)?;
    fs::write(a.out.join("validation.html"), validation::html(&by_id, &pairs))?;
    fs::write(a.out.join("pairs.jsonl"), pairs.iter().map(|p| serde_json::to_string(p).unwrap() + "\n").collect::<String>())?;
    pages::write(&a.pages, &a.communes, &records, &c.groups, &pairs, n_dec)?;
    eprintln!("{} enregistrements, {} paires retenues, {} groupes, {n_dec} décisions appliquées", records.len(), pairs.len(), c.groups.len());
    Ok(())
}
