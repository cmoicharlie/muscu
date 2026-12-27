import { h, sheet, btn, field } from './ui.js';
import { number } from './calc.js';
// Molette au bord de l'écran : glisser vers le haut augmente, toucher un chiffre y va, toucher le bouton permet de l'écrire.
const GAP = 58, calm = matchMedia('(prefers-reduced-motion:reduce)');
function wheel({ side, unit, label, value, step, min = 0, max = 999, onchange, onbusy = () => {} }) {
  let base, pos, frame = 0, drag = null;
  const fmt = v => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 }), at = i => +(base + i * step).toFixed(2), lowest = () => Math.ceil((min - base) / step - 1e-6), highest = () => Math.floor((max - base) / step + 1e-6);
  const items = Array.from({ length: 7 }, () => h('span', { className: 'n', 'aria-hidden': 'true' })), big = h('b'), pill = h('button', { type: 'button', className: 'pill' }, big, h('small', { textContent: unit }));
  const el = h('div', { className: 'wheel ' + side, role: 'spinbutton', tabIndex: 0, 'aria-label': label }, h('div', { className: 'disc' }), items, pill); pill.tabIndex = -1;
  const clamp = p => Math.max(lowest(), Math.min(highest(), p));
  function paint() {
    const mid = Math.round(pos); big.textContent = fmt(at(mid));
    items.forEach((e, k) => { const i = mid + k - 3, d = i - pos, y = d * GAP, off = Math.abs(d), x = (Math.sqrt(Math.max(0, 1 - ((y - 40) / 260) ** 2)) - 1) * 70 * (side === 'left' ? 1 : -1); e.textContent = i < lowest() || i > highest() ? '' : fmt(at(i)); e.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${Math.max(.6, 1 - off * .08).toFixed(2)})`; e.style.opacity = off < .55 ? 0 : (Math.max(0, .85 - (off - 1) * .4) * Math.max(0, Math.min(1, (y + 112) / 40))).toFixed(2); });
    pill.classList.toggle('long', big.textContent.length > 4);
  }
  function tell() { el.setAttribute('aria-valuenow', value); el.setAttribute('aria-valuetext', `${fmt(value)} ${unit}`); }
  function settle(target) {
    cancelAnimationFrame(frame); target = clamp(Math.round(target)); const from = pos, t0 = performance.now(), time = calm.matches ? 0 : Math.min(600, 160 + Math.abs(target - from) * 45);
    const next = at(target); if (next !== value) { value = next; tell(); onchange(value); }
    const run = now => { const k = time ? Math.min(1, (now - t0) / time) : 1; pos = from + (target - from) * (1 - (1 - k) ** 3); paint(); if (k < 1) frame = requestAnimationFrame(run); else onbusy(false); }; onbusy(true); run(t0);
  }
  function set(v, s = step) { cancelAnimationFrame(frame); step = s; value = +v; base = value - Math.floor(value / step + 1e-6) * step; pos = Math.round((value - base) / step); tell(); paint(); }
  el.onpointerdown = e => { if (e.button) return; cancelAnimationFrame(frame); drag = { y: e.clientY, pos, moved: 0, last: e.clientY, t: e.timeStamp, v: 0 }; el.setPointerCapture(e.pointerId); onbusy(true); };
  el.onpointermove = e => { if (!drag) return; const dt = Math.max(1, e.timeStamp - drag.t); drag.v = .6 * drag.v + .4 * (e.clientY - drag.last) / dt; drag.last = e.clientY; drag.t = e.timeStamp; drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y)); pos = Math.max(lowest() - .4, Math.min(highest() + .4, drag.pos - (e.clientY - drag.y) / GAP)); paint(); };
  el.onpointerup = e => {
    if (!drag) return; const d = drag; drag = null;
    if (d.moved > 6) return settle(pos - (e.timeStamp - d.t > 80 ? 0 : d.v * 140 / GAP));
    const r = el.getBoundingClientRect(), n = Math.round((e.clientY - r.top - r.height / 2) / GAP); if (n) settle(Math.round(pos) + n); else { settle(pos); type(); }
  };
  el.onpointercancel = () => { if (drag) { drag = null; settle(pos); } };
  el.onwheel = e => { e.preventDefault(); settle(Math.round(pos) + Math.sign(e.deltaY)); };
  el.onkeydown = e => { const n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key]; if (n) { e.preventDefault(); settle((frame, Math.round((value - base) / step)) + n); } else if (e.key === 'Enter') { e.preventDefault(); type(); } };
  function type() {
    sheet(label, close => {
      const input = h('input', { type: 'text', inputMode: 'decimal', value: fmt(value), autocomplete: 'off' });
      setTimeout(() => { input.focus(); input.select(); });
      return h('form', { onsubmit(e) { e.preventDefault(); const v = number(input.value); if (!(v >= min && v <= max) || (Number.isInteger(step) && min > 0 && !Number.isInteger(v))) { input.setAttribute('aria-invalid', 'true'); return input.select(); } set(v); onchange(value); close(); } }, field(unit === 'kg' ? 'Poids en kg' : 'Nombre de répétitions', input), h('button', { className: 'go' }, 'Valider'));
    });
  }
  set(value); return { el, set };
}
export { wheel };
