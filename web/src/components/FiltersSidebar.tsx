import {useFilters} from '../state/FiltersContext';
import {colorForPeriode, colorForType} from '../theme';
import type {Stats} from '../types';

interface FiltersSidebarProps {
  stats: Stats | null;
}

export default function FiltersSidebar({stats}: FiltersSidebarProps) {
  const {filters, togglePeriode, toggleType, togglePays, setColorMode, reset} =
    useFilters();

  const periodes = stats?.by_periode ?? [];
  const types = stats?.by_type ?? [];
  const pays = stats?.by_pays ?? [];

  return (
    <aside className="sidebar">
      <h2>Filtres</h2>

      <div className="filter-group">
        <label className="group-title">Colorer par</label>
        <div className="radio-row">
          <label>
            <input
              type="radio"
              name="colorMode"
              value="type"
              checked={filters.colorMode === 'type'}
              onChange={() => setColorMode('type')}
            />
            Type de site
          </label>
          <label>
            <input
              type="radio"
              name="colorMode"
              value="periode"
              checked={filters.colorMode === 'periode'}
              onChange={() => setColorMode('periode')}
            />
            Période
          </label>
        </div>
      </div>

      <div className="filter-group">
        <label className="group-title">Période</label>
        <div className="options">
          {periodes.length === 0 && <span className="count">—</span>}
          {periodes.map((p) => (
            <label key={p.periode} className="chk">
              <input
                type="checkbox"
                checked={filters.periodes.includes(p.periode)}
                onChange={() => togglePeriode(p.periode)}
              />
              <span
                className="swatch"
                style={{background: colorForPeriode(p.periode)}}
              />
              {p.periode}
              <span className="count">{p.count}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <label className="group-title">Type de site</label>
        <div className="options">
          {types.length === 0 && <span className="count">—</span>}
          {types.map((t) => (
            <label key={t.type_site} className="chk">
              <input
                type="checkbox"
                checked={filters.types.includes(t.type_site)}
                onChange={() => toggleType(t.type_site)}
              />
              <span className="swatch" style={{background: colorForType(t.type_site)}} />
              {t.type_site}
              <span className="count">{t.count}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <label className="group-title">Pays</label>
        <div className="options inline">
          {pays.length === 0 && <span className="count">—</span>}
          {pays.map((p) => (
            <label key={p.pays} className="chk">
              <input
                type="checkbox"
                checked={filters.pays.includes(p.pays)}
                onChange={() => togglePays(p.pays)}
              />
              {p.pays}
              <span className="count">{p.count}</span>
            </label>
          ))}
        </div>
        <div className="count" style={{marginTop: 4}}>
          (vide = tous)
        </div>
      </div>

      <button className="btn-reset" onClick={reset}>
        Réinitialiser les filtres
      </button>
    </aside>
  );
}