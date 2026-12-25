import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {useFilters} from '../state/FiltersContext';

/**
 * Onglet « Saisie » : proposer un nouveau site ou corriger un site existant.
 * Règle du projet : DuckDB reste en LECTURE SEULE. Tout passe par une
 * proposition auditée (site_proposals.json / corrections.json + audit_trail.json).
 */

type Mode = 'nouveau' | 'corriger';

interface SiteDraft {
  nom_site: string;
  variantes_nom: string;
  commune: string;
  pays: string;
  region_admin: string;
  type_site: string;
  latitude: string;
  longitude: string;
  precision_loc: string;
  altitude_m: string;
  description: string;
  surface_m2: string;
  statut_fouille: string;
  commentaire_qual: string;
}

interface PhaseDraft {
  periode: string;
  sous_periode: string;
  datation_debut: string;
  datation_fin: string;
  methode_datation: string;
}

interface SourceDraft {
  reference: string;
  type_source: string;
  url: string;
  confiance: string;
}

interface ImportRejected {
  row: Record<string, unknown>;
  reason: string;
}

interface ImportResult {
  ok: boolean;
  detected: number;
  valid: number;
  rejected: ImportRejected[];
  proposal_ids: string[];
  provenance: string;
}

interface SiteOption {
  site_id: string;
  nom_site: string;
  commune: string;
}

const TYPES = [
  'atelier',
  'dépôt',
  'habitat',
  'indéterminé',
  'nécropole',
  'oppidum',
  'sanctuaire',
  'tumulus',
];
const PERIODES = ['Hallstatt', 'La Tène', 'Hallstatt/La Tène', 'indéterminé'];
const PRECISION = ['exact', 'centroïde', 'approximatif'];
const STATUTS = [
  'fouille préventive',
  'fouille programmée',
  'diagnostic',
  'non fouillé',
];
const TYPE_SOURCE = [
  'rapport de fouille',
  'tableur',
  'littérature',
  'archéologie de terrain',
];
const CONFIANCE = ['haut', 'moyen', 'faible'];

/** Champs modifiables en mode « Corriger un site ». */
const CORRIGIBLE_FIELDS: {field: string; label: string}[] = [
  {field: 'nom_site', label: 'Nom du site'},
  {field: 'commune', label: 'Commune'},
  {field: 'pays', label: 'Pays'},
  {field: 'region_admin', label: 'Région administrative'},
  {field: 'type_site', label: 'Type de site'},
  {field: 'description', label: 'Description'},
  {field: 'latitude', label: 'Latitude'},
  {field: 'longitude', label: 'Longitude'},
  {field: 'precision_loc', label: 'Précision'},
  {field: 'surface_m2', label: 'Surface (m²)'},
  {field: 'altitude_m', label: 'Altitude (m)'},
  {field: 'statut_fouille', label: 'Statut de fouille'},
  {field: 'commentaire_qual', label: 'Commentaire qualité'},
];

function emptyForm(): SiteDraft {
  return {
    nom_site: '',
    variantes_nom: '',
    commune: '',
    pays: 'FR',
    region_admin: '',
    type_site: 'habitat',
    latitude: '',
    longitude: '',
    precision_loc: 'approximatif',
    altitude_m: '',
    description: '',
    surface_m2: '',
    statut_fouille: '',
    commentaire_qual: '',
  };
}

function emptyPhase(): PhaseDraft {
  return {periode: 'Hallstatt', sous_periode: '', datation_debut: '', datation_fin: '', methode_datation: ''};
}

function emptySource(): SourceDraft {
  return {reference: '', type_source: 'rapport de fouille', url: '', confiance: 'moyen'};
}

