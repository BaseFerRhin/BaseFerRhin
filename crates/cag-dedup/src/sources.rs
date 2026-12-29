//! Lecture des fichiers bruts et de l'extraction du CAG vers une forme commune : `Record`.
//! Rien n'est corrigé ici : la valeur lue est gardée telle quelle dans `label` et `dating`.
use crate::geo::to_l93;
use crate::text::*;
use anyhow::{Context, Result};
use calamine::{open_workbook_auto, Data, Reader};
use regex::Regex;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
pub struct Record {
    /// `source:identifiant`, stable d'une exécution à l'autre.
    pub id: String,
    pub source: &'static str,
    pub commune: String,
    /// Communes possibles : code INSEE du chef-lieu actuel, ou nom normalisé hors Alsace.
    pub blocks: BTreeSet<String>,
    /// Lieu-dit, adresse ou nom de l'opération, tel que lu.
    pub label: String,
    /// Numéros officiels d'entité archéologique, `67 008 0013`.
    pub ea: BTreeSet<String>,
    pub xy: Option<(f64, f64)>,
    /// Faux pour un centroïde communal ou un point partagé par plusieurs lieux.
    pub xy_precise: bool,
    pub dating: String,
    pub phases: BTreeSet<&'static str>,
    pub kind: String,
    /// Nombre de lignes du fichier source réunies dans cet enregistrement (tombes, occupations…).
    pub rows: usize,
    /// Texte de la notice (CAG) ou remarque de la source, pour la relecture humaine.
    pub text: String,
    pub page: Option<u32>,
    /// CAG seulement : LU, PROTOHISTOIRE, POSSIBLE ou NON au regard de l'âge du Fer.
    pub status: String,
    #[serde(skip)]
    pub words: BTreeSet<String>,
    /// Mots du lieu où la notice se situe, par opposition aux lieux seulement cités dans le texte.
    #[serde(skip)]
    pub lead: BTreeSet<String>,
    /// Lettre ou numéro qui sépare des groupes voisins : `Maegstub A`, `tranche 3`, `Lampertsaecker 5`.
    #[serde(skip)]
    pub marks: BTreeSet<String>,
}

fn marks(label: &str) -> BTreeSet<String> {
    let letter = Regex::new(r"\p{L}{4,} ([A-H])(?:$|[ ,;/-])").unwrap();
    let number = Regex::new(r"(?i)(?:groupe|tranche|zone|site|cos|phase|\p{Lu}{6,}|\p{L}*(?:acker|feld))\s+(\d{1,2}(?:[.-]\d)?)\b").unwrap();
    letter.captures_iter(label).chain(number.captures_iter(label)).map(|c| c[1].replace('-', ".")).collect()
}

/// Début de la notice et ce qui suit chaque « lieu(x)-dit(s) ».
fn lead_text(text: &str) -> String {
    let mut out: String = text.chars().take(220).collect();
    for (i, _) in text.match_indices("-dit") {
        out.push(' ');
        out.extend(text[i..].chars().take(70));
    }
    out
}

pub struct Communes {
    by_name: HashMap<String, String>,
    chief: HashMap<String, String>,
    names: BTreeSet<String>,
}

impl Communes {
    pub fn load(path: &Path) -> Result<Self> {
        let mut c = Communes { by_name: HashMap::new(), chief: HashMap::new(), names: BTreeSet::new() };
        let mut r = csv::ReaderBuilder::new().delimiter(b';').from_path(path).with_context(|| path.display().to_string())?;
        for row in r.records() {
            let row = row?;
            if !norm(&row[0]).contains(' ') {
                c.names.insert(fold(&norm(&row[0])));
            }
            // une commune actuelle prime sur une ancienne commune de même nom
            if row[2].eq("commune") {
                c.by_name.insert(norm_commune(&row[0]), row[1].to_string());
            } else {
                c.by_name.entry(norm_commune(&row[0])).or_insert_with(|| row[1].to_string());
                c.chief.insert(row[1].to_string(), row[3].to_string());
            }
        }
        Ok(c)
    }

    pub fn insee(&self, name: &str) -> Option<&String> {
        self.by_name.get(&norm_commune(name))
    }

