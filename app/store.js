// Historique des trajets dans IndexedDB (quota bien plus large que localStorage, surtout sur iPhone).
// Repli sur localStorage si IndexedDB est indisponible (navigation privée de vieux Safari).
const LS = 'ix4.trips';
let dbp = null;
function db() {
  dbp ??= new Promise((ok, ko) => {
    const r = indexedDB.open('ix4', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('trips', { keyPath: 'start' });
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  }).then(async (d) => { // migration unique depuis l'ancien stockage localStorage
    const old = lsAll(); // lecture tolérante : un vieux JSON abîmé ne doit pas bloquer IndexedDB pour toujours
    if (old.length) { await tx(d, 'readwrite', (s) => old.forEach((t) => s.put(t))); localStorage.removeItem(LS); }
    return d;
  });
  return dbp;
}
const tx = (d, mode, fn) => new Promise((ok, ko) => {
  const x = d.transaction('trips', mode), r = fn(x.objectStore('trips'));
  x.oncomplete = () => ok(r?.result); x.onerror = () => ko(x.error);
});
const lsAll = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };

export async function allTrips() {
  try { return ((await tx(await db(), 'readonly', (s) => s.getAll())) || []).sort((a, b) => b.start - a.start); } catch { return lsAll(); }
}
export async function addTrip(t) {
  try { await tx(await db(), 'readwrite', (s) => s.put(t)); } catch { localStorage.setItem(LS, JSON.stringify([t, ...lsAll()])); }
}
export async function clearTrips() {
  try { await tx(await db(), 'readwrite', (s) => s.clear()); } catch { localStorage.removeItem(LS); }
}
