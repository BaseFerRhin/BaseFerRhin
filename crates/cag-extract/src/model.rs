use serde::Serialize;

#[derive(Debug, Serialize, Clone)]
pub struct Source {
    pub file: String,
    pub page_start: u32,
    pub page_end: u32,
}

#[derive(Debug, Serialize, Clone)]
pub struct Commune {
    pub id: String,
    pub number: u32,
    pub name: String,
    pub note: Option<String>,
    pub area_ha: Option<u32>,
    pub alt_raw: Option<String>,
    pub alt_min_m: Option<u32>,
    pub alt_max_m: Option<u32>,
    pub intro_text: String,
    pub site_count: usize,
    pub source: Source,
}

#[derive(Debug, Serialize, Clone)]
pub struct Site {
    pub id: String,
    pub commune_id: String,
    pub commune_name: String,
    pub seq: u32,
    /// Premier numéro officiel `(NNN)` en tête de notice.
    pub code: Option<String>,
    /// Tous les numéros officiels en tête de notice : `(001, 002)` en donne deux.
    pub codes: Vec<String>,
    /// Lieux distincts décrits dans la même notice, chacun introduit par son numéro `(NNN)`.
    pub parts: Vec<Part>,
    pub index_star: Option<u32>,
    pub text: String,
    pub text_raw: String,
    pub line_count: usize,
    pub figure_refs: Vec<u32>,
    pub figure_ids: Vec<String>,
    pub periods: Vec<String>,
    pub period_primary: Option<String>,
    /// Vrai si `iron_status` vaut LU ou PROTOHISTOIRE.
    pub iron_age: bool,
    pub iron_status: String,
    pub iron_reason: Option<String>,
    pub site_type: String,
    pub confidence: String,
    pub has_coordinates: bool,
    pub source: Source,
}

/// Lieu décrit à l'intérieur d'une notice, avec sa propre numérotation officielle.
#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Part {
    pub codes: Vec<String>,
    pub text: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct Figure {
    pub id: String,
    pub number: Option<u32>,
    pub caption: Option<String>,
    pub page: u32,
    pub image_file: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub commune_id: Option<String>,
    pub site_ids: Vec<String>,
    pub confidence: String,
}

/// Ligne de texte brute, telle que lue dans le PDF (aucune dé-césure ni nettoyage).
#[derive(Debug, Serialize, Clone)]
pub struct RawLine {
    pub page: u32,
    pub order: i64,
    pub column: u8,
    pub x0: f32,
    pub y0: f32,
    pub x1: f32,
    pub y1: f32,
    pub height: f32,
    pub kind: String,
    pub commune_id: Option<String>,
    pub site_id: Option<String>,
    pub text: String,
}
