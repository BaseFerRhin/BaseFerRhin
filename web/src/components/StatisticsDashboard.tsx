import {useEffect, useMemo, useState} from 'react';
import {
  CULTURE_COLORS,
  SUB_PERIODS,
  THEME,
  colorForPeriode,
  colorForType,
} from '../theme';

/**
 * Onglet « Statistiques » : tableau de bord de la base.
 * Règle du projet : DuckDB en LECTURE SEULE — aucune écriture.
 * Toutes les agrégations décrivent l'état figé de DuckDB ; les valeurs
 * absentes sont comptées et signalées, jamais inventées.
 *
 * Décisions (Open Questions du design) :
 *  - Répartitions : base entière (pas de croisement avec les filtres) —
 *    les routes d'agrégation sont serveur et sans paramètres de filtre ;
 *    le croisement avec les filtres existe déjà dans « Analyse spatiale ».
 *  - Indicateurs de qualité : état figé de DuckDB — les corrections
 *    proposées mais non appliquées n'y sont pas reflétées.
 */

interface StatsData {
  total_sites: number;
  by_type: {type_site: string; count: number}[];
  by_periode: {periode: string; count: number}[];
  by_pays: {pays: string; count: number}[];
  by_region: {region_admin: string; pays: string; count: number}[];
}

interface SourcesBucket {
  label: string;
  min: number;
  max: number | null;
  count: number;
}

interface SourcesData {
  total_sites: number;
  total_sources: number;
  sites_avec_source: number;
  distribution: SourcesBucket[];
  stats: {
    min: number | null;
    median: number | null;
    max: number | null;
    moyenne: number | null;
  };
}

interface QualityInd {
  cle: string;
  label: string;
  formule: string;
  numerateur: number;
  denominateur: number;
  pourcentage: number | null;
}

interface QualityData {
  total_sites: number;
  note: string;
  indicateurs: QualityInd[];
}

interface SiteRow {
  site_id: string;
  sous_periode: string | null;
}

/** Même mapping sous-période → catégorie que ChronologyStrip. */
function categoryForSubPeriod(
  sousPeriode: string | null | undefined
): string | null {
  if (!sousPeriode) return null;
  const sp = sousPeriode.trim();
  if (!sp) return null;
  if (sp.includes('/')) return null; // transitions non rattachables
  if (sp.startsWith('Ha C')) return 'Ha C';
  if (sp.startsWith('Ha D')) return 'Ha D';
  if (sp.startsWith('LT A')) return 'LT A';
  if (sp.startsWith('LT B')) return 'LT B';
  if (sp.startsWith('LT C')) return 'LT C';
  if (sp.startsWith('LT D')) return 'LT D';
  return null;
}

interface Bar {
  label: string;
  count: number;
  color: string;
}

