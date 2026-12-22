// Structure de l'appli : modules présents, hors ligne complet, pas d'import circulaire, syntaxe valide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = (f) => readFileSync(`app/${f}`, 'utf8');
const imports = (f) => [...read(f).matchAll(/^\s*import\s[^;]*?from\s+'\.\/([^']+)'/gms)].map((m) => m[1]);
const swFiles = () => JSON.parse(read('sw.js').match(/const FILES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));

// Modules atteints depuis app.js (graphe des imports)
function graph() {
  const g = new Map(), todo = ['app.js'];
  while (todo.length) {
    const f = todo.pop(); if (g.has(f)) continue;
    assert.ok(existsSync(`app/${f}`), `import introuvable : ${f}`);
    g.set(f, imports(f)); todo.push(...g.get(f));
  }
  return g;
}

test('chaque module importé existe et est en cache hors ligne', () => {
  const files = swFiles();
  for (const f of graph().keys()) assert.ok(files.includes(f), `${f} absent de FILES (sw.js) : l'appli casserait hors ligne`);
});

test('chaque fichier mis en cache existe', () => {
  for (const f of swFiles()) if (f !== './') assert.ok(existsSync(`app/${f}`), `FILES (sw.js) cite un fichier absent : ${f}`);
});

test('chaque module est préchargé (modulepreload) dans index.html', () => {
  const html = read('index.html');
  for (const f of graph().keys()) assert.ok(html.includes(`<link rel="modulepreload" href="${f}" fetchpriority="low">`), `modulepreload manquant : ${f}`);
});

test('aucun module JS de app/ n\'est orphelin', () => {
  const used = graph();
  const orphans = readdirSync('app').filter((f) => f.endsWith('.js') && f !== 'sw.js' && !used.has(f));
  assert.deepEqual(orphans, []);
});

test('pas d\'import circulaire (ordre de chargement garanti)', () => {
  const g = graph(), state = new Map();
  const visit = (f, path) => {
    if (state.get(f) === 'done') return;
    assert.notEqual(state.get(f), 'open', `import circulaire : ${[...path, f].join(' → ')}`);
    state.set(f, 'open');
    for (const d of g.get(f)) visit(d, [...path, f]);
    state.set(f, 'done');
  };
  visit('app.js', []);
});

test('chaque nom importé est bien exporté par son module', () => {
  const exported = (f) => new Set([
    ...[...read(f).matchAll(/^export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([\w$]+)/gm)].map((m) => m[1]),
    ...[...read(f).matchAll(/^export\s*\{([^}]+)\}/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop())),
  ]);
  for (const f of graph().keys()) {
    for (const [, names, from] of read(f).matchAll(/^\s*import\s*\{([^}]+)\}\s*from\s+'\.\/([^']+)'/gm)) {
      const ex = exported(from);
      for (const n of names.split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) assert.ok(ex.has(n), `${f} importe « ${n} » que ${from} n'exporte pas`);
    }
  }
});

test('syntaxe valide de chaque fichier JS', () => {
  for (const f of readdirSync('app').filter((x) => x.endsWith('.js'))) execFileSync(process.execPath, ['--check', `app/${f}`]);
});

test('sécurité : CSP stricte sur chaque page, sans script ni style en ligne', () => {
  for (const f of ['index.html', 'a-propos.html', 'about.html']) {
    const html = readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8');
    const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
    assert.ok(csp, `${f} : CSP absente`);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*/, `${f} : CSP trop large`);
    assert.match(csp, /object-src 'none'/); assert.match(csp, /base-uri 'none'/);
    assert.doesNotMatch(html, /<style|\sstyle="|\son[a-z]+="/, `${f} : style ou gestionnaire en ligne`);
    assert.deepEqual([...html.matchAll(/<script(?![^>]*(type="module" src=|type="application\/ld\+json"))[^>]*>/g)].map((m) => m[0]), [], `${f} : script en ligne`);
    assert.match(html, /<meta name="referrer" content="no-referrer">/);
  }
  // Le seul serveur extérieur joint par l'appli : la météo (facultative, sans compte).
  const index = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.match(index, /connect-src 'self' https:\/\/api\.open-meteo\.com;/);
});

test('anglais : aucun texte français oublié dans en.json', () => {
  const en = JSON.parse(readFileSync(new URL('../app/locales/en.json', import.meta.url), 'utf8'));
  const allowed = new Set(['lang.fr']); // le nom « Français » dans le choix de langue
  const fr = /[àâçéèêëîïôûùœ]|\b(le|la|les|des|une|avec|pour|sans|est|dans|trajet|réglage|vitesse|batterie)\b/i;
  const bad = Object.entries(en).filter(([k, v]) => !allowed.has(k) && fr.test(v.replace(/<[^>]+>/g, '')));
  assert.deepEqual(bad, []);
});
