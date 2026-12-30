import * as C from './calc.js'; import * as chrono from './chrono.js';
import { env, h, icon, btn, iconBtn, toast, sheet, ask, stepper, seg, field } from './ui.js';
import { wheel } from './wheel.js'; import { sortable } from './sort.js'; import { lineChart } from './chart.js';
// Posés par mount : l'appli iPhone et le dashboard n'ont pas le même magasin de données.
let store, data, status, put, remove, main, nav, vue = null, embed = false, where;
const MUSCLES = ['Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Quadriceps', 'Ischios', 'Fessiers', 'Mollets', 'Abdos', 'Cardio', 'Autre'], DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'], DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const PAGES = [['accueil', 'Accueil'], ['exos', 'Exos'], ['seances', 'Séances'], ['stats', 'Stats'], ['diet', 'Diet'], ['poids', 'Poids']];
const cap = t => t[0].toUpperCase() + t.slice(1), plural = (n, t) => `${n} ${t}${n > 1 ? 's' : ''}`, today = () => C.iso();
const route = () => { const [page, id] = where.get().split('/'); return { page: page || 'accueil', id }; }, go = to => where.set(to);
const says = (e, s) => e.bodyweight ? (+s.weight ? `+${C.kg(s.weight)} kg × ${s.reps}` : `${s.reps} rép.`) : `${C.kg(s.weight)} kg × ${s.reps}`;
let busy = false, late = false, charts = [], shown = '', far = [];
const setBusy = v => { busy = v; if (!v && late) { late = false; draw(); } };

const top = (title, ...right) => h('header', {}, h('h1', { textContent: title }), right, iconBtn('chrono', 'Ouvrir le chrono', chrono.open));
const card = (...kids) => h('section', { className: 'card' }, kids), empty = (text, ...kids) => h('section', { className: 'card empty' }, h('p', { textContent: text }), kids);
const chart = (points, opts, className = 'plot') => { const el = h('div', { className }); charts.push([el, points, opts]); return el; };

// ---- Accueil ----
function home() {
  const t = today(), run = C.running(data), p = C.plan(data, t), n = C.counts(data, t), past = C.finished(data), list = w => h('ul', { className: 'mini' }, w.blocks.map(b => h('li', {}, h('span', { textContent: C.exercise(data, b.exercise_id).name }), h('span', { className: 'dim', textContent: plural(b.sets, 'série') }))));
  const other = C.workouts(data).filter(w => w.blocks.length).length > 0 && btn('Choisir une autre séance', choose, { className: 'wide' });
  let now;
  if (run) now = card(h('p', { className: 'over-title', textContent: 'Séance en cours' }), h('h2', { className: 'big', textContent: run.name }), h('p', { className: 'dim', textContent: `${run.date === t ? 'Commencée aujourd’hui' : 'Commencée ' + C.when(run.date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${plural(C.setsOf(data, run.id).length, 'série')}` }), btn('Reprendre', () => go('faire'), { className: 'go' }), btn('Terminer', () => finish(run), { className: 'wide' }));
  else if (C.workouts(data).length && !C.workouts(data).some(w => w.blocks.length)) { const w = C.workouts(data)[0]; now = empty(`« ${w.name} » n’a pas encore d’exercice. Ajoute-les pour pouvoir commencer.`, btn('Ajouter des exercices', () => { go('seances/' + w.id); addTo(w); }, { className: 'go' })); }
  else if (!C.workouts(data).length) now = empty('Tu n’as pas encore de séance. Crée la tienne, ou pars d’un exemple que tu modifieras.', btn('Créer ma séance', () => go('seances'), { className: 'go' }), btn('Partir d’un exemple', example, { className: 'wide' }));
  else if (p.workout) now = card(h('p', { className: 'over-title', textContent: 'Séance du jour' }), h('h2', { className: 'big', textContent: p.workout.name }), list(p.workout), btn('Commencer', () => begin(p.workout), { className: 'go' }), other);
  else now = card(h('p', { className: 'over-title', textContent: 'Aujourd’hui' }), h('h2', { className: 'big', textContent: p.done.length ? 'Séance faite' : 'Repos' }), p.next && h('p', { className: 'dim', textContent: `Prochaine : ${p.next.workout.name}, ${C.when(p.next.date, { weekday: 'long' })}` }), other);
  const wait = status.waiting, sync = !status.online && h('p', { className: 'note', textContent: embed ? 'Pas de connexion : tu peux consulter, mais pas modifier.' : wait ? `Pas de connexion. ${plural(wait, 'changement')} ${wait > 1 ? 'partiront' : 'partira'} au retour d’internet.` : 'Pas de connexion. Tu peux continuer, tout est gardé sur le téléphone.' });
  return [top(cap(C.when(t, { weekday: 'long', day: 'numeric', month: 'short' })), embed ? '' : iconBtn('reglages', 'Réglages', settings)), status.loaded && sync, now,
    card(h('div', { className: 'week' }, C.week(data, t).map((d, i) => h('div', { className: (d.done ? 'done ' : '') + (d.today ? 'today ' : '') + (d.planned ? 'planned' : ''), 'aria-label': `${DAY_NAMES[i]} : ${d.done ? 'séance faite' : d.planned ? 'séance prévue' : 'rien'}`, role: 'img' }, h('span', { textContent: DAYS[i] }), h('i', {}, d.done && icon('fait'))))),
      h('div', { className: 'tiles' }, [[n.week, 'cette semaine'], [n.month, 'ce mois-ci'], [n.total, 'en tout']].map(([v, t]) => h('div', {}, h('b', { textContent: v }), h('span', { textContent: t }))))),
    past.length ? h('section', {}, h('h2', { textContent: 'Séances réalisées' }), h('div', { className: 'list' }, past.slice(0, limit).map(s => { const sets = C.setsOf(data, s.id); return h('button', { type: 'button', className: 'line', onclick: () => detail(s.id) }, h('span', { className: 'txt' }, h('b', { textContent: s.name }), h('small', { textContent: `${cap(C.when(s.date))} · ${C.minutes(s)} min · ${plural(sets.length, 'série')}` })), h('span', { className: 'dim', textContent: `${Math.round(C.volume(sets)).toLocaleString('fr-FR')} kg` }), icon('droite')); })), past.length > limit && btn('Voir plus', () => { limit += 30; draw(); }, { className: 'wide' })) : ''];
}
let limit = 6;
const choose = () => sheet('Choisir une séance', close => h('div', { className: 'list' }, C.workouts(data).filter(w => w.blocks.length).map(w => h('button', { type: 'button', className: 'line', onclick: () => { close(); begin(w); } }, h('span', { className: 'txt' }, h('b', { textContent: w.name }), h('small', { textContent: plural(w.blocks.length, 'exercice') })), icon('droite')))));
function example() {
  const id = n => data.sport_exercises.find(e => e.name === n)?.id, one = (name, position, list) => put('sport_workouts', { name, position, days: [], blocks: list.map(([n, sets, reps, rest]) => ({ exercise_id: id(n), sets, reps, rest })).filter(b => b.exercise_id) });
  one('Poussée', 1, [['Développé couché', 4, 8, 120], ['Développé incliné', 3, 10, 90], ['Développé militaire', 3, 10, 90], ['Élévations latérales', 3, 12, 60], ['Extension à la poulie', 3, 12, 60]]);
  one('Tirage', 2, [['Tractions', 4, 8, 120], ['Rowing barre', 3, 10, 90], ['Tirage vertical', 3, 10, 90], ['Oiseau', 3, 12, 60], ['Curl barre', 3, 10, 60]]);
  one('Jambes', 3, [['Squat', 4, 8, 150], ['Presse à cuisses', 3, 10, 120], ['Soulevé de terre roumain', 3, 10, 90], ['Leg curl', 3, 12, 60], ['Mollets debout', 3, 15, 60]]);
  toast('Trois séances créées. Modifie-les dans « Séances ».');
}
function detail(id) {
  const box = sheet('Séance', (close, redraw) => {
    const s = data.sport_sessions.find(x => x.id === id); if (!s) { setTimeout(close); return ''; } const sets = C.setsOf(data, id), exos = [...new Set(sets.map(x => x.exercise_id))];
    return [h('p', { className: 'lead', textContent: s.name }), h('p', { className: 'dim', textContent: `${cap(C.when(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}, ${C.minutes(s)} min` }), exos.map(x => { const e = C.exercise(data, x); return h('div', { className: 'group' }, h('b', { textContent: e.name }), chips(e, sets.filter(k => k.exercise_id === x), redraw)); }), h('p', { className: 'dim', textContent: 'Touche une série pour la corriger.' }),
      btn('Supprimer la séance', () => ask('Supprimer la séance ?', 'Ses séries seront retirées de tes statistiques.', 'Supprimer', () => { box.close(); remove('sport_sessions', id); }), { className: 'wide danger' })];
  });
}
const chips = (e, sets, after) => h('div', { className: 'chips' }, sets.map((s, i) => btn(says(e, s), () => editSet(e, s, i + 1, after), { 'aria-label': `Série ${i + 1}, ${says(e, s)}, modifier` })));
function editSet(e, s, n, after = () => {}) {
  sheet(`Série ${n}`, close => {
    const w = h('input', { inputMode: 'decimal', value: C.kg(s.weight).replace(/\s/g, '') }), r = h('input', { inputMode: 'numeric', value: s.reps });
    return h('form', { onsubmit(ev) { ev.preventDefault(); const kg = C.number(w.value), reps = C.number(r.value); w.removeAttribute('aria-invalid'); r.removeAttribute('aria-invalid'); if (!(kg >= 0 && kg <= 999)) return w.setAttribute('aria-invalid', 'true'); if (!(Number.isInteger(reps) && reps > 0 && reps < 1000)) return r.setAttribute('aria-invalid', 'true'); put('sport_sets', { id: s.id, weight: kg, reps }); close(); after(); } },
      field(e.bodyweight ? 'Lest en kg' : 'Poids en kg', w), field('Répétitions', r), h('button', { className: 'go' }, 'Enregistrer'), btn('Supprimer cette série', () => { remove('sport_sets', s.id); close(); after(); }, { className: 'wide danger' }));
  });
}
function settings() {
  sheet('Réglages', close => [h('p', { textContent: status.online ? 'Synchronisé avec ton dashboard.' : 'Pas de connexion pour le moment.' }), status.waiting ? h('p', { className: 'dim', textContent: `${plural(status.waiting, 'changement')} à envoyer.` }) : '', btn('Synchroniser maintenant', () => { store.sync(); close(); }, { className: 'wide' }),
    btn('Déconnecter ce téléphone', () => ask('Déconnecter ce téléphone ?', status.waiting ? `${plural(status.waiting, 'changement')} non envoyé${status.waiting > 1 ? 's' : ''} : ils seront perdus.` : 'Tes données restent dans le dashboard. Il faudra un nouveau code pour revenir.', 'Déconnecter', () => { close(); store.logout(); }), { className: 'wide danger' })]);
}

