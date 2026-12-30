// Calculs partagés par l'appli iPhone et les widgets du dashboard. Aucune écriture, aucun affichage.
const pad = n => String(n).padStart(2, '0');
const iso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const noon = s => new Date(s + 'T12:00');
const addDays = (s, n) => { const d = noon(s); d.setDate(d.getDate() + n); return iso(d); };
const weekday = s => noon(s).getDay() || 7; // 1 = lundi
const monday = s => addDays(s, 1 - weekday(s));
const kg = v => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const byDate = (a, b) => (b.started_at || '').localeCompare(a.started_at || '');
const byPos = (a, b) => a.position - b.position || a.name.localeCompare(b.name, 'fr');

const workouts = d => [...d.sport_workouts].sort(byPos);
const exercise = (d, id) => d.sport_exercises.find(e => e.id === id) || { id, name: 'Exercice supprimé', muscle: 'Autre', step: 2.5 };
const finished = d => d.sport_sessions.filter(s => s.ended_at).sort(byDate);
const running = d => d.sport_sessions.filter(s => !s.ended_at).sort(byDate)[0] || null;
const setsOf = (d, session, exo) => d.sport_sets.filter(s => s.session_id === session && (!exo || s.exercise_id === exo)).sort((a, b) => a.done_at.localeCompare(b.done_at));