    /// Code du chef-lieu actuel : Altenstadt et Wissembourg tombent dans le même bloc.
    pub fn block(&self, insee: &str) -> String {
        self.chief.get(insee).cloned().unwrap_or_else(|| insee.to_string())
    }

    fn blocks(&self, name: &str) -> BTreeSet<String> {
        if let Some(c) = self.insee(name) {
            return [self.block(c)].into();
        }
        let parts: BTreeSet<String> = name
            .split(['/', ',', '(', ')'])
            .flat_map(|p| [Some(p), p.split_once('-').map(|x| x.0), p.split_once('-').map(|x| x.1)])
            .flatten()
            .filter_map(|p| self.insee(p).map(|c| self.block(c)))
            .collect();
        if !parts.is_empty() {
            return parts;
        }
        let n = norm_commune(name);
        if n.is_empty() { BTreeSet::new() } else { [n].into() }
    }
}

struct Draft<'a> {
    source: &'static str,
    key: String,
    commune: &'a str,
    label: String,
    ea: BTreeSet<String>,
    xy: Option<(f64, f64)>,
    dating: String,
    kind: String,
    text: String,
}

/// Un nom de commune (la sienne ou une voisine : « route de Dachstein ») ne désigne pas un lieu-dit.
fn words_for(c: &Communes, commune: &str, s: &str) -> BTreeSet<String> {
    let mut skip = c.names.clone();
    skip.extend(norm(commune).split(' ').map(fold));
    place_words(s, &skip)
}

/// Sources dont une ligne n'est pas un site (tombe, individu, occupation) : lignes de même clé réunies.
/// Dans les autres, une clé répétée est une erreur de numérotation : les lignes restent séparées.
const GROUPED: &[&str] = &["proto_alsace", "silos", "tombes_riches", "mobilier_sepult", "tombes_afeaf24", "necropoles", "adab_2011", "loup_bernard", "ea_fr"];

fn push(out: &mut Vec<Record>, c: &Communes, d: Draft) {
    let mut id = format!("{}:{}", d.source, d.key);
    if !GROUPED.contains(&d.source) {
        let base = id.clone();
        let mut n = 1;
        while out.iter().any(|r| r.id == id) {
            n += 1;
            id = format!("{base}~{n}");
        }
    }
    if let Some(r) = out.iter_mut().rev().find(|r| r.id == id) {
        // même site, ligne suivante : on réunit sans rien perdre
        r.rows += 1;
        r.ea.extend(d.ea);
        r.xy = r.xy.or(d.xy);
        for (dst, src) in [(&mut r.dating, d.dating), (&mut r.kind, d.kind), (&mut r.text, d.text)] {
            if !src.is_empty() && !dst.split(" | ").any(|x| x == src) && dst.len() < 1500 {
                if !dst.is_empty() {
                    dst.push_str(" | ");
                }
                dst.push_str(&src);
            }
        }
        r.phases = r.dating.split(" | ").flat_map(phases).collect();
        return;
    }
    out.push(Record {
        id,
        source: d.source,
        blocks: c.blocks(d.commune),
        words: words_for(c, d.commune, &d.label),
        lead: words_for(c, d.commune, &d.label),
        marks: marks(&d.label),
        commune: d.commune.trim().to_string(),
        label: d.label,
        ea: d.ea,
        xy: d.xy,
        xy_precise: d.xy.is_some(),
        phases: phases(&d.dating),
        dating: d.dating,
        kind: d.kind,
        rows: 1,
        text: d.text,
        page: None,
        status: String::new(),
    });
}

/// `67 008 0013`, `670080013` → `67 008 0013`.
pub fn ea_numbers(s: &str) -> BTreeSet<String> {
    let re = Regex::new(r"\b(6[78]) ?(\d{3}) ?(\d{4})\b").unwrap();
    re.captures_iter(s).map(|c| format!("{} {} {}", &c[1], &c[2], &c[3])).collect()
}

fn ea_from_code(insee: &str, code: &str) -> Option<String> {
    let n: u32 = code.get(..3)?.parse().ok()?;
    Some(format!("{} {} {:04}", &insee[..2], &insee[2..], n))
}

fn clean(s: &str) -> String {
    let t = s.replace(['\u{a0}', '\n', '\r'], " ").trim().to_string();
    if matches!(t.as_str(), "-" | "*" | "NaN" | "?") { String::new() } else { t }
}

