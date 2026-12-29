//! Découpage communes / sites / légendes à partir des lignes ordonnées.
use crate::layout::{reading_order, Line, Page};
use crate::model::*;
use crate::normalize;
use regex::Regex;

pub struct Caption {
    pub page: u32,
    pub number: u32,
    pub text: String,
    pub commune_at: String,
    pub candidates: Vec<(String, String)>, // (commune_id, nom) actives sur la page
}

pub struct Parsed {
    pub communes: Vec<Commune>,
    pub sites: Vec<Site>,
    pub captions: Vec<Caption>,
    pub raw_lines: Vec<RawLine>,
    pub anomalies: Vec<String>,
    pub index_start: Option<u32>,
    pub first_page: Option<u32>,
    pub last_page: Option<u32>,
}

struct OpenSite {
    commune_idx: usize,
    seq: u32,
    codes: Vec<String>,
    star: Option<u32>,
    lines: Vec<String>,
    raw: Vec<String>,
    p0: u32,
    p1: u32,
}

/// Un ou plusieurs numéros officiels entre parenthèses : `(001)`, `(006 AH)`, `(001, 002)`, `(002) et (003)`.
const CODE: &str = r"\d{3}(?: ?[A-Z]{1,3})?";

pub fn split_codes(s: &str) -> Vec<String> {
    Regex::new(CODE).unwrap().find_iter(s).map(|m| m.as_str().to_string()).collect()
}

/// Découpe une notice aux numéros `(NNN)` qui ouvrent une phrase. Un renvoi au milieu d'une phrase
/// (« la nécropole du Kreutzstücker (003) ») n'ouvre rien.
pub fn split_parts(text: &str) -> Vec<Part> {
    let re = Regex::new(&format!(r"\(((?:{CODE})(?:\s*(?:,|;|-|à|et)\s*{CODE})*)\)\s*-?\s*(?:[A-ZÀ-ÝŒ«]|$)")).unwrap();
    let mut cuts: Vec<(usize, usize, Vec<String>)> = vec![];
    for c in re.captures_iter(text) {
        let start = c.get(0).unwrap().start();
        let before = text[..start].trim_end().trim_end_matches(['-', '–', '−']).trim_end();
        let opens = before.is_empty() || before.ends_with(['.', ']', ')', ':', ',', ';', 'ﬁ', '»', '!', '?']);
        if opens {
            let body = c.get(1).unwrap().end() + 1;
            cuts.push((start, body, split_codes(&c[1])));
        }
    }
    cuts.iter()
        .enumerate()
        .map(|(i, (_, body, codes))| Part {
            codes: codes.clone(),
            text: text[*body..cuts.get(i + 1).map(|n| n.0).unwrap_or(text.len())].trim().to_string(),
        })
        .collect()
}

const KEEP_HYPHEN: &[&str] = &["gallo", "post", "anglo", "franco"];

pub fn join_lines(lines: &[String]) -> String {
    let mut out = String::new();
    for l in lines {
        let l = l.trim();
        if out.is_empty() {
            out.push_str(l);
            continue;
        }
        if out.ends_with('-') {
            let next_lower = l.chars().next().map(|c| c.is_lowercase()).unwrap_or(false);
            let prefix: String = out[..out.len() - 1]
                .chars()
                .rev()
                .take_while(|c| c.is_alphabetic())
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect();
            if next_lower && !KEEP_HYPHEN.contains(&prefix.to_lowercase().as_str()) {
                out.pop();
            }
            out.push_str(l);
        } else {
            out.push(' ');
            out.push_str(l);
        }
    }
    out
}

type Title = (String, Option<String>, Option<u32>, Option<String>, Option<u32>, Option<u32>);

fn parse_title(t: &str, re_area: &Regex, re_num: &Regex) -> Title {
    let cut = [t.find(" ("), t.find(". "), t.find(" [")].into_iter().flatten().min();
    let (name, rest) = match cut {
        Some(i) => (t[..i].trim().to_string(), t[i..].trim_start_matches(['.', ' ']).to_string()),
        None => (t.trim().to_string(), String::new()),
    };
    let area = if rest.starts_with('(') { re_area.captures(&rest) } else { None }
        .and_then(|c| c[1].replace(char::is_whitespace, "").parse().ok());
    let alt_raw = rest
        .split("alt.")
        .nth(1)
        .map(|s| s.split(')').next().unwrap_or(s).trim().to_string());
    let nums: Vec<u32> = alt_raw
        .as_deref()
        .map(|s| re_num.find_iter(s).filter_map(|m| m.as_str().parse().ok()).collect())
        .unwrap_or_default();
    let note = if area.is_some() {
        rest.split_once(')').map(|x| x.1.trim().to_string()).filter(|x| !x.is_empty())
    } else if rest.is_empty() {
        None
    } else {
        Some(rest)
    };
    (name, note, area, alt_raw, nums.first().copied(), nums.last().copied())
}

