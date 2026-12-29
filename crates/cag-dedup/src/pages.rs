//! Fiches lisibles sur GitHub : une page par commune, des tableaux CSV et une carte GeoJSON.
//! Tout est régénéré à chaque exécution ; rien ne s'y modifie à la main.
use crate::geo::to_wgs84;
use crate::matching::{Pair, Verdict};
use crate::sources::Record;
use crate::text::norm;
use anyhow::{Context, Result};
use serde_json::json;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fmt::Write;
use std::fs;
use std::path::Path;

const REPO: &str = "https://github.com/BaseFerRhin/BaseFerRhin";
const BRANCH: &str = "V2";
const AREAS: [(&str, &str); 3] = [("bas-rhin", "Bas-Rhin"), ("haut-rhin", "Haut-Rhin"), ("autres-communes", "Autres communes (Allemagne, Suisse, Lorraine, noms non rattachés)")];

/// Clé, nom affiché, fichier d'origine.
const SOURCES: [(&str, &str, &str); 13] = [
    ("cag67", "CAG 67/1", "data/cag67/sites.jsonl"),
    ("patriarche", "Patriarche, âge du Fer", "data/input/20250806_Patriarche_ageFer.xlsx"),
    ("ea_fr", "ea_fr", "data/input/ea_fr.dbf"),
    ("alsace_bale", "Alsace-Bâle AF", "data/input/Alsace_Basel_AF (1).xlsx"),
    ("proto_alsace", "BdD Proto Alsace", "data/input/BdD_Proto_Alsace (1).xlsx"),
    ("necropoles", "Nécropoles BF IIIb – Ha D3", "data/input/20250324_necropoles_BFIIIb-HaD3_Als-Lor (1).xlsx"),
    ("silos", "Inhumations en silos", "data/input/20240419_Inhumations silos (1).xlsx"),
    ("tombes_riches", "Habitats et tombes riches", "data/input/20240425_habitats-tombes riches_Als-Lor (1).xlsx"),
    ("mobilier_sepult", "Mobilier des sépultures", "data/input/20240425_mobilier_sepult_def (1).ods"),
    ("tombes_afeaf24", "BDD funéraire AFEAF 2024", "data/input/BDD-fun_AFEAF24-total_04.12 (1).xlsx"),
    ("afeaf_2026", "AFEAF 2026", "data/input/2026_afeaf_lineaire.dbf"),
    ("adab_2011", "ADAB 2011 (Bade)", "data/input/20250806_ADAB2011_ArkeoGis.csv"),
    ("loup_bernard", "Loup-Bernard (Bade-Wurtemberg)", "data/input/20250806_LoupBernard_ArkeoGis.csv"),
];

fn source_name(k: &str) -> &'static str {
    SOURCES.iter().find(|s| s.0 == k).map_or("source inconnue", |s| s.1)
}

/// Neutralise ce que Markdown interpréterait dans un texte source.
fn esc(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for c in s.split_whitespace().collect::<Vec<_>>().join(" ").chars() {
        match c {
            '&' => o.push_str("&amp;"),
            '<' => o.push_str("&lt;"),
            '>' => o.push_str("&gt;"),
            '\\' | '*' | '_' | '[' | ']' | '|' | '`' | '#' | '~' | '$' => {
                o.push('\\');
                o.push(c)
            }
            _ => o.push(c),
        }
    }
    o
}

fn short(s: &str, n: usize) -> String {
    if s.chars().count() <= n { s.to_string() } else { s.chars().take(n).collect::<String>().trim_end().to_string() + "…" }
}

fn or_dash(s: String) -> String {
    if s.is_empty() { "–".into() } else { s }
}

fn slug(s: &str) -> String {
    norm(s).split_whitespace().collect::<Vec<_>>().join("-")
}

fn list(s: &BTreeSet<String>) -> String {
    s.iter().cloned().collect::<Vec<_>>().join(", ")
}

