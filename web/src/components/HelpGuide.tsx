import {useEffect, useState} from 'react';
import type {ReactNode} from 'react';

/**
 * Fenêtre « ? Aide » : affiche le guide utilisateur complet (docs/guide.md)
 * dans l'application. Le Markdown est rendu par un mini-rendu MAISON (subset
 * utilisé par le guide : titres, paragraphes, listes, images, citations,
 * séparateurs, gras, code) — aucune dépendance ajoutée. Les captures sont
 * résolues vers /guide-assets (service statique en lecture seule).
 */

// Gras (**…**) et code (`…`) en éléments React (pas de HTML injecté).
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b${i}`}>{tok.slice(2, -2)}</strong>
      );
    } else {
      parts.push(<code key={`${keyPrefix}-c${i}`}>{tok.slice(1, -1)}</code>);
    }
    last = m.index + tok.length;
    i += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// Captures du guide : « guide/NN-x.png » → « /guide-assets/NN-x.png ».
function assetSrc(src: string): string {
  return src.startsWith('guide/')
    ? `/guide-assets/${src.slice('guide/'.length)}`
    : src;
}

function renderMarkdown(md: string): ReactNode[] {
  const blocks: ReactNode[] = [];
  const lines = md.split('\n');
  let list: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let key = 0;

  const flushList = () => {
    if (!list.length || !listType) return;
    const items = list.map((item, i) => (
      <li key={`li-${key}-${i}`}>{renderInline(item, `li-${key}-${i}`)}</li>
    ));
    blocks.push(
      listType === 'ul' ? (
        <ul key={`ul-${key++}`}>{items}</ul>
      ) : (
        <ol key={`ol-${key++}`}>{items}</ol>
      )
    );
    list = [];
    listType = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^\s*$/.test(line)) {
      flushList();
      continue;
    }
    if (line.startsWith('### ')) {
      flushList();
      blocks.push(
        <h3 key={`h3-${key++}`}>{renderInline(line.slice(4), `h3-${key}`)}</h3>
      );
      continue;
    }
    if (line.startsWith('## ')) {
      flushList();
      blocks.push(
        <h2 key={`h2-${key++}`}>{renderInline(line.slice(3), `h2-${key}`)}</h2>
      );
      continue;
    }
    if (line.startsWith('# ')) {
      flushList();
      blocks.push(
        <h1 key={`h1-${key++}`}>{renderInline(line.slice(2), `h1-${key}`)}</h1>
      );
      continue;
    }
    if (line.startsWith('---')) {
      flushList();
      blocks.push(<hr key={`hr-${key++}`} />);
      continue;
    }
    if (line.startsWith('> ')) {
      flushList();
      blocks.push(
        <blockquote key={`q-${key++}`}>
          {renderInline(line.slice(2), `q-${key}`)}
        </blockquote>
      );
      continue;
    }
    const img = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (img) {
      flushList();
      blocks.push(
        <img
          key={`img-${key++}`}
          className="help-img"
          src={assetSrc(img[2])}
          alt={img[1]}
          loading="lazy"
        />
      );
      continue;
    }
    const ul = line.match(/^[-*] (.*)$/);
    if (ul) {
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      list.push(ul[1]);
      continue;
    }
    const ol = line.match(/^\d+\. (.*)$/);
    if (ol) {
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      list.push(ol[1]);
      continue;
    }
    flushList();
    blocks.push(<p key={`p-${key++}`}>{renderInline(line, `p-${key}`)}</p>);
  }
  flushList();
  return blocks;
}

export default function HelpGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [md, setMd] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Le guide est chargé une seule fois (lecture seule).
  useEffect(() => {
    if (!open || md != null || error != null) return;
    fetch('/api/guide')
      .then((r) =>
        r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))
      )
      .then(setMd)
      .catch((e: Error) => setError(e.message));
  }, [open, md, error]);

  // Échap ferme la fenêtre.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="help-overlay" onClick={onClose}>
      <div className="help-modal" onClick={(e) => e.stopPropagation()}>
        <div className="help-head">
          <strong>Guide utilisateur — BaseFerRhin</strong>
          <button
            className="detail-close"
            onClick={onClose}
            aria-label="Fermer"
          >
            ×
          </button>
        </div>
        <div className="help-body">
          {error && (
            <p className="review-error">
              Guide indisponible : {error} — vérifiez que docs/guide.md existe.
            </p>
          )}
          {!error && md == null && <p>Chargement du guide…</p>}
          {md != null && renderMarkdown(md)}
        </div>
      </div>
    </div>
  );
}