type Table = Vec<Vec<String>>;

fn sheet(dir: &Path, prefix: &str, sheet: usize) -> Result<Table> {
    let p = find(dir, prefix)?;
    let mut wb = open_workbook_auto(&p).with_context(|| p.display().to_string())?;
    let range = wb.worksheet_range_at(sheet).context("feuille absente")??;
    Ok(range
        .rows()
        .map(|r| {
            r.iter()
                .map(|c| match c {
                    Data::Float(f) if f.fract() == 0.0 && f.abs() < 1e15 => format!("{}", *f as i64),
                    c => clean(&c.to_string()),
                })
                .collect()
        })
        .collect())
}

fn find(dir: &Path, prefix: &str) -> Result<PathBuf> {
    std::fs::read_dir(dir)?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .find(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(prefix)))
        .with_context(|| format!("fichier « {prefix}… » absent de {}", dir.display()))
}

fn cell(r: &[String], i: usize) -> &str {
    r.get(i).map(String::as_str).unwrap_or("")
}

fn join(parts: &[&str]) -> String {
    let mut seen: Vec<&str> = vec![];
    for p in parts.iter().map(|p| p.trim()).filter(|p| !p.is_empty()) {
        if !seen.contains(&p) {
            seen.push(p);
        }
    }
    seen.join(" ; ")
}

fn point(x: &str, y: &str) -> Option<(f64, f64)> {
    let (x, y): (f64, f64) = (x.replace(',', ".").parse().ok()?, y.replace(',', ".").parse().ok()?);
    if (-10.0..30.0).contains(&x) && (35.0..60.0).contains(&y) {
        Some(to_l93(x, y))
    } else if (800_000.0..1_300_000.0).contains(&x) && (6_600_000.0..7_100_000.0).contains(&y) {
        Some((x, y))
    } else {
        None // autre système (UTM 32…) ou saisie erronée : pas de distance plutôt qu'une distance fausse
    }
}

fn read_dbf(p: &Path, utf8: bool) -> Result<Vec<BTreeMap<String, String>>> {
    let b = std::fs::read(p)?;
    let n = u32::from_le_bytes(b[4..8].try_into()?) as usize;
    let (hl, rl) = (u16::from_le_bytes(b[8..10].try_into()?) as usize, u16::from_le_bytes(b[10..12].try_into()?) as usize);
    let dec = |v: &[u8]| -> String {
        if utf8 { String::from_utf8_lossy(v).into_owned() } else { v.iter().map(|&c| c as char).collect() }
    };
    let mut fields = vec![];
    let mut i = 32;
    while b[i] != 0x0D {
        let name: Vec<u8> = b[i..i + 11].iter().copied().take_while(|c| *c != 0).collect();
        fields.push((dec(&name), b[i + 16] as usize));
        i += 32;
    }
    let mut out = vec![];
    for r in 0..n {
        let rec = &b[hl + r * rl..hl + (r + 1) * rl];
        if rec[0] == b'*' {
            continue;
        }
        let mut o = 1;
        let mut m = BTreeMap::new();
        for (name, len) in &fields {
            m.insert(name.clone(), clean(&dec(&rec[o..o + len])));
            o += len;
        }
        out.push(m);
    }
    Ok(out)
}

