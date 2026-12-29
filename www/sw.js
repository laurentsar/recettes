const CACHE = 'recettes-app-v4.42';
const PHOTOS = 'recettes-photos';   // gardé d'une version à l'autre
const SHELL = [
  './', './index.html', './styles.css', './categories.js', './extras.js', './import-plus.js', './photos.js', './menu.js', './nav.js', './fiche.js', './season.js', './week.js', './theme.js', './app.js', './update-check.js', './autobackup.js',
  './data/recipes.json', './data/recipes-extra.json', './data/photos-lock.json', './manifest.webmanifest',
  './img/icon-192.png', './img/icon-512.png',
];
self.addEventListener('install', (e)=> e.waitUntil(
  caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate', (e)=> e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE && k!==PHOTOS).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', (e)=>{
  const url = new URL(e.request.url);
  // Fichiers de l'app : réseau d'abord (une mise à jour est visible immédiatement),
  // cache en secours hors-ligne. Le cache-first servait l'ancienne version après mise à jour.
  if(url.origin === location.origin){
    e.respondWith(fetch(e.request).then(res=>{
      if(res && res.status===200 && res.type==='basic'){
        const clone=res.clone(); caches.open(CACHE).then(c=>c.put(e.request,clone));
      }
      return res;
    }).catch(()=> caches.match(e.request).then(r=> r || (e.request.mode==='navigate' ? caches.match('./index.html') : Response.error()))));
    return;
  }
  // Photos des recettes : celle du téléphone d'abord, sinon on la télécharge et on la garde.
  if(e.request.destination==='image' && url.protocol==='https:') e.respondWith(photo(e));
});
async function photo(e){
  const c = await caches.open(PHOTOS), url = e.request.url;
  const hit = await c.match(url, { ignoreVary: true });
  if(hit) return hit;
  // En « cors » la réponse est lisible et prend sa vraie taille ; sinon réponse opaque, comptée très lourd
  // par le navigateur : on n'en garde que les 150 dernières.
  let res = null;
  try{ res = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }); }catch(err){}
  if(res && res.ok){ e.waitUntil(keep(c, url, res.clone())); return res; }
  try{ res = await fetch(e.request); }catch(err){ return Response.error(); }
  if(res.ok || res.type==='opaque') e.waitUntil(keep(c, url, res.clone()));
  return res;
}
async function keep(c, url, res){
  try{
    await c.put(url, res);
    if(res.type!=='opaque') return;
    const opaque = [];
    for(const k of await c.keys()){ const r = await c.match(k); if(r && r.type==='opaque') opaque.push(k); }
    for(const k of opaque.slice(0, -150)) await c.delete(k);
  }catch(err){}
}
