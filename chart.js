// Une seule courbe dans le temps, avec lecture au doigt ou à la souris. Couleurs : variables CSS --line-c, --dim, --ink, --grid.
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, a = {}, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
function ticks(min, max, whole) {
  const span = max - min || Math.max(2, max * .1), raw = Math.max(span / 3, whole ? 1 : 0), p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw && (!whole || Number.isInteger(s))), a = Math.max(0, Math.floor(min / step) * step), l = [a];
  while (l.at(-1) < max || l.length < 2) l.push(+(l.at(-1) + step).toFixed(6)); return l;
}
// points : [{ date: 'AAAA-MM-JJ', value, note }] dans l'ordre. Rend { destroy }.
function lineChart(el, points, { unit = '', label = '', whole = false, format = v => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) } = {}) {
  el.classList.add('sp-chart'); let size = '';
  const day = (s, o = { day: 'numeric', month: 'short' }) => new Date(s + 'T12:00').toLocaleDateString('fr-FR', o), t = s => +new Date(s + 'T12:00');
  function draw() {
    const W = el.clientWidth, H = el.clientHeight; if (W < 60 || H < 50) return; size = W + 'x' + H;
    const vals = points.map(p => p.value), T = ticks(Math.min(...vals), Math.max(...vals), whole), lo = T[0], hi = T.at(-1), L = 12 + 7 * Math.max(...T.map(v => format(v).length)), R = 14, top = 12, B = 24;
    const a = t(points[0].date), b = t(points.at(-1).date), x = p => a === b ? (L + W - R) / 2 : L + (W - L - R) * (t(p.date) - a) / (b - a), y = v => top + (H - top - B) * (1 - (v - lo) / (hi - lo));
    const last = points.at(-1), s = svg('svg', { width: W, height: H, role: 'img', 'aria-label': `${label} : ${points.length} mesure${points.length > 1 ? 's' : ''}, dernière valeur ${format(last.value)} ${unit} le ${day(last.date)}` });
    for (const v of T) s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, format(v)));
    const year = b - a > 300 * 864e5 ? { month: 'short', year: '2-digit' } : undefined; s.append(svg('text', { x: a === b ? x(last) : L, y: H - 5, 'text-anchor': a === b ? 'middle' : 'start' }, day(points[0].date, year))); if (a !== b) s.append(svg('text', { x: W - R, y: H - 5, 'text-anchor': 'end' }, day(last.date, year)));
    if (points.length > 1) s.append(svg('path', { class: 'curve', d: points.map((p, i) => (i ? 'L' : 'M') + x(p).toFixed(1) + ' ' + y(p.value).toFixed(1)).join('') }));
    if (points.length <= 14) for (const p of points.slice(0, -1)) s.append(svg('circle', { cx: x(p), cy: y(p.value), r: 3, class: 'small' }));
    s.append(svg('circle', { cx: x(last), cy: y(last.value), r: 5, class: 'dot' }));
    const cross = svg('line', { y1: top, y2: H - B, class: 'cross', visibility: 'hidden' }), mark = svg('circle', { r: 5, class: 'dot', visibility: 'hidden' }); s.append(cross, mark);
    const tip = document.createElement('div'); tip.className = 'sp-tip'; tip.hidden = true;
    const show = e => {
      const r = s.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, p = points.reduce((m, q) => Math.abs(x(q) - px) < Math.abs(x(m) - px) ? q : m), at = x(p);
      for (const [k, v] of [['x1', at], ['x2', at], ['visibility', 'visible']]) cross.setAttribute(k, v); for (const [k, v] of [['cx', at], ['cy', y(p.value)], ['visibility', 'visible']]) mark.setAttribute(k, v);
      const strong = document.createElement('b'), small = document.createElement('span'); strong.textContent = `${format(p.value)} ${unit}`; small.textContent = [day(p.date, { day: 'numeric', month: 'short', year: 'numeric' }), p.note].filter(Boolean).join(' · ');
      tip.replaceChildren(strong, small); tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, at - tip.offsetWidth / 2)) + 'px';
    }, hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); mark.setAttribute('visibility', 'hidden'); };
    s.addEventListener('pointerdown', show); s.addEventListener('pointermove', show); s.addEventListener('pointerleave', hide); s.addEventListener('pointercancel', hide);
    el.replaceChildren(s, tip);
  }
  const watch = new ResizeObserver(() => { if (size !== el.clientWidth + 'x' + el.clientHeight) draw(); }); watch.observe(el); draw();
  return { destroy: () => watch.disconnect() };
}
export { lineChart };
