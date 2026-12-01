const CACHE = "cutsync-shell-v1";
const ASSETS = ["./", "./index.html", "./barber.html", "./admin.html", "./css/style.css", "./js/data.js", "./js/queue.js", "./js/app.js", "./js/notifications.js", "./js/role-page.js", "./manifest.json"];
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))));
self.addEventListener("activate", event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener("fetch", event => { if (event.request.method === "GET" && new URL(event.request.url).origin === self.location.origin) event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request))); });
self.addEventListener("notificationclick", event => { event.notification.close(); event.waitUntil(clients.matchAll({type:"window", includeUncontrolled:true}).then(list => list.length ? list[0].focus() : clients.openWindow("./index.html"))); });