pub fn load_raw(dir: &Path, c: &Communes) -> Result<Vec<Record>> {
    let mut out: Vec<Record> = vec![];

    for r in sheet(dir, "20250806_Patriarche", 0)?.iter().skip(1) {
        let ident: Vec<&str> = cell(r, 1).split(" / ").map(str::trim).collect();
        let place = join(&ident.iter().skip(3).copied().filter(|s| phases(s).is_empty()).collect::<Vec<_>>());
        let dating = ident.iter().skip(3).copied().filter(|s| !phases(s).is_empty()).collect::<Vec<_>>().join(" - ");
        push(&mut out, c, Draft {
            source: "patriarche", key: cell(r, 0).into(), commune: cell(r, 3), label: join(&[&place, cell(r, 4)]),
            ea: ea_numbers(cell(r, 2)), xy: None, dating, kind: String::new(), text: cell(r, 1).into(),
        });
    }
    for r in read_dbf(&find(dir, "ea_fr")?, false)? {
        let g = |k: &str| r.get(k).map(String::as_str).unwrap_or("");
        let ident: Vec<&str> = g("EA_IDENT").split(" / ").map(str::trim).collect();
        push(&mut out, c, Draft {
            source: "ea_fr", key: g("EA_NATCODE").into(), commune: ident.get(2).copied().unwrap_or(""),
            label: join(&[g("NOMUSUEL"), g("LIEU_IGN"), g("LIEU_CADAS")]), ea: ea_numbers(g("NUMERO")),
            xy: point(g("X_SAISI"), g("Y_SAISI")), dating: format!("{} {}", g("CHRONO_DEB"), g("CHRONO_FIN")),
            kind: g("VESTIGES").into(), text: g("EA_IDENT").into(),
        });
    }

    let occ = sheet(dir, "Alsace_Basel_AF", 1)?;
    let mut by_site: HashMap<&str, Vec<&Vec<String>>> = HashMap::new();
    for o in occ.iter().skip(1) {
        by_site.entry(cell(o, 1)).or_default().push(o);
    }
    for r in sheet(dir, "Alsace_Basel_AF", 0)?.iter().skip(1) {
        let none = vec![];
        let os = by_site.get(cell(r, 0)).unwrap_or(&none);
        let list = |i: usize| join(&os.iter().map(|o| cell(o, i)).collect::<Vec<_>>());
        push(&mut out, c, Draft {
            source: "alsace_bale", key: cell(r, 0).into(), commune: cell(r, 3), label: join(&[cell(r, 4), cell(r, 5)]),
            ea: BTreeSet::new(), xy: point(cell(r, 6), cell(r, 7)), dating: list(5), kind: list(3),
            text: join(&[cell(r, 9), cell(r, 10), cell(r, 11), cell(r, 12), cell(r, 15)]),
        });
    }

    for r in sheet(dir, "BdD_Proto_Alsace", 0)?.iter().skip(1) {
        let (com, place) = (cell(r, 1), cell(r, 2));
        let mut ea = ea_numbers(cell(r, 3));
        ea.extend(ea_numbers(cell(r, 4)));
        if let (true, Some(i)) = (cell(r, 3).len() <= 3, c.insee(com)) {
            if let Ok(n) = cell(r, 3).parse::<u32>() {
                ea.insert(format!("{} {} {n:04}", &i[..2], &i[2..]));
            }
        }
        // une ligne par occupation : on réunit les occupations d'un même lieu-dit
        let key = if norm(place).is_empty() { cell(r, 0).to_string() } else { format!("{}/{}", norm(com), norm(place)) };
        push(&mut out, c, Draft {
            source: "proto_alsace", key, commune: com, label: place.into(), ea, xy: None,
            dating: join(&[cell(r, 11), cell(r, 12)]), kind: join(&[cell(r, 7), cell(r, 8), cell(r, 9)]),
            text: join(&[cell(r, 6), cell(r, 13), cell(r, 14)]),
        });
    }

    // Une ligne par étape chronologique (« Maegstub A - étape 2 ») : l'étape est une phase, pas un site
    let step = Regex::new(r"(?i)\s*[-–,]?\s*(?:[ée]tapes?|phases?)\s*(?:\d|ind).*$").unwrap();
    for r in sheet(dir, "20250324_necropoles", 0)?.iter().skip(1) {
        let name = step.replace(cell(r, 4), "").to_string();
        let key = if norm(&name).is_empty() { cell(r, 0).to_string() } else { format!("{}/{}", norm(cell(r, 3)), norm(&name)) };
        push(&mut out, c, Draft {
            source: "necropoles", key, commune: cell(r, 3), label: name, ea: BTreeSet::new(),
            xy: point(cell(r, 7), cell(r, 8)), dating: join(&[cell(r, 9), cell(r, 10)]), kind: "nécropole".into(),
            text: join(&[cell(r, 5), cell(r, 35), cell(r, 36)]),
        });
    }
    // Fichiers à la tombe ou à l'individu : un enregistrement par commune + lieu-dit
    for (src, prefix, com, lieu, x, y, date, kind, txt) in [
        ("silos", "20240419_Inhumations", 1, 2, 3, 4, usize::MAX, usize::MAX, 14),
        ("tombes_riches", "20240425_habitats-tombes", 2, 3, 99, 99, 18, 4, 20),
        ("mobilier_sepult", "20240425_mobilier", 0, 1, usize::MAX, usize::MAX, usize::MAX, 5, 99),
    ] {
        let t = sheet(dir, prefix, 0)?;
        let col = |name: &str| t[0].iter().position(|h| h.to_lowercase().starts_with(name)).unwrap_or(usize::MAX);
        let (x, y, date, txt) = match src {
            "silos" => (x, y, col("datation relative"), col("biblio")),
            "mobilier_sepult" => (col("coordonnées x"), col("coordonnées y"), col("chrono"), col("biblio")),
            _ => (x, y, date, txt),
        };
        for r in t.iter().skip(1).filter(|r| !cell(r, com).is_empty()) {
            push(&mut out, c, Draft {
                source: src, key: format!("{}/{}", norm(cell(r, com)), norm(cell(r, lieu))), commune: cell(r, com),
                label: cell(r, lieu).into(), ea: BTreeSet::new(), xy: point(cell(r, x), cell(r, y)),
                dating: cell(r, date).into(), kind: cell(r, kind).into(), text: cell(r, txt).into(),
            });
        }
    }
    for r in sheet(dir, "BDD-fun", 0)?.iter().skip(2).filter(|r| !cell(r, 1).is_empty()) {
        let name = cell(r, 1);
        // « Dingsheim COS 4-1 (2019) » : la commune ouvre le nom du site
        let words: Vec<&str> = name.split([' ', ',']).filter(|w| !w.is_empty()).collect();
        let k = (1..=words.len().min(3)).rev().find(|k| c.insee(&words[..*k].join(" ")).is_some()).unwrap_or(1);
        let com = words[..k].join(" ");
        push(&mut out, c, Draft {
            source: "tombes_afeaf24", key: norm(name), commune: &com, label: words[k..].join(" "), ea: BTreeSet::new(),
            xy: None, dating: join(&[cell(r, 58), cell(r, 61)]), kind: "sépulture".into(), text: name.into(),
        });
    }
    for r in read_dbf(&find(dir, "2026_afeaf")?, true)? {
        let g = |k: &str| r.get(k).map(String::as_str).unwrap_or("");
        push(&mut out, c, Draft {
            source: "afeaf_2026", key: g("id").into(), commune: g("c"), label: g("d").into(), ea: BTreeSet::new(), xy: None,
            dating: g("f").into(), kind: g("e").into(), text: join(&[g("g"), g("h")]),
        });
    }
    for (src, prefix) in [("adab_2011", "20250806_ADAB2011"), ("loup_bernard", "20250806_LoupBernard")] {
        let mut rd = csv::ReaderBuilder::new().delimiter(b';').flexible(true).from_path(find(dir, prefix)?)?;
        for row in rd.records() {
            let r: Vec<String> = row?.iter().map(clean).collect();
            let dating = format!("{} {}", years(cell(&r, 13)), years(cell(&r, 14)));
            let n = out.len();
            // « Neuried, Dundenheim, Flur » : commune, puis village rattaché ; seul le reste est un lieu-dit
            let flur = cell(&r, 3).splitn(3, ',').nth(2).unwrap_or("").to_string();
            push(&mut out, c, Draft {
                source: src, key: cell(&r, 0).into(), commune: cell(&r, 4), label: cell(&r, 3).into(), ea: BTreeSet::new(),
                xy: point(cell(&r, 7), cell(&r, 8)), dating, kind: join(&[cell(&r, 16), cell(&r, 18)]),
                text: join(&[cell(&r, 21), cell(&r, 22)]),
            });
            if out.len() > n && src == "adab_2011" {
                let w = words_for(c, cell(&r, 4), &flur);
                out.last_mut().unwrap().words = w;
            }
            if out.len() > n && cell(&r, 10).eq_ignore_ascii_case("oui") {
                out.last_mut().unwrap().xy_precise = false;
            }
        }
    }

    // Un point partagé par trois lieux ou plus, ou sans lieu-dit, est un point communal
    let shared: HashMap<(&'static str, i64, i64), BTreeSet<String>> = out.iter().filter(|r| r.xy.is_some()).fold(HashMap::new(), |mut m, r| {
        let (x, y) = r.xy.unwrap();
        m.entry((r.source, x as i64, y as i64)).or_default().insert(norm(&r.label));
        m
    });
    for r in out.iter_mut() {
        if let Some((x, y)) = r.xy {
            let vague = matches!(norm(&r.label).as_str(), "" | "commune" | "non localise" | "ban communal");
            if vague || shared[&(r.source, x as i64, y as i64)].len() >= 3 {
                r.xy_precise = false;
            }
        }
    }
    Ok(out)
}

