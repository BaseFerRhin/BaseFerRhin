//! Recrée la base DuckDB lue par le site React (`web/server`, `DUCKDB_PATH`) avec les données du CAG 67/1.
//!
//! Tables du site (inchangées) : sites, phases, sources, raw_records + vues sites_with_phases, sites_geojson.
//! Tables ajoutées (préfixe `cag_`) : sites complets, communes, artefacts, index, bibliographie, citations, figures, doublons.
//! Par défaut les lignes de l'ancienne base sont conservées (fusion) ; les sites CAG sont préfixés `CAG67-`.
use anyhow::{Context, Result};
use cag_load::{data, geo, vocab};
use clap::Parser;
use duckdb::{params, Connection};
use serde_json::Value;
use std::path::PathBuf;

#[derive(Parser)]
#[command(about = "Reconstruit la base DuckDB du site React avec les données du CAG 67/1")]
struct Args {
    #[arg(long, default_value = "data/cag67")]
    out: PathBuf,
    #[arg(long, default_value = "20250806_CAG67_ArkeoGis.csv")]
    arkeogis: String,
    /// Base produite (celle lue par le site React)
    #[arg(long, default_value = "src/keplergl/data/sites.duckdb")]
    db: PathBuf,
    /// `iron` : sites mentionnant l'âge du Fer dans sites/phases/sources ; `all` : tous les sites du CAG
    #[arg(long, default_value = "iron")]
    scope: String,
    /// Ne pas reprendre les lignes de l'ancienne base
    #[arg(long)]
    no_merge: bool,
}

const DDL: &str = "
CREATE TABLE sites (site_id VARCHAR PRIMARY KEY, nom_site VARCHAR NOT NULL, variantes_nom VARCHAR[], pays VARCHAR NOT NULL,
  region_admin VARCHAR NOT NULL, commune VARCHAR NOT NULL, x_l93 DOUBLE, y_l93 DOUBLE, latitude DOUBLE, longitude DOUBLE,
  precision_loc VARCHAR, type_site VARCHAR NOT NULL, description VARCHAR, surface_m2 DOUBLE, altitude_m DOUBLE,
  statut_fouille VARCHAR, commentaire_qual VARCHAR, date_creation TIMESTAMP, date_maj TIMESTAMP);
CREATE TABLE phases (phase_id VARCHAR PRIMARY KEY, site_id VARCHAR NOT NULL REFERENCES sites(site_id), periode VARCHAR NOT NULL,
  sous_periode VARCHAR, datation_debut INTEGER, datation_fin INTEGER, methode_datation VARCHAR, date_creation TIMESTAMP, date_maj TIMESTAMP);
CREATE TABLE sources (source_id VARCHAR PRIMARY KEY, site_id VARCHAR NOT NULL REFERENCES sites(site_id), reference VARCHAR,
  type_source VARCHAR, url VARCHAR, ark_gallica VARCHAR, page_gallica INTEGER, niveau_confiance VARCHAR, confiance_ocr DOUBLE,
  date_extraction TIMESTAMP);
CREATE TABLE raw_records (id INTEGER PRIMARY KEY, raw_text VARCHAR, commune VARCHAR, type_mention VARCHAR, periode_mention VARCHAR,
  latitude_raw DOUBLE, longitude_raw DOUBLE, source_path VARCHAR, page_number INTEGER, extraction_method VARCHAR, ark_id VARCHAR,
  context_text VARCHAR);
CREATE TABLE cag_sites (site_id VARCHAR PRIMARY KEY, cag_id VARCHAR, commune_id VARCHAR, commune VARCHAR, nom_site VARCHAR, seq INTEGER,
  code VARCHAR, index_star INTEGER, type_cag VARCHAR, type_site VARCHAR, periodes VARCHAR, period_primary VARCHAR, iron_age BOOLEAN,
  confiance VARCHAR, page_start INTEGER, page_end INTEGER, latitude DOUBLE, longitude DOUBLE, precision_loc VARCHAR,
  origine_coordonnees VARCHAR, statut_fouille VARCHAR, date_debut_fouille INTEGER, date_publication_premiere INTEGER,
  date_publication_derniere INTEGER, date_site_texte VARCHAR, date_site_debut INTEGER, date_site_fin INTEGER, statut_doublon VARCHAR,
  n_artefacts INTEGER, n_references INTEGER, text VARCHAR, raw_text VARCHAR, metadata_json VARCHAR, in_app_scope BOOLEAN,
  altitude_m DOUBLE, altitude_origine VARCHAR);
