// Clôture automatique du trajet : aucun trajet perdu si on oublie « Terminer ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripStale, tripHasContent, finishTrip, TRIP_GAP_MS } from '../app/calc.js';

const at = (h, m = 0) => new Date(2026, 11, 12, h, m).getTime(); // 12/12/2026, heure locale
const trip = (o) => ({ start: at(8), dist: 3.2, moveSec: 600, vmax: 30, gmax: 0, tmax: null, bmin: null, wmax: 0, ...o });

test('trajet encore en cours : moins de 20 min sans rouler, même jour', () => {
  assert.equal(tripStale(trip({ last: at(8, 30) }), at(8, 45)), false);
});

test('20 min sans rouler : trajet terminé', () => {
  assert.equal(tripStale(trip({ last: at(8, 30) }), at(8, 30) + TRIP_GAP_MS + 1000), true);
});

test('changement de jour : trajet terminé, même après 5 min', () => {
  const late = new Date(2026, 11, 12, 23, 58).getTime(), next = new Date(2026, 11, 13, 0, 3).getTime();
  assert.equal(tripStale(trip({ last: late }), next), true);
});

test('ancien trajet sans « last » : fin estimée = départ + temps en mouvement', () => {
  const tr = trip({ start: at(8), moveSec: 600 });
  assert.equal(tripStale(tr, at(8, 20)), false); // 8 h 10 + 10 min
  assert.equal(tripStale(tr, at(8, 31)), true);
  assert.equal(finishTrip(tr).end, at(8, 10));
});

test('trajet trop court : pas rangé dans l\'historique', () => {
  assert.equal(tripHasContent(trip({ dist: 0.01, moveSec: 10 })), false);
  assert.equal(tripHasContent(trip({ dist: 0.06, moveSec: 10 })), true);
  assert.equal(tripHasContent(trip({ dist: 0, moveSec: 40 })), true);
  assert.equal(tripHasContent(null), false);
});

test('fiche d\'historique : fin et moyenne en mouvement', () => {
  const f = finishTrip(trip({ last: at(8, 25), dist: 5, moveSec: 900 }));
  assert.equal(f.end, at(8, 25)); assert.equal(f.avg, 20);
  assert.equal(finishTrip(trip({ moveSec: 0, dist: 0 }), 5).avg, 0);
});