// ---- Faire la séance ----
const AT = 'muscu-exo', place = id => { try { const p = JSON.parse(localStorage.getItem(AT)); return p?.id === id ? p.i : 0; } catch { return 0; } }, setPlace = (id, i) => { try { localStorage.setItem(AT, JSON.stringify({ id, i })); } catch {} };
function begin(w) {
  if (C.running(data)) return go('faire'); chrono.unlock();
  const s = put('sport_sessions', { workout_id: w.id, name: w.name, date: today(), started_at: new Date().toISOString(), ended_at: null, blocks: structuredClone(w.blocks) }); setPlace(s.id, 0); go('faire');
}
function finish(s) {
  const sets = C.setsOf(data, s.id), end = () => { put('sport_sessions', { id: s.id, ended_at: s.date === today() ? new Date().toISOString() : sets.at(-1).done_at }); picks.clear(); chrono.stopRest(); go('accueil'); draw(); toast(`Séance terminée, ${plural(sets.length, 'série')}. Bravo !`); };
  if (!sets.length) return ask('Aucune série notée', 'Cette séance ne sera pas gardée.', 'Quitter', () => { chrono.stopRest(); remove('sport_sessions', s.id); go('accueil'); });
  const missing = s.blocks.reduce((n, b) => n + Math.max(0, b.sets - sets.filter(x => x.exercise_id === b.exercise_id).length), 0);
  missing ? sheet('Terminer la séance ?', close => [h('p', { textContent: `Il reste ${plural(missing, 'série')} prévue${missing > 1 ? 's' : ''}.` }), h('div', { className: 'two' }, btn('Continuer', close), btn('Terminer', () => { close(); end(); }, { className: 'go' }))]) : end();
}
const picks = new Map(); // réglage des molettes, par exercice, tant que la série n'est pas validée
const STEPS = [.5, 1, 1.25, 2.5, 5, 10];
function doing() {
  const s = C.running(data); if (!s) { setTimeout(() => { if (route().page === 'faire') go('accueil'); }); return []; }
  if (!s.blocks.length) return [h('header', {}, iconBtn('retour', 'Retour à l’accueil', () => go('accueil')), h('h1', { textContent: s.name })), empty('Cette séance n’a pas d’exercice.', btn('Ajouter un exercice', () => extra(s), { className: 'go' }), btn('Terminer', () => finish(s), { className: 'wide' }))];
  const i = Math.min(place(s.id), s.blocks.length - 1), b = s.blocks[i], e = C.exercise(data, b.exercise_id), sets = C.setsOf(data, s.id, e.id), before = C.previous(data, e.id, s.id), n = sets.length, ref = before[Math.min(n, before.length - 1)], next = s.blocks[i + 1], full = n >= b.sets;
  const pick = picks.get(e.id) || { weight: +(sets.at(-1)?.weight ?? ref?.weight ?? (e.bodyweight ? 0 : 20)), reps: ref?.reps ?? b.reps }; picks.set(e.id, pick);
  const kgWheel = wheel({ side: 'left', unit: 'kg', label: e.bodyweight ? 'Lest' : 'Poids', value: pick.weight, step: +e.step, max: 999, onchange: v => pick.weight = v, onbusy: setBusy }), repWheel = wheel({ side: 'right', unit: 'rép.', label: 'Répétitions', value: pick.reps, step: 1, min: 1, max: 200, onchange: v => pick.reps = v, onbusy: setBusy });
  const move = to => { setPlace(s.id, to); draw(); };
  const valid = () => {
    const row = { session_id: s.id, exercise_id: e.id, weight: pick.weight, reps: pick.reps, done_at: new Date().toISOString() }, prior = before[n + 1]; picks.set(e.id, { weight: prior ? +prior.weight : pick.weight, reps: prior ? prior.reps : pick.reps });
    if (prior && +before[n]?.weight !== pick.weight) picks.get(e.id).weight = pick.weight; // charge changée aujourd'hui : on la garde
    if (b.rest) chrono.startRest(b.rest); else chrono.unlock(); put('sport_sets', row);
  };
  return [h('div', { className: 'do' },
    h('div', { className: 'do-top' }, h('div', { className: 'do-left' }, iconBtn('retour', 'Retour à l’accueil, la séance reste en cours', () => go('accueil')), btn([h('span', { textContent: 'EXO' }), ` ${i + 1} / ${s.blocks.length}`], () => overview(s, i, move), { className: 'count', 'aria-label': `Exercice ${i + 1} sur ${s.blocks.length}, voir la liste` }), iconBtn('chrono', 'Ouvrir le chrono', chrono.open)),
      next ? btn([h('span', { textContent: 'Exercice suivant →' }), h('b', { textContent: C.exercise(data, next.exercise_id).name })], () => move(i + 1), { className: 'next' + (full ? ' ready' : '') }) : btn([h('span', { textContent: 'Dernier exercice' }), h('b', { textContent: 'Terminer' })], () => finish(s), { className: 'next' + (full ? ' ready' : '') })),
    h('div', { className: 'do-name' }, h('h1', { textContent: e.name }), h('p', {}, ref ? ['Séance précédente ', h('b', { textContent: says(e, ref) + (e.bodyweight && !+ref.weight ? '' : ' rép.') })] : 'Première fois'), n ? chips(e, sets) : ''),
    h('div', { className: 'stage' }, h('span', { className: 'serie', textContent: `Série ${n + 1}` + (n < b.sets ? ` / ${b.sets}` : ' en plus') }), kgWheel.el, h('span', { className: 'times', textContent: '×', 'aria-hidden': 'true' }), repWheel.el),
    h('div', { className: 'do-foot' }, btn('Valider la série', valid, { className: 'go' }), h('div', { className: 'under' }, btn(`Pas de ${C.kg(e.step)} kg`, () => sheet('Pas de la molette', close => h('div', { className: 'grid3' }, STEPS.map(v => btn(`${C.kg(v)} kg`, () => { close(); put('sport_exercises', { id: e.id, step: v }); }, { 'aria-pressed': String(v === +e.step) })))), { className: 'bare' }), btn('Annuler la dernière', () => { const l = sets.at(-1); picks.set(e.id, { weight: +l.weight, reps: l.reps }); remove('sport_sets', l.id); }, { className: 'bare', disabled: !n }))))];
}
function overview(s, i, move) {
  sheet(s.name, close => [h('div', { className: 'list' }, s.blocks.map((b, k) => { const n = C.setsOf(data, s.id, b.exercise_id).length; return h('button', { type: 'button', className: 'line' + (k === i ? ' on' : ''), onclick: () => { close(); move(k); } }, h('span', { className: 'txt' }, h('b', { textContent: C.exercise(data, b.exercise_id).name }), h('small', { textContent: `${n} / ${plural(b.sets, 'série')}` })), n >= b.sets ? icon('fait') : ''); })),
    btn('Ajouter un exercice pour aujourd’hui', () => { close(); extra(s); }, { className: 'wide' }), btn('Terminer la séance', () => { close(); finish(s); }, { className: 'go' })]);
}
const extra = s => pickExo(s.blocks.map(b => b.exercise_id), ids => { const all = [...s.blocks, ...ids.map(id => block(id))]; put('sport_sessions', { id: s.id, blocks: all }); setPlace(s.id, s.blocks.length); draw(); });
const block = id => ({ exercise_id: id, sets: 3, reps: 10, rest: 90 });

