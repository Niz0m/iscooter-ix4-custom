// Interface commune : écriture du texte, messages, bannières, double appui, fenêtre d'aide.
import { $, isIOS, haptic } from './util.js';
import { t } from './i18n.js';

export const cache = new Map();
export function set(id, v) { if (cache.get(id) !== v) { cache.set(id, v); $(id).textContent = v; } } // écrit seulement si ça change

export function toast(msg) {
  document.querySelector('.toast')?.remove();
  const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = msg;
  document.body.append(d); setTimeout(() => d.remove(), 3200);
}

/* ---------------- bannières ---------------- */
const bannerEls = new Map();
export function banner(id, html, wire, cls = '') {
  closeBanner(id);
  const el = document.createElement('div'); el.className = `banner ${cls}`; el.innerHTML = html;
  el.querySelector('[data-later]')?.addEventListener('click', () => closeBanner(id));
  wire?.(el); $('banners').append(el); bannerEls.set(id, el);
}
banner.has = (id) => bannerEls.has(id);
export function closeBanner(id) { bannerEls.get(id)?.remove(); bannerEls.delete(id); }

// Action destructive : deux appuis (« Sûr ? ») avant d'agir.
export function confirm2(btn, fn) {
  btn.addEventListener('click', () => {
    if (btn.classList.contains('arm')) { clearTimeout(btn._t); btn.classList.remove('arm'); btn.textContent = btn._lbl; fn(); return; }
    btn._lbl = btn.textContent; btn.classList.add('arm'); btn.textContent = t('btn.sure');
    btn._t = setTimeout(() => { btn.classList.remove('arm'); btn.textContent = btn._lbl; }, 4000);
  });
}

/* ---------------- aide ---------------- */
// Contenu en plus pour certaines aides, fourni par le module concerné : helpExtra[clé] = () => ({ html, wire }).
export const helpExtra = {};
export function help(key) {
  $('helpTitle').textContent = t(key + '.t');
  const extra = helpExtra[key]?.();
  let html = `<p>${t(key + '.x')}</p>${extra?.html ?? ''}`;
  if (key === 'help.ble' && isIOS) html += `<p><a class="btn primary" href="https://apps.apple.com/app/id1492822055" target="_blank" rel="noopener">Bluefy</a></p>`;
  $('helpBody').innerHTML = html;
  extra?.wire?.();
  $('helpDlg').showModal();
}
document.addEventListener('click', (e) => { const h = e.target.closest('[data-help]'); if (h) help(h.dataset.help); });
document.addEventListener('pointerdown', (e) => { if (e.target.closest('.btn, .tabs a, .prof, .tg, .seg4 button')) haptic(); });
