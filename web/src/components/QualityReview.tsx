import {useEffect, useMemo, useState} from 'react';
import type {AuditTrail, ReviewItem, ReviewSource, ReviewReport} from '../types';

type FormState = {x: string; y: string; value: string; note: string};

// Suggestions de l'assistant (route /api/suggest — JSON strict).
interface SuggestItem {
  field: string;
  current?: unknown;
  proposed: unknown;
  justification?: string;
  source?: string;
}

interface SuggestData {
  ok?: boolean;
  site_id?: string;
  modele?: string;
  suggestions: SuggestItem[];
  note?: string;
}

/** Sites CAG 67/1 : la relecture aboutit à une décision, pas à une valeur libre. */
const DECISION_DISTINCT = 'site distinct — notice conforme';
const isCagItem = (i: ReviewItem) =>
  i.category === 'doublon' || i.category === 'notice CAG';

const emptyForm: FormState = {x: '', y: '', value: '', note: ''};

function sourceOption(s: ReviewSource, i: number): string {
  const nature = s.nature ? ` (${s.nature})` : '';
  return `${i + 1}. ${s.kind} · ${s.label}${nature}`;
}

/** Vue « Qualité & vérification » : revue + audit trail + correction par ligne. */
export default function QualityReview() {
  const [review, setReview] = useState<ReviewReport | null>(null);
  const [trail, setTrail] = useState<AuditTrail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState<string | null>(null);
  const [srcIdx, setSrcIdx] = useState(0);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [proposed, setProposed] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [fNature, setFNature] = useState('');
  const [fPeriod, setFPeriod] = useState('');
  const [fCategory, setFCategory] = useState('');

  // Fenêtre « suggestion de l'assistant » (circuit audité : rien n'est écrit
  // sans validation — chaque suggestion validée part dans /api/correction).
  const [suggestFor, setSuggestFor] = useState<ReviewItem | null>(null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [suggestData, setSuggestData] = useState<SuggestData | null>(null);
  const [suggestProposed, setSuggestProposed] = useState<Set<number>>(new Set());
  const [suggestDismissed, setSuggestDismissed] = useState<Set<number>>(new Set());

  function openSuggest(item: ReviewItem) {
    setSuggestFor(item);
    setSuggestLoading(true);
    setSuggestError(null);
    setSuggestData(null);
    setSuggestProposed(new Set());
    setSuggestDismissed(new Set());
    fetch('/api/suggest', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({site_id: item.site_id, question: item.question}),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
        return d as SuggestData;
      })
      .then((d) => setSuggestData(d))
      .catch((e: Error) => setSuggestError(e.message))
      .finally(() => setSuggestLoading(false));
  }

  function closeSuggest() {
    setSuggestFor(null);
    setSuggestData(null);
    setSuggestError(null);
  }

  // Valider une suggestion = enregistrer une correction PROPOSÉE (audit),
  // jamais une écriture DuckDB.
  function proposeSuggestion(i: number) {
    const s = suggestData?.suggestions[i];
    if (!s || !suggestFor) return;
    fetch('/api/correction', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        site_id: suggestFor.site_id,
        category: 'assistant',
        field: s.field,
        after: s.proposed,
        note: `suggestion assistant (${suggestData?.modele ?? 'Ollama'}) — ${s.justification ?? 'sans justification'}`,
        based_on: s.source ?? null,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setSuggestProposed((prev) => new Set(prev).add(i));
          // Miroir de la piste d'audit (telle que le serveur l'a appended) :
          // la carte affiche aussitôt « proposition en attente ».
          setTrail((prev) =>
            prev
              ? {
                  ...prev,
                  modifications: [
                    ...prev.modifications,
                    {
                      action: `correction:${s.field}`,
                      site_id: suggestFor.site_id,
                      before: s.current == null ? null : String(s.current),
                      after: String(s.proposed),
                      status: 'proposée',
                    },
                  ],
                }
              : prev
          );
        }
      })
      .catch(() => {
        /* l'échec est visible côté piste d'audit ; on ne force pas */
      });
  }

  // Échap ferme la fenêtre de suggestion.
  useEffect(() => {
    if (!suggestFor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSuggest();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [suggestFor]);

  const keyOf = (i: ReviewItem) => `${i.site_id}-${i.category}`;

  // Sites ayant une proposition EN ATTENTE d'application (piste d'audit,
  // statut « proposée ») : la carte affiche « proposition en attente » — la
  // question reste open tant que la correction n'est pas appliquée.
  const pendingSites = useMemo(() => {
    const s = new Set<string>();
    for (const m of trail?.modifications ?? []) {
      if (m.status === 'proposée' && m.site_id) s.add(m.site_id);
    }
    return s;
  }, [trail]);

  useEffect(() => {
    Promise.all([
      fetch('/api/review').then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
      fetch('/api/audit-trail').then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
    ])
      .then(([rev, tr]) => {
        setReview(rev);
        setTrail(tr);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p>Chargement de la revue qualité…</p>;
  if (error || !review || !trail)
    return (
      <p className="review-error">
        Rapport de revue indisponible : {error ?? 'fichiers absents'} — lancez
        « python -m src.quality --review ».
      </p>
    );

  // Metadata-driven filters (nature / period) over the review items.
  const natureOptions = Array.from(
    new Set(
      review.items.flatMap((i) => i.sources.flatMap((s) => s.metadata?.natures ?? []))
    )
  ).sort();
  const periodOptions = Array.from(
    new Set(
      review.items.flatMap((i) => i.sources.flatMap((s) => s.metadata?.periods ?? []))
    )
  ).sort();
  const categoryOptions = Array.from(new Set(review.items.map((i) => i.category))).sort();
  const items = review.items.filter((i) => {
    if (fCategory && i.category !== fCategory) return false;
    const metas = i.sources.map((s) => s.metadata);
    if (fNature && !metas.some((m) => m?.natures?.includes(fNature))) return false;
    if (fPeriod && !metas.some((m) => m?.periods?.includes(fPeriod))) return false;
    return true;
  });

  const startCorrection = (item: ReviewItem) => {
    setOpenForm(keyOf(item));
    setSrcIdx(0);
    setForm(isCagItem(item) ? {...emptyForm, value: DECISION_DISTINCT} : emptyForm);
  };

  const submitCorrection = async (item: ReviewItem) => {
    setSaving(true);
    const isCoord = item.category === 'coordonnées' || item.category === 'géolocalisation';
    const based = item.sources[srcIdx];
    const body = {
      site_id: item.site_id,
      category: item.category,
      field: isCoord ? 'coordonnées' : isCagItem(item) ? 'doublon' : item.category,
      after: isCoord ? `x=${form.x}, y=${form.y}` : form.value,
      note: form.note,
      based_on: based && !isCagItem(item) ? {kind: based.kind, label: based.label, nature: based.nature} : null,
    };
    try {
      const r = await fetch('/api/correction', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setProposed((p) => new Set(p).add(keyOf(item)));
      setOpenForm(null);
      setForm(emptyForm);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="review">
      <div className="card">
        <div className="card-title">Synthèse</div>
        <div className="review-summary">
          <span>
            <strong>{review.summary.total_sites}</strong> sites
          </span>
          <span>
            <strong>{review.summary.open_questions}</strong> questions ouvertes
          </span>
          <span>
            <strong>{review.summary.modifications}</strong> modifications
          </span>
          {Object.entries(review.summary.verdicts).map(([v, n]) => (
            <span key={v}>
              {v} : <strong>{n}</strong>
            </span>
          ))}
          {Object.entries(review.summary.cag67 ?? {}).map(([c, n]) => (
            <span key={c}>
              CAG 67/1, {c} : <strong>{n}</strong>
            </span>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Questions de revue</div>
        <div className="review-filters">
          <label>
            Catégorie
            <select value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
              <option value="">toutes</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nature
            <select value={fNature} onChange={(e) => setFNature(e.target.value)}>
              <option value="">toutes</option>
              {natureOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Période
            <select value={fPeriod} onChange={(e) => setFPeriod(e.target.value)}>
              <option value="">toutes</option>
              {periodOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <span className="review-filter-count">
            {items.length}/{review.items.length} questions
          </span>
        </div>
        {items.length === 0 && <p>Aucune question ne correspond aux filtres.</p>}
        {items.map((item) => {
          const k = keyOf(item);
          const status = proposed.has(k) ? 'proposée' : item.status;
          const isCoord = item.category === 'coordonnées' || item.category === 'géolocalisation';
          const based = item.sources[srcIdx];
          const cagRefs = item.sources.filter(
            (s) => (s.kind === 'cag68' || s.kind === 'cag67') && s.text
          );
          return (
            <div key={k} className="review-item">
              <div className="review-item-head">
                <span className="review-site">{item.nom_site || item.site_id}</span>
                <span className="review-cat">{item.category}</span>
                <span className={`review-status ${status}`}>{status}</span>
                {pendingSites.has(item.site_id) && (
                  <span
                    className="review-status proposée"
                    title="Proposition enregistrée (audit) — non appliquée ; la question reste open tant que la correction n'est pas appliquée."
                  >
                    proposition en attente
                  </span>
                )}
                {item.status === 'open' && !proposed.has(k) && (
                  <button className="review-correct-btn" onClick={() => startCorrection(item)}>
                    {isCagItem(item) ? 'Décider' : 'Corriger'}
                  </button>
                )}
                <button
                  className="review-suggest-btn"
                  onClick={() => openSuggest(item)}
                  title="Suggestions de l'assistant (circuit audité — rien n'est écrit sans validation)"
                >
                  ✨ Suggestion
                </button>
              </div>
              <div className="review-question">{item.question}</div>
              {cagRefs.length >= 2 && (
                <div className="review-note">
                  Cette commune contient <strong>plusieurs sites distincts</strong>
                  (lieux-dits) — une seule coordonnée ne peut pas les représenter
                  tous. Comparez la nature et la datation de chaque notice.
                </div>
              )}
              {item.source_files && item.source_files.length > 0 && (
                <div className="review-files">
                  <span className="review-files-title">Fichiers sources :</span>
                  {item.source_files.map((f, j) => (
                    <span key={j} className="review-file">
                      {f}
                    </span>
                  ))}
                </div>
              )}
              {!isCagItem(item) && (
                <div className="review-diff">
                  <span className="review-before">avant : {item.before ?? '—'}</span>
                  <span className="review-after">après : {item.after ?? 'à corriger'}</span>
                </div>
              )}

              {openForm === k && (
                <div className="review-form">
                  <div className="review-form-title">
                    {isCagItem(item)
                      ? 'Décision du relecteur :'
                      : "Correction de la coordonnée du site — d'après la ligne :"}
                  </div>
                  {isCagItem(item) ? (
                    <select
                      value={form.value}
                      onChange={(e) => setForm({...form, value: e.target.value})}
                    >
                      <option value={DECISION_DISTINCT}>{DECISION_DISTINCT}</option>
                      {item.sources
                        .filter((s) => s.kind !== 'cag67')
                        .map((s, i) => (
                          <option key={i} value={`doublon de : ${s.label}`}>
                            doublon de : {s.label}
                          </option>
                        ))}
                      <option value="notice à corriger">notice à corriger (préciser en note)</option>
                    </select>
                  ) : (
                    <select
                      value={srcIdx}
                      onChange={(e) => setSrcIdx(Number(e.target.value))}
                    >
                      {item.sources.map((s, i) => (
                        <option key={i} value={i}>
                          {sourceOption(s, i)}
                        </option>
                      ))}
                    </select>
                  )}
                  {based && !isCagItem(item) && (
                    <div className="review-form-line">
                      <span className="review-badge nature">{based.nature ?? based.kind}</span>
                      {based.datation && (
                        <span className="review-badge datation">{based.datation}</span>
                      )}
                      <span className="review-source-file">{based.file ?? based.label}</span>
                    </div>
                  )}
                  {isCoord ? (
                    <div className="review-form-coord">
                      <label>
                        x_l93
                        <input
                          type="number"
                          value={form.x}
                          onChange={(e) => setForm({...form, x: e.target.value})}
                        />
                      </label>
                      <label>
                        y_l93
                        <input
                          type="number"
                          value={form.y}
                          onChange={(e) => setForm({...form, y: e.target.value})}
                        />
                      </label>
                    </div>
                  ) : !isCagItem(item) ? (
                    <label className="review-form-value">
                      Valeur corrigée
                      <input
                        value={form.value}
                        onChange={(e) => setForm({...form, value: e.target.value})}
                      />
                    </label>
                  ) : null}
                  <label className="review-form-note">
                    Note
                    <input
                      value={form.note}
                      onChange={(e) => setForm({...form, note: e.target.value})}
                      placeholder="Justification (optionnel)"
                    />
                  </label>
                  <div className="review-form-actions">
                    <button disabled={saving} onClick={() => submitCorrection(item)}>
                      {isCagItem(item) ? 'Enregistrer la décision' : 'Valider la correction'}
                    </button>
                    <button onClick={() => setOpenForm(null)}>Annuler</button>
                  </div>
                </div>
              )}

              <div className="review-sources">
                {item.sources.map((s, j) => (
                  <div key={j} className="review-source-card">
                    <div className="review-source-head">
                      <span className="review-source-kind">{s.kind}</span>
                      <span className="review-source-label">{s.label}</span>
                      {s.nature && (
                        <span className="review-badge nature">{s.nature}</span>
                      )}
                      {s.datation && (
                        <span className="review-badge datation">{s.datation}</span>
                      )}
                    </div>
                    <div className="review-source-data">
                      <span>
                        <em>fichier :</em> {s.file ?? '—'}
                      </span>
                      <span>
                        <em>géocodeur :</em> {s.geocoder ?? '—'}
                      </span>
                      <span>
                        <em>précision :</em> {s.precision ?? '—'}
                      </span>
                      <span>
                        <em>distance :</em>{' '}
                        {s.distance_m != null ? `${Math.round(s.distance_m)} m` : '—'}
                      </span>
                    </div>
                    {s.metadata && (
                      <div className="review-source-meta">
                        {s.metadata.method && (
                          <span className="review-badge method">
                            méthode : {s.metadata.method}
                          </span>
                        )}
                        {(s.metadata.years ?? []).map((y) => (
                          <span key={y} className="review-badge year">
                            {y}
                          </span>
                        ))}
                        {(s.metadata.authors ?? []).slice(0, 6).map((a) => (
                          <span key={a} className="review-badge author">
                            {a}
                          </span>
                        ))}
                        {s.metadata.occupation && (
                          <span className="review-badge occupation">
                            occupation : {s.metadata.occupation}
                          </span>
                        )}
                      </div>
                    )}
                    {s.text && (
                      <details
                        className="review-source-text"
                        open={
                          s.kind === 'cag68' ||
                          (s.kind === 'cag67' && cagRefs.length <= 4)
                        }
                      >
                        <summary>texte complet</summary>
                        <pre>{s.text}</pre>
                      </details>
                    )}
                  </div>
                ))}
              </div>

              {(() => {
                const cag = cagRefs;
                if (cag.length < 2) return null;
                return (
                  <div className="review-compare">
                    <div className="review-compare-title">
                      Comparaison des notices CAG ({cag.length})
                    </div>
                    <div className="review-compare-grid">
                      {cag.slice(0, 4).map((s, j) => (
                        <div key={j} className="review-compare-col">
                          <div className="review-compare-head">
                            <span className="review-source-label">{s.label}</span>
                            {s.nature && (
                              <span className="review-badge nature">{s.nature}</span>
                            )}
                            {s.datation && (
                              <span className="review-badge datation">{s.datation}</span>
                            )}
                          </div>
                          <pre className="review-compare-text">{s.text}</pre>
                        </div>
                      ))}
                    </div>
                    {cag.length > 4 && (
                      <div className="review-compare-more">
                        … et {cag.length - 4} autres notices (cartes sources ci-dessus)
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="card-title">Audit trail — modifications</div>
        {trail.modifications.length === 0 && <p>Aucune modification enregistrée.</p>}
        {trail.modifications.slice(0, 50).map((m, i) => (
          <div key={i} className="review-mod">
            <span className="review-source-kind">{m.action}</span>
            <span className="review-before">{m.before}</span>
            <span className="review-arrow">→</span>
            <span className="review-after">{m.after}</span>
            <span className={`review-status ${m.status}`}>{m.status}</span>
          </div>
        ))}
        {trail.modifications.length > 50 && (
          <p className="review-more">… {trail.modifications.length - 50} autres</p>
        )}
      </div>

      {/* Fenêtre « suggestion de l'assistant » — lecture seule + audit. */}
      {suggestFor && (
        <div className="raw-overlay" onClick={closeSuggest}>
          <div className="raw-modal" onClick={(e) => e.stopPropagation()}>
            <div className="raw-modal-head">
              <strong>
                ✨ Suggestion — {suggestFor.nom_site || suggestFor.site_id}
              </strong>
              <button
                className="detail-close"
                onClick={closeSuggest}
                aria-label="Fermer"
              >
                ×
              </button>
            </div>
            <p className="raw-modal-note">
              L'assistant propose des corrections <b>étayées par les sources</b>{' '}
              (références CAG / ArkeoGIS, ligne brute). Il n'écrit rien : une
              suggestion validée enregistre une correction proposée (statut
              « proposée », piste d'audit). DuckDB reste en lecture seule.
            </p>
            <div className="raw-modal-body">
              {suggestLoading && (
                <p>
                  L'assistant analyse la ligne brute et les références… (peut
                  prendre 1–2 minutes avec le modèle par défaut).
                </p>
              )}
              {suggestError && (
                <p className="review-error">Erreur : {suggestError}</p>
              )}
              {!suggestLoading && !suggestError && suggestData && (
                suggestData.suggestions.length === 0 ? (
                  <p className="raw-empty">
                    Aucune suggestion étayée — l'assistant n'a rien trouvé
                    d'inventable dans les sources.
                  </p>
                ) : (
                  suggestData.suggestions.map((s, i) => (
                    <div key={i} className="suggest-item">
                      <div className="suggest-field">
                        <code>{s.field}</code> :{' '}
                        <span className="review-before">
                          {String(s.current ?? '—')}
                        </span>
                        {' → '}
                        <span className="review-after">{String(s.proposed)}</span>
                      </div>
                      {s.justification && (
                        <div className="suggest-just">{s.justification}</div>
                      )}
                      <div className="suggest-src">
                        source : {s.source ?? '—'}
                      </div>
                      <div className="suggest-actions">
                        {suggestProposed.has(i) ? (
                          <span className="suggest-done">
                            ✓ correction proposée (audit)
                          </span>
                        ) : suggestDismissed.has(i) ? (
                          <span className="suggest-dismissed">ignorée</span>
                        ) : (
                          <>
                            <button
                              className="suggest-propose"
                              onClick={() => proposeSuggestion(i)}
                            >
                              Proposer la correction
                            </button>
                            <button
                              className="suggest-ignore"
                              onClick={() =>
                                setSuggestDismissed((prev) =>
                                  new Set(prev).add(i)
                                )
                              }
                            >
                              Ignorer
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )
              )}
              {!suggestLoading &&
                !suggestError &&
                suggestData &&
                suggestProposed.size > 0 && (
                  <p className="suggest-summary">
                    {suggestProposed.size} correction(s) proposée(s) et
                    enregistrée(s) (audit). La question de revue reste « open »
                    tant que la correction n'est pas appliquée — l'application
                    est une étape déterministe distincte ; la carte affiche
                    « proposition en attente ».
                  </p>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}