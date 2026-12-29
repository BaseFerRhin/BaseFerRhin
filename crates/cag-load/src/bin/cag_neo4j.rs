//! Charge le graphe CAG 67/1 dans l'instance Neo4j dédiée (data/neo4j : HTTP 7476).
//! Idempotent (MERGE sur identifiants métier) ; n'écrit que des valeurs présentes dans les fichiers.
use anyhow::{bail, Context, Result};
use base64::Engine;
use cag_load::{data, geo, vocab};
use clap::Parser;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

#[derive(Parser)]
#[command(about = "Charge sites, métadonnées, artefacts, index et bibliographie du CAG 67/1 dans Neo4j")]
struct Args {
    /// Dossier des sorties de cag-extract
    #[arg(long, default_value = "data/cag67")]
    out: PathBuf,
    /// Fichier ArkeoGIS source (dans --out)
    #[arg(long, default_value = "20250806_CAG67_ArkeoGis.csv")]
    arkeogis: String,
    /// `iron` (sites mentionnant l'âge du Fer, cohérent avec l'application) ou `all`
    #[arg(long, default_value = "iron")]
    scope: String,
    #[arg(long, default_value = "http://127.0.0.1:7476")]
    url: String,
    #[arg(long, default_value = "neo4j")]
    user: String,
    #[arg(long, default_value = "data/neo4j/password.txt")]
    password_file: PathBuf,
    /// Taille des lots UNWIND
    #[arg(long, default_value_t = 400)]
    batch: usize,
    /// Efface d'abord les nœuds créés par ce script (source = CAG67)
    #[arg(long)]
    reset: bool,
}

struct Neo {
    url: String,
    auth: String,
}

impl Neo {
    fn run(&self, statement: &str, params: Value) -> Result<Value> {
        let body = json!({"statements": [{"statement": statement, "parameters": params}]});
        let resp: Value = ureq::post(&format!("{}/db/neo4j/tx/commit", self.url))
            .set("Authorization", &self.auth)
            .set("Accept", "application/json")
            .timeout(std::time::Duration::from_secs(300))
            .send_json(body)
            .context("requête Neo4j (l'instance dédiée tourne-t-elle sur 7476 ?)")?
            .into_json()?;
        if let Some(errs) = resp.get("errors").and_then(|e| e.as_array()) {
            if !errs.is_empty() {
                bail!("Neo4j : {}", errs.iter().map(|e| format!("{} {}", e["code"], e["message"])).collect::<Vec<_>>().join("; "));
            }
        }
        Ok(resp)
    }

    fn batches(&self, label: &str, statement: &str, rows: Vec<Value>, size: usize) -> Result<usize> {
        let n = rows.len();
        for chunk in rows.chunks(size) {
            self.run(statement, json!({ "rows": chunk }))?;
        }
        println!("  {label}: {n}");
        Ok(n)
    }
}

const SCHEMA: &[&str] = &[
    "CREATE CONSTRAINT site_id_unique IF NOT EXISTS FOR (s:Site) REQUIRE s.site_id IS UNIQUE",
    "CREATE CONSTRAINT phase_id_unique IF NOT EXISTS FOR (p:Phase) REQUIRE p.phase_id IS UNIQUE",
    "CREATE CONSTRAINT source_id_unique IF NOT EXISTS FOR (n:Source) REQUIRE n.source_id IS UNIQUE",
    "CREATE CONSTRAINT period_name_unique IF NOT EXISTS FOR (p:Period) REQUIRE p.name IS UNIQUE",
    "CREATE CONSTRAINT nature_name_unique IF NOT EXISTS FOR (n:Nature) REQUIRE n.name IS UNIQUE",
    "CREATE CONSTRAINT commune_id_unique IF NOT EXISTS FOR (c:Commune) REQUIRE c.commune_id IS UNIQUE",
    "CREATE CONSTRAINT artefact_name_unique IF NOT EXISTS FOR (a:Artefact) REQUIRE a.name IS UNIQUE",
    "CREATE CONSTRAINT indexterm_id_unique IF NOT EXISTS FOR (t:IndexTerm) REQUIRE t.term_id IS UNIQUE",
    "CREATE CONSTRAINT bibliography_id_unique IF NOT EXISTS FOR (b:Bibliography) REQUIRE b.bib_id IS UNIQUE",
    "CREATE CONSTRAINT figure_id_unique IF NOT EXISTS FOR (f:Figure) REQUIRE f.figure_id IS UNIQUE",
    "CREATE CONSTRAINT external_record_unique IF NOT EXISTS FOR (e:ExternalRecord) REQUIRE e.rec_id IS UNIQUE",
    "CREATE CONSTRAINT confidence_level_unique IF NOT EXISTS FOR (c:Confidence) REQUIRE c.level IS UNIQUE",
];