fn flush(open: &mut Option<OpenSite>, out: &mut Parsed, file: &str, re_figref: &Regex) {
    if let Some(o) = open.take() {
        let c = &out.communes[o.commune_idx];
        let text = join_lines(&o.lines);
        let mut refs: Vec<u32> = re_figref.captures_iter(&text).filter_map(|m| m[1].parse().ok()).collect();
        refs.sort();
        refs.dedup();
        let periods = normalize::periods(&text);
        let (st, n) = normalize::site_type(&text);
        let conf = normalize::confidence(&st, n, &periods).to_string();
        let (iron, why) = normalize::iron_status(&text, &periods);
        let site = Site {
            id: format!("{}-{:03}", c.id, o.seq),
            commune_id: c.id.clone(),
            commune_name: c.name.clone(),
            seq: o.seq,
            code: o.codes.first().cloned(),
            parts: split_parts(&text),
            codes: o.codes,
            index_star: o.star,
            line_count: o.raw.len(),
            text_raw: o.raw.join("\n"),
            text,
            figure_refs: refs,
            figure_ids: vec![],
            period_primary: normalize::primary(&periods),
            periods,
            iron_age: matches!(iron, "LU" | "PROTOHISTOIRE"),
            iron_status: iron.to_string(),
            iron_reason: why.map(String::from),
            site_type: st,
            confidence: conf,
            has_coordinates: false,
            source: Source { file: file.to_string(), page_start: o.p0, page_end: o.p1 },
        };
        out.sites.push(site);
    }
}

fn alnum(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).flat_map(|c| c.to_lowercase()).collect()
}

/// Titres de commune « letter-spacés » (`5 51 - W o l f i s h e i m`) ou répartis sur plusieurs lignes
/// (`175 -` / `Gumbrechtshof-` / …) : reconnus grâce au nom de l'index des communes, puis réécrits `NNN - Nom (…)`.
fn normalize_titles(lines: Vec<Line>, authority: &std::collections::HashMap<u32, String>, re_title: &Regex) -> Vec<Line> {
    if authority.is_empty() {
        return lines;
    }
    let re_num = Regex::new(r"^(\d{3})[-–—]").unwrap();
    let mut out: Vec<Line> = Vec::with_capacity(lines.len());
    let mut j = 0;
    while j < lines.len() {
        let l = &lines[j];
        if l.height() >= 13.0 && !re_title.is_match(l.text.trim()) {
            let compact: String = l.text.chars().filter(|c| !c.is_whitespace()).collect();
            if let Some(c) = re_num.captures(&compact) {
                let num: u32 = c[1].parse().unwrap();
                let pref = c.get(0).unwrap().end();
                if let Some(name) = authority.get(&num) {
                    let mut raw = vec![l.text.trim().to_string()];
                    let mut acc = compact.clone();
                    let mut k = j;
                    while k + 1 < lines.len()
                        && lines[k + 1].height() >= 13.0
                        && raw.len() < 4
                        && (alnum(&acc[pref..]).len() < 8 || raw.last().map(|r| r.trim_end().ends_with('-')).unwrap_or(false))
                    {
                        k += 1;
                        raw.push(lines[k].text.trim().to_string());
                        acc.extend(lines[k].text.chars().filter(|c| !c.is_whitespace()));
                    }
                    let want: String = alnum(name).chars().take(6).collect();
                    if alnum(&acc[pref..]).starts_with(&want) {
                        // partie « (S ha ; alt. …) » éventuelle, y compris sur la ligne suivante
                        let joined = raw.join(" ");
                        let mut tail = joined.find('(').map(|p| joined[p..].to_string()).unwrap_or_default();
                        if tail.contains('(') && !tail.contains(')') && k + 1 < lines.len() && lines[k + 1].height() < 13.0 {
                            k += 1;
                            tail.push(' ');
                            tail.push_str(lines[k].text.trim());
                        }
                        let text = format!("{:03} - {}{}", num, name, if tail.is_empty() { String::new() } else { format!(" {tail}") });
                        let mut merged = lines[j].clone();
                        merged.text = text;
                        merged.x1 = lines[k].x1.max(merged.x1);
                        merged.y1 = lines[j].y0 + lines[j].height();
                        out.push(merged);
                        j = k + 1;
                        continue;
                    }
                }
            }
        }
        out.push(lines[j].clone());
        j += 1;
    }
    out
}

