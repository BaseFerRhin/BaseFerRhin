/** Shared TypeScript types for the BaseFerRhin explorer. */

export type ColoringMode = 'type' | 'periode';

export interface Site {
  site_id: string;
  nom_site: string;
  commune: string;
  pays: string;
  region_admin?: string;
  precision_loc?: string;
  type_site: string;
  description?: string | null;
  surface_m2?: number | null;
  altitude_m?: number | null;
  periode?: string | null;
  sous_periode?: string | null;
  sources_count?: number;
  latitude?: number | null;
  longitude?: number | null;
  x_l93?: number | null;
  y_l93?: number | null;
  variantes_nom?: string[];
  statut_fouille?: string | null;
  commentaire_qual?: string | null;
}

export interface Phase {
  phase_id: string;
  site_id: string;
  periode: string;
  sous_periode?: string | null;
  datation_debut?: number | null;
  datation_fin?: number | null;
  methode_datation?: string | null;
}

export interface SourceRef {
  source_id: string;
  site_id: string;
  reference?: string | null;
  type_source?: string | null;
  url?: string | null;
  ark_gallica?: string | null;
  page_gallica?: number | null;
  niveau_confiance?: string | null;
}

export interface VerificationRef {
  kind: string;
  label?: string;
  nature?: string | null;
  datation?: string | null;
  distance_m?: number | null;
  metadata?: {
    natures?: string[];
    periods?: string[];
    years?: string[];
    authors?: string[];
    method?: string | null;
    occupation?: string | null;
  } | null;
}

export interface Verification {
  verdict: string;
  distance_m?: number | null;
  references: VerificationRef[];
}

export interface SiteDetail extends Site {
  phases: Phase[];
  sources: SourceRef[];
  verification?: Verification | null;
}

export interface Stats {
  total_sites: number;
  by_type: {type_site: string; count: number}[];
  by_periode: {periode: string; count: number}[];
  by_pays: {pays: string; count: number}[];
}

export interface FiltersState {
  periodes: string[];
  types: string[];
  pays: string[];
  colorMode: ColoringMode;
}

export interface GeoFeature {
  type: string;
  geometry: {type: 'Point'; coordinates: [number, number]};
  properties: Record<string, unknown>;
}

export interface GeoFeatureCollection {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

// ── Qualité & vérification (revue unifiée + audit trail) ─────────────

export interface ReviewSource {
  kind: string;
  label: string;
  distance_m?: number | null;
  text?: string | null;
  geocoder?: string | null;
  precision?: string | null;
  file?: string | null;
  nature?: string | null;
  datation?: string | null;
  metadata?: {
    commune?: string | null;
    code?: string | null;
    natures?: string[];
    periods?: string[];
    years?: string[];
    authors?: string[];
    method?: string | null;
    occupation?: string | null;
  } | null;
}

export interface ReviewItem {
  site_id: string;
  nom_site: string;
  commune: string;
  category: string;
  question: string;
  sources: ReviewSource[];
  before?: string | null;
  after?: string | null;
  status: 'open' | 'resolved';
  distance_m?: number | null;
  source_files?: string[];
}

export interface ReviewModification {
  action: string;
  site_id?: string | null;
  before?: string | null;
  after?: string | null;
  // « open » / « resolved » : modifications appliquées ; « proposée » :
  // proposition enregistrée (audit) en attente d'application.
  status: 'open' | 'resolved' | 'proposée';
}

export interface ReviewReport {
  summary: {
    total_sites: number;
    open_questions: number;
    modifications: number;
    verdicts: Record<string, number>;
    /** Sites CAG 67/1 à relire, par catégorie. */
    cag67?: Record<string, number>;
  };
  items: ReviewItem[];
  modifications: ReviewModification[];
  questions: ReviewItem[];
}

export interface AuditTrail {
  modifications: ReviewModification[];
  questions: ReviewItem[];
}