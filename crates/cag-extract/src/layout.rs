//! Lecture de la couche texte via `pdftotext -bbox-layout` (poppler).
use anyhow::{bail, Context, Result};
use regex::Regex;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone)]
pub struct Line {
    pub x0: f32,
    pub y0: f32,
    pub x1: f32,
    pub y1: f32,
    pub text: String,
}

impl Line {
    pub fn height(&self) -> f32 {
        self.y1 - self.y0
    }
}

#[derive(Debug)]
pub struct Page {
    pub number: u32,
    pub width: f32,
    pub height: f32,
    pub lines: Vec<Line>,
}

fn unescape(s: &str) -> String {
    s.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&amp;", "&")
}

pub fn page_count(pdf: &Path) -> Result<u32> {
    let out = Command::new("pdfinfo").arg(pdf).output().context("pdfinfo introuvable (poppler)")?;
    let s = String::from_utf8_lossy(&out.stdout);
    for l in s.lines() {
        if let Some(v) = l.strip_prefix("Pages:") {
            return Ok(v.trim().parse()?);
        }
    }
    bail!("nombre de pages introuvable")
}

pub fn read_pages(pdf: &Path, first: u32, last: u32, tmp: &Path) -> Result<Vec<Page>> {
    let xml = tmp.join("bbox.html");
    let st = Command::new("pdftotext")
        .args(["-f", &first.to_string(), "-l", &last.to_string(), "-bbox-layout"])
        .arg(pdf)
        .arg(&xml)
        .status()
        .context("pdftotext introuvable (poppler)")?;
    if !st.success() {
        bail!("pdftotext a échoué");
    }
    let data = std::fs::read_to_string(&xml)?;
    parse(&data, first)
}

pub fn parse(data: &str, first: u32) -> Result<Vec<Page>> {
    let page_re = Regex::new(r#"<page width="([\d.]+)" height="([\d.]+)">"#)?;
    let line_re = Regex::new(
        r#"(?s)<line xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</line>"#,
    )?;
    let word_re = Regex::new(r">([^<]*)</word>")?;
    let starts: Vec<_> = page_re.captures_iter(data).map(|c| {
        let m = c.get(0).unwrap();
        (m.start(), m.end(), c[1].parse::<f32>().unwrap_or(0.0), c[2].parse::<f32>().unwrap_or(0.0))
    }).collect();
    let mut pages = Vec::new();
    for (i, (_, end, w, h)) in starts.iter().enumerate() {
        let stop = starts.get(i + 1).map(|s| s.0).unwrap_or(data.len());
        let chunk = &data[*end..stop];
        let mut lines = Vec::new();
        for c in line_re.captures_iter(chunk) {
            let words: Vec<String> =
                word_re.captures_iter(&c[5]).map(|m| unescape(&m[1])).collect();
            let text = words.join(" ");
            if text.trim().is_empty() {
                continue;
            }
            lines.push(Line {
                x0: c[1].parse()?,
                y0: c[2].parse()?,
                x1: c[3].parse()?,
                y1: c[4].parse()?,
                text,
            });
        }
        pages.push(Page { number: first + i as u32, width: *w, height: *h, lines });
    }
    Ok(pages)
}

/// Rejoue l'extraction depuis `lines.jsonl` (lignes brutes déjà lues), sans le PDF.
/// Largeur et hauteur de page ne sont pas dans ce fichier : elles sont fixées à celles du volume.
pub fn read_lines_jsonl(path: &Path) -> Result<Vec<Page>> {
    #[derive(serde::Deserialize)]
    struct Raw {
        page: u32,
        x0: f32,
        y0: f32,
        x1: f32,
        y1: f32,
        text: String,
    }
    const WIDTH: f32 = 637.3;
    const HEIGHT: f32 = 907.0;
    let mut by_page: std::collections::BTreeMap<u32, Vec<Line>> = Default::default();
    for l in std::fs::read_to_string(path)?.lines() {
        let r: Raw = serde_json::from_str(l)?;
        by_page.entry(r.page).or_default().push(Line { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, text: r.text });
    }
    Ok(by_page.into_iter().map(|(number, lines)| Page { number, width: WIDTH, height: HEIGHT, lines }).collect())
}

/// Lignes de corps de page dans l'ordre de lecture (colonne gauche puis droite),
/// sans en-tête ni numéro de page.
pub fn reading_order(p: &Page) -> Vec<Line> {
    let mid = p.width / 2.0;
    let mut body: Vec<Line> = p
        .lines
        .iter()
        .filter(|l| {
            let header = l.y0 < 65.0;
            let digits = !l.text.is_empty() && l.text.trim().chars().all(|c| c.is_ascii_digit());
            // Le folio imprimé tombe à ~70 pt du bas : le seuil de 45 pt le laissait passer dans
            // le corps du texte (426 notices polluées). On le reconnaît aussi à sa valeur.
            let is_page_number = l.text.trim().parse::<u32>() == Ok(p.number) && l.y0 > 0.8 * p.height;
            let folio = digits && (l.y1 > p.height - 45.0 || is_page_number);
            !header && !folio
        })
        .cloned()
        .collect();
    let col = |l: &Line| -> u8 {
        let full = (l.x1 - l.x0) > 0.6 * p.width;
        if full || l.x0 < mid - 5.0 { 0 } else { 1 }
    };
    body.sort_by(|a, b| {
        col(a).cmp(&col(b)).then(a.y0.partial_cmp(&b.y0).unwrap_or(std::cmp::Ordering::Equal))
    });
    body
}
