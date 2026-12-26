// Fahm a changé d'adresse : on vide le hors-ligne de l'ancienne version pour laisser voir la page de renvoi. La progression n'est pas touchée.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('fahm')||x==='mushaf1'||x==='micro1').map(x=>caches.delete(x)))).then(()=>self.clients.claim()).then(()=>self.registration.unregister()).then(()=>self.clients.matchAll({type:'window'})).then(c=>Promise.all(c.map(x=>x.navigate(x.url).catch(()=>{}))))));