CREATE TABLE cag_communes (commune_id VARCHAR PRIMARY KEY, numero INTEGER, nom VARCHAR, note VARCHAR, area_ha INTEGER, alt_raw VARCHAR,
  alt_min_m INTEGER, alt_max_m INTEGER, intro_text VARCHAR, page_start INTEGER, page_end INTEGER, site_count INTEGER);
CREATE TABLE cag_artefacts (site_id VARCHAR, name VARCHAR, categorie VARCHAR, terme VARCHAR, n INTEGER);
CREATE TABLE cag_index (section VARCHAR, theme VARCHAR, sous_theme VARCHAR, term VARCHAR, term_base VARCHAR, qualifier VARCHAR,
  commune_id VARCHAR, star INTEGER, site_id VARCHAR, tab VARCHAR, incertain VARCHAR, plage VARCHAR, page INTEGER);
CREATE TABLE cag_bibliography (bib_id VARCHAR PRIMARY KEY, authors VARCHAR, year VARCHAR, year_first INTEGER, title VARCHAR,
  in_source VARCHAR, journal_sigle VARCHAR, volume VARCHAR, pages VARCHAR, section VARCHAR, citation VARCHAR, n_citations INTEGER);
CREATE TABLE cag_citations (site_id VARCHAR, bib_id VARCHAR, kind VARCHAR, authors VARCHAR, year VARCHAR, pages VARCHAR, raw VARCHAR, citation VARCHAR);
CREATE TABLE cag_figures (figure_id VARCHAR, number INTEGER, caption VARCHAR, page INTEGER, image_file VARCHAR, width INTEGER, height INTEGER,
  commune_id VARCHAR, site_ids VARCHAR, confidence VARCHAR);
CREATE TABLE site_altitudes (site_id VARCHAR PRIMARY KEY, altitude_m DOUBLE, origine VARCHAR, precision_loc VARCHAR, latitude DOUBLE, longitude DOUBLE);
CREATE TABLE cag_matches (site_id VARCHAR, source VARCHAR, file VARCHAR, row VARCHAR, ref_id VARCHAR, lieu_dit VARCHAR, periode VARCHAR,
  type VARCHAR, matched_on VARCHAR, period_overlap BOOLEAN, statut VARCHAR);
";

const VIEWS: &str = "
CREATE VIEW sites_with_phases AS SELECT s.site_id, s.nom_site, s.commune, s.pays, s.region_admin, s.x_l93, s.y_l93, s.precision_loc,
  s.type_site, s.description, s.surface_m2, s.altitude_m, p.phase_id, p.periode, p.sous_periode, p.datation_debut, p.datation_fin
  FROM sites s LEFT JOIN phases p ON s.site_id = p.site_id;
CREATE VIEW sites_geojson AS SELECT s.site_id, s.nom_site, s.commune, s.pays, s.region_admin, s.x_l93, s.y_l93, s.precision_loc,
  s.type_site, s.description, s.surface_m2, s.altitude_m, p.periode, p.sous_periode,
  (SELECT COUNT(*) FROM sources src WHERE src.site_id = s.site_id) AS sources_count
  FROM sites s LEFT JOIN phases p ON s.site_id = p.site_id WHERE s.x_l93 IS NOT NULL AND s.y_l93 IS NOT NULL;
";

fn opt_s(v: &Value) -> Option<String> {
    v.as_str().filter(|s| !s.is_empty()).map(String::from)
}
fn opt_i(s: &str) -> Option<i64> {
    s.trim().parse().ok()
}