fn main() -> Result<()> {
    let a = Args::parse();
    let password = std::fs::read_to_string(&a.password_file).with_context(|| format!("mot de passe : {}", a.password_file.display()))?;
    let auth = format!("Basic {}", base64::engine::general_purpose::STANDARD.encode(format!("{}:{}", a.user, password.trim())));
    let neo = Neo { url: a.url.clone(), auth };
    neo.run("RETURN 1", json!({}))?;

    let ds = data::load(&a.out, &a.arkeogis)?;
    let in_scope: Vec<&data::Site> = ds.sites.iter().filter(|s| a.scope == "all" || s.iron_age).collect();
    let scope_ids: HashSet<&str> = in_scope.iter().map(|s| s.id.as_str()).collect();
    println!("Portée « {} » : {} sites sur {}", a.scope, in_scope.len(), ds.sites.len());

    if a.reset {
        // les nœuds supprimés sont ceux créés par ce script (propriété source / préfixes d'identifiant)
        for q in [
            "MATCH (n) WHERE n.source = 'CAG67' DETACH DELETE n",
            "MATCH (n:Phase) WHERE n.phase_id STARTS WITH 'CAG67-' DETACH DELETE n",
            "MATCH (n:Source) WHERE n.source_id STARTS WITH 'CAG67-' DETACH DELETE n",
            "MATCH (n:Commune) DETACH DELETE n",
            "MATCH (n:Artefact) DETACH DELETE n",
            "MATCH (n:IndexTerm) DETACH DELETE n",
            "MATCH (n:Bibliography) DETACH DELETE n",
            "MATCH (n:Figure) DETACH DELETE n",
            "MATCH (n:ExternalRecord) DETACH DELETE n",
        ] {
            neo.run(q, json!({}))?;
        }
        println!("Nœuds CAG67 effacés.");
    }
    for st in SCHEMA {
        neo.run(st, json!({}))?;
    }

    // ---- communes
    let communes: Vec<Value> = ds
        .communes
        .iter()
        .map(|c| {
            json!({"commune_id": c["id"], "numero": c["number"], "name": c["name"], "note": c["note"], "area_ha": c["area_ha"],
                   "alt_raw": c["alt_raw"], "alt_min_m": c["alt_min_m"], "alt_max_m": c["alt_max_m"], "intro_text": c["intro_text"],
                   "page_start": c["source"]["page_start"], "page_end": c["source"]["page_end"], "site_count": c["site_count"]})
        })
        .collect();
    neo.batches("communes", "UNWIND $rows AS r MERGE (c:Commune {commune_id: r.commune_id}) SET c += r, c.source = 'CAG67'", communes, a.batch)?;

    // ---- sites + métadonnées
    let mut sites = vec![];
    let (mut phases, mut sources, mut periods, mut artefacts, mut extern_recs) = (vec![], vec![], vec![], vec![], vec![]);
    for s in &in_scope {
        let (x, y) = match (s.lon, s.lat) {
            (Some(lo), Some(la)) => {
                let (x, y) = geo::wgs84_to_l93(lo, la);
                (Some(x.round()), Some(y.round()))
            }
            _ => (None, None),
        };
        let precision = if s.lat.is_none() { "approximatif" } else if s.centroid { "centroïde" } else { "exact" };
        sites.push(json!({
            "site_id": s.app_id(), "cag_id": s.id, "commune_id": s.commune_id,
            "props": {
                "nom_site": s.name, "pays": "FR", "region_admin": "Alsace", "commune": s.commune, "x": x, "y": y,
                "latitude": s.lat, "longitude": s.lon, "precision_loc": precision, "type_site": vocab::type_site(&s.site_type),
                "description": s.text, "statut_fouille": s.state, "source": "CAG67",
                "type_cag": s.site_type, "confiance_cag": vocab::niveau_confiance(&s.confidence), "periodes_cag": s.periods,
                "index_star": s.index_star, "code_cag": s.code, "page_start": s.page_start, "page_end": s.page_end,
                "date_debut_fouille": s.date_debut_fouille, "date_publication_premiere": s.date_pub_premiere,
                "date_publication_derniere": s.date_pub_derniere, "date_site_texte": s.date_site_texte,
                "date_site_debut": s.date_site_debut, "date_site_fin": s.date_site_fin,
                "statut_doublon": s.duplicate_status, "altitude_m": s.altitude, "altitude_origine": s.altitude_origine, "origine_coordonnees": s.coordinate_origin,
                "raw_text": s.raw_text, "metadata_json": s.metadata.to_string(),
            }}));
        // phases : une par période détectée (+ sous-périodes lues dans le texte)
        let mut done: HashSet<String> = HashSet::new();
        let mut k = 0;
        let subs = vocab::sous_periodes(&s.date_site_texte);
        let mut labels: Vec<(String, Option<String>)> = vec![];
        for p in &s.periods {
            if p == "ROMAIN" && s.periods.iter().any(|q| q == "GALLO_ROMAIN") { continue; }
            let name = vocab::periode(p).to_string();
            let mine: Vec<&(&str, String)> = subs.iter().filter(|(per, _)| *per == name).collect();
            if mine.is_empty() { labels.push((name, None)); } else { for (_, sp) in mine { labels.push((name.clone(), Some(sp.clone()))); } }
        }
        if labels.is_empty() { labels.push(("indéterminé".to_string(), None)); }
        for (per, sp) in labels {
            if !done.insert(format!("{per}|{sp:?}")) { continue; }
            k += 1;
            phases.push(json!({"phase_id": format!("CAG67-{}-PH{k}", s.id), "site_id": s.app_id(), "periode": per, "sous_periode": sp,
                               "datation_debut": s.date_site_debut, "datation_fin": s.date_site_fin, "methode_datation": "CAG 67/1 (texte de la notice)"}));
            periods.push(json!({"site_id": s.app_id(), "name": per, "primary": s.period_primary.as_deref().map(vocab::periode) == Some(per.as_str())}));
        }
        sources.push(json!({"source_id": format!("CAG67-{}-SRC0", s.id), "site_id": s.app_id(),
            "reference": format!("CAG Bas-Rhin.pdf, p. {}{}", s.page_start, if s.page_end != s.page_start { format!("-{}", s.page_end) } else { String::new() }),
            "type_source": "publication", "niveau_confiance": vocab::niveau_confiance(&s.confidence)}));
        for (n, r) in s.references.iter().enumerate() {
            sources.push(json!({"source_id": format!("CAG67-{}-SRC{}", s.id, n + 1), "site_id": s.app_id(), "reference": r, "type_source": "bibliographie", "niveau_confiance": "moyen"}));
        }
        for (name, n) in &s.artefacts {
            let (cat, term) = name.split_once('/').unwrap_or(("", name));
            artefacts.push(json!({"site_id": s.app_id(), "name": name, "categorie": cat, "terme": term, "n": n}));
        }
        for m in &s.matches {
            let rec = format!("{}#{}", m["file"].as_str().unwrap_or(""), m["row"]);
            extern_recs.push(json!({"site_id": s.app_id(), "rec_id": rec, "source": m["source"], "file": m["file"], "row": m["row"].to_string(),
                "ref_id": m["ref_id"], "lieu_dit": m["ref_lieu_dit"], "periode": m["ref_period"], "type": m["ref_type"],
                "matched_on": m["matched_on"], "period_overlap": m["period_overlap"], "status": s.duplicate_status}));
        }
    }
    neo.batches("sites", "UNWIND $rows AS r MERGE (s:Site {site_id: r.site_id}) SET s += r.props, s.cag_id = r.cag_id \
        WITH r, s MATCH (c:Commune {commune_id: r.commune_id}) MERGE (s)-[:IN_COMMUNE]->(c) \
        MERGE (t:Confidence {level: r.props.confiance_cag}) MERGE (s)-[:HAS_CONFIDENCE]->(t) \
        MERGE (n:Nature {name: r.props.type_site}) MERGE (s)-[:IS_TYPE]->(n)", sites, 200)?;
    neo.batches("phases", "UNWIND $rows AS r MERGE (p:Phase {phase_id: r.phase_id}) SET p.periode = r.periode, p.sous_periode = r.sous_periode, \
        p.datation_debut = r.datation_debut, p.datation_fin = r.datation_fin, p.methode_datation = r.methode_datation, p.source = 'CAG67' \
        WITH r, p MATCH (s:Site {site_id: r.site_id}) MERGE (s)-[:HAS_PHASE]->(p)", phases, a.batch)?;
    neo.batches("périodes (métadonnées)", "UNWIND $rows AS r MERGE (p:Period {name: r.name}) WITH r, p MATCH (s:Site {site_id: r.site_id}) \
        MERGE (s)-[x:IN_PERIOD]->(p) SET x.primary = r.primary", periods, a.batch)?;
    neo.batches("sources", "UNWIND $rows AS r MERGE (n:Source {source_id: r.source_id}) SET n.reference = r.reference, n.type_source = r.type_source, \
        n.niveau_confiance = r.niveau_confiance, n.source = 'CAG67' WITH r, n MATCH (s:Site {site_id: r.site_id}) MERGE (s)-[:HAS_SOURCE]->(n)", sources, a.batch)?;
    neo.batches("artefacts", "UNWIND $rows AS r MERGE (a:Artefact {name: r.name}) SET a.categorie = r.categorie, a.terme = r.terme, a.source = 'CAG67' \
        WITH r, a MATCH (s:Site {site_id: r.site_id}) MERGE (s)-[h:HAS_ARTEFACT]->(a) SET h.n = r.n", artefacts, a.batch)?;
    neo.batches("enregistrements externes (doublons)", "UNWIND $rows AS r MERGE (e:ExternalRecord {rec_id: r.rec_id}) SET e.source = r.source, e.file = r.file, \
        e.row = r.row, e.ref_id = r.ref_id, e.lieu_dit = r.lieu_dit, e.periode = r.periode, e.type = r.type \
        WITH r, e MATCH (s:Site {site_id: r.site_id}) MERGE (s)-[m:MATCHES]->(e) SET m.status = r.status, m.matched_on = r.matched_on, m.period_overlap = r.period_overlap", extern_recs, a.batch)?;

    // ---- bibliographie et citations
    let bib: Vec<Value> = ds.bibliography.iter().map(|b| json!({
        "bib_id": b["id"], "authors": b["authors_raw"], "year": b["year"], "year_first": b["year_first"], "title": b["title"], "in_source": b["in_source"],
        "journal_sigle": b["journal_sigle"], "volume": b["volume"], "pages": b["pages"], "section": b["section"], "citation": b["citation"], "n_citations": b["n_citations"]})).collect();
    neo.batches("bibliographie", "UNWIND $rows AS r MERGE (b:Bibliography {bib_id: r.bib_id}) SET b += r, b.source = 'CAG67'", bib, a.batch)?;
    let cites: Vec<Value> = ds.citations.iter().enumerate().filter_map(|(i, c)| {
        let sid = c["site_id"].as_str()?; let bid = c["bib_id"].as_str()?;
        scope_ids.contains(sid).then(|| json!({"cite_id": format!("{i}"), "site_id": format!("CAG67-{sid}"), "bib_id": bid, "pages": c["pages"], "raw": c["raw"], "year": c["year"]}))
    }).collect();
    neo.batches("citations", "UNWIND $rows AS r MATCH (s:Site {site_id: r.site_id}) MATCH (b:Bibliography {bib_id: r.bib_id}) \
        MERGE (s)-[c:CITES {cite_id: r.cite_id}]->(b) SET c.pages = r.pages, c.raw = r.raw, c.year = r.year", cites, a.batch)?;

    // ---- figures
    let figs: Vec<Value> = ds.figures.iter().map(|f| json!({"figure_id": f["id"], "number": f["number"], "caption": f["caption"], "page": f["page"],
        "image_file": f["image_file"], "width": f["width"], "height": f["height"], "commune_id": f["commune_id"], "confidence": f["confidence"]})).collect();
    neo.batches("figures", "UNWIND $rows AS r MERGE (f:Figure {figure_id: r.figure_id}) SET f += r, f.source = 'CAG67' \
        WITH r, f MATCH (c:Commune {commune_id: r.commune_id}) MERGE (f)-[:IN_COMMUNE]->(c)", figs, a.batch)?;
    let mut fig_links = vec![];
    for f in &ds.figures {
        for sid in f["site_ids"].as_array().cloned().unwrap_or_default() {
            if let Some(sid) = sid.as_str() {
                if scope_ids.contains(sid) { fig_links.push(json!({"figure_id": f["id"], "site_id": format!("CAG67-{sid}")})); }
            }
        }
    }
    neo.batches("figure → site", "UNWIND $rows AS r MATCH (f:Figure {figure_id: r.figure_id}) MATCH (s:Site {site_id: r.site_id}) MERGE (f)-[:ILLUSTRATES]->(s)", fig_links, a.batch)?;

    // ---- index (termes → sites / communes)
    let mut terms: HashMap<String, Value> = HashMap::new();
    let (mut m_site, mut m_comm) = (vec![], vec![]);
    for r in &ds.index_rows {
        let g = |k: &str| r.get(k).cloned().unwrap_or_default();
        let (section, term, cid, site_id) = (g("section"), g("term"), g("commune_id"), g("site_id"));
        let site_in = !site_id.is_empty() && scope_ids.contains(site_id.as_str());
        if cid.is_empty() || (!site_id.is_empty() && !site_in) { continue; }
        let term_id = format!("{section}::{term}");
        terms.entry(term_id.clone()).or_insert_with(|| json!({"term_id": term_id, "term": term, "term_base": g("term_base"), "qualifier": g("qualifier"),
            "section": section, "theme": g("theme"), "sous_theme": g("sous_theme")}));
        let mid = format!("{term_id}|{cid}|{}|{}|{}", g("star"), g("tab"), g("page"));
        let rel = json!({"term_id": term_id, "mid": mid, "star": g("star"), "tab": g("tab"), "incertain": g("incertain"), "page": g("page"),
                         "site_id": format!("CAG67-{site_id}"), "commune_id": cid});
        if site_in { m_site.push(rel) } else { m_comm.push(rel) }
    }
    neo.batches("termes d'index", "UNWIND $rows AS r MERGE (t:IndexTerm {term_id: r.term_id}) SET t += r, t.source = 'CAG67'", terms.into_values().collect(), a.batch)?;
    neo.batches("index → site", "UNWIND $rows AS r MATCH (t:IndexTerm {term_id: r.term_id}) MATCH (s:Site {site_id: r.site_id}) \
        MERGE (t)-[m:MENTIONS {mid: r.mid}]->(s) SET m.star = r.star, m.tab = r.tab, m.incertain = r.incertain, m.page = r.page", m_site, 1000)?;
    neo.batches("index → commune", "UNWIND $rows AS r MATCH (t:IndexTerm {term_id: r.term_id}) MATCH (c:Commune {commune_id: r.commune_id}) \
        MERGE (t)-[m:MENTIONS_COMMUNE {mid: r.mid}]->(c) SET m.tab = r.tab, m.incertain = r.incertain, m.page = r.page", m_comm, 1000)?;

    let res = neo.run("MATCH (n) WHERE n.source = 'CAG67' RETURN labels(n)[0] AS l, count(n) AS c ORDER BY l", json!({}))?;
    println!("\nNœuds CAG67 :");
    for d in res["results"][0]["data"].as_array().unwrap_or(&vec![]) {
        println!("  {:<14} {}", d["row"][0], d["row"][1]);
    }
    Ok(())
}
