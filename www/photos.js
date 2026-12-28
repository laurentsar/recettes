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
async function fetchPhoto(url){
  for (const u of new Set([url, _httpOrig.get(url)].filter(Boolean))){
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
      const res = await fetch(u, { signal: ctl.signal }); clearTimeout(to);
      if (!res.ok) continue;
      const b = await res.blob(), img = b.size > 500 ? await shrinkPhoto(b) : null;
      if (img) return img;
    } catch(e){}
  }
  return null;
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
      if (b){
        try { await cache.put(u, new Response(b, { headers: { 'Content-Type': b.type || 'image/jpeg' } })); st.ok++; }
        catch(e){ run.stop = true; st.full = true; }
      } else st.ko++;
      st.done++; onStep(st);
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  st.stopped = run.stop; _phRun = null; return st;
}
function plannedRecipes(){
  const today = dateKey(new Date());
  return Object.entries(mealPlan).filter(([d]) => d >= today).flatMap(([, s]) => [s.lunch, s.dinner]).filter(Boolean).map(recipeById).filter(Boolean);
}
async function renderPhotoPanel(msg){
  const el = document.getElementById('photo-panel'); if (!el) return;
  if (!('caches' in window)){ el.innerHTML = '<p class="settings-note">Non disponible sur cet appareil.</p>'; return; }
  const all = ALL.filter(r => isRemoteImg(r.img)), n = await photoCount();
  const mine = [...new Set([...ALL.filter(r => favs.has(r.id)), ...plannedRecipes()])].filter(r => isRemoteImg(r.img));
  el.innerHTML = `<p class="settings-note"><strong>${n}</strong> photo${n > 1 ? 's' : ''} sur ${all.length} déjà sur ce téléphone.</p>
    ${mine.length ? `<button class="settings-check-update-btn" data-ph="mine">⬇️ Favoris et planning (${mine.length})</button>` : ''}
    <button class="settings-check-update-btn" data-ph="all">⬇️ Toutes les photos (≈ ${Math.max(1, Math.round((all.length - n) * 0.09))} Mo)</button>
    <button class="settings-check-update-btn" data-ph="stop" hidden>⏹ Arrêter</button>
    <div class="settings-note" id="photo-status" role="status">${msg || ''}</div>`;
  const status = el.querySelector('#photo-status'), stop = el.querySelector('[data-ph=stop]');
  const go = async (list) => {
    el.querySelectorAll('[data-ph]').forEach(b => b.hidden = b !== stop);
    stop.hidden = false;
    const st = await downloadPhotos(list, s => { status.textContent = s.total ? `Téléchargement… ${s.done} / ${s.total}` : 'Tout est déjà là ✓'; });
    if (!st) return;
    renderPhotoPanel(st.full ? 'Plus assez de place sur le téléphone : téléchargement arrêté.'
      : !st.total ? 'Tout est déjà là ✓'
      : `${st.stopped ? 'Arrêté' : 'Terminé'} : ${st.ok} photo${st.ok > 1 ? 's' : ''} ajoutée${st.ok > 1 ? 's' : ''}${st.ko ? `, ${st.ko} introuvable${st.ko > 1 ? 's' : ''}` : ''}.`);
  };
  const m = el.querySelector('[data-ph=mine]'); if (m) m.onclick = () => go(mine);
  el.querySelector('[data-ph=all]').onclick = () => go(all);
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
  return m ? cleanYield(m[1] || m[2]) : '';
}
const SERV_SKIP = /guide|technique/;
function needServ(r){ return !baseServ(r) && !SERV_SKIP.test(norm(r.cat || '')) && (r.ing || []).length; }
let servTried = JSON.parse(localStorage.getItem('servTried') || '{}');   // id → date du dernier essai sans résultat
function setServ(r, serv){ edits[r.id] = Object.assign({}, edits[r.id] || {}, { serv }); r.serv = serv; saveEdits(); }
async function lookupServ(r){
  if (!isRemoteImg(r.url)) return '';
  try { const res = await fetch(r.url, { cache: 'no-store' }); return res.ok ? yieldFromHtml(await res.text()) : ''; } catch(e){ return ''; }
}
// À l'ouverture d'une fiche sans portions : on regarde une fois sur la page d'origine (puis au plus une fois par mois).
async function autoServ(r){
  const id = String(r.id);
  if (!needServ(r) || !r.url || r.gone || navigator.onLine === false || Date.now() - (servTried[id] || 0) < 30 * 86400000) return;
  const s = await lookupServ(r);
  if (s && needServ(r)){ setServ(r, s); refreshServ(r); toast('🍽️ Portions lues sur la page d\'origine : ' + s); }
  else if (!s){ servTried[id] = Date.now(); try { localStorage.setItem('servTried', JSON.stringify(servTried)); } catch(e){} }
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
