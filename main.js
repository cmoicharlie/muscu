// Entrée de l'appli iPhone.
import * as store from './store.js'; import { mount, toast } from './app.js';
const app = mount({ from: store, host: document.body, place: { get: () => location.hash.slice(1), set: to => { location.hash = to; } } });
addEventListener('hashchange', app.moved);
// Pendant une connexion, un simple changement d'état ne doit pas effacer le code en cours de frappe.
store.watch(what => { if (what === 'refused') return toast('Un changement a été refusé par la base. J’ai remis la version enregistrée.'); if (!store.status.connected && document.querySelector('.login')) return; app.draw(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
store.start().then(app.draw, e => { console.error(e); app.draw(); });
