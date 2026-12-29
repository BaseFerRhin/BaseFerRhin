// Normalisation chronologique (periods.js) : variantes → période canonique,
// siècles, accents, indéterminé ; parité avec la logique Python (periode.py)
// via le .venv du projet (sautée si absent).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFile} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {normaliser, parseSiecle, fold} from '../server/periods.js';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PY = path.join(RACINE, '.venv', 'bin', 'python');

// Variantes du référentiel, gérées à la fois par Node et par Python — la parité
// porte dessus. Les siècles et les variants sans accents sont des extensions
// Node (le Python ne les gère pas encore) : testés séparément, hors parité.
const VARIANTES = [
  'Ha D',
  'Ha C',
  'Hallstatt final',
  'premier âge du Fer',
  'LT D',
  'LT C',
  'La Tène finale',
];

test('variantes d\'une même période → même période canonique', () => {
  for (const v of ['Ha D', 'Hallstatt final', 'premier âge du Fer', 'VIe s. av. J.-C.']) {
    assert.equal(normaliser(v).periode, 'Hallstatt', v);
  }
  for (const v of ['LT D', 'La Tène finale']) {
    assert.equal(normaliser(v).periode, 'La Tène', v);
  }
});

test('siècles → bornes en années, période contenante, sans sous-période inventée', () => {
  const r = normaliser('VIe s. av. J.-C.');
  assert.equal(r.periode, 'Hallstatt');
  assert.equal(r.debut, -600);
  assert.equal(r.fin, -501);
  assert.equal(r.sous_periode, null); // déborde Ha C/D1 → pas de sous-période
  assert.deepEqual(parseSiecle('VIIe s. av. J.-C.'), {debut: -700, fin: -601});
});

test('accents indifférents', () => {
  assert.equal(normaliser('premier age du fer').periode, 'Hallstatt');
  assert.equal(fold('Âge du Fer'), 'age du fer');
});

test('texte non documenté → indéterminé, sans bornes inventées', () => {
  const r = normaliser('Néolithique final');
  assert.equal(r.periode, 'indéterminé');
  assert.equal(r.debut, null);
  assert.equal(r.fin, null);
});

test('sous-période résolue avec ses bornes', () => {
  const r = normaliser('Ha D');
  assert.equal(r.sous_periode, 'Ha D');
  assert.equal(r.debut, -620);
  assert.equal(r.fin, -450);
});

// — Parité JS ↔ Python (periode.py) via le .venv du projet —

let pyDispo = false;
try {
  await new Promise((res, rej) => {
    execFile(
      PY,
      ['-c', 'import sys; sys.path.insert(0, "."); from src.domain.normalizers.periode import PeriodeNormalizer'],
      {cwd: RACINE},
      (e) => (e ? rej(e) : res()),
    );
  });
  pyDispo = true;
} catch {
  /* .venv absent ou dépendances manquantes → parité ignorée */
}

test(
  'parité JS ↔ Python sur les variantes du référentiel',
  {skip: !pyDispo && 'python .venv indisponible'},
  async () => {
    const script = [
      'import sys, json',
      'sys.path.insert(0, ".")',
      'from src.domain.normalizers.periode import PeriodeNormalizer',
      'n = PeriodeNormalizer()',
      'out = {}',
      `for t in ${JSON.stringify(VARIANTES)}:`,
      '    p, s = n.normalize(t)',
      '    out[t] = [p.value, s]',
      'print(json.dumps(out, ensure_ascii=False))',
    ].join('\n');
    const stdout = await new Promise((res, rej) => {
      execFile(PY, ['-c', script], {cwd: RACINE, maxBuffer: 1 << 20}, (e, so) =>
        e ? rej(e) : res(so),
      );
    });
    const py = JSON.parse(stdout);
    for (const v of VARIANTES) {
      const js = normaliser(v);
      const [pValue, sub] = py[v];
      assert.equal(js.periode, pValue, `période pour « ${v} »`);
      assert.equal(js.sous_periode, sub, `sous-période pour « ${v} »`);
    }
  },
);