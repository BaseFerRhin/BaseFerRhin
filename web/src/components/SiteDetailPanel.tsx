import {useEffect, useState} from 'react';
import {colorForPeriode, colorForType} from '../theme';
import type {SiteDetail} from '../types';

interface SiteDetailPanelProps {
  siteId: string | null;
  onClose: () => void;
}

/** Format an integer year (negative = BCE) for display. */
function formatYear(year: number | null | undefined): string {
  if (year === null || year === undefined) return '—';
  if (year < 0) return `${Math.abs(year)} av. J.-C.`;
  return `${year} ap. J.-C.`;
}

function Field({label, value}: {label: string; value: string}) {
  if (!value || value === '—') return null;
  return (
    <div className="detail-field">
      <div className="field-label">{label}</div>
      <div className="field-value">{value}</div>
    </div>
  );
}

export default function SiteDetailPanel({siteId, onClose}: SiteDetailPanelProps) {
  const [detail, setDetail] = useState<SiteDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!siteId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/site/${encodeURIComponent(siteId)}`)
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))
      )
      .then((d: SiteDetail) => {
        if (!cancelled) {
          setDetail(d);
          setLoading(false);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  const open = Boolean(siteId);

  return (
    <div className={`detail-panel ${open ? 'open' : ''}`}>
      <div className="detail-header">
        <h3>{detail?.nom_site ?? 'Détail du site'}</h3>
        <button className="detail-close" onClick={onClose} aria-label="Fermer">
          ×
        </button>
      </div>
      <div className="detail-body">
        {loading && <p>Chargement…</p>}
        {error && <p>Erreur : {error}</p>}
        {detail && !loading && (
          <>
            <Field label="Type" value={detail.type_site} />
            <Field label="Commune" value={detail.commune} />
            <Field label="Pays" value={detail.pays} />
            <Field label="Région" value={detail.region_admin ?? ''} />
            {detail.variantes_nom && detail.variantes_nom.length > 0 && (
              <Field label="Variantes" value={detail.variantes_nom.join(', ')} />
            )}
            <Field
              label="Coordonnées L93"
              value={
                detail.x_l93 != null && detail.y_l93 != null
                  ? `x ${Math.round(detail.x_l93)} · y ${Math.round(detail.y_l93)}`
                  : ''
              }
            />
            <Field
              label="Coordonnées WGS84"
              value={
                detail.latitude != null && detail.longitude != null
                  ? `${detail.latitude.toFixed(4)}°N, ${detail.longitude.toFixed(4)}°E`
                  : ''
              }
            />
            <Field label="Précision" value={detail.precision_loc ?? ''} />
            <Field label="Description" value={detail.description ?? ''} />
            <Field
              label="Surface"
              value={detail.surface_m2 != null ? `${detail.surface_m2} m²` : ''}
            />
            <Field
              label="Altitude"
              value={detail.altitude_m != null ? `${detail.altitude_m} m` : ''}
            />
            <Field label="Statut fouille" value={detail.statut_fouille ?? ''} />
            <Field label="Commentaire qualité" value={detail.commentaire_qual ?? ''} />

            {detail.phases && detail.phases.length > 0 && (
              <div className="detail-section">
                <h4>Phases d'occupation</h4>
                {detail.phases.map((ph) => (
                  <div key={ph.phase_id} className="phase-item">
                    <span
                      className="tag"
                      style={{background: colorForPeriode(ph.periode)}}
                    >
                      {ph.periode}
                    </span>
                    {ph.sous_periode && (
                      <span className="tag">{ph.sous_periode}</span>
                    )}
                    <div>
                      {formatYear(ph.datation_debut)} → {formatYear(ph.datation_fin)}
                    </div>
                    {ph.methode_datation && <div>Méthode : {ph.methode_datation}</div>}
                  </div>
                ))}
              </div>
            )}

            {detail.sources && detail.sources.length > 0 && (
              <div className="detail-section">
                <h4>Sources bibliographiques</h4>
                {detail.sources.map((src) => (
                  <div key={src.source_id} className="source-item">
                    {src.reference || '—'}
                    {src.type_source && <div>Type : {src.type_source}</div>}
                    {src.niveau_confiance && (
                      <div>Confiance : {src.niveau_confiance}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {detail.verification && detail.verification.references?.length > 0 && (
              <div className="detail-section">
                <h4>Vérification &amp; métadonnées</h4>
                <div className="detail-verdict">
                  verdict : {detail.verification.verdict}
                  {detail.verification.distance_m != null &&
                    ` (${Math.round(detail.verification.distance_m)} m)`}
                </div>
                {detail.verification.references.map((ref, i) => (
                  <div key={i} className="source-item">
                    <div>
                      <strong>{ref.kind}</strong> · {ref.label ?? '—'}
                    </div>
                    {ref.nature && <div>Nature : {ref.nature}</div>}
                    {ref.datation && <div>Datation : {ref.datation}</div>}
                    {ref.distance_m != null && (
                      <div>Écart : {Math.round(ref.distance_m)} m</div>
                    )}
                    {ref.metadata && (
                      <div className="detail-meta">
                        {ref.metadata.method && (
                          <span className="review-badge method">
                            méthode : {ref.metadata.method}
                          </span>
                        )}
                        {(ref.metadata.periods ?? []).map((p) => (
                          <span key={p} className="review-badge datation">
                            {p}
                          </span>
                        ))}
                        {(ref.metadata.years ?? []).map((y) => (
                          <span key={y} className="review-badge year">
                            {y}
                          </span>
                        ))}
                        {(ref.metadata.authors ?? []).slice(0, 5).map((a) => (
                          <span key={a} className="review-badge author">
                            {a}
                          </span>
                        ))}
                        {ref.metadata.occupation && (
                          <span className="review-badge occupation">
                            occupation : {ref.metadata.occupation}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}