/** Mini-carte MapLibre : clic pour positionner le point. */
function LocationPicker({
  lat,
  lon,
  onPick,
}: {
  lat: string;
  lon: string;
  onPick: (lat: number, lon: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onPickRef = useRef(onPick);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          basemap: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            maxzoom: 19,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: {'background-color': '#0f0f1a'},
          },
          {id: 'basemap', type: 'raster', source: 'basemap'},
          {
            id: 'dark-tint',
            type: 'background',
            paint: {'background-color': '#0f0f1a', 'background-opacity': 0.55},
          },
        ],
      },
      center: [7.7, 48.25],
      zoom: 7,
      attributionControl: {compact: true},
    });
    mapRef.current = map;
    map.on('click', (e) => {
      onPickRef.current(
        Number(e.lngLat.lat.toFixed(6)),
        Number(e.lngLat.lng.toFixed(6))
      );
    });
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Le marqueur suit les coordonnées saisies (ou posées par un clic).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const la = Number(lat);
    const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || (!lat && !lon)) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (markerRef.current) {
      markerRef.current.setLngLat([lo, la]);
    } else {
      markerRef.current = new maplibregl.Marker({color: '#c47d3b'})
        .setLngLat([lo, la])
        .addTo(map);
    }
  }, [lat, lon]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => mapRef.current?.resize());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return <div ref={containerRef} className="saisie-minimap" />;
}

