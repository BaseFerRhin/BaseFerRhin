mod images;
mod layout;
mod model;
mod normalize;
mod split;

use anyhow::Result;
use clap::Parser;
use model::*;
use serde::Serialize;
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::PathBuf;

#[derive(Parser)]
#[command(about = "Extrait communes, sites, images et légendes du PDF CAG 67/1 Bas-Rhin")]
struct Args {
    #[arg(long, default_value = "RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf")]
    pdf: PathBuf,
    #[arg(long, default_value = "data/cag67")]
    out: PathBuf,
    /// Rejouer depuis un lines.jsonl existant au lieu du PDF (texte seulement, pas d'images)
    #[arg(long)]
    from_lines: Option<PathBuf>,
    /// Première page (1-based)
    #[arg(long, default_value_t = 1)]
    first: u32,
    /// Dernière page (défaut : dernière du PDF)
    #[arg(long)]
    last: Option<u32>,
    /// Ne pas extraire les images
    #[arg(long)]
    no_images: bool,
}

fn write_jsonl<T: Serialize>(path: PathBuf, items: &[T]) -> Result<()> {
    let mut w = BufWriter::new(File::create(path)?);
    for it in items {
        serde_json::to_writer(&mut w, it)?;
        w.write_all(b"\n")?;
    }
    Ok(())
}

fn resolve_commune(c: &split::Caption) -> (String, &'static str) {
    let low = c.text.to_lowercase();
    match c.candidates.iter().find(|(_, n)| low.contains(&n.to_lowercase())) {
        Some((id, _)) => (id.clone(), "HIGH"),
        None => (c.candidates.first().map(|x| x.0.clone()).unwrap_or(c.commune_at.clone()), "MEDIUM"),
    }
}

