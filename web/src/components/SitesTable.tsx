import {useEffect, useMemo, useState} from 'react';
import {colorForType} from '../theme';
import type {GeoFeature} from '../types';

type SortKey = 'nom_site' | 'type_site' | 'periode' | 'commune' | 'pays';

interface SitesTableProps {
  features: GeoFeature[];
  onSiteClick: (siteId: string) => void;
  selectedSiteId?: string | null;
}

const PAGE_SIZE = 12;

const COLUMNS: {key: SortKey; label: string}[] = [
  {key: 'nom_site', label: 'Site'},
  {key: 'type_site', label: 'Type'},
  {key: 'periode', label: 'Période'},
  {key: 'commune', label: 'Commune'},
  {key: 'pays', label: 'Pays'},
];

export default function SitesTable({
  features,
  onSiteClick,
  selectedSiteId,
}: SitesTableProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('nom_site');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(0);

  // Deduplicate by site_id, apply search, then sort.
  const rows = useMemo(() => {
    const seen = new Set<string>();
    let list = features.filter((f) => {
      const id = f.properties.site_id as string;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((f) => {
        const p = f.properties;
        return (
          String(p.nom_site || '').toLowerCase().includes(q) ||
          String(p.commune || '').toLowerCase().includes(q) ||
          String(p.type_site || '').toLowerCase().includes(q)
        );
      });
    }
    return [...list].sort((a, b) => {
      const av = String(a.properties[sortKey] || '');
      const bv = String(b.properties[sortKey] || '');
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [features, search, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  // Reset to first page when the underlying data or search changes.
  useEffect(() => {
    setPage(0);
  }, [features, search]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((a) => !a);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const indicator = (key: SortKey) =>
    sortKey === key ? (sortAsc ? ' ▲' : ' ▼') : '';

  return (
    <div className="card">
      <div className="card-title">Tableau des sites</div>
      <div className="table-controls">
        <input
          type="search"
          placeholder="Rechercher un site, une commune…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="page-info">{rows.length} sites</span>
        <button
          disabled={safePage === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          ‹
        </button>
        <span className="page-info">
          {safePage + 1}/{totalPages}
        </span>
        <button
          disabled={safePage >= totalPages - 1}
          onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
        >
          ›
        </button>
      </div>
      <table className="sites-table">
        <thead>
          <tr>
            {COLUMNS.map((col) => (
              <th key={col.key} onClick={() => handleSort(col.key)}>
                {col.label}
                {indicator(col.key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pageRows.map((f) => {
            const p = f.properties;
            const id = p.site_id as string;
            return (
              <tr
                key={id}
                className={id === selectedSiteId ? 'selected' : ''}
                onClick={() => onSiteClick(id)}
              >
                <td>
                  <span
                    className="type-dot"
                    style={{background: colorForType(p.type_site as string)}}
                  />
                  {p.nom_site as string}
                </td>
                <td>{(p.type_site as string) || '—'}</td>
                <td>{(p.periode as string) || '—'}</td>
                <td>{(p.commune as string) || '—'}</td>
                <td>{(p.pays as string) || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}