fn raw_line(page: &Page, order: i64, l: &Line, kind: &str, cid: Option<&str>, sid: Option<&str>) -> RawLine {
    let full = (l.x1 - l.x0) > 0.6 * page.width;
    RawLine {
        page: page.number,
        order,
        column: if full || l.x0 < page.width / 2.0 - 5.0 { 0 } else { 1 },
        x0: l.x0,
        y0: l.y0,
        x1: l.x1,
        y1: l.y1,
        height: l.height(),
        kind: kind.to_string(),
        commune_id: cid.map(String::from),
        site_id: sid.map(String::from),
        text: l.text.clone(),
    }
}

pub fn parse(pages: &[Page], file: &str, authority: &std::collections::HashMap<u32, String>) -> Parsed {
    let re_title = Regex::new(r"^(\d{3})\s+[-–—]\s+([A-ZÀ-ÝŒ\[].*)$").unwrap();
    // Une liste de numéros n'est acceptée qu'après l'étoile `N*` : sans elle, le découpage (donc les
    // identifiants `67-CCC-RRR` déjà publiés) changerait. Ces cas sont repris par `split_parts`.
    let re_site = Regex::new(&format!(
        r"^(?:(\d+)\*\s*(?:((?:(?:et|,)?\s*\((?:{CODE})(?:\s*(?:,|;|-|à|et)\s*{CODE})*\)\s*)+))?|\(({CODE})\)\s*)?(.*)$"
    ))
    .unwrap();
    let re_fig = Regex::new(r"^Fig\.?\s*(\d+)\s*[-–—]?\s*(.*)$").unwrap();
    let re_figref = Regex::new(r"(?i)\bfig\.?\s*(\d+)").unwrap();
    let re_area = Regex::new(r"([\d\s]+)\s*ha").unwrap();
    let re_num = Regex::new(r"\d+").unwrap();

    let mut out = Parsed {
        communes: vec![],
        sites: vec![],
        captions: vec![],
        raw_lines: vec![],
        anomalies: vec![],
        index_start: None,
        first_page: None,
        last_page: None,
    };
    let mut intro: Vec<Vec<String>> = vec![];
    let mut cur_commune: Option<usize> = None;
    let mut open: Option<OpenSite> = None;
    let mut last_num: u32 = 0;
    let mut in_index = false;
    let mut last_star: u32 = 0;
    let mut seq: u32 = 0;

    for page in pages {
        let lines: Vec<Line> = normalize_titles(reading_order(page), authority, &re_title);
        if !in_index
            && page.lines.iter().any(|l| l.y0 < 65.0 && l.text.trim() == "Index")
        {
            flush(&mut open, &mut out, file, &re_figref);
            in_index = true;
            out.index_start = Some(page.number);
        }
        if in_index {
            for l in &page.lines {
                let hdr = l.y0 < 65.0;
                out.raw_lines.push(raw_line(page, if hdr { -1 } else { 0 }, l, if hdr { "header" } else { "index" }, None, None));
            }
            continue;
        }
        for l in &page.lines {
            if !lines.iter().any(|b| b.x0 == l.x0 && b.y0 == l.y0 && b.text == l.text) {
                let kind = if l.y0 < 65.0 { "header" } else { "footer" };
                out.raw_lines.push(raw_line(page, -1, l, kind, None, None));
            }
        }
        let mut candidates: Vec<(String, String)> = cur_commune
            .map(|i| (out.communes[i].id.clone(), out.communes[i].name.clone()))
            .into_iter()
            .collect();
        let mut page_has_content = false;
        let mut page_caps: Vec<(u32, String, String)> = vec![];
        let mut i = 0;
        while i < lines.len() {
            let l = &lines[i];
            let text = l.text.trim();
            let i0 = i;
            if l.height() >= 13.0 {
                if let Some(c) = re_title.captures(text) {
                    let num: u32 = c[1].parse().unwrap();
                    if num > last_num && (num <= last_num + 40 || num == 999) {
                        let mut full = text.to_string();
                        while full.contains('(')
                            && !full.contains(')')
                            && i + 1 < lines.len()
                            && lines[i + 1].height() < 13.0
                        {
                            i += 1;
                            full.push(' ');
                            full.push_str(lines[i].text.trim());
                        }
                        if full.contains('[') && !full.contains(']') && i + 1 < lines.len() {
                            i += 1;
                            full.push(' ');
                            full.push_str(lines[i].text.trim());
                        }
                        if full.contains("Rattach") && !full.contains(')') && i + 1 < lines.len() && lines[i + 1].text.starts_with("(n") {
                            i += 1;
                            full.push(' ');
                            full.push_str(lines[i].text.trim());
                        }
                        let body = re_title.captures(&full).map(|c| c[2].to_string()).unwrap_or(full.clone());
                        flush(&mut open, &mut out, file, &re_figref);
                        if num != last_num + 1 {
                            out.anomalies.push(format!(
                                "commune: saut de numérotation {} -> {} (p. {})",
                                last_num, num, page.number
                            ));
                        }
                        let (name, note, area, alt_raw, amin, amax) = parse_title(&body, &re_area, &re_num);
                        let id = format!("67-{:03}", num);
                        candidates.push((id.clone(), name.clone()));
                        out.communes.push(Commune {
                            id,
                            number: num,
                            name,
                            note,
                            area_ha: area,
                            alt_raw,
                            alt_min_m: amin,
                            alt_max_m: amax,
                            intro_text: String::new(),
                            site_count: 0,
                            source: Source { file: file.to_string(), page_start: page.number, page_end: page.number },
                        });
                        intro.push(vec![]);
                        cur_commune = Some(out.communes.len() - 1);
                        last_num = num;
                        last_star = 0;
                        seq = 0;
                        out.first_page.get_or_insert(page.number);
                        page_has_content = true;
                        let cid = out.communes.last().map(|c| c.id.clone());
                        for k in i0..=i {
                            out.raw_lines.push(raw_line(page, k as i64, &lines[k], "title", cid.as_deref(), None));
                        }
                        i += 1;
                        continue;
                    }
                }
            }
            let Some(ci) = cur_commune else {
                out.raw_lines.push(raw_line(page, i as i64, l, "front", None, None));
                i += 1;
                continue;
            };
            page_has_content = true;
            if l.height() < 10.3 {
                // Légende composée en lettres espacées (« Fi g . 2 0 5 - »)
                let compact: String = text.chars().filter(|c| !c.is_whitespace()).collect();
                let spaced = text.contains(" . ") && re_fig.is_match(&compact);
                if let Some(c) = re_fig.captures(if spaced { &compact } else { text }) {
                    let num: u32 = c[1].parse().unwrap();
                    let mut cap = vec![c[2].to_string()];
                    while i + 1 < lines.len()
                        && lines[i + 1].height() < 10.3
                        && (lines[i + 1].x0 - l.x0).abs() < 25.0
                        && (lines[i + 1].y0 - lines[i].y1) < 6.0
                    {
                        i += 1;
                        cap.push(lines[i].text.trim().to_string());
                    }
                    page_caps.push((num, join_lines(&cap), out.communes[ci].id.clone()));
                    let cid = out.communes[ci].id.clone();
                    for k in i0..=i {
                        out.raw_lines.push(raw_line(page, k as i64, &lines[k], "caption", Some(&cid), None));
                    }
                    i += 1;
                    continue;
                }
            }
            let new_para = i == 0 || l.y0 - lines[i - 1].y1 > 4.0 || l.y0 < lines[i - 1].y0;
            let site_cap = re_site.captures(text).filter(|c| {
                if !(c.get(1).is_some() || c.get(3).is_some()) {
                    return false;
                }
                match c.get(1) {
                    Some(m) => {
                        let star_ok = text[m.end() + 1..]
                            .chars()
                            .next()
                            .map(|ch| ch.is_whitespace() || ch == '(')
                            .unwrap_or(true);
                        let n: u32 = m.as_str().parse().unwrap_or(0);
                        star_ok && (new_para || n == last_star + 1)
                    }
                    None => new_para,
                }
            });
            if let Some(c) = site_cap {
                let star: Option<u32> = c.get(1).and_then(|m| m.as_str().parse().ok());
                flush(&mut open, &mut out, file, &re_figref);
                seq += 1;
                if let Some(st) = star {
                    if st != last_star + 1 {
                        out.anomalies.push(format!(
                            "{}: index {}* après {}* (p. {})",
                            out.communes[ci].id, st, last_star, page.number
                        ));
                    }
                    last_star = st;
                }
                open = Some(OpenSite {
                    commune_idx: ci,
                    seq,
                    codes: c.get(2).or(c.get(3)).map(|m| split_codes(m.as_str())).unwrap_or_default(),
                    star,
                    lines: vec![c[4].to_string()],
                    raw: vec![text.to_string()],
                    p0: page.number,
                    p1: page.number,
                });
            } else if let Some(o) = open.as_mut() {
                o.lines.push(text.to_string());
                o.raw.push(text.to_string());
                o.p1 = page.number;
            } else {
                intro[ci].push(text.to_string());
            }
            {
                let cid = out.communes[ci].id.clone();
                match open.as_ref() {
                    Some(o) => {
                        let sid = format!("{}-{:03}", cid, o.seq);
                        out.raw_lines.push(raw_line(page, i as i64, l, "site", Some(&cid), Some(&sid)));
                    }
                    None => out.raw_lines.push(raw_line(page, i as i64, l, "intro", Some(&cid), None)),
                }
            }
            out.communes[ci].source.page_end = page.number;
            i += 1;
        }
        if page_has_content {
            out.last_page = Some(page.number);
        }
        for (n, t, c) in page_caps {
            out.captions.push(Caption { page: page.number, number: n, text: t, commune_at: c, candidates: candidates.clone() });
        }
    }
    flush(&mut open, &mut out, file, &re_figref);
    for (i, c) in out.communes.iter_mut().enumerate() {
        c.intro_text = join_lines(&intro[i]);
    }
    let ids: Vec<String> = out.communes.iter().map(|c| c.id.clone()).collect();
    for (k, id) in ids.iter().enumerate() {
        out.communes[k].site_count = out.sites.iter().filter(|s| &s.commune_id == id).count();
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dehyphen() {
        let l = vec!["la ter-".to_string(), "rasse de lœss.".to_string(), "p. 53-".to_string(), "66".to_string()];
        assert_eq!(join_lines(&l), "la terrasse de lœss. p. 53-66");
    }
    #[test]
    fn keep_gallo() {
        let l = vec!["gallo-".to_string(), "romain".to_string()];
        assert_eq!(join_lines(&l), "gallo-romain");
    }

    #[test]
    fn numeros_multiples_et_lieux_internes() {
        assert_eq!(split_codes("(001, 002) et (003 AH)"), vec!["001", "002", "003 AH"]);
        let p = split_parts("Au sud, trois tumulus : E. Kurtz, 1985, p. 44. (011, 012) Aux lieux-dits Breitlach, rien.");
        assert_eq!(p.len(), 1);
        assert_eq!(p[0].codes, vec!["011", "012"]);
        assert!(p[0].text.starts_with("Aux lieux-dits"));
        assert!(split_parts("à rapprocher de la nécropole du Kreutzstücker (003) : M. Châtelet").is_empty());
        assert!(split_parts("cf. commune n° 437, 12* (016) et (020). [notice]").is_empty());
    }

    #[test]
    fn achenheim_albe_fig28() {
        let pdf = std::path::Path::new("../../RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf");
        if !pdf.exists() {
            return;
        }
        let tmp = std::env::temp_dir().join("cag-extract-test");
        std::fs::create_dir_all(&tmp).unwrap();
        let pages = crate::layout::read_pages(pdf, 154, 156, &tmp).unwrap();
        let p = parse(&pages, "test.pdf", &std::collections::HashMap::new());
        let c1 = &p.communes[0];
        assert_eq!((c1.number, c1.name.as_str(), c1.area_ha), (1, "Achenheim", Some(603)));
        assert_eq!((c1.alt_min_m, c1.alt_max_m), (Some(145), Some(190)));
        assert!(c1.intro_text.contains("Hachinheim"));
        assert_eq!(c1.site_count, 10);
        let albe = p.communes.iter().find(|c| c.name == "Albé").unwrap();
        assert_eq!(albe.site_count, 0);
        assert!(p.captions.iter().any(|c| c.number == 28 && c.text.contains("Achenheim")));
    }
}