// ---- Exercices ----
const live = () => data.sport_exercises.filter(e => !e.archived).sort(C.byPos), groups = list => [...new Set([...MUSCLES, ...list.map(e => e.muscle)])].map(m => [m, list.filter(e => e.muscle === m)]).filter(g => g[1].length);
function exos() {
  const list = live();
  return [top('Exercices', iconBtn('plus', 'Ajouter un exercice', () => exoForm())), list.length ? groups(list).map(([m, l]) => h('section', {}, h('h2', { textContent: m }), h('div', { className: 'list' }, l.map(e => { const p = C.previous(data, e.id), best = p.length && p.reduce((a, b) => +b.weight > +a.weight || (+b.weight === +a.weight && b.reps > a.reps) ? b : a); return h('button', { type: 'button', className: 'line', onclick: () => exoForm(e) }, h('span', { className: 'txt' }, h('b', { textContent: e.name })), best ? h('span', { className: 'dim', textContent: says(e, best) }) : '', icon('droite')); })))) : status.loaded ? empty('Aucun exercice.', btn('Ajouter un exercice', () => exoForm(), { className: 'go' })) : empty('Chargement…')];
}
function exoForm(e, then) {
  sheet(e ? 'Exercice' : 'Nouvel exercice', close => {
    const name = h('input', { value: e?.name || '', maxLength: 80, placeholder: 'Nom de l’exercice' }), known = [...new Set([...MUSCLES, e?.muscle].filter(Boolean))], muscle = h('select', {}, known.map(m => h('option', { value: m, textContent: m }))), step = h('select', {}, [...new Set([...STEPS, +(e?.step || 2.5)])].sort((a, b) => a - b).map(v => h('option', { value: v, textContent: `${C.kg(v)} kg` }))), body = h('input', { type: 'checkbox', checked: !!e?.bodyweight }); muscle.value = e?.muscle || MUSCLES[0]; step.value = +(e?.step || 2.5);
    return h('form', { onsubmit(ev) { ev.preventDefault(); const t = name.value.trim(); if (!t) { name.setAttribute('aria-invalid', 'true'); return name.focus(); } const r = put('sport_exercises', { ...(e ? { id: e.id } : { position: Math.max(0, ...data.sport_exercises.map(x => x.position)) + 1, archived: false }), name: t, muscle: muscle.value, step: +step.value, bodyweight: body.checked }); close(); then?.(r); } },
      field('Nom', name), field('Muscle', muscle), field('Pas de la molette', step), h('label', { className: 'tick' }, body, h('span', { textContent: 'Au poids du corps (le poids noté est le lest)' })), h('button', { className: 'go' }, e ? 'Enregistrer' : 'Ajouter'),
      e && btn('Voir ses statistiques', () => { close(); go('stats/' + e.id); }, { className: 'wide' }), e && btn('Retirer de ma liste', () => { close(); put('sport_exercises', { id: e.id, archived: true }); for (const w of data.sport_workouts) if (w.blocks.some(b => b.exercise_id === e.id)) put('sport_workouts', { id: w.id, blocks: w.blocks.filter(b => b.exercise_id !== e.id) }); toast(`${e.name} retiré. Tes anciennes séries sont gardées.`); }, { className: 'wide danger' }));
  });
}
function pickExo(already, done) {
  const on = new Set(); sheet('Ajouter des exercices', (close, redraw) => [groups(live().filter(e => !already.includes(e.id))).map(([m, l]) => h('div', { className: 'group' }, h('b', { textContent: m }), h('div', { className: 'chips' }, l.map(e => btn(e.name, () => { on.has(e.id) ? on.delete(e.id) : on.add(e.id); redraw(); }, { 'aria-pressed': String(on.has(e.id)) }))))), btn('Créer un exercice', () => exoForm(null, r => { on.add(r.id); redraw(); }), { className: 'wide' }), h('div', { className: 'stick' }, btn(on.size ? `Ajouter (${on.size})` : 'Ajouter', () => { close(); done([...on]); }, { className: 'go', disabled: !on.size }))]);
}

