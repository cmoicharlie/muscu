const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.includes('-') || k === 'role' ? e.setAttribute(k, v) : e[k] = v;
  e.append(...kids.flat(9).filter(k => k != null && k !== false && k !== '')); return e;
};
const ICONS = {
  accueil: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', exos: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12', seances: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', stats: 'M4 20V4M4 20h16M8 15l4-4 3 2 5-6', poids: 'M5 5h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM8 9a5.500 5.500 0 018 0l-2.500 2.500h-3z',
  diet: 'M7 3v6a2.500 2.500 0 005 0V3M9.500 3v18M17 3c-2 1.500-2.500 4-2.500 7H17zM17 3v18',
  chrono: 'M12 8v5l3 2M9 2h6M12 5a8 8 0 100 16 8 8 0 000-16z', plus: 'M12 5v14M5 12h14', reglages: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', retour: 'M15 5l-7 7 7 7', droite: 'M9 5l7 7-7 7', fermer: 'M6 6l12 12M18 6L6 18', pause: 'M9 6v12M15 6v12', lecture: 'M8 5l11 7-11 7z', poignee: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', fait: 'M5 12.500l4.500 4.500L19 7.500',
};
const icon = name => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s; };
const btn = (text, onclick, props = {}) => h('button', { type: 'button', onclick, ...props }, text);
const iconBtn = (name, label, onclick, props = {}) => h('button', { type: 'button', className: 'ic', 'aria-label': label, onclick, ...props }, icon(name));

// Réglé par mount : toast = élément des messages, sheets = où s'ouvrent les panneaux, modal = panneaux sur tout l'écran (iPhone).
const env = { toast: null, sheets: null, modal: true, open: 0 };
let toastTimer;
function toast(text, action, run) {
  const t = env.toast; clearTimeout(toastTimer); t.replaceChildren(h('span', { textContent: text }), ...(action ? [btn(action, () => { t.hidden = true; run(); })] : [])); t.hidden = false;
  toastTimer = setTimeout(() => t.hidden = true, action ? 7000 : 4000);
}
// Panneau qui monte du bas. body(close, redraw) rend son contenu.
function sheet(title, body) {
  const box = h('dialog', { className: 'sheet', 'aria-label': title }), inner = h('div', { className: 'inner' }), close = () => box.close();
  const draw = () => { const top = box.scrollTop; inner.replaceChildren(...[body(close, draw)].flat(9).filter(Boolean)); box.scrollTop = top; };
  box.append(h('div', { className: 'head' }, h('h2', { textContent: title }), iconBtn('fermer', 'Fermer', close)), inner); draw();
  box.onclick = e => { if (e.target === box) close(); }; const where = env.sheets || document.body, before = where.getRootNode().activeElement; env.open++;
  // Dans le dashboard, le panneau reste dans son cadre : ce qui est derrière est désactivé à la main.
  const shade = env.modal ? null : h('div', { className: 'shade', onclick: close }), behind = env.modal ? [] : [...where.children].filter(e => !e.inert);
  box.onclose = () => { env.open--; box.remove(); shade?.remove(); for (const e of behind) e.inert = false; if (!env.modal && before?.isConnected) before.focus({ preventScroll: true }); };
  if (env.modal) { where.append(box); box.showModal(); } else { for (const e of behind) e.inert = true; box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; where.append(shade, box); box.show(); }
  return { close, draw };
}
const ask = (title, text, yes, run) => sheet(title, close => [h('p', { textContent: text }), h('div', { className: 'two' }, btn('Annuler', close), btn(yes, () => { close(); run(); }, { className: 'danger' }))]);
function stepper(value, { step = 1, min = 0, max = 999, label, format = v => v, set }) {
  const out = h('output', { textContent: format(value) }), go = n => { const v = Math.max(min, Math.min(max, value + n)); if (v === value) return; value = v; out.textContent = format(v); set(v); };
  return h('div', { className: 'stepper', role: 'group', 'aria-label': label }, btn('−', () => go(-step), { 'aria-label': 'Moins, ' + label }), out, btn('+', () => go(step), { 'aria-label': 'Plus, ' + label }));
}
const seg = (options, value, set, label) => h('div', { className: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t]) => btn(t, () => set(v), { 'aria-pressed': String(v === value) })));
const field = (label, input) => h('label', { className: 'field' }, h('span', { textContent: label }), input);
export { env, h, icon, btn, iconBtn, toast, sheet, ask, stepper, seg, field };
