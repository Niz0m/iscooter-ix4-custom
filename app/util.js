// Petits outils sans état : DOM, stockage local, plateforme, fichiers.
export const $ = (id) => document.getElementById(id);
export const ls = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('ix4.' + k)) ?? d; } catch { return d; } },
  put: (k, v) => localStorage.setItem('ix4.' + k, JSON.stringify(v)),
};
export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function haptic(ms = 8) { try { navigator.vibrate?.(ms); } catch { /* iPhone : pas de vibration web */ } }
export function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
