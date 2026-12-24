import {useMemo} from 'react';
import {CULTURE_COLORS, SUB_PERIODS} from '../theme';
import type {GeoFeature} from '../types';

interface ChronologyStripProps {
  features: GeoFeature[];
}

/** Map a raw sub-period value to a chronology category (or null). */
function categoryForSubPeriod(
  sousPeriode: string | null | undefined
): string | null {
  if (!sousPeriode) return null;
  const sp = sousPeriode.trim();
  if (!sp) return null;
  // Transition periods (e.g. "Ha D3 / LT A") do not map to a single category.
  if (sp.includes('/')) return null;
  if (sp.startsWith('Ha C')) return 'Ha C';
  if (sp.startsWith('Ha D')) return 'Ha D';
  if (sp.startsWith('LT A')) return 'LT A';
  if (sp.startsWith('LT B')) return 'LT B';
  if (sp.startsWith('LT C')) return 'LT C';
  if (sp.startsWith('LT D')) return 'LT D';
  return null;
}

export default function ChronologyStrip({features}: ChronologyStripProps) {
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const f of features) {
      const cat = categoryForSubPeriod(
        f.properties.sous_periode as string | null | undefined
      );
      if (cat) c[cat] = (c[cat] || 0) + 1;
    }
    return c;
  }, [features]);

  const maxDuration = Math.max(
    ...SUB_PERIODS.map((sp) => sp.end - sp.start)
  );

  return (
    <div className="card">
      <div className="card-title">Frise chronologique</div>
      <div className="chrono">
        {SUB_PERIODS.map((sp) => {
          const duration = sp.end - sp.start;
          const widthPct = (duration / maxDuration) * 100;
          const count = counts[sp.code] || 0;
          return (
            <div key={sp.code} className="chrono-row">
              <span className="chrono-label">{sp.label}</span>
              <div className="chrono-track">
                <div
                  className="chrono-bar"
                  style={{
                    width: `${widthPct}%`,
                    background: CULTURE_COLORS[sp.culture],
                  }}
                />
              </div>
              <span className="chrono-count">{count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}