// ---- Organisation des séances ----
const dayText = w => w.days.length ? [...w.days].sort().map(d => DAY_NAMES[d - 1].slice(0, 3)).join(', ') : 'sans jour fixe';
function seances(id) {
  const w = id && data.sport_workouts.find(x => x.id === id); if (w) return editor(w);
  const all = C.workouts(data), list = h('div', { className: 'blocks' }, all.map(w => { const e = h('div', { className: 'block' }, h('button', { type: 'button', className: 'grip', 'aria-label': `Déplacer ${w.name}` }, icon('poignee')), h('button', { type: 'button', className: 'line', onclick: () => go('seances/' + w.id) }, h('span', { className: 'txt' }, h('b', { textContent: w.name }), h('small', { textContent: `${plural(w.blocks.length, 'exercice')} · ${dayText(w)}` })), icon('droite'))); e.dataset.id = w.id; return e; }));
  sortable(list, ids => ids.forEach((id, i) => { if (all.find(w => w.id === id).position !== i + 1) put('sport_workouts', { id, position: i + 1 }); }), setBusy);
  return [top('Séances', iconBtn('plus', 'Créer une séance', create)), all.length ? [h('p', { className: 'dim', textContent: 'Sans jour fixe, l’accueil propose la suivante dans cet ordre.' }), list] : empty('Une séance, c’est une liste d’exercices dans l’ordre, avec le nombre de séries.', btn('Créer ma séance', create, { className: 'go' }), btn('Partir d’un exemple', example, { className: 'wide' }))];
}
const create = stay => sheet('Nouvelle séance', close => { const name = h('input', { maxLength: 80, placeholder: 'Pectoraux et triceps' }); return h('form', { onsubmit(e) { e.preventDefault(); const t = name.value.trim(); if (!t) { name.setAttribute('aria-invalid', 'true'); return name.focus(); } const w = put('sport_workouts', { name: t, days: [], blocks: [], position: Math.max(0, ...data.sport_workouts.map(x => x.position)) + 1 }); close(); if (stay !== true) go('seances/' + w.id); } }, field('Nom de la séance', name), h('button', { className: 'go' }, 'Créer')); });
let openBlock = '';
// Les exercices d'une séance type : blocs à déplacer, séries, répétitions, repos.
function blocks(w) {
  const save = patch => put('sport_workouts', { id: w.id, ...patch }), change = (k, patch) => save({ blocks: w.blocks.map((b, j) => j === k ? { ...b, ...patch } : b) });
  const list = h('div', { className: 'blocks' }, w.blocks.map((b, k) => {
    const e = C.exercise(data, b.exercise_id), key = w.id + b.exercise_id, on = openBlock === key, el = h('div', { className: 'block' + (on ? ' open' : '') }, h('button', { type: 'button', className: 'grip', 'aria-label': `Déplacer ${e.name}` }, icon('poignee')), h('button', { type: 'button', className: 'name', 'aria-expanded': String(on), onclick: () => { openBlock = on ? '' : key; draw(); } }, h('b', { textContent: e.name }), h('small', { textContent: `${b.reps} rép. · repos ${b.rest ? chrono.clock(b.rest) : 'sans'}` })), stepper(b.sets, { min: 1, max: 20, label: `séries, ${e.name}`, format: v => plural(v, 'série'), set: v => change(k, { sets: v }) }),
      on && h('div', { className: 'more' }, h('div', {}, h('span', { textContent: 'Répétitions visées' }), stepper(b.reps, { min: 1, max: 100, label: 'répétitions visées', set: v => change(k, { reps: v }) })), h('div', {}, h('span', { textContent: 'Repos' }), stepper(b.rest, { step: 15, max: 600, label: 'repos', format: v => v ? chrono.clock(v) : 'Sans', set: v => change(k, { rest: v }) })), btn('Retirer de la séance', () => { const old = w.blocks; save({ blocks: w.blocks.filter((_, j) => j !== k) }); toast(`${e.name} retiré.`, 'Annuler', () => save({ blocks: old })); }, { className: 'bare danger' }))); el.dataset.id = b.exercise_id; return el;
  }));
  sortable(list, ids => save({ blocks: ids.map(id => w.blocks.find(b => b.exercise_id === id)) }), setBusy); return list;
}
const rename = w => { const name = h('input', { className: 'title', value: w.name, maxLength: 80, 'aria-label': 'Nom de la séance', onchange() { const t = name.value.trim(); if (t) put('sport_workouts', { id: w.id, name: t }); else name.value = w.name; } }); return name; };
const addTo = w => pickExo(w.blocks.map(b => b.exercise_id), ids => put('sport_workouts', { id: w.id, blocks: [...w.blocks, ...ids.map(block)] }));
const drop = (w, after = () => {}) => ask(`Supprimer « ${w.name} » ?`, 'Les séances déjà faites restent dans ton historique.', 'Supprimer', () => { after(); remove('sport_workouts', w.id); });
const flip = (w, day) => put('sport_workouts', { id: w.id, days: w.days.includes(day) ? w.days.filter(x => x !== day) : [...w.days, day].sort() });
function editor(w) {
  return [h('header', {}, iconBtn('retour', 'Toutes les séances', () => go('seances')), rename(w), iconBtn('chrono', 'Ouvrir le chrono', chrono.open)),
    h('div', { className: 'days', role: 'group', 'aria-label': 'Jours de la séance' }, DAYS.map((d, i) => btn(d, () => flip(w, i + 1), { 'aria-label': DAY_NAMES[i], 'aria-pressed': String(w.days.includes(i + 1)) }))),
    w.blocks.length ? blocks(w) : empty('Ajoute tes exercices, puis déplace-les avec la poignée.'), btn('Ajouter des exercices', () => addTo(w), { className: 'wide' }),
    w.blocks.length ? btn('Commencer cette séance', () => begin(w), { className: 'go' }) : '', btn('Supprimer la séance', () => drop(w, () => go('seances')), { className: 'bare danger' })];
}

