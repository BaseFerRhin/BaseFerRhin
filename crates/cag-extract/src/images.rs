//! Extraction des images embarquées via `pdfimages` (poppler), sans ré-encodage JPEG.
use anyhow::{Context, Result};
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone)]
pub struct ImageInfo {
    pub page: u32,

    pub kind: String,
    pub width: u32,
    pub height: u32,
}

pub fn list(pdf: &Path, first: u32, last: u32) -> Result<Vec<ImageInfo>> {
    let out = Command::new("pdfimages")
        .args(["-list", "-f", &first.to_string(), "-l", &last.to_string()])
        .arg(pdf)
        .output()
        .context("pdfimages introuvable (poppler)")?;
    let s = String::from_utf8_lossy(&out.stdout);
    let mut res: Vec<ImageInfo> = vec![];
    for l in s.lines().skip(2) {
        let f: Vec<&str> = l.split_whitespace().collect();
        if f.len() < 5 {
            continue;
        }
        let (Ok(page), Ok(w), Ok(h)) = (f[0].parse::<u32>(), f[3].parse::<u32>(), f[4].parse::<u32>()) else { continue };
        
        res.push(ImageInfo { page, kind: f[2].to_string(), width: w, height: h });
    }
    Ok(res)
}

/// Extrait les images d'une page ; retourne les fichiers produits triés par rang.
pub fn extract_page(pdf: &Path, page: u32, tmp: &Path, extra: &[&str]) -> Result<Vec<PathBuf>> {
    let dir = tmp.join(format!("pg{page}"));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir)?;
    let mut cmd = Command::new("pdfimages");
    cmd.args(["-p", "-f", &page.to_string(), "-l", &page.to_string()]).args(extra).arg(pdf).arg(dir.join("i"));
    cmd.status()?;
    let mut files: Vec<PathBuf> = std::fs::read_dir(&dir)?.filter_map(|e| e.ok()).map(|e| e.path()).collect();
    files.sort();
    Ok(files)
}
