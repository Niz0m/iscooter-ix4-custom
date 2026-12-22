// Aides communes aux tests de trajets.
import assert from 'node:assert/strict';
export const newTripLike = () => ({ start: 0, dist: 0, moveSec: 0, vmax: 0, gmax: 0, tmax: null, bmin: null, wmax: 0, wh: 0, bstart: null });
export const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} attendu ≈ ${b} (± ${tol})`);