// ---- Statistiques ----
let metric = '', range = 'tout'; const RANGES = [['3m', '3 mois', 92], ['1a', '1 an', 366], ['tout', 'Tout', 1e5]];
const recent = (points, r) => { const from = C.addDays(today(), -Math.min(36500, RANGES.find(x => x[0] === r)[2])); return points.filter(p => p.date >= from); };
function stats(id) {
  const used = new Set(data.sport_sets.map(s => s.exercise_id)), last = C.finished(data).flatMap(s => C.setsOf(data, s.id))[0], e = data.sport_exercises.find(x => x.id === (id || last?.exercise_id || live()[0]?.id)); if (!e) return [top('Statistiques'), empty('Aucun exercice.')];
  const select = h('select', { className: 'choose', 'aria-label': 'Exercice', onchange() { go('stats/' + select.value); } }, groups(data.sport_exercises.filter(x => !x.archived || used.has(x.id)).sort(C.byPos)).map(([m, l]) => { const g = h('optgroup', { label: m }); g.append(...l.map(x => h('option', { value: x.id, textContent: x.name }))); return g; })); select.value = e.id;
  const all = C.history(data, e.id), ms = C.metricsOf(e), m = ms.includes(metric) ? metric : ms[0], [title, unit] = C.METRICS[m], points = recent(all, range).filter(x => x[m] != null).map(x => ({ date: x.date, value: Math.round(x[m] * 10) / 10, note: x.session.name })), best = k => { const v = all.map(x => x[k]).filter(x => x != null); return v.length ? Math.max(...v) : null; }, tile = (v, u, t) => h('div', {}, h('b', { textContent: v == null ? '–' : C.kg(Math.round(v * 10) / 10) + (u ? ' ' + u : '') }), h('span', { textContent: t }));
  return [top('Statistiques'), select, all.length ? [card(h('div', { className: 'tiles' }, e.bodyweight ? [tile(best('reps'), 'rép.', 'record'), tile(best('max'), 'kg', 'lest max'), tile(all.length, '', plural(all.length, 'séance').slice(String(all.length).length + 1))] : [tile(best('max'), 'kg', 'charge max'), tile(best('rm'), 'kg', '1RM estimé'), tile(all.length, '', all.length > 1 ? 'séances' : 'séance')])),
    seg(ms.map(k => [k, e.bodyweight && k === 'max' ? 'Lest' : C.METRICS[k][0]]), m, v => { metric = v; draw(); }, 'Mesure'), card(points.length ? chart(points, { unit, label: title, whole: m === 'reps' }) : h('p', { className: 'dim', textContent: 'Rien sur cette période.' }), seg(RANGES, range, v => { range = v; draw(); }, 'Période')),
    [...new Set(e.bodyweight ? [] : ['rm', m])].map(k => C.HELP[k] && h('p', { className: 'dim', textContent: C.HELP[k] })),
    h('section', {}, h('h2', { textContent: 'Historique' }), h('div', { className: 'list' }, [...all].reverse().slice(0, 40).map(x => h('div', { className: 'past' }, h('small', { textContent: cap(C.when(x.date, { day: 'numeric', month: 'short', year: 'numeric' })) }), chips(e, x.sets, () => {})))))] : empty('Pas encore de série pour cet exercice. Elles apparaîtront ici après ta première séance.')];
}