// Séries de cet exercice à la dernière séance où il a été fait.
function previous(d, exo, except) {
  const has = new Set(d.sport_sets.filter(s => s.exercise_id === exo && s.session_id !== except).map(s => s.session_id));
  const s = d.sport_sessions.filter(s => has.has(s.id)).sort(byDate)[0]; return s ? setsOf(d, s.id, exo) : [];
}
// Séance du jour. Avec des jours choisis : celle d'aujourd'hui. Sans aucun jour choisi : la suivante dans l'ordre.
function plan(d, today) {
  const all = workouts(d).filter(w => w.blocks.length), done = finished(d).filter(s => s.date === today);
  if (all.some(w => w.days.length)) {
    const day = all.filter(w => w.days.includes(weekday(today))), left = day.filter(w => !done.some(s => s.workout_id === w.id));
    let next = null; if (!left.length) for (let i = 1; i < 8 && !next; i++) { const date = addDays(today, i), w = all.find(w => w.days.includes(weekday(date))); if (w) next = { workout: w, date }; }
    return { workout: left[0] || null, rest: !day.length, done, next };
  }
  if (done.length || !all.length) return { workout: null, rest: false, done, next: null };
  const last = finished(d).find(s => all.some(w => w.id === s.workout_id)), i = last ? all.findIndex(w => w.id === last.workout_id) + 1 : 0;
  return { workout: all[i % all.length], rest: false, done, next: null };
}
function week(d, today) {
  const start = monday(today), done = new Set(finished(d).map(s => s.date));
  return Array.from({ length: 7 }, (_, i) => { const date = addDays(start, i); return { date, today: date === today, done: done.has(date), planned: date >= today && d.sport_workouts.some(w => w.blocks.length && w.days.includes(i + 1)) }; });
}
function counts(d, today) { const l = finished(d), m = monday(today); return { week: l.filter(s => s.date >= m).length, month: l.filter(s => s.date.slice(0, 7) === today.slice(0, 7)).length, total: l.length }; }
const volume = sets => sets.reduce((s, x) => s + x.weight * x.reps, 0);
// Maximum estimé sur une répétition (formule d'Epley). Au-delà de 12 répétitions, l'estimation ne vaut plus rien.
const oneRep = s => s.reps > 12 || !+s.weight ? null : s.reps === 1 ? +s.weight : s.weight * (1 + s.reps / 30);
function history(d, exo) {
  const by = new Map(); for (const s of d.sport_sets) if (s.exercise_id === exo) by.has(s.session_id) ? by.get(s.session_id).push(s) : by.set(s.session_id, [s]);
  return d.sport_sessions.filter(s => by.has(s.id)).sort((a, b) => byDate(b, a)).map(s => {
    const sets = by.get(s.id).sort((a, b) => a.done_at.localeCompare(b.done_at)), rm = sets.map(oneRep).filter(Boolean);
    return { session: s, date: s.date, sets, max: Math.max(...sets.map(x => +x.weight)), rm: rm.length ? Math.max(...rm) : null, reps: Math.max(...sets.map(x => x.reps)), volume: volume(sets) };
  });
}
const METRICS = { max: ['Charge max', 'kg'], rm: ['1RM estimé', 'kg'], volume: ['Volume', 'kg'], reps: ['Répétitions', 'rép.'] };
const HELP = { rm: '1RM estimé : le poids que tu pourrais sans doute soulever une seule fois, calculé d’après tes séries de 12 répétitions ou moins.', volume: 'Volume : poids × répétitions, additionné sur toute la séance.' };
const metricsOf = e => e.bodyweight ? ['reps', 'max'] : ['max', 'rm', 'volume'];
const weights = d => [...d.sport_weights].sort((a, b) => a.date.localeCompare(b.date));
// Écart avec la pesée la plus proche d'il y a n jours (à une semaine près).
function change(d, n) {
  const l = weights(d), last = l.at(-1); if (!last) return null; const goal = addDays(last.date, -n), away = w => Math.abs(noon(w.date) - noon(goal)) / 864e5;
  const old = l.slice(0, -1).filter(w => away(w) <= Math.min(7, n / 2)).sort((a, b) => away(a) - away(b))[0]; return old ? last.kg - old.kg : null;
}
// Une pesée par jour : même identifiant sur tous les appareils, même sans internet.
const weightRow = (d, date, value) => ({ id: d.sport_weights.find(w => w.date === date)?.id || '00000000-0000-4000-8000-0000' + date.replaceAll('-', ''), date, kg: value });
// Diet : kcal et macros en grammes, une ligne par chose mangée.
const MACROS = [['protein', 'Protéines', 4], ['carbs', 'Glucides', 4], ['fat', 'Lipides', 9]], TARGET = '00000000-0000-4000-8000-000000000001';
const meals = (d, date) => d.sport_meals.filter(m => m.date === date).sort((a, b) => (a.created_at || '~').localeCompare(b.created_at || '~'));
const eaten = l => l.reduce((s, m) => { for (const k of ['kcal', 'protein', 'carbs', 'fat']) s[k] += +m[k]; return s; }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
const targets = d => d.sport_targets[0] || {};
const energy = m => Math.round(MACROS.reduce((s, [k, , n]) => s + (+m[k] || 0) * n, 0)); // kcal d'après les macros
// Un point par jour où quelque chose a été noté.
const dietDays = (d, key) => { const by = new Map(); for (const m of d.sport_meals) by.set(m.date, (by.get(m.date) || 0) + +m[key]); return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, value: Math.round(v) })); };
// Les choses nommées les plus souvent notées, avec leurs dernières valeurs.
const usual = (d, n = 8) => { const by = new Map(); for (const m of [...d.sport_meals].sort((a, b) => a.date.localeCompare(b.date))) if (m.name) { const k = m.name.toLowerCase(); by.set(k, { n: (by.get(k)?.n || 0) + 1, m }); } return [...by.values()].sort((a, b) => b.n - a.n || b.m.date.localeCompare(a.m.date)).slice(0, n).map(x => x.m); };
const number = t => { t = String(t).replace(/[\s\u202f\u00a0]|kg/g, '').replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
const minutes = s => Math.max(1, Math.round((new Date(s.ended_at || Date.now()) - new Date(s.started_at)) / 6e4));
const when = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => noon(s).toLocaleDateString('fr-FR', o);
export { iso, noon, addDays, weekday, monday, kg, byPos, workouts, exercise, finished, running, setsOf, previous, plan, week, counts, volume, oneRep, history, METRICS, HELP, metricsOf, weights, change, weightRow, MACROS, TARGET, meals, eaten, targets, energy, dietDays, usual, number, minutes, when };