fn main() -> Result<()> {
    let a = Args::parse();
    fs::create_dir_all(a.out.join("images"))?;
    let tmp = a.out.join("tmp");
    fs::create_dir_all(&tmp)?;
    let file = a.pdf.file_name().unwrap().to_string_lossy().to_string();
    let pages = if let Some(p) = &a.from_lines {
        eprintln!("Relecture des lignes brutes {}…", p.display());
        layout::read_lines_jsonl(p)?
    } else {
        let last = match a.last {
            Some(l) => l,
            None => layout::page_count(&a.pdf)?,
        };
        eprintln!("Lecture du texte, pages {}-{}…", a.first, last);
        layout::read_pages(&a.pdf, a.first, last, &tmp)?
    };
    let mut authority = std::collections::HashMap::new();
    if let Ok(csv) = fs::read_to_string(a.out.join("index_communes.csv")) {
        for line in csv.lines().skip(1) {
            let f: Vec<&str> = line.trim_start_matches('\u{feff}').split(';').collect();
            if f.len() >= 3 {
                if let Ok(n) = f[0].trim().parse::<u32>() {
                    authority.insert(n, f[2].trim().to_string());
                }
            }
        }
    }
    eprintln!("{} communes dans l'index (autorité pour les titres déformés)", authority.len());
    let mut parsed = split::parse(&pages, &file, &authority);
    eprintln!("{} communes, {} sites", parsed.communes.len(), parsed.sites.len());

    let mut figures: Vec<Figure> = vec![];
    let mut image_count = 0usize;
    if let (false, Some(p0), Some(p1)) = (a.no_images || a.from_lines.is_some(), parsed.first_page, parsed.last_page) {
        eprintln!("Images, pages {p0}-{p1}…");
        let list = images::list(&a.pdf, p0, p1)?;
        let mut pages_with: Vec<u32> = list.iter().filter(|i| i.kind == "image" && i.width >= 100 && i.height >= 100).map(|i| i.page).collect();
        pages_with.dedup();
        for pg in pages_with {
            let infos: Vec<&images::ImageInfo> = list.iter().filter(|i| i.page == pg).collect();
            let mut files = images::extract_page(&a.pdf, pg, &tmp, &["-all"])?;
            if files.iter().any(|f| matches!(f.extension().and_then(|e| e.to_str()), Some("ccitt" | "jb2e" | "jb2g"))) {
                files = images::extract_page(&a.pdf, pg, &tmp, &["-png"])?;
            }
            let kept: Vec<(&images::ImageInfo, &std::path::PathBuf)> = infos
                .iter()
                .zip(files.iter())
                .filter(|(i, _)| i.kind == "image" && i.width >= 100 && i.height >= 100)
                .map(|(i, f)| (*i, f))
                .collect();
            let caps: Vec<&split::Caption> = parsed.captions.iter().filter(|c| c.page == pg).collect();
            // Associer légendes aux images : en ordre si même nombre, sinon à la plus grande image
            let mut cap_for: Vec<Option<&split::Caption>> = vec![None; kept.len()];
            if caps.len() == kept.len() {
                for (k, c) in caps.iter().enumerate() {
                    cap_for[k] = Some(c);
                }
            } else if !caps.is_empty() && !kept.is_empty() {
                let big = kept.iter().enumerate().max_by_key(|(_, (i, _))| i.width * i.height).map(|(k, _)| k).unwrap();
                cap_for[big] = Some(caps[0]);
            }
            for (k, (info, f)) in kept.iter().enumerate() {
                let ext = f.extension().and_then(|e| e.to_str()).unwrap_or("bin");
                let name = format!("p{:03}_i{:02}.{}", pg, k, ext);
                fs::copy(f, a.out.join("images").join(&name))?;
                image_count += 1;
                let cap = cap_for[k];
                let (commune_id, conf) = match cap {
                    Some(c) => {
                        let (id, conf) = resolve_commune(c);
                        (Some(id), conf)
                    }
                    None => (
                        pages.iter().find(|p| p.number == pg).and_then(|_| {
                            parsed.communes.iter().rev().find(|c| c.source.page_start <= pg).map(|c| c.id.clone())
                        }),
                        "LOW",
                    ),
                };
                figures.push(Figure {
                    id: match cap {
                        Some(c) => format!("fig-{:03}", c.number),
                        None => format!("img-p{:03}-{:02}", pg, k),
                    },
                    number: cap.map(|c| c.number),
                    caption: cap.map(|c| c.text.clone()),
                    page: pg,
                    image_file: Some(format!("images/{name}")),
                    width: Some(info.width),
                    height: Some(info.height),
                    commune_id,
                    site_ids: vec![],
                    confidence: conf.to_string(),
                });
            }
            // Légendes sans image extraite (figure vectorielle) : conservées sans fichier
            for c in &caps {
                if !figures.iter().any(|f| f.number == Some(c.number)) {
                    figures.push(Figure {
                        id: format!("fig-{:03}", c.number), number: Some(c.number), caption: Some(c.text.clone()),
                        page: pg, image_file: None, width: None, height: None,
                        commune_id: Some(resolve_commune(c).0), site_ids: vec![], confidence: "LOW".into(),
                    });
                }
            }
        }
    }
    // Légendes sur pages sans image
    for c in &parsed.captions {
        if !figures.iter().any(|f| f.number == Some(c.number)) {
            figures.push(Figure {
                id: format!("fig-{:03}", c.number), number: Some(c.number), caption: Some(c.text.clone()),
                page: c.page, image_file: None, width: None, height: None,
                commune_id: Some(resolve_commune(c).0), site_ids: vec![], confidence: "LOW".into(),
            });
        }
    }

    let mut seen = std::collections::HashSet::new();
    for f in figures.iter_mut() {
        if !seen.insert(f.id.clone()) {
            f.id = format!("{}-p{:03}", f.id, f.page);
            seen.insert(f.id.clone());
        }
    }

    // Lien figure <-> site (citation « fig. NN » dans le texte du site, même commune)
    for f in figures.iter_mut() {
        if let Some(n) = f.number {
            for s in parsed.sites.iter_mut() {
                if Some(&s.commune_id) == f.commune_id.as_ref() && s.figure_refs.contains(&n) {
                    s.figure_ids.push(f.id.clone());
                    f.site_ids.push(s.id.clone());
                }
            }
        }
    }

    write_jsonl(a.out.join("communes.jsonl"), &parsed.communes)?;
    write_jsonl(a.out.join("sites.jsonl"), &parsed.sites)?;
    write_jsonl(a.out.join("figures.jsonl"), &figures)?;
    if a.from_lines.is_none() {
        write_jsonl(a.out.join("lines.jsonl"), &parsed.raw_lines)?;
    }

    let empty = parsed.communes.iter().filter(|c| c.site_count == 0).count();
    let iron = parsed.sites.iter().filter(|s| s.iron_age).count();
    let report = serde_json::json!({
        "pdf": file,
        "pages": { "first": parsed.first_page, "last": parsed.last_page, "index_start": parsed.index_start },
        "communes": parsed.communes.len(),
        "communes_without_site": empty,
        "sites": parsed.sites.len(),
        "sites_iron_age": iron,
        "figures": figures.len(),
        "raw_lines": parsed.raw_lines.len(),
        "images_written": image_count,
        "anomalies_count": parsed.anomalies.len(),
        "anomalies": parsed.anomalies,
    });
    fs::write(a.out.join("report.json"), serde_json::to_string_pretty(&report)?)?;
    let _ = fs::remove_dir_all(&tmp);
    eprintln!("Terminé : {} communes, {} sites, {} figures, {} anomalies", parsed.communes.len(), parsed.sites.len(), figures.len(), parsed.anomalies.len());
    Ok(())
}
