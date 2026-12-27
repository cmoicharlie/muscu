// Déplacer des blocs dans une liste : au doigt ou à la souris par la poignée, ou avec les flèches du clavier.
function sortable(list, done, onbusy = () => {}) {
  const ids = () => [...list.children].map(e => e.dataset.id);
  for (const item of list.children) {
    const grip = item.querySelector('.grip'); if (!grip) continue;
    grip.onkeydown = e => { const n = { ArrowUp: -1, ArrowDown: 1 }[e.key], all = [...list.children], to = all.indexOf(item) + n; if (!n || !all[to]) return; e.preventDefault(); n < 0 ? all[to].before(item) : all[to].after(item); done(ids(), item.dataset.id); };
    grip.onpointerdown = e => {
      if (e.button) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); onbusy(true); item.classList.add('lift'); let y0 = e.clientY, y = y0, moved = false, frame; const before = ids().join(), box = list.closest('[data-scroll]');
      const place = () => {
        item.style.transform = `translateY(${y - y0}px)`; const high = item.getBoundingClientRect().top, low = high + item.offsetHeight;
        for (const o of list.children) { if (o === item) continue; const r = o.getBoundingClientRect(), c = r.top + r.height / 2, after = item.compareDocumentPosition(o) & 4;
          if (after ? low > c : high < c) { const was = item.offsetTop; after ? o.after(item) : o.before(item); y0 += item.offsetTop - was; item.style.transform = `translateY(${y - y0}px)`; moved = true; break; } }
      };
      // Près du haut ou du bas, la page défile toute seule.
      const roll = () => { const r = box.getBoundingClientRect(), n = y < r.top + 60 ? -7 : y > r.bottom - 60 ? 7 : 0, was = box.scrollTop; if (n) { box.scrollTop += n; y0 -= box.scrollTop - was; place(); } frame = requestAnimationFrame(roll); }; frame = requestAnimationFrame(roll);
      grip.onpointermove = m => { y = m.clientY; place(); };
      grip.onpointerup = grip.onpointercancel = () => { cancelAnimationFrame(frame); grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; item.classList.remove('lift'); item.style.transform = ''; onbusy(false); if (moved && ids().join() !== before) done(ids()); };
    };
  }
}
export { sortable };