/// Titre court : le lieu-dit, ou le début de la notice du CAG.
fn title(r: &Record) -> String {
    if !r.label.is_empty() {
        short(&r.label, 90)
    } else if r.source == "cag67" {
        short(&r.text, 90)
    } else {
        "lieu-dit non indiqué".into()
    }
}

struct Site<'a> {
    id: Option<String>,
    members: Vec<&'a Record>,
}

pub fn write(out: &Path, communes: &Path, records: &[Record], groups: &[Vec<usize>], pairs: &[Pair], n_decisions: usize) -> Result<()> {
    let mut names: HashMap<String, String> = HashMap::new();
    let mut rd = csv::ReaderBuilder::new().delimiter(b';').from_path(communes).with_context(|| communes.display().to_string())?;
    for row in rd.records() {
        let row = row?;
        if &row[2] == "commune" {
            names.insert(row[1].to_string(), row[0].to_string());
        }
    }

    // sites proposés, puis fiches seules
    let mut sites: Vec<Site> = vec![];
    let mut alone = vec![true; records.len()];
    for (n, g) in groups.iter().enumerate() {
        g.iter().for_each(|i| alone[*i] = false);
        sites.push(Site { id: Some(format!("V2-{:04}", n + 1)), members: g.iter().map(|i| &records[*i]).collect() });
    }
    sites.extend(records.iter().zip(&alone).filter(|(_, a)| **a).map(|(r, _)| Site { id: None, members: vec![r] }));

    // page d'attache d'un site : la commune la plus citée par ses fiches
    let mut home: BTreeMap<String, Vec<usize>> = BTreeMap::new();
    let mut also: BTreeMap<String, BTreeSet<usize>> = BTreeMap::new();
    for (n, s) in sites.iter().enumerate() {
        let mut votes: BTreeMap<&String, usize> = BTreeMap::new();
        s.members.iter().flat_map(|r| &r.blocks).for_each(|b| *votes.entry(b).or_default() += 1);
        let best = votes.iter().max_by(|a, b| a.1.cmp(b.1).then(b.0.cmp(a.0))).map(|(b, _)| b.to_string()).unwrap_or_else(|| "commune-inconnue".into());
        for b in votes.keys().filter(|b| ***b != best) {
            also.entry(b.to_string()).or_default().insert(n);
        }
        home.entry(best).or_default().push(n);
    }
    for b in also.keys() {
        home.entry(b.clone()).or_default();
    }

    // nom et chemin de chaque page
    let mut page: BTreeMap<String, (usize, String, String)> = BTreeMap::new();
    let mut used = BTreeSet::new();
    for (b, v) in &home {
        let area = if b.starts_with("67") { 0 } else if b.starts_with("68") { 1 } else { 2 };
        let raw = || v.iter().chain(also.get(b).into_iter().flatten()).map(|n| sites[*n].members[0].commune.clone()).next().unwrap_or(b.clone());
        let name = names.get(b).cloned().unwrap_or_else(raw);
        let mut path = format!("{}/{}.md", AREAS[area].0, slug(&name));
        if !used.insert(path.clone()) {
            path = format!("{}/{}-{}.md", AREAS[area].0, slug(&name), slug(b));
            anyhow::ensure!(used.insert(path.clone()), "deux pages pour {path}");
        }
        page.insert(b.clone(), (area, name, path));
    }

    // ancre de chaque fiche : tirée de son identifiant, donc stable quand les regroupements changent
    let mut link: HashMap<&str, (String, String)> = HashMap::new();
    let mut anchors = BTreeSet::new();
    for (b, v) in &home {
        for r in v.iter().flat_map(|n| &sites[*n].members) {
            let mut a = slug(&r.id);
            while !anchors.insert((b.clone(), a.clone())) {
                a.push_str("-bis");
            }
            link.insert(&r.id, (page[b].2.clone(), a));
        }
    }
    let mut group_of: HashMap<&str, &str> = HashMap::new();
    for s in &sites {
        if let Some(id) = &s.id {
            s.members.iter().for_each(|r| { group_of.insert(&r.id, id); });
        }
    }

    for d in AREAS.iter().map(|a| a.0).chain(["donnees"]) {
        let p = out.join(d);
        if p.exists() {
            fs::remove_dir_all(&p)?;
        }
        fs::create_dir_all(&p)?;
    }
    fs::create_dir_all(out.join("donnees/par-source"))?;

    let mut by_rec: HashMap<&str, Vec<&Pair>> = HashMap::new();
    for p in pairs {
        by_rec.entry(&p.a).or_default().push(p);
        by_rec.entry(&p.b).or_default().push(p);
    }
    let by_id: HashMap<&str, &Record> = records.iter().map(|r| (r.id.as_str(), r)).collect();

    for (b, v) in &home {
        let (area, name, path) = &page[b];
        let to = |id: &str| { let (p, a) = &link[id]; if p == path { format!("#{a}") } else { format!("../{p}#{a}") } };
        let mut m = String::new();
        let code = if *area < 2 { format!(" ({b})") } else { String::new() };
        writeln!(m, "# {}{code}\n\n[Toutes les communes](../README.md) · [Signaler une erreur sur cette page]({REPO}/issues/new?title={})\n", esc(name), url(&format!("Fiche {name}")))?;
        let (grouped, single): (Vec<usize>, Vec<usize>) = v.iter().partition(|n| sites[**n].id.is_some());
        writeln!(m, "{} regroupement(s) proposé(s), {} fiche(s) sans regroupement. Les regroupements sont calculés par un programme{}.\n", grouped.len(), single.len(),
            if n_decisions == 0 { " et n'ont pas encore été validés par un archéologue" } else { ", corrigés par les décisions des relecteurs" })?;
        if let Some(o) = also.get(b) {
            writeln!(m, "Voir aussi, sur la page d'une autre commune : {}.\n", o.iter().map(|n| { let r = sites[*n].members[0]; format!("[{}, {}]({})", esc(&r.commune), esc(&title(r)), to(&r.id)) }).collect::<Vec<_>>().join(" ; "))?;
        }
        if !grouped.is_empty() {
            writeln!(m, "## Regroupements proposés\n")?;
            for n in grouped {
                let s = &sites[n];
                let named = s.members.iter().find(|r| !r.label.is_empty()).unwrap_or(&s.members[0]);
                writeln!(m, "### {} · {}\n", s.id.as_ref().unwrap(), esc(&title(named)))?;
                writeln!(m, "| Source | Désignation | N° officiel | Datation indiquée | Nature |\n|---|---|---|---|---|")?;
                for r in &s.members {
                    writeln!(m, "| [{}]({}) | {} | {} | {} | {} |", source_name(r.source), to(&r.id), esc(&title(r)), or_dash(list(&r.ea)), or_dash(esc(&short(&r.dating, 160))), or_dash(esc(&short(&r.kind, 120))))?;
                }
                let ids: BTreeSet<&str> = s.members.iter().map(|r| r.id.as_str()).collect();
                let why: Vec<&&Pair> = s.members.iter().flat_map(|r| by_rec.get(r.id.as_str()).into_iter().flatten().filter(|p| p.a == r.id && ids.contains(p.b.as_str()))).collect();
                if !why.is_empty() {
                    writeln!(m, "\n<details><summary>Pourquoi ce regroupement</summary>\n")?;
                    for p in why {
                        writeln!(m, "- {} / {} : {} ({})", esc(&p.a), esc(&p.b), verdict(p.verdict), esc(&p.reasons.join(" ; ")))?;
                    }
                    writeln!(m, "\n</details>")?;
                }
                writeln!(m)?;
                for r in &s.members {
                    card(&mut m, r, &link[r.id.as_str()].1, "####")?;
                }
            }
        }
        if !single.is_empty() {
            writeln!(m, "## Fiches sans regroupement\n")?;
            for n in single {
                let r = sites[n].members[0];
                card(&mut m, r, &link[r.id.as_str()].1, "###")?;
            }
        }
        let mine: BTreeSet<&str> = v.iter().flat_map(|n| &sites[*n].members).map(|r| r.id.as_str()).collect();
        let open: Vec<&Pair> = pairs.iter().filter(|p| p.verdict == Verdict::AArbitrer && mine.contains(p.a.as_str())).collect();
        if !open.is_empty() {
            writeln!(m, "## Rapprochements à trancher\n\n| Fiche | Fiche | Motifs |\n|---|---|---|")?;
            for p in open {
                let l = |id: &str| { let r = by_id[id]; format!("[{} : {}]({})", source_name(r.source), esc(&short(&title(r), 60)), to(id)) };
                writeln!(m, "| {} | {} | {} |", l(&p.a), l(&p.b), esc(&p.reasons.join(" ; ")))?;
            }
        }
        fs::write(out.join(path), m)?;
    }

    // Tableaux
    let fiche_url = |id: &str| { let (p, a) = &link[id]; format!("{REPO}/blob/{BRANCH}/fiches/{p}#{a}") };
    let head = ["id", "regroupement", "source", "commune", "code_commune", "lieu_dit", "numeros_officiels", "datation", "statut_age_du_fer", "phases", "nature", "x_l93", "y_l93", "longitude", "latitude", "page_pdf", "fiche"];
    let row = |r: &Record| -> Vec<String> {
        let xy = r.xy.filter(|_| r.xy_precise);
        let ll = xy.map(|(x, y)| to_wgs84(x, y));
        vec![
            r.id.clone(), group_of.get(r.id.as_str()).unwrap_or(&"").to_string(), r.source.into(), r.commune.clone(),
            r.blocks.iter().filter(|b| b.starts_with(|c: char| c.is_ascii_digit())).cloned().collect::<Vec<_>>().join(" "),
            r.label.clone(), list(&r.ea), r.dating.clone(), r.status.clone(), r.phases.iter().copied().collect::<Vec<_>>().join(" "), r.kind.clone(),
            xy.map(|p| format!("{:.0}", p.0)).unwrap_or_default(), xy.map(|p| format!("{:.0}", p.1)).unwrap_or_default(),
            ll.map(|p| format!("{:.6}", p.0)).unwrap_or_default(), ll.map(|p| format!("{:.6}", p.1)).unwrap_or_default(),
            r.page.map(|p| p.to_string()).unwrap_or_default(), fiche_url(&r.id),
        ]
    };
    let mut all = csv::Writer::from_path(out.join("donnees/fiches.csv"))?;
    all.write_record(head.iter().copied().chain(["texte"]))?;
    for r in records {
        let mut v = row(r);
        v.push(r.text.clone());
        all.write_record(v)?;
    }
    all.flush()?;
    for (k, _, _) in SOURCES {
        let mut w = csv::Writer::from_path(out.join(format!("donnees/par-source/{k}.csv")))?;
        w.write_record(head)?;
        for r in records.iter().filter(|r| r.source == k) {
            w.write_record(row(r))?;
        }
        w.flush()?;
    }
    let mut w = csv::Writer::from_path(out.join("donnees/regroupements.csv"))?;
    w.write_record(["regroupement", "commune", "numeros_officiels", "nombre_de_fiches", "sources", "lieux_dits", "fiches", "lien"])?;
    for s in sites.iter().filter(|s| s.id.is_some()) {
        let uniq = |f: &dyn Fn(&Record) -> String| s.members.iter().map(|r| f(r)).filter(|v| !v.is_empty()).collect::<BTreeSet<_>>().into_iter().collect::<Vec<_>>().join(" | ");
        let ea: BTreeSet<String> = s.members.iter().flat_map(|r| r.ea.clone()).collect();
        w.write_record([
            s.id.clone().unwrap(), s.members[0].commune.clone(), list(&ea), s.members.len().to_string(), uniq(&|r| r.source.into()), uniq(&|r| r.label.clone()),
            s.members.iter().map(|r| r.id.as_str()).collect::<Vec<_>>().join(" | "), fiche_url(&s.members[0].id),
        ])?;
    }
    w.flush()?;

    let mut w = csv::Writer::from_path(out.join("donnees/a-trancher.csv"))?;
    w.write_record(["commune", "fiche_a", "designation_a", "fiche_b", "designation_b", "meme_numero", "distance_m", "motifs", "lien_a", "lien_b"])?;
    for p in pairs.iter().filter(|p| p.verdict == Verdict::AArbitrer) {
        let (x, y) = (by_id[p.a.as_str()], by_id[p.b.as_str()]);
        w.write_record([
            x.commune.clone(), p.a.clone(), title(x), p.b.clone(), title(y), if p.same_number { "oui" } else { "non" }.into(),
            p.distance_m.map(|d| d.to_string()).unwrap_or_default(), p.reasons.join(" ; "), fiche_url(&p.a), fiche_url(&p.b),
        ])?;
    }
    w.flush()?;

    // Carte
    let feats: Vec<_> = records.iter().filter(|r| r.xy_precise).filter_map(|r| r.xy.map(|p| (r, to_wgs84(p.0, p.1)))).map(|(r, (lon, lat))| {
        json!({ "type": "Feature", "geometry": { "type": "Point", "coordinates": [(lon * 1e6).round() / 1e6, (lat * 1e6).round() / 1e6] },
            "properties": { "commune": r.commune, "lieu_dit": r.label, "datation": r.dating, "source": source_name(r.source), "fiche": fiche_url(&r.id), "marker-size": "small" } })
    }).collect();
    let n_points = feats.len();
    fs::write(out.join("donnees/carte.geojson"), serde_json::to_string(&json!({ "type": "FeatureCollection", "features": feats }))?)?;

    // Accueil
    let mut m = format!(
        "# Fiches des sites\n\n{} fiches issues de {} sources, réparties sur {} pages de commune. Elles se lisent ici, sans site web ni installation.\n\n\
        > **À vérifier.** Les fiches reprennent les sources. Les {} regroupements sont des propositions du programme ; {}.\n\n\
        ## Consulter\n\n\
        - **Par commune** : listes ci-dessous. Une page donne les regroupements proposés, chaque fiche avec le texte de sa source, puis les cas à trancher.\n\
        - **Sur la carte** : [carte.geojson](donnees/carte.geojson), {n_points} fiches dont la position est précise. Les notices du CAG n'ont pas de coordonnées et n'y figurent pas.\n\
        - **En tableau** : [regroupements.csv](donnees/regroupements.csv), [a-trancher.csv](donnees/a-trancher.csv), ou une source à la fois dans le tableau suivant. GitHub permet d'y chercher un mot.\n\n\
        ## Réutiliser\n\n\
        [fiches.csv](donnees/fiches.csv) réunit toutes les fiches, texte compris (UTF-8, séparateur virgule). Il s'ouvre dans QGIS, R, Python ou un tableur. \
        Coordonnées en Lambert 93 et en WGS 84, remplies seulement si la position est précise. Lien direct pour un programme :\n\n\
        ```text\n{}/fiches/donnees/fiches.csv\n```\n\n\
        ## Corriger\n\n\
        Seuls les administrateurs du dépôt peuvent modifier les fichiers. Toute personne ayant un compte GitHub peut [signaler une erreur]({REPO}/issues/new) en citant l'identifiant de la fiche. \
        Les pages sont produites par `cargo run --release -p cag-dedup` : une correction se fait dans les sources ou dans `data/dedup/decisions.csv`, pas dans les pages.\n\n\
        ## Sources\n\n| Source | Fiches | Tableau | Fichier d'origine |\n|---|---|---|---|\n",
        records.len(), SOURCES.len(), home.len(), groups.len(),
        if n_decisions == 0 { "aucun n'a encore été validé par un archéologue".to_string() } else { format!("{n_decisions} décisions de relecture sont prises en compte") },
        "https://raw.githubusercontent.com/BaseFerRhin/BaseFerRhin/V2",
    );
    for (k, n, raw) in SOURCES {
        writeln!(m, "| {n} | {} | [{k}.csv](donnees/par-source/{k}.csv) | [{}](../{}) |", records.iter().filter(|r| r.source == k).count(), raw.rsplit('/').next().unwrap(), raw.split('/').map(url).collect::<Vec<_>>().join("/"))?;
    }
    for (a, (_, area_name)) in AREAS.iter().enumerate() {
        let mut l: Vec<_> = page.iter().filter(|(_, p)| p.0 == a).map(|(b, p)| (norm(&p.1), b, p)).collect();
        l.sort();
        writeln!(m, "\n## {area_name}\n\n<details><summary>{} communes</summary>\n\n| Commune | Regroupements | Fiches |\n|---|---|---|", l.len())?;
        for (_, b, p) in l {
            let v = &home[b];
            writeln!(m, "| [{}]({}) | {} | {} |", esc(&p.1), p.2, v.iter().filter(|n| sites[**n].id.is_some()).count(), v.iter().map(|n| sites[*n].members.len()).sum::<usize>())?;
        }
        writeln!(m, "\n</details>")?;
    }
    fs::write(out.join("README.md"), m)?;
    Ok(())
}