/// Bornes ArkeoGIS `-620:-531` → phase.
fn years(s: &str) -> String {
    let y: Vec<i32> = s.split(':').filter_map(|x| x.trim().parse().ok()).collect();
    match y.first() {
        None => s.to_string(),
        Some(a) if *a < -800 => "âge du Bronze".into(),
        Some(a) if *a < -460 => "Hallstatt".into(),
        Some(a) if *a < -260 => "La Tène ancienne".into(),
        Some(a) if *a < -150 => "La Tène moyenne".into(),
        Some(a) if *a < -20 => "La Tène finale".into(),
        Some(_) => "romain".into(),
    }
}

/// Périodes écrites dans la notice, en clair pour le relecteur.
fn read_dating(p: &BTreeSet<&'static str>, status: &str, reason: &str) -> String {
    let mut names: Vec<&str> = [
        ("NEOLITHIQUE", "Néolithique"), ("BRONZE", "âge du Bronze"), ("FER", "âge du Fer"), ("HALLSTATT", "Hallstatt"), ("LA_TENE", "La Tène"),
        ("ROMAIN", "romain"), ("MEROVINGIEN", "mérovingien"), ("MOYEN_AGE", "Moyen Âge"),
    ]
    .iter()
    .filter(|(k, _)| p.contains(k))
    .map(|(_, n)| *n)
    .collect();
    if names.is_empty() {
        names.push("aucune période écrite");
    }
    let hint = if status == "POSSIBLE" { format!(" (âge du Fer possible : {reason})") } else { String::new() };
    format!("{}{hint}", names.join(", "))
}