export default function Saisie() {
  const {filters} = useFilters();
  const [mode, setMode] = useState<Mode>('nouveau');

  // ── Formulaire « Nouveau site » ──
  const [form, setForm] = useState<SiteDraft>(emptyForm);
  const [phases, setPhases] = useState<PhaseDraft[]>([]);
  const [phaseDraft, setPhaseDraft] = useState<PhaseDraft>(emptyPhase);
  const [sources, setSources] = useState<SourceDraft[]>([]);
  const [sourceDraft, setSourceDraft] = useState<SourceDraft>(emptySource);
  const [provenance, setProvenance] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  // ── Mode « Corriger un site » ──
  const [siteOptions, setSiteOptions] = useState<SiteOption[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [siteDetail, setSiteDetail] = useState<Record<string, unknown> | null>(null);
  const [corrections, setCorrections] = useState<Record<string, string>>({});
  const [loadingDetail, setLoadingDetail] = useState(false);

  // ── Import / export ──
  const [importFile, setImportFile] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [exportFormat, setExportFormat] = useState('geojson');
  const [exportScope, setExportScope] = useState<'all' | 'filtered'>('all');
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const set = useCallback(
    (patch: Partial<SiteDraft>) => setForm((f) => ({...f, ...patch})),
    []
  );

  // Charge la liste des sites pour le mode « Corriger ».
  useEffect(() => {
    if (mode !== 'corriger' || siteOptions.length) return;
    fetch('/api/sites/geojson')
      .then((r) => r.json())
      .then((geo) => {
        const opts: SiteOption[] = (geo.features ?? []).map((f: {properties: Record<string, unknown>}) => ({
          site_id: f.properties.site_id as string,
          nom_site: (f.properties.nom_site as string) ?? '—',
          commune: (f.properties.commune as string) ?? '',
        }));
        setSiteOptions(opts);
      })
      .catch(() => setSiteOptions([]));
  }, [mode, siteOptions.length]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = q
      ? siteOptions.filter(
          (o) =>
            o.nom_site.toLowerCase().includes(q) ||
            o.commune.toLowerCase().includes(q)
        )
      : siteOptions;
    return base.slice(0, 8);
  }, [siteOptions, search]);

  const pickSite = useCallback(async (id: string) => {
    setSelectedId(id);
    setCorrections({});
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSiteDetail(await res.json());
    } catch (e) {
      setMsg({kind: 'err', text: `Fiche introuvable : ${(e as Error).message}`});
      setSiteDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  // ── Actions ──

  const doSave = useCallback(async () => {
    if (!provenance.trim()) {
      setMsg({kind: 'err', text: 'La provenance est requise (champ « Source de la saisie »).'});
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const site = {
        nom_site: form.nom_site.trim(),
        commune: form.commune.trim(),
        pays: form.pays,
        type_site: form.type_site,
        region_admin: form.region_admin.trim() || undefined,
        latitude: form.latitude.trim() ? Number(form.latitude) : undefined,
        longitude: form.longitude.trim() ? Number(form.longitude) : undefined,
        precision_loc: form.precision_loc || undefined,
        altitude_m: form.altitude_m.trim() ? Number(form.altitude_m) : undefined,
        description: form.description.trim() || undefined,
        surface_m2: form.surface_m2.trim() ? Number(form.surface_m2) : undefined,
        statut_fouille: form.statut_fouille || undefined,
        commentaire_qual: form.commentaire_qual.trim() || undefined,
        variantes_nom: form.variantes_nom.trim()
          ? form.variantes_nom.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
      };
      const res = await fetch('/api/saisie', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({site, phases, sources, provenance}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setMsg({
        kind: 'ok',
        text: `Proposition ${data.proposal_id} enregistrée (statut « proposée »). La base DuckDB n'a pas été modifiée.`,
      });
      setForm(emptyForm());
      setPhases([]);
      setSources([]);
      setProvenance('');
    } catch (e) {
      setMsg({kind: 'err', text: (e as Error).message});
    } finally {
      setSaving(false);
    }
  }, [form, phases, sources, provenance]);

  const doSaveCorrection = useCallback(async () => {
    if (!selectedId || !siteDetail) return;
    if (!provenance.trim()) {
      setMsg({kind: 'err', text: 'La provenance est requise (champ « Source de la saisie »).'});
      return;
    }
    const changed = Object.entries(corrections).filter(
      ([f, v]) => String(siteDetail[f] ?? '') !== v
    );
    if (!changed.length) {
      setMsg({kind: 'err', text: 'Aucune modification détectée.'});
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      for (const [field, after] of changed) {
        const res = await fetch('/api/correction', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            site_id: selectedId,
            field,
            after,
            note: provenance,
            based_on: provenance,
          }),
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.error || `HTTP ${res.status}`);
        }
      }
      setMsg({
        kind: 'ok',
        text: `${changed.length} correction(s) proposée(s) et journalisée(s) (statut « proposée »).`,
      });
      setCorrections({});
    } catch (e) {
      setMsg({kind: 'err', text: (e as Error).message});
    } finally {
      setSaving(false);
    }
  }, [selectedId, siteDetail, corrections, provenance]);

  const doImport = useCallback(async (file: File) => {
    setImporting(true);
    setImportResult(null);
    setMsg(null);
    try {
      const content = await file.text();
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({content, filename: file.name}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setImportFile(file.name);
      setImportResult(data as ImportResult);
    } catch (e) {
      setMsg({kind: 'err', text: (e as Error).message});
    } finally {
      setImporting(false);
    }
  }, []);

  const doExport = useCallback(async () => {
    setExporting(true);
    setMsg(null);
    try {
      const params = new URLSearchParams({format: exportFormat, scope: exportScope});
      if (exportScope === 'filtered') {
        if (filters.periodes.length) params.set('periodes', filters.periodes.join(','));
        if (filters.types.length) params.set('types', filters.types.join(','));
        if (filters.pays.length) params.set('pays', filters.pays.join(','));
      }
      const res = await fetch(`/api/export?${params.toString()}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sites.${exportFormat}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg({
        kind: 'ok',
        text: `Export ${exportFormat} téléchargé (périmètre ${
          exportScope === 'all' ? 'tous les sites' : 'sélection filtrée'
        }).`,
      });
    } catch (e) {
      setMsg({kind: 'err', text: (e as Error).message});
    } finally {
      setExporting(false);
    }
  }, [exportFormat, exportScope, filters]);

  const addPhase = useCallback(() => {
    if (!phaseDraft.periode && !phaseDraft.sous_periode) return;
    setPhases((p) => [...p, phaseDraft]);
    setPhaseDraft(emptyPhase());
  }, [phaseDraft]);

  const addSource = useCallback(() => {
    if (!sourceDraft.reference.trim()) return;
    setSources((s) => [...s, sourceDraft]);
    setSourceDraft(emptySource());
  }, [sourceDraft]);

  return (
    <div className="saisie">
      <div className="saisie-head">
        <div>
          <h1>Saisie de données</h1>
          <p>
            Proposez un nouveau site ou une correction. Rien n'écrit dans la base :
            tout est journalisé et validable.
          </p>
        </div>
        <div className="saisie-mode">
          <button className={mode === 'nouveau' ? 'on' : ''} onClick={() => setMode('nouveau')}>
            Nouveau site
          </button>
          <button className={mode === 'corriger' ? 'on' : ''} onClick={() => setMode('corriger')}>
            Corriger un site
          </button>
        </div>
      </div>

      <div className="saisie-toolbar">
        <span className="saisie-note">Import &amp; export de fichiers :</span>
        <div className="saisie-spacer" />
        <button
          className="saisie-btn sm ghost-accent"
          onClick={doExport}
          disabled={exporting}
        >
          {exporting ? 'Export en cours…' : '⬇ Exporter (CSV · GeoJSON · JSON)'}
        </button>
        <button
          className="saisie-btn sm primary"
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
        >
          {importing ? 'Import en cours…' : '⬆ Importer un fichier…'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.geojson,.json"
          style={{display: 'none'}}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) doImport(f);
            e.target.value = '';
          }}
        />
      </div>

      <div className="saisie-cols">
        {/* ── Colonne formulaire ── */}
        <div className="saisie-form-col">
          {mode === 'nouveau' ? (
            <>
              <section className="saisie-card">
                <h2>
                  <span className="n">1</span> Identification
                </h2>
                <div className="saisie-grid">
                  <div className="saisie-field">
                    <label>
                      Nom du site <span className="req">*</span>
                    </label>
                    <input
                      value={form.nom_site}
                      onChange={(e) => set({nom_site: e.target.value})}
                      placeholder="Tumulus du Hochfeld"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Variantes de nom</label>
                    <input
                      value={form.variantes_nom}
                      onChange={(e) => set({variantes_nom: e.target.value})}
                      placeholder="Séparées par des virgules"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>
                      Commune <span className="req">*</span>
                    </label>
                    <input
                      value={form.commune}
                      onChange={(e) => set({commune: e.target.value})}
                      placeholder="Obernai"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>
                      Pays <span className="req">*</span>
                    </label>
                    <select value={form.pays} onChange={(e) => set({pays: e.target.value})}>
                      <option value="FR">FR</option>
                      <option value="DE">DE</option>
                      <option value="CH">CH</option>
                    </select>
                  </div>
                  <div className="saisie-field">
                    <label>Région administrative</label>
                    <input
                      value={form.region_admin}
                      onChange={(e) => set({region_admin: e.target.value})}
                      placeholder="Alsace"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>
                      Type de site <span className="req">*</span>
                    </label>
                    <select value={form.type_site} onChange={(e) => set({type_site: e.target.value})}>
                      {TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              <section className="saisie-card">
                <h2>
                  <span className="n">2</span> Localisation
                </h2>
                <div className="saisie-grid">
                  <div className="saisie-field">
                    <label>
                      Latitude <span className="req">*</span>
                    </label>
                    <input
                      value={form.latitude}
                      onChange={(e) => set({latitude: e.target.value})}
                      placeholder="48.4621"
                      inputMode="decimal"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>
                      Longitude <span className="req">*</span>
                    </label>
                    <input
                      value={form.longitude}
                      onChange={(e) => set({longitude: e.target.value})}
                      placeholder="7.5214"
                      inputMode="decimal"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Précision</label>
                    <select
                      value={form.precision_loc}
                      onChange={(e) => set({precision_loc: e.target.value})}
                    >
                      {PRECISION.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="saisie-field">
                    <label>Altitude (m)</label>
                    <input
                      value={form.altitude_m}
                      onChange={(e) => set({altitude_m: e.target.value})}
                      placeholder="212"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="saisie-field wide">
                    <LocationPicker
                      lat={form.latitude}
                      lon={form.longitude}
                      onPick={(la, lo) =>
                        set({latitude: String(la), longitude: String(lo)})
                      }
                    />
                    <span className="saisie-hint">
                      Cliquez sur la carte pour positionner le point, ou saisissez les
                      coordonnées.
                    </span>
                  </div>
                </div>
              </section>

              <section className="saisie-card">
                <h2>
                  <span className="n">3</span> Description &amp; état
                </h2>
                <div className="saisie-grid">
                  <div className="saisie-field wide">
                    <label>Description</label>
                    <textarea
                      value={form.description}
                      onChange={(e) => set({description: e.target.value})}
                      placeholder="Grand tumulus hallstattien sommital, entouré d'un fossé…"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Surface (m²)</label>
                    <input
                      value={form.surface_m2}
                      onChange={(e) => set({surface_m2: e.target.value})}
                      placeholder="1240"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Statut de fouille</label>
                    <select
                      value={form.statut_fouille}
                      onChange={(e) => set({statut_fouille: e.target.value})}
                    >
                      <option value="">—</option>
                      {STATUTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="saisie-field wide">
                    <label>Commentaire qualité</label>
                    <textarea
                      value={form.commentaire_qual}
                      onChange={(e) => set({commentaire_qual: e.target.value})}
                      placeholder="Point Inrap, à recouper avec le CAG 67…"
                    />
                  </div>
                </div>
              </section>

              <section className="saisie-card">
                <h2>
                  <span className="n">4</span> Phases d'occupation
                </h2>
                <div className="saisie-chip-row">
                  {phases.map((p, i) => (
                    <span key={i} className="saisie-chip">
                      {p.periode}
                      {p.sous_periode ? ` · ${p.sous_periode}` : ''}
                      <span
                        className="x"
                        onClick={() => setPhases((all) => all.filter((_, j) => j !== i))}
                      >
                        ×
                      </span>
                    </span>
                  ))}
                </div>
                <div className="saisie-grid">
                  <div className="saisie-field">
                    <label>Période</label>
                    <select
                      value={phaseDraft.periode}
                      onChange={(e) => setPhaseDraft((p) => ({...p, periode: e.target.value}))}
                    >
                      {PERIODES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="saisie-field">
                    <label>Sous-période</label>
                    <input
                      value={phaseDraft.sous_periode}
                      onChange={(e) => setPhaseDraft((p) => ({...p, sous_periode: e.target.value}))}
                      placeholder="Ha D"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Datatype (début)</label>
                    <input
                      value={phaseDraft.datation_debut}
                      onChange={(e) => setPhaseDraft((p) => ({...p, datation_debut: e.target.value}))}
                      placeholder="-600"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Datatype (fin)</label>
                    <input
                      value={phaseDraft.datation_fin}
                      onChange={(e) => setPhaseDraft((p) => ({...p, datation_fin: e.target.value}))}
                      placeholder="-450"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="saisie-field wide">
                    <label>Méthode de datation</label>
                    <input
                      value={phaseDraft.methode_datation}
                      onChange={(e) => setPhaseDraft((p) => ({...p, methode_datation: e.target.value}))}
                      placeholder="C14, dendro"
                    />
                  </div>
                </div>
                <button className="saisie-btn sm add" onClick={addPhase}>
                  + ajouter une phase
                </button>
              </section>

              <section className="saisie-card">
                <h2>
                  <span className="n">5</span> Sources
                </h2>
                <div className="saisie-chip-row">
                  {sources.map((s, i) => (
                    <span key={i} className="saisie-chip">
                      {s.reference}
                      <span
                        className="x"
                        onClick={() => setSources((all) => all.filter((_, j) => j !== i))}
                      >
                        ×
                      </span>
                    </span>
                  ))}
                </div>
                <div className="saisie-grid">
                  <div className="saisie-field">
                    <label>
                      Référence <span className="req">*</span>
                    </label>
                    <input
                      value={sourceDraft.reference}
                      onChange={(e) => setSourceDraft((s) => ({...s, reference: e.target.value}))}
                      placeholder="Inrap — Rapport de fouille 2024, Hochfeld"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Type de source</label>
                    <select
                      value={sourceDraft.type_source}
                      onChange={(e) => setSourceDraft((s) => ({...s, type_source: e.target.value}))}
                    >
                      {TYPE_SOURCE.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="saisie-field">
                    <label>URL</label>
                    <input
                      value={sourceDraft.url}
                      onChange={(e) => setSourceDraft((s) => ({...s, url: e.target.value}))}
                      placeholder="https://archeologie.inrap.fr/…"
                    />
                  </div>
                  <div className="saisie-field">
                    <label>Niveau de confiance</label>
                    <select
                      value={sourceDraft.confiance}
                      onChange={(e) => setSourceDraft((s) => ({...s, confiance: e.target.value}))}
                    >
                      {CONFIANCE.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button className="saisie-btn sm add" onClick={addSource}>
                  + ajouter une source
                </button>
              </section>
            </>
          ) : (
            <>
              <section className="saisie-card">
                <h2>Site à corriger</h2>
                <div className="saisie-field">
                  <label>Rechercher un site (nom ou commune)</label>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Achenheim, Offenburg…"
                  />
                </div>
                <div className="saisie-site-list">
                  {filteredOptions.map((o) => (
                    <button
                      key={o.site_id}
                      className={`saisie-site-item${selectedId === o.site_id ? ' on' : ''}`}
                      onClick={() => pickSite(o.site_id)}
                    >
                      <strong>{o.nom_site}</strong>
                      <span>{o.commune}</span>
                    </button>
                  ))}
                  {!filteredOptions.length && (
                    <p className="saisie-hint">Aucun site ne correspond à « {search} ».</p>
                  )}
                </div>

                {loadingDetail && <p className="saisie-hint">Chargement de la fiche…</p>}

                {siteDetail && (
                  <div className="saisie-grid" style={{marginTop: 12}}>
                    {CORRIGIBLE_FIELDS.map(({field, label}) => (
                      <div
                        className={`saisie-field${
                          field === 'description' || field === 'commentaire_qual' ? ' wide' : ''
                        }`}
                        key={field}
                      >
                        <label>
                          {label}
                          {corrections[field] !== undefined && (
                            <span className="req"> · modifié</span>
                          )}
                        </label>
                        {field === 'description' || field === 'commentaire_qual' ? (
                          <textarea
                            value={
                              corrections[field] !== undefined
                                ? corrections[field]
                                : String(siteDetail[field] ?? '')
                            }
                            onChange={(e) =>
                              setCorrections((c) => ({...c, [field]: e.target.value}))
                            }
                          />
                        ) : (
                          <input
                            value={
                              corrections[field] !== undefined
                                ? corrections[field]
                                : String(siteDetail[field] ?? '')
                            }
                            onChange={(e) =>
                              setCorrections((c) => ({...c, [field]: e.target.value}))
                            }
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* ── Colonne droite : provenance & audit + import/export ── */}
        <aside className="saisie-side-col">
          <section className="saisie-card saisie-prov">
            <h2>Import &amp; export</h2>
            <div className="saisie-io-block">
              <div className="saisie-io-title">
                Exporter <span className="saisie-tag read">lecture seule</span>
              </div>
              <div className="saisie-grid">
                <div className="saisie-field">
                  <label>Format</label>
                  <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value)}>
                    <option value="geojson">GeoJSON</option>
                    <option value="csv">CSV</option>
                    <option value="json">JSON</option>
                  </select>
                </div>
                <div className="saisie-field">
                  <label>Périmètre</label>
                  <select
                    value={exportScope}
                    onChange={(e) => setExportScope(e.target.value as 'all' | 'filtered')}
                  >
                    <option value="all">Tous les sites</option>
                    <option value="filtered">Sélection filtrée</option>
                  </select>
                </div>
              </div>
              <button className="saisie-btn sm" onClick={doExport} disabled={exporting}>
                {exporting ? 'Export en cours…' : '⬇ Exporter'}
              </button>
            </div>
            <hr className="saisie-io-sep" />
            <div className="saisie-io-block">
              <div className="saisie-io-title">
                Importer <span className="saisie-tag write">crée des propositions</span>
              </div>
              <div className="saisie-dropzone">
                Déposez ou choisissez un fichier <b>CSV · GeoJSON · JSON</b>
                {importFile && (
                  <>
                    <br />
                    <span className="file">{importFile}</span>
                  </>
                )}
              </div>
              {importResult && (
                <div className="saisie-validation">
                  <span className="ok">
                    ✓ {importResult.valid} ligne(s) valide(s) — {importResult.proposal_ids.length}{' '}
                    proposition(s) créée(s)
                  </span>
                  {importResult.rejected.length > 0 && (
                    <span className="ko">
                      ⚠ {importResult.rejected.length} rejetée(s) :{' '}
                      {importResult.rejected.map((r) => r.reason).join(' · ')}
                    </span>
                  )}
                </div>
              )}
              <button
                className="saisie-btn sm primary"
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
              >
                {importing ? 'Import en cours…' : '⬆ Choisir un fichier…'}
              </button>
            </div>
          </section>

          <section className="saisie-card saisie-prov">
            <h2>Provenance &amp; audit</h2>
            <span className="saisie-badge">
              <span className="d" />
              Statut : proposée
            </span>
            <p className="saisie-prov-note">
              Cette saisie <b>ne modifie pas la base DuckDB</b>. Elle enregistre une
              proposition dans <b>site_proposals.json</b> / <b>corrections.json</b> et
              l'ajoute à la <b>piste d'audit</b>.
            </p>
            <div className="saisie-steps">
              <div className="saisie-step">
                <span className="i">1</span>
                <span>
                  <b>Provenance obligatoire.</b> Indiquez la source sur laquelle repose
                  chaque donnée.
                </span>
              </div>
              <div className="saisie-step">
                <span className="i">2</span>
                <span>
                  <b>Aucune donnée inventée.</b> Les valeurs absentes des sources restent
                  vides.
                </span>
              </div>
              <div className="saisie-step">
                <span className="i">3</span>
                <span>
                  <b>Validation.</b> Un responsable applique les propositions par une étape
                  déterministe.
                </span>
              </div>
            </div>
            <div className="saisie-field" style={{marginTop: 6}}>
              <label>
                Source de la saisie <span className="req">*</span>
              </label>
              <input
                value={provenance}
                onChange={(e) => setProvenance(e.target.value)}
                placeholder="Fouille Inrap 2024 — Hochfeld"
              />
            </div>
            <div className="saisie-actions">
              <button
                className="saisie-btn primary"
                onClick={mode === 'nouveau' ? doSave : doSaveCorrection}
                disabled={saving}
              >
                {saving ? 'Enregistrement…' : 'Enregistrer la proposition'}
              </button>
              <button
                className="saisie-btn"
                onClick={() => {
                  setMsg(null);
                  if (mode === 'nouveau') {
                    setForm(emptyForm());
                    setPhases([]);
                    setSources([]);
                  } else {
                    setCorrections({});
                    setSelectedId(null);
                    setSiteDetail(null);
                  }
                  setProvenance('');
                }}
              >
                Annuler
              </button>
            </div>
            {msg && (
              <p className={`saisie-msg ${msg.kind === 'ok' ? 'ok' : 'err'}`}>{msg.text}</p>
            )}
            <p className="saisie-audit-line">
              Journal : <code>site_proposals.json</code> + <code>audit_trail.json</code> ·
              statut « proposée » · horodatage ajouté.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}