fn verdict(v: Verdict) -> &'static str {
    match v {
        Verdict::Identique => "identique",
        Verdict::Probable => "probable",
        Verdict::AArbitrer => "à arbitrer",
        Verdict::MemeLieu => "même lieu",
    }
}

fn url(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

fn card(m: &mut String, r: &Record, anchor: &str, level: &str) -> Result<()> {
    writeln!(m, "<a name=\"{anchor}\"></a>\n\n{level} {} : {}\n", source_name(r.source), esc(&title(r)))?;
    let mut line = |k: &str, v: String| if !v.is_empty() { let _ = writeln!(m, "- {k} : {v}"); };
    line("Identifiant", format!("`{}`", r.id.replace('`', "'")));
    line("Commune indiquée", esc(&r.commune));
    line("Lieu-dit", esc(&r.label));
    line("N° officiel", list(&r.ea));
    line("Datation indiquée", esc(&r.dating));
    line("Âge du Fer", match r.status.as_str() {
        "LU" => "écrit dans la notice",
        "PROTOHISTOIRE" => "seul « protohistorique » est écrit",
        "POSSIBLE" => "possible, à relire",
        "NON" => "aucun indice",
        _ => "",
    }.into());
    line("Nature", esc(&r.kind));
    if let Some((x, y)) = r.xy.filter(|_| r.xy_precise) {
        let (lon, lat) = to_wgs84(x, y);
        line("Position", format!("{lat:.5}, {lon:.5} (Lambert 93 : {x:.0}, {y:.0})"));
    }
    line("Page du PDF", r.page.map(|p| p.to_string()).unwrap_or_default());
    line("Lignes réunies", if r.rows > 1 { r.rows.to_string() } else { String::new() });
    if !r.text.trim().is_empty() {
        writeln!(m, "\n> {}", esc(&r.text))?;
    }
    writeln!(m)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    #[test]
    fn markdown_neutralise() {
        assert_eq!(super::esc("a|b\n<i> 1* [x] $2$"), "a\\|b &lt;i&gt; 1\\* \\[x\\] \\$2\\$");
        assert_eq!(super::slug("cag67:67-180-013"), "cag67-67-180-013");
    }
}