// ---- Poids ----
let wRange = '3m';
function poids() {
  const all = C.weights(data), last = all.at(-1), points = recent(all, wRange).map(w => ({ date: w.date, value: w.kg })), diff = n => { const v = C.change(data, n); return v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + C.kg(Math.abs(Math.round(v * 10) / 10)) + ' kg'; };
  return [top('Poids', iconBtn('plus', 'Ajouter une pesée', () => weigh())), last ? [card(h('p', { className: 'hero' }, h('b', { textContent: C.kg(last.kg) }), ' kg'), h('p', { className: 'dim', textContent: last.date === today() ? 'Aujourd’hui' : cap(C.when(last.date, { weekday: 'long', day: 'numeric', month: 'long' })) }), h('div', { className: 'tiles two-t' }, h('div', {}, h('b', { textContent: diff(7) }), h('span', { textContent: 'en 7 jours' })), h('div', {}, h('b', { textContent: diff(30) }), h('span', { textContent: 'en 30 jours' }))), btn(last.date === today() ? 'Corriger la pesée du jour' : 'Noter mon poids', () => weigh(), { className: 'go' })),
    card(points.length ? chart(points, { unit: 'kg', label: 'Poids' }) : h('p', { className: 'dim', textContent: 'Rien sur cette période.' }), seg(RANGES, wRange, v => { wRange = v; draw(); }, 'Période')), h('section', {}, h('h2', { textContent: 'Pesées' }), h('div', { className: 'list' }, [...all].reverse().slice(0, 60).map(w => h('button', { type: 'button', className: 'line', onclick: () => weigh(w) }, h('span', { className: 'txt', textContent: cap(C.when(w.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) }), h('b', { textContent: C.kg(w.kg) + ' kg' })))))] : empty('Note ton poids pour voir la courbe.', btn('Noter mon poids', () => weigh(), { className: 'go' }))];
}
function weigh(w) {
  sheet(w ? 'Pesée' : 'Noter mon poids', close => {
    const last = C.weights(data).at(-1), kg = h('input', { inputMode: 'decimal', value: w || last ? C.kg((w || last).kg) : '', placeholder: '75,4' }), date = h('input', { type: 'date', value: w?.date || today(), max: today(), required: true }); if (!w) setTimeout(() => { kg.focus(); kg.select(); });
    return h('form', { onsubmit(e) { e.preventDefault(); const v = C.number(kg.value); if (!(v >= 20 && v <= 400)) { kg.setAttribute('aria-invalid', 'true'); return kg.focus(); } if (w && w.date !== date.value) remove('sport_weights', w.id); put('sport_weights', C.weightRow(data, date.value, Math.round(v * 100) / 100)); close(); } }, field('Poids en kg', kg), field('Date', date), h('button', { className: 'go' }, 'Enregistrer'), w && btn('Supprimer cette pesée', () => { remove('sport_weights', w.id); close(); }, { className: 'wide danger' }));
  });
}

// ---- Diet ----
let dietDay = '', dietKey = 'kcal'; const whole = v => Math.round(v).toLocaleString('fr-FR');
function dietCard(date) {
  const sum = C.eaten(C.meals(data, date)), goal = C.targets(data), any = ['kcal', 'protein', 'carbs', 'fat'].some(k => goal[k]);
  const bar = (v, max) => { const i = h('i'); i.style.width = Math.min(100, v / max * 100) + '%'; return h('div', { className: 'gauge', role: 'img', 'aria-label': `${Math.round(v / max * 100)} %` }, i); }, gap = (v, max, u) => Math.round(v) === max ? 'objectif atteint' : v < max ? `reste ${whole(max - v)}${u}` : `${whole(v - max)}${u} de plus`;
  const row = ([k, name]) => h('div', { className: 'macro' }, h('span', { textContent: name }), h('span', {}, h('b', { textContent: `${whole(sum[k])} g` }), goal[k] ? h('small', { textContent: ` / ${goal[k]} g, ${gap(sum[k], goal[k], ' g')}` }) : ''), goal[k] ? bar(sum[k], goal[k]) : '');
  return card(h('p', { className: 'hero' }, h('b', { textContent: whole(sum.kcal) }), goal.kcal ? ` / ${whole(goal.kcal)} kcal` : ' kcal'), goal.kcal ? [bar(sum.kcal, goal.kcal), h('p', { className: 'dim', textContent: cap(gap(sum.kcal, goal.kcal, ' kcal')) })] : '', C.MACROS.map(row), btn('Ajouter', () => mealForm(null, date), { className: 'go' }), btn(any ? 'Modifier mes objectifs' : 'Choisir mes objectifs', goalForm, { className: 'bare' }));
}
function diet() {
  const t = today(), date = dietDay || t, list = C.meals(data, date), move = n => { const d = C.addDays(date, n); dietDay = d >= t ? '' : d; draw(); };
  const all = C.dietDays(data, dietKey), from = C.addDays(t, -30), points = all.filter(p => p.date >= from), often = C.usual(data), unit = dietKey === 'kcal' ? 'kcal' : 'g';
  return [top('Diet', iconBtn('plus', 'Ajouter', () => mealForm(null, date))), h('div', { className: 'daynav' }, iconBtn('retour', 'Jour précédent', () => move(-1)), h('b', { textContent: date === t ? 'Aujourd’hui' : cap(C.when(date, { weekday: 'long', day: 'numeric', month: 'long' })) }), iconBtn('droite', 'Jour suivant', () => move(1), { disabled: date === t })),
    dietCard(date),
    often.length ? h('section', {}, h('h2', { textContent: 'Ajouter encore' }), h('div', { className: 'chips' }, often.map(m => btn(`${m.name} · ${whole(m.kcal)}`, () => { const n = put('sport_meals', { date, name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat }); toast(`${m.name} ajouté.`, 'Annuler', () => remove('sport_meals', n.id)); }, { 'aria-label': `Ajouter ${m.name}, ${whole(m.kcal)} kcal` })))) : '',
    list.length ? h('section', {}, h('h2', { textContent: 'Noté ce jour' }), h('div', { className: 'list' }, list.map(m => h('button', { type: 'button', className: 'line', onclick: () => mealForm(m, date) }, h('span', { className: 'txt' }, h('b', { textContent: m.name || 'Sans nom' }), h('small', { textContent: `P ${C.kg(m.protein)} · G ${C.kg(m.carbs)} · L ${C.kg(m.fat)}` })), h('span', { textContent: `${whole(m.kcal)} kcal` }), icon('droite'))))) : '',
    all.length > 1 ? card(h('p', { className: 'dim', textContent: 'Trente derniers jours' }), points.length ? chart(points, { unit, label: dietKey === 'kcal' ? 'Kcal par jour' : 'Grammes par jour', whole: true }) : h('p', { className: 'dim', textContent: 'Rien sur cette période.' }), seg([['kcal', 'Kcal'], ['protein', 'Prot.'], ['carbs', 'Gluc.'], ['fat', 'Lip.']], dietKey, v => { dietKey = v; draw(); }, 'Mesure')) : ''];
}
const grams = (value, label) => h('input', { inputMode: 'decimal', value: value ? C.kg(value).replace(/\s/g, '') : '', placeholder: '0', 'aria-label': label });
// Lit un nombre facultatif. Rend null si le texte n'est pas un nombre accepté, et marque le champ.
function readNumber(input, max) { input.removeAttribute('aria-invalid'); if (!input.value.trim()) return 0; const v = C.number(input.value); if (v >= 0 && v <= max) return v; input.setAttribute('aria-invalid', 'true'); input.focus(); return null; }
function mealForm(m, date) {
  sheet(m ? 'Modifier' : 'Ajouter', close => {
    const name = h('input', { value: m?.name || '', maxLength: 80, placeholder: 'Petit-déjeuner (facultatif)' }), kcal = grams(m?.kcal, 'Kcal'), g = C.MACROS.map(([k, label]) => grams(m?.[k], label + ' en grammes')), guess = () => { const v = C.energy(Object.fromEntries(C.MACROS.map(([k], i) => [k, C.number(g[i].value) || 0]))); kcal.placeholder = v ? `${v} d’après les macros` : '0'; return v; }; g.forEach(i => i.oninput = guess); guess();
    return h('form', { onsubmit(e) { e.preventDefault(); const [p, c, f] = g.map(i => readNumber(i, 5000)), k = readNumber(kcal, 20000); if ([p, c, f, k].includes(null)) return; const total = kcal.value.trim() ? Math.round(k) : guess(); if (!total && !p && !c && !f) { kcal.setAttribute('aria-invalid', 'true'); return kcal.focus(); } const ten = v => Math.round(v * 10) / 10; put('sport_meals', { ...(m ? { id: m.id } : {}), date: m?.date || date, name: name.value.trim(), kcal: total, protein: ten(p), carbs: ten(c), fat: ten(f) }); close(); } },
      field('Nom', name), field('Kcal', kcal), h('div', { className: 'grid3' }, C.MACROS.map(([, label], i) => field(label + ' (g)', g[i]))), h('p', { className: 'dim', textContent: 'Laisse les kcal vides pour les calculer d’après les macros.' }), h('button', { className: 'go' }, m ? 'Enregistrer' : 'Ajouter'), m && btn('Supprimer', () => { remove('sport_meals', m.id); close(); }, { className: 'wide danger' }));
  });
}
function goalForm() {
  sheet('Objectifs par jour', close => {
    const now = C.targets(data), kcal = grams(now.kcal, 'Kcal par jour'), g = C.MACROS.map(([k, label]) => grams(now[k], label + ' par jour'));
    return h('form', { onsubmit(e) { e.preventDefault(); const k = readNumber(kcal, 20000), l = g.map(i => readNumber(i, 2000)); if (k == null || l.includes(null)) return; const v = x => Math.round(x) || null; put('sport_targets', { id: C.TARGET, kcal: v(k), protein: v(l[0]), carbs: v(l[1]), fat: v(l[2]) }); close(); } }, field('Kcal', kcal), h('div', { className: 'grid3' }, C.MACROS.map(([, label], i) => field(label + ' (g)', g[i]))), h('p', { className: 'dim', textContent: 'Laisse vide ce que tu ne veux pas suivre.' }), h('button', { className: 'go' }, 'Enregistrer'));
  });
}

// ---- Connexion ----
function login() {
  const phone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  if (phone) return [h('div', { className: 'login' }, h('h1', { textContent: 'Muscu' }), card(h('p', { className: 'lead', textContent: 'D’abord, installe l’appli' }), h('ol', {}, h('li', { textContent: 'Touche le bouton Partager de Safari.' }), h('li', { textContent: 'Choisis « Sur l’écran d’accueil », puis « Ajouter ».' }), h('li', { textContent: 'Ouvre Muscu depuis ton écran d’accueil.' }))))];
  const code = h('input', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, maxLength: 14, placeholder: 'ABCDE FGHJK', className: 'code' }), send = h('button', { className: 'go' }, 'Connecter'), say = h('p', { className: 'bad', role: 'alert' });
  return [h('div', { className: 'login' }, h('h1', { textContent: 'Muscu' }), h('form', { className: 'card', async onsubmit(e) { e.preventDefault(); say.textContent = ''; send.disabled = true; try { await store.login(code.value); } catch (x) { say.textContent = x.message; } send.disabled = false; } }, field('Code de connexion', code), send, say, h('p', { className: 'dim', textContent: 'Sur ton ordinateur : Dashboard, Réglages, « Créer un code ».' })))];
}

