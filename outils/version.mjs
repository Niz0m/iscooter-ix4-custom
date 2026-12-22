// Vérifie que app/ ne change pas sans nouveau numéro de version : l'appli installée ne se met à jour que si ce numéro change.
// Usage : node outils/version.mjs <commit de départ>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const ref = process.argv[2];
if (!ref || /^0+$/.test(ref)) { console.log('Pas de commit de départ : rien à vérifier.'); process.exit(0); }
const tryGit = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || true; } catch { return false; } };
const known = () => tryGit('cat-file', '-e', `${ref}^{commit}`);
// Après un remplacement forcé de main, le commit de départ n'est plus dans l'historique : on le demande à GitHub,
// sinon on compare avec le commit précédent.
if (!known()) tryGit('fetch', '--depth=1', 'origin', ref);
if (!known()) console.log(`Commit de départ ${ref} introuvable : comparaison avec le commit précédent.`);
const base = known() ? tryGit('merge-base', ref, 'HEAD') || ref : git('rev-parse', 'HEAD^');
const changed = git('diff', '--name-only', base, 'HEAD', '--', 'app/').split('\n').filter(Boolean);
const before = JSON.parse(git('show', `${base}:app/version.json`)).currentVersion;
const now = JSON.parse(readFileSync('app/version.json', 'utf8')).currentVersion;
if (changed.length && before === now) {
  console.error(`app/ a changé (${changed.length} fichier(s)) mais la version est toujours ${now}.\nSans nouveau numéro, les téléphones gardent l'ancienne appli. Voir README, « Release ».`);
  process.exit(1);
}
console.log(changed.length ? `Version ${before} → ${now}.` : 'app/ inchangé.');