fn main() -> Result<()> {
    let a = Args::parse();
    let ds = data::load(&a.out, &a.arkeogis)?;

    // sauvegarde de l'ancienne base (une seule fois) puis recréation
    let backup = a.db.with_extension("duckdb.before-cag67");
    let merge_src = if a.db.exists() && !a.no_merge {
        if !backup.exists() {
            std::fs::copy(&a.db, &backup)?;
            println!("Sauvegarde : {}", backup.display());
        }
        Some(backup.clone())
    } else {
        None
    };
    if a.db.exists() {
        std::fs::remove_file(&a.db)?;
    }
    if let Some(p) = a.db.parent() {
        std::fs::create_dir_all(p)?;
    }
    let conn = Connection::open(&a.db).context("ouverture de la base DuckDB")?;
    conn.execute_batch(DDL)?;

    let mut raw_offset = 0i64;
    if let Some(old) = &merge_src {
        conn.execute_batch(&format!("ATTACH '{}' AS old (READ_ONLY)", old.display()))?;
        conn.execute_batch(
            "INSERT INTO sites SELECT * FROM old.sites WHERE site_id NOT LIKE 'CAG67-%';
             INSERT INTO phases SELECT * FROM old.phases WHERE site_id NOT LIKE 'CAG67-%';
             INSERT INTO sources SELECT * FROM old.sources WHERE site_id NOT LIKE 'CAG67-%';
             INSERT INTO raw_records SELECT * FROM old.raw_records WHERE extraction_method IS DISTINCT FROM 'cag-extract-rs';",
        )?;
        raw_offset = conn.query_row("SELECT COALESCE(MAX(id), -1) + 1 FROM raw_records", [], |r| r.get::<_, i64>(0))?;
        conn.execute_batch("DETACH old")?;
        let (s, p, so, rr): (i64, i64, i64, i64) = conn.query_row(
            "SELECT (SELECT COUNT(*) FROM sites), (SELECT COUNT(*) FROM phases), (SELECT COUNT(*) FROM sources), (SELECT COUNT(*) FROM raw_records)",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )?;
        println!("Lignes reprises de l'ancienne base : {s} sites, {p} phases, {so} sources, {rr} raw_records");
    }

    conn.execute_batch("BEGIN")?;
    let in_scope = |s: &data::Site| a.scope == "all" || s.iron_age;
    let ts = "CURRENT_TIMESTAMP";
    let mut ins_site = conn.prepare(&format!("INSERT INTO sites VALUES (?,?,[],?,?,?,?,?,?,?,?,?,?,NULL,?,?,?,{ts},{ts})"))?;
    let mut ins_phase = conn.prepare(&format!("INSERT OR IGNORE INTO phases VALUES (?,?,?,?,?,?,?,{ts},{ts})"))?;
    let mut ins_src = conn.prepare(&format!("INSERT OR IGNORE INTO sources VALUES (?,?,?,?,NULL,NULL,NULL,?,NULL,{ts})"))?;
    let mut ins_raw = conn.prepare("INSERT INTO raw_records VALUES (?,?,?,?,?,?,?,?,?,?,NULL,?)")?;
    let mut ins_cag = conn.prepare("INSERT INTO cag_sites VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")?;
    let mut ins_art = conn.prepare("INSERT INTO cag_artefacts VALUES (?,?,?,?,?)")?;
    let mut ins_match = conn.prepare("INSERT INTO cag_matches VALUES (?,?,?,?,?,?,?,?,?,?,?)")?;
    let (mut n_sites, mut n_raw) = (0, 0);

    for s in &ds.sites {
        let scope = in_scope(s);
        let id = s.app_id();
        let (x, y) = match (s.lon, s.lat) {
            (Some(lo), Some(la)) => {
                let (x, y) = geo::wgs84_to_l93(lo, la);
                (Some(x.round()), Some(y.round()))
            }
            _ => (None, None),
        };
        let precision = if s.lat.is_none() { "approximatif" } else if s.centroid { "centroïde" } else { "exact" };
        let comment = format!(
            "CAG 67/1 p. {}{} — {} {} — confiance {} — {} — {}",
            s.page_start, if s.page_end != s.page_start { format!("-{}", s.page_end) } else { String::new() }, s.commune_id,
            match (s.index_star, &s.code) { (Some(i), Some(c)) => format!("{i}* ({c})"), (Some(i), None) => format!("{i}*"), (None, Some(c)) => format!("({c})"), _ => String::new() },
            vocab::niveau_confiance(&s.confidence), s.duplicate_status, s.coordinate_origin
        );
        if scope {
            ins_site.execute(params![id, s.name, "FR", "Alsace", s.commune, x, y, s.lat, s.lon, precision, vocab::type_site(&s.site_type), s.text,
                // altitude du site uniquement quand le point est précis ; sinon c'est celle du centre de la commune (voir cag_sites)
                if precision == "exact" { s.altitude } else { None }, s.state, comment])?;
            n_sites += 1;
            let subs = vocab::sous_periodes(&s.date_site_texte);
            let mut labels: Vec<(String, Option<String>)> = vec![];
            for p in &s.periods {
                if p == "ROMAIN" && s.periods.iter().any(|q| q == "GALLO_ROMAIN") { continue; }
                let name = vocab::periode(p).to_string();
                let mine: Vec<_> = subs.iter().filter(|(per, _)| *per == name).collect();
                if mine.is_empty() { labels.push((name, None)); } else { for (_, sp) in mine { labels.push((name.clone(), Some(sp.clone()))); } }
            }
            if labels.is_empty() { labels.push(("indéterminé".to_string(), None)); }
            for (k, (per, sp)) in labels.iter().enumerate() {
                ins_phase.execute(params![format!("CAG67-{}-PH{}", s.id, k + 1), id, per, sp, s.date_site_debut, s.date_site_fin, "CAG 67/1 (texte de la notice)"])?;
            }
            let pages = if s.page_end != s.page_start { format!("{}-{}", s.page_start, s.page_end) } else { s.page_start.to_string() };
            ins_src.execute(params![format!("CAG67-{}-SRC0", s.id), id, format!("CAG Bas-Rhin.pdf, p. {pages}"), "publication", vocab::niveau_confiance(&s.confidence)])?;
            for (n, r) in s.references.iter().enumerate() {
                ins_src.execute(params![format!("CAG67-{}-SRC{}", s.id, n + 1), id, r, "bibliographie", "moyen"])?;
            }
            ins_raw.execute(params![
                raw_offset + n_raw, s.raw_text, s.commune, vocab::type_site(&s.site_type),
                s.periods.iter().map(|p| vocab::periode(p)).collect::<Vec<_>>().join(", "), s.lat, s.lon,
                "RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf", s.page_start, "cag-extract-rs", s.text
            ])?;
            n_raw += 1;
        }
        ins_cag.execute(params![
            id, s.id, s.commune_id, s.commune, s.name, s.seq, s.code, s.index_star, s.site_type, vocab::type_site(&s.site_type),
            s.periods.join(" | "), s.period_primary, s.iron_age, vocab::niveau_confiance(&s.confidence), s.page_start, s.page_end,
            s.lat, s.lon, precision, s.coordinate_origin, s.state, s.date_debut_fouille, s.date_pub_premiere, s.date_pub_derniere,
            s.date_site_texte, s.date_site_debut, s.date_site_fin, s.duplicate_status, s.artefacts.len() as i64, s.references.len() as i64,
            s.text, s.raw_text, s.metadata.to_string(), scope, s.altitude, s.altitude_origine
        ])?;
        for (name, n) in &s.artefacts {
            let (cat, term) = name.split_once('/').unwrap_or(("", name));
            ins_art.execute(params![id, name, cat, term, n])?;
        }
        for m in &s.matches {
            ins_match.execute(params![id, opt_s(&m["source"]), opt_s(&m["file"]), m["row"].to_string(), opt_s(&m["ref_id"]), opt_s(&m["ref_lieu_dit"]),
                opt_s(&m["ref_period"]), opt_s(&m["ref_type"]), opt_s(&m["matched_on"]), m["period_overlap"].as_bool(), s.duplicate_status])?;
        }
    }

    let mut ins_com = conn.prepare("INSERT INTO cag_communes VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")?;
    for c in &ds.communes {
        ins_com.execute(params![opt_s(&c["id"]), c["number"].as_i64(), opt_s(&c["name"]), opt_s(&c["note"]), c["area_ha"].as_i64(), opt_s(&c["alt_raw"]),
            c["alt_min_m"].as_i64(), c["alt_max_m"].as_i64(), opt_s(&c["intro_text"]), c["source"]["page_start"].as_i64(), c["source"]["page_end"].as_i64(), c["site_count"].as_i64()])?;
    }
    let mut ins_idx = conn.prepare("INSERT INTO cag_index VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")?;
    for r in &ds.index_rows {
        let g = |k: &str| r.get(k).cloned().unwrap_or_default();
        let sid = g("site_id");
        ins_idx.execute(params![g("section"), g("theme"), g("sous_theme"), g("term"), g("term_base"), g("qualifier"), g("commune_id"), opt_i(&g("star")),
            if sid.is_empty() { None } else { Some(format!("CAG67-{sid}")) }, g("tab"), g("incertain"), g("plage"), opt_i(&g("page"))])?;
    }
    let mut ins_bib = conn.prepare("INSERT INTO cag_bibliography VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")?;
    for b in &ds.bibliography {
        ins_bib.execute(params![opt_s(&b["id"]), opt_s(&b["authors_raw"]), opt_s(&b["year"]), b["year_first"].as_i64(), opt_s(&b["title"]), opt_s(&b["in_source"]),
            opt_s(&b["journal_sigle"]), opt_s(&b["volume"]), opt_s(&b["pages"]), opt_s(&b["section"]), opt_s(&b["citation"]), b["n_citations"].as_i64()])?;
    }
    let mut ins_cit = conn.prepare("INSERT INTO cag_citations VALUES (?,?,?,?,?,?,?,?)")?;
    for c in &ds.citations {
        ins_cit.execute(params![c["site_id"].as_str().map(|s| format!("CAG67-{s}")), opt_s(&c["bib_id"]), opt_s(&c["kind"]),
            c["authors"].as_array().map(|a| a.iter().filter_map(|x| x.as_str()).collect::<Vec<_>>().join(", ")), opt_s(&c["year"]),
            opt_s(&c["pages"]), opt_s(&c["raw"]), opt_s(&c["citation"])])?;
    }
    let mut ins_fig = conn.prepare("INSERT INTO cag_figures VALUES (?,?,?,?,?,?,?,?,?,?)")?;
    for f in &ds.figures {
        ins_fig.execute(params![opt_s(&f["id"]), f["number"].as_i64(), opt_s(&f["caption"]), f["page"].as_i64(), opt_s(&f["image_file"]), f["width"].as_i64(),
            f["height"].as_i64(), opt_s(&f["commune_id"]),
            f["site_ids"].as_array().map(|a| a.iter().filter_map(|x| x.as_str()).map(|s| format!("CAG67-{s}")).collect::<Vec<_>>().join(" | ")), opt_s(&f["confidence"])])?;
    }
    drop((ins_site, ins_phase, ins_src, ins_raw, ins_cag, ins_art, ins_match, ins_com, ins_idx, ins_bib, ins_cit, ins_fig));
    conn.execute_batch("COMMIT")?;

    // ---- altitudes IGN (RGE ALTI) : toutes les lignes dans site_altitudes ; sites.altitude_m seulement pour les points précis
    let alt_path = a.out.join("altitudes_ign.json");
    let alts: std::collections::HashMap<String, Option<f64>> = if alt_path.exists() {
        serde_json::from_str(&std::fs::read_to_string(&alt_path)?)?
    } else {
        Default::default()
    };
    let key = |lon: f64, lat: f64| format!("{},{}", (lon * 1e5).round() / 1e5, (lat * 1e5).round() / 1e5);
    let old_sites: Vec<(String, Option<f64>, Option<f64>, Option<String>)> = {
        let mut st = conn.prepare("SELECT site_id, latitude, longitude, precision_loc FROM sites WHERE site_id NOT LIKE 'CAG67-%'")?;
        let rows = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?;
        rows.collect::<std::result::Result<_, _>>()?
    };
    conn.execute_batch("BEGIN")?;
    let mut ins_alt = conn.prepare("INSERT INTO site_altitudes VALUES (?,?,?,?,?,?)")?;
    let mut upd = conn.prepare("UPDATE sites SET altitude_m = ? WHERE site_id = ? AND altitude_m IS NULL")?;
    let (mut n_old, mut n_old_exact) = (0, 0);
    for (id, lat, lon, prec) in &old_sites {
        let z = match (lon, lat) { (Some(lo), Some(la)) => alts.get(&key(*lo, *la)).copied().flatten(), _ => None };
        let Some(z) = z else { continue };
        let exact = prec.as_deref() == Some("exact");
        let origine = if exact { "IGN RGE ALTI au point du site" } else { "IGN RGE ALTI au centre de la commune (altitude de la commune, pas du site)" };
        ins_alt.execute(params![id, z, origine, prec, lat, lon])?;
        n_old += 1;
        if exact { upd.execute(params![z, id])?; n_old_exact += 1; }
    }
    for s in &ds.sites {
        if let Some(z) = s.altitude {
            ins_alt.execute(params![s.app_id(), z, s.altitude_origine, if s.lat.is_none() { "approximatif" } else if s.centroid { "centroïde" } else { "exact" }, s.lat, s.lon])?;
        }
    }
    drop((ins_alt, upd));
    conn.execute_batch("COMMIT")?;
    println!("Altitudes IGN : {n_old} anciens sites ({n_old_exact} points précis écrits dans sites.altitude_m) + CAG");
    conn.execute_batch(VIEWS)?;

    println!("Base DuckDB : {}", a.db.display());
    for t in ["sites", "phases", "sources", "raw_records", "cag_sites", "cag_communes", "cag_artefacts", "cag_index", "cag_bibliography", "cag_citations", "cag_figures", "cag_matches"] {
        let n: i64 = conn.query_row(&format!("SELECT COUNT(*) FROM {t}"), [], |r| r.get(0))?;
        println!("  {t:<18} {n}");
    }
    println!("  sites CAG dans l'application : {n_sites} (portée « {} »)", a.scope);
    Ok(())
}