// ---- Page d'ensemble, à côté de l'appli dans le dashboard ----
let seenExo = '';
function overall() {
  const t = today(), all = C.workouts(data), week = C.week(data, t), n = C.counts(data, t), past = C.finished(data), lw = C.weights(data), last = lw.at(-1), wp = recent(lw, wRange).map(w => ({ date: w.date, value: +w.kg }));
  const dayOf = (d, i) => { const l = all.filter(w => w.days.includes(i + 1)); return h('button', { type: 'button', className: 'day' + (d.today ? ' today' : ''), 'aria-label': `${cap(DAY_NAMES[i])} : ${l.length ? l.map(w => w.name).join(', ') : 'repos'}, modifier`, onclick: () => dayForm(i) }, h('span', { className: 'dn' }, h('span', { textContent: cap(DAY_NAMES[i].slice(0, 3)) }), d.done ? icon('fait') : ''), l.length ? l.map(w => h('b', { textContent: w.name })) : h('small', { textContent: 'Repos' })); };
  const session = w => h('section', { className: 'card seance' }, h('div', { className: 'sh' }, rename(w), iconBtn('fermer', `Supprimer ${w.name}`, () => drop(w))), h('small', { textContent: cap(dayText(w)) }), w.blocks.length ? blocks(w) : h('p', { className: 'dim', textContent: 'Aucun exercice pour l’instant.' }), h('div', { className: 'two' }, btn('Ajouter', () => addTo(w), { 'aria-label': 'Ajouter des exercices' }), btn('Commencer', () => begin(w), { disabled: !w.blocks.length })));
  const used = data.sport_exercises.filter(x => data.sport_sets.some(s => s.exercise_id === x.id)).sort(C.byPos), e = used.find(x => x.id === seenExo) || used.find(x => x.id === past.flatMap(s => C.setsOf(data, s.id))[0]?.exercise_id) || used[0]; let progress = h('p', { className: 'dim', textContent: 'Ta progression apparaîtra après ta première séance.' });
  if (e) {
    const ms = C.metricsOf(e), m = ms.includes(metric) ? metric : ms[0], points = recent(C.history(data, e.id), range).filter(x => x[m] != null).map(x => ({ date: x.date, value: Math.round(x[m] * 10) / 10, note: x.session.name })), select = h('select', { 'aria-label': 'Exercice suivi', onchange() { seenExo = select.value; draw(); } }, used.map(x => h('option', { value: x.id, textContent: x.name }))); select.value = e.id;
    progress = [select, points.length ? chart(points, { unit: C.METRICS[m][1], label: C.METRICS[m][0], whole: m === 'reps' }) : h('p', { className: 'dim', textContent: 'Rien sur cette période.' }), seg(ms.map(k => [k, e.bodyweight && k === 'max' ? 'Lest' : C.METRICS[k][0]]), m, v => { metric = v; draw(); }, 'Mesure'), C.HELP[m] && h('p', { className: 'dim', textContent: C.HELP[m] })];
  }
  return [h('header', {}, h('h1', { textContent: 'Vue d’ensemble' }), btn('Nouvel exercice', () => exoForm()), btn('Nouvelle séance', () => create(true), { className: 'go small' })),
    h('section', {}, h('div', { className: 'plan' }, week.map(dayOf)), h('p', { className: 'dim', textContent: 'Clique sur un jour pour choisir sa séance.' })),
    h('div', { className: 'cols' }, h('div', {}, h('h2', { textContent: 'Mes séances' }), all.length ? h('div', { className: 'seances' }, all.map(session)) : empty('Crée ta première séance, ou pars d’un exemple que tu modifieras.', btn('Créer ma séance', () => create(true), { className: 'go' }), btn('Partir d’un exemple', example, { className: 'wide' })),
      past.length ? [h('h2', { textContent: 'Séances réalisées' }), h('div', { className: 'list' }, past.slice(0, 8).map(s => h('button', { type: 'button', className: 'line', onclick: () => detail(s.id) }, h('span', { className: 'txt' }, h('b', { textContent: s.name }), h('small', { textContent: `${cap(C.when(s.date))} · ${C.minutes(s)} min · ${plural(C.setsOf(data, s.id).length, 'série')}` })), icon('droite'))))] : ''),
      h('div', {}, h('h2', { textContent: 'Où j’en suis' }), card(h('div', { className: 'tiles' }, [[n.week, 'cette semaine'], [n.month, 'ce mois-ci'], [n.total, 'en tout']].map(([v, x]) => h('div', {}, h('b', { textContent: v }), h('span', { textContent: x }))))), card(h('h3', { textContent: 'Progression' }), progress),
        card(h('h3', { textContent: 'Poids' }), last ? h('p', { className: 'hero' }, h('b', { textContent: C.kg(last.kg) }), ' kg') : '', wp.length > 1 ? chart(wp, { unit: 'kg', label: 'Poids' }) : '', btn(last?.date === t ? 'Corriger la pesée du jour' : 'Noter mon poids', () => weigh(), { className: 'wide' })), h('h2', { textContent: 'Diet du jour' }), dietCard(t)))];
}
const dayForm = i => sheet(cap(DAY_NAMES[i]), (close, redraw) => { const all = C.workouts(data); return [h('p', { className: 'dim', textContent: all.length ? 'Choisis la ou les séances de ce jour.' : 'Crée d’abord une séance.' }), h('div', { className: 'chips' }, all.map(w => btn(w.name, () => { flip(w, i + 1); redraw(); }, { 'aria-pressed': String(w.days.includes(i + 1)) }))), btn('Terminé', close, { className: 'go' })]; });

