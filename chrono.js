import { h, btn, iconBtn, sheet } from './ui.js';
// Chrono visible sur toutes les pages. Il garde l'heure de départ, pas un compteur : il reste juste si l'appli est fermée puis rouverte.
const KEY = 'muscu-chrono', LAST = 'muscu-repos'; let box, embed = false, s = null, timer, audio, lock = null, wanted = false;
try { s = JSON.parse(localStorage.getItem(KEY)); } catch {}
const keep = () => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {} };
const clock = sec => { sec = Math.max(0, sec); const m = Math.floor(sec / 60), hh = Math.floor(m / 60); return (hh ? hh + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(Math.floor(sec % 60)).padStart(2, '0'); };
const now = () => s.paused ?? Date.now(), passed = () => (now() - s.start) / 1000, left = () => s.total - passed();

// Le son n'est permis sur iPhone qu'après un appui : on le prépare à ce moment-là.
function unlock() { try { if (navigator.audioSession) navigator.audioSession.type = 'transient'; audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch {} }
function ring() {
  navigator.vibrate?.([200, 100, 200]); if (!audio || audio.state !== 'running') return;
  [0, .22, .44].forEach((d, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d; o.frequency.value = i === 2 ? 1175 : 880; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .2); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .21); });
}
// Écran allumé tant que le chrono tourne ou qu'une séance est ouverte.
async function awake(on = wanted) {
  if (embed) return; wanted = on; const need = (wanted || (s && s.paused == null)) && !document.hidden;
  try { if (need && !lock) { lock = 'wait'; const l = await navigator.wakeLock.request('screen'); lock = l; l.onrelease = () => { if (lock === l) lock = null; }; } else if (!need && lock?.release) { const l = lock; lock = null; await l.release(); } } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (box && !document.hidden) { awake(); draw(); } });

function startRest(total) { unlock(); try { localStorage.setItem(LAST, total); } catch {} s = { mode: 'repos', start: Date.now(), total, paused: null, rang: false }; draw(); }
function startFree() { unlock(); s = { mode: 'libre', start: Date.now(), paused: null }; draw(); }
const stopRest = () => { if (s?.mode === 'repos') stop(); }; // fin de séance : plus de repos à attendre, le chrono libre continue
function stop() { s = null; draw(); }
function toggle() { unlock(); if (s.paused == null) s.paused = Date.now(); else { s.start += Date.now() - s.paused; s.paused = null; } draw(); }
function add(n) { unlock(); s.total = Math.max(5, s.total + n); if (left() > 0) s.rang = false; draw(); }
let time, bar, shape = '';
function draw() {
  if (!box) return; keep(); awake(); clearInterval(timer); box.hidden = !s; if (!s) { shape = ''; return; }
  const k = s.mode + (s.paused != null); if (k !== shape) {
    shape = k; time = h('b', { className: 'time' }); bar = h('i', { className: 'fill' }); const say = h('span', { className: 'say' });
    box.replaceChildren(bar, h('button', { type: 'button', className: 'what', onclick: open, 'aria-label': 'Régler le chrono' }, time, say), s.mode === 'repos' ? [btn('−15', () => add(-15), { 'aria-label': 'Retirer 15 secondes' }), btn('+15', () => add(15), { 'aria-label': 'Ajouter 15 secondes' })].reduce((d, b) => (d.append(b), d), h('span', { className: 'adj' })) : '', iconBtn(s.paused != null ? 'lecture' : 'pause', s.paused != null ? 'Reprendre' : 'Pause', toggle), iconBtn('fermer', 'Fermer le chrono', stop));
  }
  tick(); if (s.paused == null) timer = setInterval(tick, 200);
}
function tick() {
  const rest = s.mode === 'repos', l = rest ? left() : 0, over = rest && l <= 0; time.textContent = rest ? over ? '+' + clock(-l) : clock(Math.ceil(l)) : clock(passed());
  box.querySelector('.say').textContent = s.paused != null ? 'En pause' : over ? 'Repos terminé' : rest ? 'Repos' : 'Chrono'; box.classList.toggle('over', over); bar.style.transform = `scaleX(${rest ? over ? 1 : Math.min(1, l / s.total) : 0})`;
  if (over && !s.rang) { s.rang = true; keep(); if (l > -3) ring(); }
}
function open() {
  let last = 90; try { last = +localStorage.getItem(LAST) || 90; } catch {}
  sheet('Chrono', close => [h('p', { className: 'dim', textContent: 'Compte à rebours' }), h('div', { className: 'grid3' }, [30, 60, 90, 120, 150, 180].map(t => btn(clock(t), () => { startRest(t); close(); }, { 'aria-pressed': String(t === last) }))), btn('Chrono libre', () => { startFree(); close(); }, { className: 'wide' }), s ? btn('Arrêter le chrono', () => { stop(); close(); }, { className: 'wide' }) : '']);
}
// inside : dans le dashboard, on ne force pas l'écran de l'ordinateur à rester allumé.
function mount(el, inside) { box = el; embed = inside; shape = ''; draw(); return () => { clearInterval(timer); if (box === el) box = null; }; }
export { mount, startRest, stopRest, open, unlock, awake, clock };