/// Une notice du CAG donne un enregistrement, plus un par lieu numéroté à l'intérieur de la notice.
pub fn load_cag(path: &Path, c: &Communes) -> Result<Vec<Record>> {
    let mut out = vec![];
    for l in std::fs::read_to_string(path).with_context(|| path.display().to_string())?.lines() {
        let s: serde_json::Value = serde_json::from_str(l)?;
        let id = s["id"].as_str().unwrap_or("");
        let insee = format!("67{}", &id[3..6]);
        let codes = |v: &serde_json::Value| -> BTreeSet<String> {
            v.as_array().into_iter().flatten().filter_map(|x| ea_from_code(&insee, x.as_str()?)).collect()
        };
        let full = s["text"].as_str().unwrap_or("").to_string();
        let parts = s["parts"].as_array().cloned().unwrap_or_default();
        let head = parts.first().and_then(|p| full.find(p["text"].as_str()?)).map(|i| full[..i].to_string()).unwrap_or(full);
        let mut pieces = vec![(id.to_string(), codes(&s["codes"]), head)];
        for (k, p) in parts.iter().enumerate() {
            pieces.push((format!("{id}#{}", k + 1), codes(&p["codes"]), p["text"].as_str().unwrap_or("").to_string()));
        }
        for (key, ea, text) in pieces {
            if norm(&text).len() < 12 {
                continue;
            }
            let commune = s["commune_name"].as_str().unwrap_or("");
            let status = s["iron_status"].as_str().unwrap_or("");
            out.push(Record {
                id: format!("cag67:{key}"),
                source: "cag67",
                commune: commune.into(),
                blocks: [c.block(&insee)].into(),
                label: String::new(),
                ea,
                xy: None,
                xy_precise: false,
                dating: read_dating(&phases(&text), status, s["iron_reason"].as_str().unwrap_or("")),
                phases: phases(&text),
                kind: s["site_type"].as_str().unwrap_or("").to_lowercase(),
                rows: 1,
                words: words_for(c, commune, &text),
                lead: words_for(c, commune, &lead_text(&text)),
                marks: BTreeSet::new(),
                text,
                page: s["source"]["page_start"].as_u64().map(|p| p as u32),
                status: status.to_string(),
            });
        }
    }
    Ok(out)
}
