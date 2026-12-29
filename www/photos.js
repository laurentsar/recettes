/* Photos hors ligne.
   Les photos externes sont gardées dans un cache à part (« recettes-photos »), qui survit aux mises à
   jour de l'app. Le service worker (sw.js) y range celles qu'on affiche ; ici on télécharge à l'avance
   celles des favoris, du planning, ou toutes, réduites à 900 px pour tenir peu de place. */
const PHOTO_CACHE = 'recettes-photos';
const isRemoteImg = (u) => /^https?:\/\//.test(u || '');

/* Adresse « http:// » : on essaie d'abord en https, et on revient à l'adresse d'origine si elle échoue. */
const httpsOf = (u) => String(u || '').replace(/^http:\/\//, 'https://');
const _httpOrig = new Map();
function upgradeImgs(list){
  for (const r of list) if (/^http:\/\//.test(r.img || '')){ const s = httpsOf(r.img); _httpOrig.set(encodeURI(decodeURI(s)), r.img); _httpOrig.set(s, r.img); r.img = s; }
}
document.addEventListener('error', (e) => {
  const el = e.target;
  if (!el || el.tagName !== 'IMG' || el.dataset.httpTry) return;
  const orig = _httpOrig.get(el.getAttribute('src')) || _httpOrig.get(el.src);
  if (!orig) return;
  e.stopPropagation();                       // la fiche ne remplace pas encore l'image par 🍲
  el.dataset.httpTry = '1'; el.src = orig;
}, true);

async function photoCount(){
  if (!('caches' in window)) return 0;
  const c = await caches.open(PHOTO_CACHE), keys = new Set((await c.keys()).map(k => k.url));
  return ALL.filter(r => isRemoteImg(r.img) && keys.has(absUrl(r.img))).length;
}
function absUrl(u){ try { return new URL(u).href; } catch(e){ return u; } }

async function shrinkPhoto(blob, max = 900){
  try {
    const bmp = await createImageBitmap(blob), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && blob.size < 150000) return blob;
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const out = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.8));
    return out && out.size < blob.size ? out : blob;
  } catch(e){ return null; }                 // pas une image lisible
}
// Photos que le site ne sert plus (404/410 ou page à la place de l'image) : url → date du constat.
let photoBad = (() => { try { return JSON.parse(localStorage.getItem('photoBad') || '{}'); } catch(e){ return {}; } })();
const savePhotoBad = () => { try { localStorage.setItem('photoBad', JSON.stringify(photoBad)); } catch(e){} };
const badPhotos = () => ALL.filter(r => isRemoteImg(r.img) && photoBad[absUrl(r.img)]);
async function fetchPhoto(url){
  let gone = false;
  for (const u of new Set([url, _httpOrig.get(url)].filter(Boolean))){
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
      const res = await fetch(u, { signal: ctl.signal }); clearTimeout(to);
      if (res.status === 404 || res.status === 410) gone = true;
      if (!res.ok) continue;
      const b = await res.blob(), img = b.size > 500 ? await shrinkPhoto(b) : null;
      if (img) return img;
      if (/^text\/html/.test(res.headers.get('content-type') || '')) gone = true;
    } catch(e){}
  }
  return gone ? 'gone' : null;
}
let _phRun = null;
async function downloadPhotos(list, onStep){
  if (_phRun) return null;
  const run = _phRun = { stop: false }, cache = await caches.open(PHOTO_CACHE);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch(e){}
  const have = new Set();                     // les copies « opaques » du service worker sont provisoires : on les remplace
  for (const k of await cache.keys()){ const x = await cache.match(k); if (x && x.type !== 'opaque') have.add(k.url); }
  const urls = [...new Set(list.map(r => r.img).filter(isRemoteImg).map(absUrl))].filter(u => !have.has(u));
  const st = { total: urls.length, done: 0, ok: 0, ko: 0, stopped: false };
  onStep(st);
  const next = async () => {
    while (urls.length && !run.stop){
      const u = urls.shift(), b = await fetchPhoto(u);
      if (b === 'gone'){ photoBad[u] = Date.now(); st.ko++; }
      else if (b){
        delete photoBad[u];
        try { await cache.put(u, new Response(b, { headers: { 'Content-Type': b.type || 'image/jpeg' } })); st.ok++; }
        catch(e){ run.stop = true; st.full = true; }
      } else st.ko++;
      st.done++; onStep(st);
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  savePhotoBad(); st.stopped = run.stop; _phRun = null; return st;
}
/* Téléchargement automatique, au choix : seulement si Android dit « Wi-Fi », et on s'arrête si on le perd. */
const autoPhotos = () => localStorage.getItem('photoAuto') === '1';
const onWifi = () => !!navigator.connection && navigator.connection.type === 'wifi' && !navigator.connection.saveData;
async function autoPhotoRun(){
  if (!autoPhotos() || !onWifi() || _phRun || !('caches' in window)) return;
  const week = Date.now() - 7 * 864e5;                       // une photo disparue n'est retentée qu'au bout d'une semaine
  await downloadPhotos(ALL.filter(r => isRemoteImg(r.img) && !(photoBad[absUrl(r.img)] > week)), () => { if (_phRun && !onWifi()) _phRun.stop = true; });
  if (!document.getElementById('settings').hidden) renderPhotoPanel();
}
setTimeout(autoPhotoRun, 20000);
if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', () => setTimeout(autoPhotoRun, 5000));
function plannedRecipes(){
  const today = dateKey(new Date());
  return Object.entries(mealPlan).filter(([d]) => d >= today).flatMap(([, s]) => [s.lunch, s.dinner]).filter(Boolean).map(recipeById).filter(Boolean);
}
async function renderPhotoPanel(msg){
  const el = document.getElementById('photo-panel'); if (!el) return;
  if (!('caches' in window)){ el.innerHTML = '<p class="settings-note">Non disponible sur cet appareil.</p>'; return; }
  const all = ALL.filter(r => isRemoteImg(r.img)), n = await photoCount();
  const mine = [...new Set([...ALL.filter(r => favs.has(r.id)), ...plannedRecipes()])].filter(r => isRemoteImg(r.img));
  const bad = badPhotos();
  el.innerHTML = `<p class="settings-note"><strong>${n}</strong> photo${n > 1 ? 's' : ''} sur ${all.length} déjà sur ce téléphone.</p>
    ${mine.length ? `<button class="settings-check-update-btn" data-ph="mine">⬇️ Favoris et planning (${mine.length})</button>` : ''}
    <button class="settings-check-update-btn" data-ph="all">⬇️ Toutes les photos (≈ ${Math.max(1, Math.round((all.length - n) * 0.09))} Mo)</button>
    <label class="ph-auto"><input type="checkbox" id="ph-auto"${autoPhotos() ? ' checked' : ''}> Compléter toute seule quand le téléphone est en Wi-Fi</label>
    ${bad.length ? `<details class="ph-bad"><summary>⚠️ ${bad.length} photo${bad.length > 1 ? 's' : ''} disparue${bad.length > 1 ? 's' : ''} du site d’origine</summary><p class="settings-note">Touche une recette pour lui mettre ta photo ou en chercher une autre.</p>${bad.map(r => `<button data-bad="${esc(String(r.id))}">${esc(r.t)}</button>`).join('')}</details>` : ''}
    <button class="settings-check-update-btn" data-ph="stop" hidden>⏹ Arrêter</button>
    <div class="settings-note" id="photo-status" role="status">${msg || ''}</div>`;
  const status = el.querySelector('#photo-status'), stop = el.querySelector('[data-ph=stop]');
  const go = async (list) => {
    el.querySelectorAll('[data-ph]').forEach(b => b.hidden = b !== stop);
    stop.hidden = false;
    if (_phRun){ _phRun.stop = true; status.textContent = 'Un instant…'; while (_phRun) await new Promise(ok => setTimeout(ok, 200)); }   // le téléchargement automatique laisse la place
    const st = await downloadPhotos(list, s => { status.textContent = s.total ? `Téléchargement… ${s.done} / ${s.total}` : 'Tout est déjà là ✓'; });
    if (!st) return;
    renderPhotoPanel(st.full ? 'Plus assez de place sur le téléphone : téléchargement arrêté.'
      : !st.total ? 'Tout est déjà là ✓'
      : `${st.stopped ? 'Arrêté' : 'Terminé'} : ${st.ok} photo${st.ok > 1 ? 's' : ''} ajoutée${st.ok > 1 ? 's' : ''}${st.ko ? `, ${st.ko} introuvable${st.ko > 1 ? 's' : ''}` : ''}.`);
  };
  const m = el.querySelector('[data-ph=mine]'); if (m) m.onclick = () => go(mine);
  el.querySelector('[data-ph=all]').onclick = () => go(all);
  el.querySelector('#ph-auto').onchange = e => { try { localStorage.setItem('photoAuto', e.target.checked ? '1' : '0'); } catch(x){} if (e.target.checked) autoPhotoRun(); };
  el.querySelectorAll('[data-bad]').forEach(b => { b.onclick = () => { closeSettings(); openDetail(b.dataset.bad); }; });
  stop.onclick = () => { if (_phRun) _phRun.stop = true; };
}

/* ---------- portions lues sur la page d'origine ---------- */
// « 4 », « 4 personnes », « Pour 6 parts », ["4","4 servings"]… → texte court, ou '' si douteux.
function cleanYield(y){
  const list = [].concat(y == null ? [] : y).map(x => decodeEntities(String(x)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const s = list.find(x => /\d.*[a-zà-ÿ]/i.test(x)) || list.find(x => /\d/.test(x)) || '';
  const m = s.match(/(\d+)(?:\s*(?:à|-|–|to)\s*(\d+))?\s*([a-zà-ÿ]+)?/i); if (!m) return '';
  const n = +m[1]; if (!n || n > 60) return '';
  const w = (m[3] || '').toLowerCase();
  if (/^(g|kg|ml|cl|l|dl|min|minutes?|h|heures?|cm)$/.test(w)) return '';
  const unit = !w ? (n > 12 ? 'pièces' : 'personnes') : /^(servings?|serves|portions?|people|persons?|personas?|personnes?|pers|couverts?|raciones)$/.test(w) ? 'personnes' : w;
  return `${m[1]}${m[2] ? '-' + m[2] : ''} ${n === 1 && unit === 'personnes' ? 'personne' : unit}`;
}
function yieldFromHtml(html){
  let y = '';
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try { const f = findSchema(JSON.parse(m[1]), 'Recipe')[0]; if (f && f.recipeYield) y = cleanYield(f.recipeYield); } catch(e){}
    if (y) return y;
  }
  const m = html.match(/itemprop=["']recipeYield["'][^>]*?(?:content=["']([^"']+)["'][^>]*>|>([\s\S]{1,120}?)<\/)/i);
  if (m && (y = cleanYield(m[1] || m[2]))) return y;
  // Blogs : « Ingrédients : (pour 6 personnes) »
  const txt = decodeEntities(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  const t = txt.match(/ingr[ée]dients?[\s:(–-]{0,6}(?:pour\s+)?(\d+(?:\s*(?:à|-|–)\s*\d+)?\s*(?:personnes|pers|parts|portions|ramequins|verrines|verres|muffins|cookies|crêpes|burgers)\b)/i);
  return t ? cleanYield(t[1]) : '';
}
// Temps total annoncé par la page, en minutes (0 si absent ou douteux).
function isoMinutes(v){
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(String(v || '').trim());
  return m ? (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
}
function timeFromHtml(html){
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try {
      const f = findSchema(JSON.parse(m[1]), 'Recipe')[0]; if (!f) continue;
      const prep = isoMinutes(f.prepTime), cook = isoMinutes(f.cookTime), t = Math.max(isoMinutes(f.totalTime), prep && cook ? prep + cook : 0);
      if (t >= 2 && t <= 5 * 1440) return t;
    } catch(e){}
  }
  return 0;
}
const SERV_SKIP = /guide|technique/;
function needServ(r){ return !baseServ(r) && !SERV_SKIP.test(norm(r.cat || '')) && (r.ing || []).length; }
let servTried = JSON.parse(localStorage.getItem('servTried') || '{}');   // id → date du dernier essai sans résultat
function setServ(r, serv){ edits[r.id] = Object.assign({}, edits[r.id] || {}, { serv }); r.serv = serv; saveEdits(); }
const needTime = (r)=> !!r.minEst && !SERV_SKIP.test(norm(r.cat || ''));
const canLookup = (r)=> (needServ(r) || needTime(r)) && isRemoteImg(r.url) && !r.gone;
const lookKey = (r)=> String(r.id) + '#2';
const lookTried = (r)=> Date.now() - (servTried[lookKey(r)] || 0) < 30 * 86400000;
// Lit la page d'origine : remplit les portions et le temps s'ils manquent. Renvoie ce qui a été trouvé.
async function lookupInfo(r){
  const got = { serv: '', min: 0 };
  let html = '';
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
  try { const res = await fetch(r.url, { cache: 'no-store', signal: ctl.signal }); if (res.ok) html = await res.text(); } catch(e){}
  clearTimeout(to);
  if (needServ(r)) got.serv = yieldFromHtml(html);
  if (needTime(r)){
    const t = timeFromHtml(html);
    if (t && t >= stepTimes(r).cook * 0.8) got.min = t;                    // incohérent avec les étapes : on garde l'estimation
  }
  if (got.serv) setServ(r, got.serv);
  if (got.min){ edits[r.id] = Object.assign({}, edits[r.id] || {}, { min: got.min }); r.min = got.min; r.minEst = false; saveEdits(); }
  if (needServ(r) || needTime(r)){ servTried[lookKey(r)] = Date.now(); try { localStorage.setItem('servTried', JSON.stringify(servTried)); } catch(e){} }
  return got;
}
const foundTxt = (g)=> [g.serv, g.min ? fmtMin(g.min) : ''].filter(Boolean).join(' · ');
// À l'ouverture d'une fiche incomplète : on regarde une fois sur la page d'origine (puis au plus une fois par mois).
async function autoServ(r){
  if (_infoRun || !canLookup(r) || lookTried(r) || navigator.onLine === false) return;
  const g = await lookupInfo(r);
  if (foundTxt(g)){ refreshServ(r); toast('🍽️ Lu sur la page d\'origine : ' + foundTxt(g)); }
}
/* Tout compléter d'un coup (Paramètres), une page à la fois. */
let _infoRun = null;
function renderInfoPanel(msg){
  const el = document.getElementById('info-panel'); if (!el) return;
  const miss = ALL.filter(r => needServ(r) || needTime(r)), todo = miss.filter(r => canLookup(r) && !lookTried(r));
  el.innerHTML = `<p class="settings-note"><strong>${miss.length}</strong> recette${miss.length > 1 ? 's' : ''} sans portions ou avec un temps estimé${todo.length ? `, dont ${todo.length} dont la page d'origine peut être consultée` : ''}.</p>
    ${_infoRun ? '<button class="settings-check-update-btn" data-in="stop">⏹ Arrêter</button>' : todo.length ? `<button class="settings-check-update-btn" data-in="go">🔎 Lire les pages d'origine (≈ ${Math.max(1, Math.round(todo.length * 2.5 / 60))} min)</button>` : ''}
    <div class="settings-note" id="info-status" role="status">${msg || ''}</div>`;
  const go = el.querySelector('[data-in=go]'), stop = el.querySelector('[data-in=stop]');
  if (go) go.onclick = () => completeInfo(todo);
  if (stop) stop.onclick = () => { if (_infoRun) _infoRun.stop = true; };
}
async function completeInfo(list){
  if (_infoRun) return;
  if (navigator.onLine === false){ renderInfoPanel('Pas de connexion.'); return; }
  const run = _infoRun = { stop: false }; let done = 0, ok = 0;
  renderInfoPanel();
  for (const r of list){
    if (run.stop || navigator.onLine === false) break;
    const s = document.getElementById('info-status'); if (s) s.textContent = `Lecture… ${done} / ${list.length} · ${ok} complétée${ok > 1 ? 's' : ''}`;
    if (foundTxt(await lookupInfo(r))) ok++;
    done++;
    await new Promise(f => setTimeout(f, 800));                             // sans surcharger les sites
  }
  _infoRun = null; refreshAll();
  renderInfoPanel(`${done < list.length ? 'Arrêté' : 'Terminé'} : ${done} page${done > 1 ? 's' : ''} lue${done > 1 ? 's' : ''}, ${ok} recette${ok > 1 ? 's' : ''} complétée${ok > 1 ? 's' : ''}.`);
}
function refreshServ(r){
  const el = document.getElementById('detail');
  if (el && !el.hidden && el.dataset.rid === String(r.id)) openDetail(r.id);
}
function askServ(r){
  const v = prompt('Pour combien de personnes est cette recette ?\n(les quantités pourront ensuite s\'adapter)', '4');
  if (v == null) return;
  const s = cleanYield(v); if (!s){ toast('Indique un nombre, par exemple 4'); return; }
  setServ(r, s); refreshServ(r);
}