/** Barres horizontales en SVG léger (pas de dépendance externe). */
function BarChart({bars, unit}: {bars: Bar[]; unit: string}) {
  const max = Math.max(...bars.map((b) => b.count), 1);
  const rowH = 26;
  const labelW = 170;
  const width = 640;
  const height = bars.length * rowH + 8;
  const barMaxW = width - labelW - 70;
  return (
    <svg
      className="stats-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Répartition — ${unit}`}
      preserveAspectRatio="xMinYMin meet"
    >
      {bars.map((b, i) => {
        const y = i * rowH + 4;
        const w = (b.count / max) * barMaxW;
        return (
          <g key={`${b.label}-${i}`}>
            <text
              x={labelW - 8}
              y={y + rowH / 2 - 2}
              textAnchor="end"
              className="stats-svg-label"
            >
              {b.label}
            </text>
            <rect
              x={labelW}
              y={y}
              width={Math.max(w, b.count > 0 ? 2 : 0)}
              height={rowH - 12}
              rx={3}
              fill={b.color}
            >
              <title>{`${b.label} : ${b.count}`}</title>
            </rect>
            <text
              x={labelW + Math.max(w, 2) + 8}
              y={y + rowH / 2 - 2}
              className="stats-svg-count"
            >
              {b.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Frise d'occupation : une barre par sous-période, ordre chronologique. */
function ChronoFrise({counts}: {counts: Record<string, number>}) {
  const max = Math.max(...SUB_PERIODS.map((sp) => counts[sp.code] ?? 0), 1);
  const rowH = 30;
  const labelW = 60;
  const width = 640;
  const height = SUB_PERIODS.length * rowH + 8;
  const barMaxW = width - labelW - 70;
  return (
    <svg
      className="stats-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Frise d'occupation chronologique (Ha C → LT D)"
      preserveAspectRatio="xMinYMin meet"
    >
      {SUB_PERIODS.map((sp, i) => {
        const count = counts[sp.code] ?? 0;
        const y = i * rowH + 4;
        const w = (count / max) * barMaxW;
        return (
          <g key={sp.code}>
            <text
              x={labelW - 8}
              y={y + rowH / 2 - 2}
              textAnchor="end"
              className="stats-svg-label"
            >
              {sp.label}
            </text>
            <rect
              x={labelW}
              y={y}
              width={Math.max(w, count > 0 ? 2 : 0)}
              height={rowH - 14}
              rx={3}
              fill={CULTURE_COLORS[sp.culture]}
            >
              <title>{`${sp.label} : ${count} site(s)`}</title>
            </rect>
            <text
              x={labelW + Math.max(w, 2) + 8}
              y={y + rowH / 2 - 2}
              className="stats-svg-count"
            >
              {count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function StatisticsDashboard() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [sources, setSources] = useState<SourcesData | null>(null);
  const [quality, setQuality] = useState<QualityData | null>(null);
  const [siteRows, setSiteRows] = useState<SiteRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/stats').then((r) => r.json()),
      fetch('/api/stats/sources').then((r) => r.json()),
      fetch('/api/stats/quality').then((r) => r.json()),
      fetch('/api/sites').then((r) => r.json()),
    ])
      .then(([s, src, q, sites]) => {
        if (cancelled) return;
        setStats(s);
        setSources(src);
        setQuality(q);
        setSiteRows(sites);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Frise : sites DISTINCTS par sous-période (un site peut avoir plusieurs phases).
  const friseCounts = useMemo(() => {
    const c: Record<string, number> = {};
    if (!siteRows) return c;
    const seen = new Set<string>();
    for (const row of siteRows) {
      const cat = categoryForSubPeriod(row.sous_periode);
      if (!cat) continue;
      const key = `${row.site_id}|${cat}`;
      if (seen.has(key)) continue;
      seen.add(key);
      c[cat] = (c[cat] || 0) + 1;
    }
    return c;
  }, [siteRows]);

  if (error) {
    return (
      <div className="dashboard">
        <p className="stats-error">Erreur de chargement : {error}</p>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <div className="dashboard-head">
        <h1>Statistiques</h1>
        <p>
          Vue d'ensemble de la base — répartitions, frise d'occupation,
          richesse en sources et indicateurs de qualité. DuckDB en lecture
          seule : aucune écriture, aucune donnée inventée. Les indicateurs
          de qualité décrivent l'état figé de DuckDB (corrections proposées
          mais non appliquées exclues).
        </p>
      </div>

      {!stats && <p className="stats-hint">Chargement des statistiques…</p>}

      {stats && (
        <>
          {/* ── Indicateurs de qualité ── */}
          <section className="card stats-card">
            <div className="card-title">Indicateurs de qualité</div>
            <div className="stats-quality">
              {quality ? (
                quality.indicateurs.map((ind) => (
                  <div key={ind.cle} className="stats-quality-item">
                    <span className="stats-quality-value">
                      {ind.pourcentage != null
                        ? `${ind.pourcentage.toLocaleString('fr-FR')} %`
                        : '—'}
                    </span>
                    <span className="stats-quality-label">{ind.label}</span>
                    <span className="stats-quality-denom">
                      {ind.numerateur} / {ind.denominateur} sites
                    </span>
                    <span className="stats-quality-formule">{ind.formule}</span>
                  </div>
                ))
              ) : (
                <p className="stats-hint">Chargement…</p>
              )}
            </div>
            {quality && <p className="stats-note">{quality.note}</p>}
          </section>

          <div className="stats-grid">
            {/* ── Répartition par période ── */}
            <section className="card stats-card">
              <div className="card-title">Répartition par période</div>
              <BarChart
                unit="période"
                bars={stats.by_periode.map((p) => ({
                  label: p.periode,
                  count: p.count,
                  color: colorForPeriode(p.periode),
                }))}
              />
              <p className="stats-note">
                Comptage par phase : un site peut compter dans plusieurs
                périodes.
              </p>
            </section>

            {/* ── Répartition par type ── */}
            <section className="card stats-card">
              <div className="card-title">Répartition par type de site</div>
              <BarChart
                unit="type"
                bars={stats.by_type.map((t) => ({
                  label: t.type_site,
                  count: t.count,
                  color: colorForType(t.type_site),
                }))}
              />
            </section>

            {/* ── Répartition par pays ── */}
            <section className="card stats-card">
              <div className="card-title">Répartition par pays</div>
              <BarChart
                unit="pays"
                bars={stats.by_pays.map((p) => ({
                  label: p.pays,
                  count: p.count,
                  color: THEME.accent,
                }))}
              />
            </section>

            {/* ── Répartition par région administrative ── */}
            <section className="card stats-card">
              <div className="card-title">
                Répartition par région administrative
              </div>
              <BarChart
                unit="région"
                bars={stats.by_region.map((r) => ({
                  label: `${r.region_admin} (${r.pays})`,
                  count: r.count,
                  color: THEME.accent,
                }))}
              />
            </section>
          </div>

          {/* ── Frise d'occupation chronologique ── */}
          <section className="card stats-card">
            <div className="card-title">
              Frise d'occupation chronologique (Ha C → LT D)
            </div>
            <ChronoFrise counts={friseCounts} />
            <p className="stats-note">
              Sites distincts par sous-période, dans l'ordre chronologique.
              Les sites sans sous-période ou en période de transition
              (ex. « Ha D3 / LT A ») ne sont rattachés à aucune catégorie.
            </p>
          </section>

          {/* ── Richesse en sources ── */}
          <section className="card stats-card">
            <div className="card-title">
              Richesse en sources par site (distribution)
            </div>
            {sources ? (
              <>
                <BarChart
                  unit="sources par site"
                  bars={sources.distribution.map((b) => ({
                    label: `${b.label} source${b.min === 1 ? '' : 's'}`,
                    count: b.count,
                    color: THEME.accent,
                  }))}
                />
                <p className="stats-note">
                  {sources.total_sources} sources pour{' '}
                  {sources.total_sites} sites —{' '}
                  {sources.sites_avec_source} site
                  {sources.sites_avec_source > 1 ? 's' : ''} avec au moins une
                  source ; médiane {sources.stats.median ?? '—'}, maximum{' '}
                  {sources.stats.max ?? '—'}.
                </p>
              </>
            ) : (
              <p className="stats-hint">Chargement…</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}