// Remplace le contenu d'une page en gardant la position, le champ actif et un nom en cours de frappe.
function fill(box, kids, scroll) {
  const el = box.getRootNode().activeElement, label = box.contains(el) && el.getAttribute('aria-label'), same = () => [...box.querySelectorAll('[aria-label]')].filter(x => x.getAttribute('aria-label') === label), at = label ? same().indexOf(el) : -1, typed = label && el.matches('input.title') ? [el.value, el.selectionStart, el.selectionEnd] : null;
  box.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false && k !== '')); box.scrollTop = scroll;
  if (at < 0) return; const next = same()[at]; if (!next) return; if (typed) { next.value = typed[0]; next.focus({ preventScroll: true }); next.setSelectionRange(typed[1], typed[2]); } else next.focus({ preventScroll: true });
}
const plots = () => { const l = charts.map(([el, points, opts]) => [el, points, opts]); charts = []; return l; }, start = l => l.map(([el, points, opts]) => lineChart(el, points, opts));
let near = [];
function draw() {
  if (!main) return; if (busy) { late = true; return; }
  const { page, id } = route(), key = page + (id || ''), inside = status.connected, full = inside && page === 'faire', scroll = key === shown ? main.scrollTop : 0;
  for (const c of near) c.destroy(); charts = [];
  const kids = !inside ? embed ? [empty('Pas connecté.')] : login() : page === 'faire' ? doing() : page === 'exos' ? exos() : page === 'seances' ? seances(id) : page === 'stats' ? stats(id) : page === 'poids' ? poids() : page === 'diet' ? diet() : home();
  main.className = full ? 'full' : ''; const mine = plots(); if (key !== shown) main.getRootNode().activeElement?.blur?.(); shown = key; fill(main, kids, scroll); near = start(mine);
  nav.hidden = !inside || full; nav.replaceChildren(...PAGES.map(([p, t]) => h('a', { href: '#' + p, onclick(e) { if (embed) { e.preventDefault(); go(p); } }, ...(p === page ? { 'aria-current': 'page' } : {}) }, icon(p), h('span', { textContent: t }))));
  if (vue) { for (const c of far) c.destroy(); const kids = inside ? overall() : [], l = plots(); fill(vue, kids, vue.scrollTop); far = start(l); }
  chrono.awake(full);
}
// host : le cadre du téléphone. side : la page d'ensemble, dans le dashboard seulement. place : { get, set } de la page ouverte.
function mount({ from, host, side = null, place }) {
  store = from; ({ data, status, put, remove } = store); where = place; embed = !!side; busy = false; shown = '';
  const clockBox = h('div', { id: 'chrono', hidden: true }), say = h('div', { id: 'toast', role: 'status', hidden: true }); main = h('main', { 'data-scroll': '' }); nav = h('nav', { id: 'nav', 'aria-label': 'Pages', hidden: true }); host.replaceChildren(clockBox, main, nav); (side ? host.parentElement.parentElement : host).append(say); // dans le dashboard, le message se voit des deux côtés
  env.toast = say; env.modal = !embed; env.sheets = host; env.open = 0;
  if (side) { vue = h('div', { className: 'over', 'data-scroll': '' }); side.replaceChildren(vue); for (const box of [host, side]) for (const type of ['pointerdown', 'focusin']) box.addEventListener(type, () => { env.sheets = box; }, true); }
  const off = chrono.mount(clockBox, embed); let day = today(); const timer = setInterval(() => { if (day !== today()) { day = today(); draw(); } }, 30000);
  return { draw, moved() { busy = false; draw(); }, isOpen: () => busy || env.open > 0, destroy() { off(); clearInterval(timer); for (const c of [...near, ...far]) c.destroy(); near = []; far = []; main = nav = vue = null; } };
}
export { mount, toast };
