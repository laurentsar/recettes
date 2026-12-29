/* =====================================================================
   Envie & ergonomie (v4.22)
   - note des sources (⭐) sur les cartes, tri « mieux notées »
   - portions ajustables (fiche, mode cuisine, courses, stocks)
   - minuteurs en un tap depuis les durées des étapes
   - ingrédients de l'étape en cours (mode cuisine)
   - difficulté estimée
   - accueil : prêt en 30 min, mieux notées, à refaire, à découvrir
   - journal « Je l'ai faite » (date, note perso, commentaire)
   - planning de la semaine anti-gaspi depuis les stocks
   Chargé avant app.js : n'utilise les variables de app.js qu'à l'appel.
   ===================================================================== */

/* ---------- note de la source ---------- */
const RATING_RE = /not[ée]e?\s+(\d(?:[,.]\d+)?)\s*\/\s*5\s+sur\s+([\d\s\u202f\u00a0]+?)\s+(?:avis|votes|notes)/i;
const _ratingCache = new WeakMap();
function recipeRating(r){
  if (_ratingCache.has(r)) return _ratingCache.get(r);
  const m = String(r.desc || '').match(RATING_RE);
  const v = m ? { v: parseFloat(m[1].replace(',', '.')), n: parseInt(m[2].replace(/\D/g, ''), 10) || 0 } : null;
  _ratingCache.set(r, v);
  return v;
}
const fmtRate = (v)=> v.toFixed(1).replace('.', ',');
// Classement « mieux notées » : la note pèse plus quand elle repose sur beaucoup d'avis.
function ratingScore(r){
  const x = recipeRating(r); if (!x) return -1;
  return (x.v * x.n + 4 * 20) / (x.n + 20);
}
function ratingBadge(r){
  const x = recipeRating(r); if (!x) return '';
  return `<span class="rate-badge">⭐ ${fmtRate(x.v)}<small> · ${x.n} avis</small></span>`;
}
const isRealPhoto = (r)=> !!r.img && !/^img\/illus\//.test(r.img);

/* ---------- difficulté ---------- */
const TECH_RE = /(pate feuilletee maison|feuilletage|tour simple|tours? double|temper|temperage|fermentation|fermente|levain|genoise|macaron|pate a choux|choux|creme patissiere|creme anglaise|creme au beurre|meringue italienne|sabayon|bain marie|emulsion|mayonnaise maison|caramel|flamber|siphon|sous vide|thermometre|sonde|pocher|abaisse|chablon|glacage miroir|praline maison|nappe|monter les blancs|clarifi|desoss|lever les filets|ficeler)/g;
const _diffCache = new WeakMap();
function difficulty(r){
  if (_diffCache.has(r)) return _diffCache.get(r);
  const steps = stepTexts(r.steps);
  const txt = norm(steps.join(' ') + ' ' + (r.ing || []).join(' '));
  const tech = new Set(txt.match(TECH_RE) || []).size;
  const nIng = (r.ing || []).filter(l => !/:\s*$/.test(l)).length;
  const total = totalMinutes(r) || 0;
  const active = r.min ? +r.min : total;
  let pts = 0;
  pts += steps.length >= 12 ? 2 : steps.length >= 7 ? 1 : 0;
  pts += nIng >= 15 ? 2 : nIng >= 10 ? 1 : 0;
  pts += active >= 90 ? 2 : active >= 45 ? 1 : 0;
  pts += Math.min(tech, 3) * 1.5;
  const d = pts >= 5 ? { k: 3, ico: '🔴', lbl: 'Technique' } : pts >= 2.5 ? { k: 2, ico: '🟠', lbl: 'Moyen' } : { k: 1, ico: '🟢', lbl: 'Facile' };
  _diffCache.set(r, d);
  return d;
}

/* ---------- portions ---------- */
let servPref = JSON.parse(localStorage.getItem('servPref') || '{}');   // id → nb de personnes voulu
function saveServPref(){ try { localStorage.setItem('servPref', JSON.stringify(servPref)); } catch(e){} }
function baseServ(r){
  const m = String(r.serv == null ? '' : r.serv).match(/\d+/);
  const n = m ? parseInt(m[0], 10) : 0;
  return n > 0 && n <= 60 ? n : 0;
}
function servWanted(r){ const b = baseServ(r); return b ? (servPref[String(r.id)] || b) : 0; }
function servFactor(r){ const b = baseServ(r); return b ? servWanted(r) / b : 1; }
const FRAC = { '½': .5, '¼': .25, '¾': .75, '⅓': 1/3, '⅔': 2/3 };
function _num(s){
  s = s.trim();
  if (FRAC[s] != null) return FRAC[s];
  let m = s.match(/^(\d+)\s*([½¼¾⅓⅔])$/); if (m) return +m[1] + FRAC[m[2]];
  m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/); if (m) return +m[1] + m[2] / m[3];
  m = s.match(/^(\d+)\/(\d+)$/); if (m) return m[1] / m[2];
  return parseFloat(s.replace(',', '.'));
}
function fmtNum(x, unit){
  if (!isFinite(x)) return '';
  const big = /^(g|ml|cl|kg|l)$/i.test(String(unit || '').replace(/[.,;:)]+$/, ''));
  // Unités qui se mesurent (g, ml, cuillères, tasses…) : fractions fines ; sinon on compte
  // des pièces (œufs, gousses, oignons) : demi au mieux, entier au-delà de 3.
  const u = String(unit || '').replace(/[.,;:)]+$/, '');
  const measure = /^(g|kg|mg|ml|cl|dl|l|cs|cc)$/i.test(u) || /^(c\.|cuil|tasse|cup|verre|pinc|dose|bol|pot)/i.test(u);
  if (x >= 100 && big) return String(Math.round(x / 5) * 5);
  if (x >= 10) return String(Math.round(x));
  if (!measure){
    if (x >= 3) return String(Math.round(x));
    const h = Math.max(.5, Math.round(x * 2) / 2);
    return h % 1 ? (Math.floor(h) ? Math.floor(h) + ' ½' : '½') : String(h);
  }
  const whole = Math.floor(x), fr = x - whole;
  const opts = [[0, ''], [.25, '¼'], [1/3, '⅓'], [.5, '½'], [2/3, '⅔'], [.75, '¾'], [1, '']];
  let best = opts[0];
  for (const o of opts) if (Math.abs(fr - o[0]) < Math.abs(fr - best[0])) best = o;
  const w = whole + (best[0] === 1 ? 1 : 0);
  if (!best[1]) return String(w || (x > 0 ? '¼' : '0'));
  return (w ? w + ' ' : '') + best[1];
}
const QTY_LEAD_RE = /^(\s*)((?:\d+\s+\d+\/\d+|\d+\/\d+|\d+\s*[½¼¾⅓⅔]|\d+(?:[.,]\d+)?|[½¼¾⅓⅔]))(\s*(?:à|-|–)\s*((?:\d+(?:[.,]\d+)?|[½¼¾⅓⅔])))?(\s*)(\S*)/;
function scaleLine(line, f){
  if (f === 1) return line;
  const m = String(line).match(QTY_LEAD_RE);
  if (!m) return line;
  const unit = m[6] || '';
  const a = fmtNum(_num(m[2]) * f, unit);
  const b = m[4] ? fmtNum(_num(m[4]) * f, unit) : '';
  return m[1] + a + (b ? ' à ' + b : '') + m[5] + unit + String(line).slice(m[0].length);
}
// Ingrédients à la quantité choisie ; un titre de section ou une ligne sans nombre reste tel quel.
function scaledIngs(r){
  const f = servFactor(r);
  const ings = r.ing || [];
  if (f === 1) return ings;
  return ings.map(l => {
    const head = String(l).match(/^([^:()\d]{1,40}):\s*(.+)$/);
    if (head) return head[1] + ': ' + head[2].split(/\s*,\s*/).map(p => scaleLine(p, f)).join(', ');
    return scaleLine(l, f);
  });
}
function servCtlHtml(r){
  const b = baseServ(r);
  if (!b) return needServ(r) ? '<button class="serv-ask">🍽️ Indiquer les portions</button>' : '';
  const w = servWanted(r);
  const unit = String(r.serv).replace(/^\D*\d+\s*/, '').trim() || 'pers.';
  return `<div class="serv-ctl" data-id="${esc(String(r.id))}">
    <button class="serv-btn" data-d="-1" aria-label="Moins"${w <= 1 ? ' disabled' : ''}>−</button>
    <span class="serv-val">🍽️ ${w} ${esc(unit)}${w !== b ? ` <small>(recette : ${b})</small>` : ''}</span>
    <button class="serv-btn" data-d="1" aria-label="Plus">+</button>
  </div>`;
}
function bindServCtl(root, r, onChange){
  root.querySelectorAll('.serv-ctl .serv-btn').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const n = Math.max(1, Math.min(60, servWanted(r) + (+b.dataset.d)));
    if (n === baseServ(r)) delete servPref[String(r.id)]; else servPref[String(r.id)] = n;
    saveServPref(); onChange();
  }));
}

/* ---------- minuteurs ---------- */
const DUR_RE = /(\d+(?:[.,]\d+)?)(?:\s*(?:à|-|–|ou)\s*(\d+(?:[.,]\d+)?))?\s*(h(?:eures?)?|min(?:utes?)?\.?|mn|secondes?|sec|s)\b(?:\s*(\d{1,2})(?!\s*(?:min|°)))?/gi;
function durSeconds(n, unit, extra){
  const u = unit.toLowerCase();
  const v = parseFloat(String(n).replace(',', '.'));
  if (u[0] === 'h') return Math.round(v * 3600 + (extra ? +extra * 60 : 0));
  if (u[0] === 's') return Math.round(v);
  return Math.round(v * 60);
}
// Rend les durées d'un HTML déjà échappé cliquables (sans toucher l'intérieur des balises).
function timerize(html, label){
  return String(html).split(/(<[^>]+>)/).map(part => part.startsWith('<') ? part : part.replace(DUR_RE, (all, a, b, unit, extra) => {
    if (/^s/i.test(unit) && !/^sec/i.test(unit) && +a < 5) return all;
    const sec = durSeconds(a, unit, extra);
    if (sec < 10 || sec > 48 * 3600) return all;
    return `<button class="tmr-btn" data-sec="${sec}" data-lbl="${esc(label || '')}">⏱️ ${all}</button>`;
  })).join('');
}
// Minuteurs : gardés en mémoire (survivent à un redémarrage de l'app) et confiés à Android
// (notification programmée) : ils sonnent même téléphone verrouillé ou app en arrière-plan.
let TIMERS = JSON.parse(localStorage.getItem('kitchenTimers') || '[]').filter(t => Date.now() - t.end < 15 * 60000);   // {id, nid, lbl, end, total, done}
let _tmrTick = null, _tmrAudio = null, _lnReady = null;
function saveTimers(){ try { localStorage.setItem('kitchenTimers', JSON.stringify(TIMERS)); } catch(e){} }
const LN = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
function lnSetup(){
  if (_lnReady) return _lnReady;
  const ln = LN(); if (!ln) return (_lnReady = Promise.resolve(false));
  _lnReady = (async () => {
    try {
      let st = await ln.checkPermissions();
      if (st.display !== 'granted') st = await ln.requestPermissions();
      try { await ln.createChannel({ id: 'timers', name: 'Minuteurs de cuisine', importance: 5, visibility: 1, vibration: true }); } catch(e){}
      return st.display === 'granted';
    } catch(e){ return false; }
  })();
  return _lnReady;
}
async function lnSchedule(t){
  const ln = LN(); if (!ln || !(await lnSetup())) return;
  try { await ln.schedule({ notifications: [{ id: t.nid, title: '⏱️ ' + t.lbl, body: 'Le minuteur est terminé (' + fmtClock(t.total) + ')', channelId: 'timers', schedule: { at: new Date(t.end), allowWhileIdle: true } }] }); } catch(e){}
}
function lnCancel(t){ const ln = LN(); if (ln && t && t.nid) try { ln.cancel({ notifications: [{ id: t.nid }] }); } catch(e){} }
function startTimer(sec, lbl){
  const id = Date.now() + Math.random();
  const t = { id, nid: Math.floor(Date.now() / 1000) % 2000000000, lbl: lbl || 'Minuteur', end: Date.now() + sec * 1000, total: sec, done: false };
  TIMERS.push(t); saveTimers(); lnSchedule(t);
  try { if (!LN() && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch(e){}
  try { _tmrAudio = _tmrAudio || new (window.AudioContext || window.webkitAudioContext)(); _tmrAudio.resume(); } catch(e){}
  toast(`⏱️ Minuteur lancé : ${fmtClock(sec)}`);
  renderTimers();
  if (!_tmrTick) _tmrTick = setInterval(renderTimers, 1000);
}
function fmtClock(s){
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
}
function ringTimer(t){
  try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch(e){}
  try {
    const ac = _tmrAudio || new (window.AudioContext || window.webkitAudioContext)(); _tmrAudio = ac;
    for (let i = 0; i < 3; i++){
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
      const t0 = ac.currentTime + i * 0.6; g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
      o.start(t0); o.stop(t0 + 0.5);
    }
  } catch(e){}
  try { if (!LN() && 'Notification' in window && Notification.permission === 'granted') new Notification('⏱️ ' + t.lbl, { body: 'Le minuteur est terminé' }); } catch(e){}
  toast(`🔔 ${t.lbl} : c'est prêt !`);
}
function renderTimers(){
  let bar = document.getElementById('timers-bar');
  if (!bar){ bar = document.createElement('div'); bar.id = 'timers-bar'; document.body.appendChild(bar); }
  const now = Date.now();
  TIMERS.forEach(t => { if (!t.done && now >= t.end){ t.done = true; saveTimers(); if (now - t.end < 60000) ringTimer(t); } });
  if (!TIMERS.length){ bar.hidden = true; clearInterval(_tmrTick); _tmrTick = null; return; }
  if (!_tmrTick) _tmrTick = setInterval(renderTimers, 1000);
  bar.hidden = false;
  bar.innerHTML = TIMERS.map(t => {
    const left = (t.end - now) / 1000;
    return `<div class="tmr${t.done ? ' ring' : ''}" data-id="${t.id}">
      <span class="tmr-lbl">${esc(t.lbl)}</span>
      <span class="tmr-left">${t.done ? '🔔 Terminé' : fmtClock(left)}</span>
      ${t.done ? '' : `<button class="tmr-add" data-id="${t.id}" aria-label="Ajouter une minute">+1</button>`}
      <button class="tmr-x" data-id="${t.id}" aria-label="Arrêter">✕</button></div>`;
  }).join('');
  bar.querySelectorAll('.tmr-x').forEach(b => b.onclick = () => { lnCancel(TIMERS.find(t => String(t.id) === b.dataset.id)); TIMERS = TIMERS.filter(t => String(t.id) !== b.dataset.id); saveTimers(); renderTimers(); });
  bar.querySelectorAll('.tmr-add').forEach(b => b.onclick = () => { const t = TIMERS.find(t => String(t.id) === b.dataset.id); if (t){ lnCancel(t); t.end += 60000; t.total += 60; saveTimers(); lnSchedule(t); renderTimers(); } });
}
// Délégation : tout bouton ⏱️ de l'app lance un minuteur.
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.tmr-btn');
  if (!b) return;
  e.stopPropagation(); e.preventDefault();
  startTimer(+b.dataset.sec, b.dataset.lbl);
}, true);

/* ---------- ingrédients d'une étape (mode cuisine) ---------- */
function stepIngs(step, ingMap){
  const lower = String(step).toLowerCase(); const out = []; const used = [];
  for (const { qty, name } of ingMap){
    const nl = name.toLowerCase();
    const key = nl.split(/\s+/).find(w => w.length > 3) || nl;
    for (const v of [nl, key, key + 's', key + 'x']){
      const i = lower.indexOf(v);
      if (i < 0 || used.some(([s, e]) => i < e && i + v.length > s)) continue;
      used.push([i, i + v.length]); out.push({ i, qty, name }); break;
    }
  }
  return out.sort((a, b) => a.i - b.i);
}
function stepIngsHtml(step, ingMap){
  const l = stepIngs(step, ingMap);
  if (!l.length) return '';
  return `<div class="cook-step-ings"><div class="csi-h">🧺 Pour cette étape</div>${l.map(x => `<span class="csi"><b>${esc(x.qty)}</b> ${esc(x.name)}</span>`).join('')}</div>`;
}

/* ---------- journal « Je l'ai faite » ---------- */
let cookedLog = JSON.parse(localStorage.getItem('cookedLog') || '{}');   // id → [{ts, stars, note}]
function saveCookedLog(){ try { localStorage.setItem('cookedLog', JSON.stringify(cookedLog)); } catch(e){} }
function cookedInfo(r){
  const l = cookedLog[String(r.id)] || [];
  if (!l.length) return null;
  const rated = l.filter(x => x.stars);
  const stars = rated.length ? rated[rated.length - 1].stars : 0;
  const notes = l.filter(x => x.note).map(x => x);
  return { n: l.length, last: l[l.length - 1].ts, stars, notes };
}
function agoTxt(ts){
  const d = Math.floor((Date.now() - ts) / 86400000);
  if (d < 1) return 'aujourd\'hui'; if (d < 2) return 'hier';
  if (d < 14) return `il y a ${d} jours`; if (d < 60) return `il y a ${Math.round(d / 7)} semaines`;
  if (d < 365) return `il y a ${Math.round(d / 30)} mois`; return `il y a ${Math.round(d / 365)} an${d >= 730 ? 's' : ''}`;
}
function cookedBlockHtml(r){
  const c = cookedInfo(r);
  if (!c) return '';
  const st = c.stars ? ' · ' + '★'.repeat(c.stars) + '☆'.repeat(5 - c.stars) : '';
  const notes = c.notes.slice(-3).reverse().map(x => `<div class="ck-note">📝 « ${esc(x.note)} » <small>${new Date(x.ts).toLocaleDateString('fr-FR')}</small></div>`).join('');
  return `<div class="ck-block"><div class="ck-h">✅ Faite ${c.n} fois · dernière ${agoTxt(c.last)}${st}</div>${notes}</div>`;
}
function openCookedSheet(r, then){
  let el = document.getElementById('cooked-sheet');
  if (!el){ el = document.createElement('div'); el.id = 'cooked-sheet'; el.className = 'ck-overlay'; document.body.appendChild(el); }
  const prev = cookedInfo(r);
  let stars = prev ? prev.stars : 0;
  el.innerHTML = `<div class="ck-sheet">
    <div class="ck-t">✅ ${esc(r.t)}</div>
    <div class="ck-sub">Ta note</div>
    <div class="ck-stars">${[1,2,3,4,5].map(i => `<button class="ck-star" data-s="${i}">☆</button>`).join('')}</div>
    <textarea class="ck-text" rows="3" placeholder="Un commentaire pour la prochaine fois ? (moins de sel, cuire 5 min de plus…)"></textarea>
    <label class="ck-photo">📷 ${isRealPhoto(r) ? 'Remplacer la photo par la mienne' : 'Ajouter ma photo du plat'}<input type="file" accept="image/*" capture="environment" hidden></label>
    <div class="ck-photo-prev"></div>
    <div class="ck-actions"><button class="ck-cancel">Annuler</button><button class="ck-save">Enregistrer</button></div>
  </div>`;
  el.hidden = false;
  const paint = () => el.querySelectorAll('.ck-star').forEach(b => { const on = +b.dataset.s <= stars; b.textContent = on ? '★' : '☆'; b.classList.toggle('on', on); });
  paint();
  el.querySelectorAll('.ck-star').forEach(b => b.onclick = () => { stars = +b.dataset.s === stars ? 0 : +b.dataset.s; paint(); });
  const close = () => { el.hidden = true; };
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelector('.ck-cancel').onclick = close;
  let photo = null;
  el.querySelector('.ck-photo input').onchange = async (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { photo = await compressImage(f, 900, 0.74); el.querySelector('.ck-photo-prev').innerHTML = `<img src="${photo}">`; } catch(err){ toast('Photo illisible'); }
  };
  el.querySelector('.ck-save').onclick = () => {
    if (photo) setMyPhoto(r, photo);
    const note = el.querySelector('.ck-text').value.trim();
    const k = String(r.id);
    (cookedLog[k] = cookedLog[k] || []).push({ ts: Date.now(), stars, note });
    saveCookedLog(); close();
    if (then) then();
  };
}
function markCooked(r){
  openCookedSheet(r, () => {
    if (!elDetail.hidden && elDetail.dataset.id === String(r.id)) openDetail(r.id);
    renderHomeFeeds();
    openDeduct({ ...r, ing: scaledIngs(r) });
  });
}

/* ---------- accueil : bandeaux ---------- */
const HOME_SKIP_CATS = /\b(guide|technique|sauce|marinade|boisson|cocktail|mocktail|milkshake|punch|smoothie|jus)\b/;
function homeEligible(r){ return isRealPhoto(r) && !HOME_SKIP_CATS.test(norm(r.cat || '')) && (r.ing || []).length && stepTexts(r.steps).length; }
function dayShuffle(list, salt){
  const seed = todayKey() * 31 + salt;
  return list.map((r, i) => ({ r, k: ((seed + i * 2654435761) >>> 0) % 1000003 })).sort((a, b) => a.k - b.k).map(x => x.r);
}
function feedCardHtml(r, sub){
  return `<div class="feed-card" data-id="${esc(String(r.id))}">
    <img src="${esc(r.img)}" referrerpolicy="no-referrer" loading="lazy" onerror="this.outerHTML='<div class=feed-ph>🍲</div>'">
    <div class="feed-info"><div class="feed-t">${esc(r.t)}</div><div class="feed-cat">${sub || ''}</div></div></div>`;
}
function feedSection(key, title, list, sub, more){
  if (!list.length) return '';
  return `<div class="hf-sec" data-k="${key}"><div class="feed-label">${title} ${more ? `<button class="feed-more">${more} ›</button>` : `<span class="feed-count">${list.length}</span>`}</div>
    <div class="feed-strip">${list.map(r => feedCardHtml(r, sub(r))).join('')}</div></div>`;
}
function renderHomeFeeds(){
  const el = document.getElementById('home-feeds'); if (!el || !ALL.length) return;
  const pool = ALL.filter(homeEligible);
  const rateSub = r => { const x = recipeRating(r); return x ? `⭐ ${fmtRate(x.v)} · ${x.n} avis` : ''; };
  const timeSub = r => `⏱️ ${fmtMin(totalMinutes(r))}` + (recipeRating(r) ? ` · ⭐ ${fmtRate(recipeRating(r).v)}` : '');
  // À refaire : déjà faites, bien notées par moi, pas refaites depuis 2 semaines.
  const redo = ALL.filter(r => { const c = cookedInfo(r); return c && c.stars >= 4 && Date.now() - c.last > 14 * 86400000; })
    .sort((a, b) => cookedInfo(b).stars - cookedInfo(a).stars || cookedInfo(a).last - cookedInfo(b).last).slice(0, 15);
  // À découvrir : déclinaisons jamais faites des familles que j'ai aimées.
  const liked = new Set(ALL.filter(r => { const c = cookedInfo(r); return c && c.stars >= 4; }).map(r => FAMS.get(String(r.id))).filter(Boolean));
  const discover = [];
  liked.forEach(f => f.ids.forEach(id => { const r = recipeById(id); if (r && !cookedInfo(r) && r.img) discover.push(r); }));
  discover.sort((a, b) => backSeat(a) - backSeat(b));
  const mo = monthNow();
  const quick = dayShuffle(pool.filter(r => { const t = totalMinutes(r); return t && t <= 30 && seasonFit(r, mo) >= 0; }), 7)
    .sort((a, b) => backSeat(a) - backSeat(b) || seasonFit(b, mo) - seasonFit(a, mo) || (recipeRating(b) ? 1 : 0) - (recipeRating(a) ? 1 : 0)).slice(0, 15);
  const best = pool.filter(r => { const x = recipeRating(r); return x && x.n >= 20 && x.v >= 4.3 && seasonFit(r, mo) >= 0; })
    .sort((a, b) => ratingScore(b) - ratingScore(a));
  const bestToday = dayShuffle(best.slice(0, 60), 3).slice(0, 15);
  const mth = monthNow();
  el.innerHTML =
    feedSection('season', `🌿 De saison ${enMois(mth)}`, seasonFeed(pool), r => '🌿 ' + seasonList(seasonStars(r, mth)), 'Tout voir') +
    feedSection('redo', '🔁 À refaire', redo, r => { const c = cookedInfo(r); return `${'★'.repeat(c.stars)} · ${agoTxt(c.last)}`; }) +
    feedSection('quick', '⚡ Prêt en 30 min', quick, timeSub) +
    feedSection('best', '⭐ Les mieux notées', bestToday, rateSub) +
    feedSection('disc', '🔀 À découvrir (familles que tu aimes)', discover.slice(0, 15), () => 'Jamais faite');
  el.querySelectorAll('.feed-card').forEach(c => c.addEventListener('click', () => openDetail(c.dataset.id)));
  const sm = el.querySelector('[data-k=season] .feed-more'); if (sm) sm.addEventListener('click', () => openSeason());
}

/* ---------- tri « mieux notées » ---------- */
let rateSort = localStorage.getItem('rateSort') === '1';
function sortByRating(list){
  return list.map((r, i) => ({ r, i, s: ratingScore(r) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.r);
}

/* ---------- planning anti-gaspi ---------- */
// Urgence d'un produit en stock : le frigo périt vite ; au congélo, ce qui dépasse
// la durée conseillée passe en premier ; le cellier attend.
function stockUrgency(p){
  if (p.tab === 'frigo') return 3;
  if (p.tab === 'congelateur'){
    const ts = stockDates[norm(p.name)];
    if (!ts) return 1;
    const days = (Date.now() - ts) / 86400000, lim = freezeMonths(p.name) * 30;
    return days > lim ? 4 : days > lim * .6 ? 2 : 1;
  }
  return 0.4;
}
const PLAN_SKIP = /\b(dessert|guide|technique|sauce|marinade|boisson|cocktail|mocktail|milkshake|punch|smoothie|jus|aperitif|tartinade|biscuit|cookie|gateau|patisserie|confiture|pain|brioche|gouter|petit dejeuner|entree|bouchee|canape)\b/;
function antiGaspiPicks(n, m = monthNow()){
  const have = stockHaveList();
  if (!have.length) return [];
  const w = new Map(have.map(p => [p.name, stockUrgency(p)]));
  const cands = [];
  for (const r of ALL){
    if (PLAN_SKIP.test(norm(r.cat || ''))) continue;
    if (!(r.ing || []).length || !stepTexts(r.steps).length) continue;
    const c = recipeStockCoverage(r, have);
    if (!c || c.covered < 2) continue;
    cands.push(c);
  }
  const picks = [];
  for (let k = 0; k < n && cands.length; k++){
    let best = null, bs = -Infinity;
    for (const c of cands){
      if (picks.includes(c)) continue;
      let u = 0; c.used.forEach((_, name) => { u += w.get(name) || 0; });
      const miss = c.total - c.covered;
      const s = u * 2 + c.pct * 4 - Math.min(miss, 6) * 0.6 + (recipeRating(c.r) ? 0.5 : 0) + (isRealPhoto(c.r) ? 0.3 : 0) - backSeat(c.r) * 3 + seasonFit(c.r, m);
      if (s > bs){ bs = s; best = c; }
    }
    if (!best) break;
    picks.push(best);
    best.used.forEach((_, name) => w.set(name, (w.get(name) || 0) * 0.25));   // varier les produits d'un soir à l'autre
  }
  return picks;
}
function fillAntiGaspiWeek(){
  if (!getAllStorageIngs().length){ toast('🧺 Ajoute d\'abord ce que tu as au frigo, au congélo ou au cellier'); return; }
  const mon = getMondayOfWeek(planWeekOffset);
  const today = dateKey(new Date());
  const free = [];
  for (let i = 0; i < 7; i++){
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    const dk = dateKey(d);
    if (dk < today) continue;
    if (!(mealPlan[dk] || {}).dinner) free.push(dk);
  }
  if (!free.length){ toast('Tous les soirs de la semaine sont déjà prévus'); return; }
  const already = new Set(Object.values(mealPlan).flatMap(s => Object.values(s)));
  const picks = antiGaspiPicks(Math.min(5, free.length) + already.size, monthOfKey(free[0])).filter(c => !already.has(String(c.r.id))).slice(0, Math.min(5, free.length));
  if (!picks.length){ toast('Pas assez de produits en stock pour proposer des repas'); return; }
  const before = JSON.stringify(mealPlan);
  picks.forEach((c, i) => { const dk = free[i]; (mealPlan[dk] = mealPlan[dk] || {}).dinner = String(c.r.id); });
  saveMealPlan(); renderPlanWeek();
  showUndoBar(`♻️ ${picks.length} dîner${picks.length > 1 ? 's' : ''} anti-gaspi ajouté${picks.length > 1 ? 's' : ''}`,
    picks.map(c => `${c.r.t} — utilise ${[...c.used.keys()].slice(0, 3).join(', ')}`),
    () => { mealPlan = JSON.parse(before); saveMealPlan(); renderPlanWeek(); toast('Planning restauré'); });
}

/* =====================================================================
   v4.23
   ===================================================================== */

/* ---------- ma photo du plat ---------- */
function setMyPhoto(r, dataUrl){
  const id = String(r.id);
  const prev = edits[id];
  edits[id] = Object.assign({}, edits[id] || {}, { img: dataUrl });
  try { saveEdits(); }
  catch(e){ if (prev) edits[id] = prev; else delete edits[id]; toast('Mémoire pleine : photo non enregistrée'); return false; }
  refreshAll();
  toast('📷 Ta photo est maintenant celle de la recette');
  return true;
}
function pickMyPhoto(r){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try { if (setMyPhoto(r, await compressImage(f, 900, 0.74))) openDetail(r.id); } catch(e){ toast('Photo illisible'); }
  };
  inp.click();
}

/* ---------- recherche tolérante ---------- */
const SEARCH_STOP = new Set(['de','du','des','la','le','les','l','d','a','au','aux','et','en','un','une','avec','sans','pour','sur','recette','facon']);
const _sw = (w) => w.length > 3 ? w.replace(/(s|x)$/, '') : w;
function searchWords(s){ return norm(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !SEARCH_STOP.has(w)).map(_sw); }
function lev1(a, b, max){
  if (Math.abs(a.length - b.length) > max) return false;
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++){
    const cur = [i]; let best = i;
    for (let j = 1; j <= n; j++){
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[n] <= max;
}
function _wordHit(tok, words){
  for (const w of words){
    if (w === tok) return 3;
    if (tok.length >= 3 && w.startsWith(tok)) return 2;
  }
  const max = tok.length >= 8 ? 2 : tok.length >= 5 ? 1 : 0;
  if (max) for (const w of words) if (lev1(tok, w, max)) return 1.5;
  return 0;
}
function searchIndex(r){
  if (!r._sx) r._sx = { t: searchWords(r.t), c: searchWords(r.cat || '') , i: searchWords((r.ing || []).join(' ')) };
  return r._sx;
}
// 0 = ne correspond pas ; sinon plus c'est grand, plus c'est pertinent (titre > catégorie > ingrédients).
function searchScore(r, toks){
  const x = searchIndex(r); let sc = 0;
  for (const tok of toks){
    const t = _wordHit(tok, x.t), c = t ? 0 : _wordHit(tok, x.c), i = t || c ? 0 : _wordHit(tok, x.i);
    const best = t * 3 || c * 2 || i;
    if (!best) return 0;
    sc += best;
  }
  return sc;
}

/* ---------- liste de courses regroupée par rayon ---------- */
const RAYONS = [
  ['🥖 Boulangerie', ['pain','baguette','brioche','tortilla','wrap','pate feuilletee','pate brisee','pate sablee','pate a pizza','pate filo','feuille de brick','burger bun','pita']],
  ['🧀 Crèmerie & œufs', ['lait','creme','beurre','fromage','yaourt','oeuf','mozzarella','parmesan','gruyere','emmental','feta','chevre','ricotta','mascarpone','comte','cheddar','raclette','reblochon','manchego','burrata','halloumi','skyr','petit suisse','mozza']],
  ['🐟 Poissonnerie', () => Object.values(SEAFOOD).flat()],
  ['🥩 Boucherie & charcuterie', () => [...Object.values(MEATS).flat(), 'lardon','jambon','chorizo','bacon','saucisse','merguez','viande','steak','escalope','poulet','dinde','canard','boeuf','veau','porc','agneau']],
  ['🥬 Fruits & légumes', () => [...Object.values(VEGGIES).flat(), ...Object.values(FRUITS).flat(), 'persil','coriandre','basilic','menthe','ciboulette','aneth','estragon','salade','citron','gingembre','ail','oignon','echalote','avocat','pomme de terre','herbes fraiches','roquette','epinard','champignon']],
  ['❄️ Surgelés', ['surgele','glace']],
  ['🥤 Boissons', ['jus','sirop','limonade','eau gazeuse','soda','vin','biere','cidre','lait de coco']],
];
let _rayonRe = null;
function rayonOf(name){
  if (!_rayonRe) _rayonRe = RAYONS.map(([lbl, kws]) => [lbl, new RegExp('\\b(' + (typeof kws === 'function' ? kws() : kws).map(k => norm(k).replace(/[^a-z ]/g, '').trim()).filter(Boolean).sort((a, b) => b.length - a.length).join('|') + ')(s|x)?\\b')]);
  const n = norm(name);
  if (/\b(epice|poudre|moulu|seche|sechee|en boite|conserve|bouillon|sauce|vinaigre|huile|farine|sucre|sel|poivre|levure|chocolat|pates|riz|semoule)\b/.test(n) && !/\b(lait|creme|beurre)\b/.test(n.split(' ')[0])) return '🧂 Épicerie';
  for (const [lbl, re] of _rayonRe) if (re.test(n)) return lbl;
  return '🧂 Épicerie';
}
const SHOP_UNITS = [
  [/^(kg|kilos?|kilogrammes?)$/, 'g', 1000], [/^(g|gr|grammes?)$/, 'g', 1], [/^(mg)$/, 'g', .001],
  [/^(l|litres?)$/, 'ml', 1000], [/^(dl)$/, 'ml', 100], [/^(cl)$/, 'ml', 10], [/^(ml)$/, 'ml', 1],
  [/^(cs|c\.?\s*s\.?|(c|cuil\w*|cuilleres?)\.?\s*a\s*(soupe|s\.?))$/, 'c. à s.', 1],
  [/^(cc|c\.?\s*c\.?|(c|cuil\w*|cuilleres?)\.?\s*a\s*(cafe|c\.?))$/, 'c. à c.', 1],
];
const SHOP_COUNT_UNITS = /^(pincees?|gousses?|tranches?|boites?|sachets?|pots?|verres?|tasses?|bottes?|bouquets?|brins?|feuilles?|morceaux?|filets?|cubes?|paquets?|poignees?|branches?|zestes?|rouleaux?|pavés?|paves?|cuisses?|blancs?|escalopes?|barquettes?|briques?|bocaux|bocal|plaques?|carres?|tiges?)$/;
const STAPLE_RE = /^(sel|poivre|sel et poivre|sel poivre|eau|eau chaude|eau froide|glacons?)\b/;
function parseShopLine(raw){
  let l = String(raw).replace(/^\s*[-–•*·]\s*/, '').trim();
  if (!l || /:\s*$/.test(l)) return null;
  const nl = norm(l);
  const m = nl.match(/^((?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])(?:\s*[½¼¾⅓⅔])?)(?:\s*(?:a|-|–)\s*(\d+(?:[.,]\d+)?))?\s*/);
  let q = null, unit = '', rest = l;
  if (m){
    const n1 = _num(m[1].replace(/\s+/g, ' ')), n2 = m[2] ? _num(m[2]) : null;
    q = n2 != null && isFinite(n2) ? n2 : n1;
    rest = l.slice(m[0].length);
    const um = norm(rest).match(/^((?:c|cuil\w*|cuilleres?)\.?\s*a\s*(?:soupe|cafe|s\.?|c\.?)|[a-z]+\.?)(?=\s|$)/);
    if (um){
      const u = um[1].replace(/\.$/, '');
      const su = SHOP_UNITS.find(([re]) => re.test(u));
      if (su){ unit = su[1]; q *= su[2]; rest = rest.slice(um[0].length); }
      else if (SHOP_COUNT_UNITS.test(u)){ unit = u.replace(/(s|x)$/, ''); rest = rest.slice(um[0].length); }
    }
  }
  rest = rest.replace(/^\s*(bomb[ée]es?|rases?|pleines?|g[ée]n[ée]reuses?|bien\s+pleines?|environ)\s+/i, '');
  rest = rest.replace(/’/g, "'").replace(/^\s*(de\s+la\s+|de\s+l'|d'|de\s+|du\s+|des\s+)/i, '').trim();
  const name = rest.split(/\s*[,(;]|\s+\b(?:pour|coupée?s?|hachée?s?|émincée?s?|en\s+dés|en\s+morceaux|à\s+température)\b/i)[0].trim() || rest;
  const key = searchWords(name).filter(w => !PREP_WORDS.has(w)).slice(0, 3).join(' ');
  if (!key) return null;
  return { raw: l, name, key, q, unit: unit || (q != null ? 'pc' : '') };
}
function fmtShopQty(q, unit){
  if (unit === 'g' && q >= 1000) return fmtNum(q / 1000, 'kg') + ' kg';
  if (unit === 'ml' && q >= 1000) return fmtNum(q / 1000, 'l') + ' l';
  const n = fmtNum(q, unit === 'pc' ? '' : unit === 'g' || unit === 'ml' ? unit : 'cs');
  return unit === 'pc' ? n : n + ' ' + unit + (q > 1 && !/^(g|ml|c\. à [sc]\.)$/.test(unit) && !/[sx]$/.test(unit) ? 's' : '');
}
// assigned : [{ r, day, meal }] → rayons → articles cumulés.
function aggregateShopping(assigned){
  const items = new Map();
  for (const { r, day, meal, tag: lbl } of assigned){
    for (const { text: line, buy } of shopLines(r)){
      const p = parseShopLine(line); if (!p) continue;
      const it = items.get(p.key) || { key: p.key, name: p.name, qty: new Map(), noQty: false, from: [], raw: p.raw };
      if (p.q != null && isFinite(p.q)) it.qty.set(p.unit, (it.qty.get(p.unit) || 0) + p.q); else it.noQty = true;
      const tag = lbl || `${day}${meal === 'lunch' ? ' midi' : ' soir'} · ${r.t}`;
      if (!it.from.includes(tag)) it.from.push(tag);
      if (buy) it.buy = true;
      if (p.name.length < it.name.length) it.name = p.name;
      items.set(p.key, it);
    }
  }
  const groups = new Map();
  for (const it of items.values()){
    const staple = STAPLE_RE.test(norm(it.name));
    const stock = staple || it.buy ? [] : stockHitsForLine(it.raw);
    const g = staple ? '🧂 Basiques à vérifier' : stock.length ? '✅ Déjà en stock' : rayonOf(it.name);
    it.stock = stock;
    it.qtyTxt = [...it.qty].map(([u, q]) => fmtShopQty(q, u)).join(' + ');
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(it);
  }
  const order = ['🥬 Fruits & légumes', '🥩 Boucherie & charcuterie', '🐟 Poissonnerie', '🧀 Crèmerie & œufs', '🥖 Boulangerie', '🧂 Épicerie', '❄️ Surgelés', '🥤 Boissons', '🧂 Basiques à vérifier', '✅ Déjà en stock'];
  return [...groups].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([g, list]) => [g, list.sort((a, b) => a.name.localeCompare(b.name, 'fr'))]);
}
function shoppingText(groups){
  return groups.filter(([g]) => !/Déjà en stock/.test(g)).map(([g, list]) => g + '\n' + list.map(it => `  ☐ ${it.name}${it.qtyTxt ? ' — ' + it.qtyTxt : ''}`).join('\n')).join('\n\n');
}

/* ---------- doublons possibles ---------- */
let userFams = JSON.parse(localStorage.getItem('userFams') || '[]');
let dupIgnore = new Set(JSON.parse(localStorage.getItem('dupIgnore') || '[]'));
function saveUserFams(){ try { localStorage.setItem('userFams', JSON.stringify(userFams)); } catch(e){} }
function saveDupIgnore(){ try { localStorage.setItem('dupIgnore', JSON.stringify([...dupIgnore])); } catch(e){} }
const pairKey = (a, b) => [String(a.id), String(b.id)].sort().join('|');
function findDupPairs(){
  const DROP = new Set(['maison','facile','rapide','classique','traditionnel','traditionnelle','simple','express','inratable','meilleur','vrai','vraie','recette','ultra','super','mamie','grand','mere']);
  const toks = new Map(), inv = new Map();
  for (const r of ALL){
    if (/\b(guide|technique)\b/.test(norm(r.cat || ''))) continue;
    const w = [...new Set(searchWords(tidyTitle(r.t).replace(/\(.*?\)/g, ' ')).filter(x => x.length > 2 && !DROP.has(x)))];
    if (!w.length) continue;
    toks.set(r, w);
    w.forEach(x => { if (!inv.has(x)) inv.set(x, []); inv.get(x).push(r); });
  }
  const out = [], seen = new Set();
  for (const [a, wa] of toks){
    const cand = new Map();
    for (const x of wa){ const l = inv.get(x); if (l.length > 80) continue; l.forEach(b => { if (b !== a) cand.set(b, (cand.get(b) || 0) + 1); }); }
    for (const [b, common] of cand){
      const wb = toks.get(b);
      const jac = common / (wa.length + wb.length - common);
      if (jac < 0.75 || (wa.length < 2 && wb.length < 2 && jac < 1)) continue;
      const k = pairKey(a, b);
      if (seen.has(k) || dupIgnore.has(k)) continue;
      seen.add(k);
      if (isVariant(a) !== isVariant(b)) continue;
      const fa = FAMS.get(String(a.id)), fb = FAMS.get(String(b.id));
      if (fa && fa === fb) continue;
      out.push({ a, b, jac });
    }
  }
  return out.sort((x, y) => y.jac - x.jac);
}
function dupMini(r){
  const x = recipeRating(r);
  const src = r.url ? (String(r.url).match(/^https?:\/\/(?:www\.)?([^/]+)/) || [])[1] || '' : (String(r.id).startsWith('imp-') ? 'importée' : 'perso');
  return `<div class="dup-r" data-id="${esc(String(r.id))}">
    ${r.img ? `<img src="${esc(r.img)}" referrerpolicy="no-referrer" loading="lazy" onerror="this.outerHTML='<div class=dup-ph>🍲</div>'">` : '<div class="dup-ph">🍲</div>'}
    <div class="dup-t">${esc(r.t)}</div>
    <div class="dup-m">${esc(src)}${x ? ` · ⭐ ${fmtRate(x.v)}` : ''} · ${(r.ing || []).length} ingr.${cookedInfo(r) ? ' · ✅ faite' : ''}</div></div>`;
}
function openDupPanel(){
  let el = document.getElementById('dup-panel');
  if (!el){ el = document.createElement('div'); el.id = 'dup-panel'; el.className = 'editview'; document.body.appendChild(el); }
  el.hidden = false; document.body.style.overflow = 'hidden';
  el.innerHTML = `<div class="edit-head"><button class="dup-close">← Fermer</button><h2>Doublons possibles</h2><span style="width:70px"></span></div><div class="dup-body"><div class="status">Recherche…</div></div>`;
  el.querySelector('.dup-close').onclick = closeDupPanel;
  setTimeout(() => renderDupPanel(), 30);
}
function closeDupPanel(){ const el = document.getElementById('dup-panel'); if (el) el.hidden = true; document.body.style.overflow = ''; }
function renderDupPanel(){
  const el = document.getElementById('dup-panel'); if (!el || el.hidden) return;
  const pairs = findDupPairs().slice(0, 60);
  const body = el.querySelector('.dup-body');
  body.innerHTML = pairs.length ? `<div class="dup-help">${pairs.length >= 60 ? 'Les 60 plus probables' : pairs.length + ' paire' + (pairs.length > 1 ? 's' : '')} : regroupe-les en déclinaisons, masque l'une des deux, ou indique que ce n'est pas un doublon.</div>` +
    pairs.map((p, i) => `<div class="dup-pair" data-i="${i}">
      <div class="dup-two">${dupMini(p.a)}${dupMini(p.b)}</div>
      <div class="dup-acts">
        <button data-act="group">🔀 Regrouper</button>
        <button data-act="hideA">🙈 Masquer la 1re</button>
        <button data-act="hideB">🙈 Masquer la 2e</button>
        <button data-act="no">✓ Pas un doublon</button>
      </div></div>`).join('')
    : '<div class="status">Aucun doublon probable 🎉</div>';
  const hidden = [...BASE, ...imports].filter(r => deleted.has(String(r.id)) || mergedInto.has(String(r.id)));
  if (hidden.length) body.insertAdjacentHTML('beforeend', `<div class="dup-hidden"><div class="feed-label">🙈 Recettes masquées <span class="feed-count">${hidden.length}</span></div>
    ${hidden.map(r => `<div class="dup-hrow"><span>${esc(r.t)}${mergedInto.has(String(r.id)) ? `<small>Fusionnée avec « ${esc((recipeById(r.id) || {}).t || '')} »</small>` : ''}</span><button data-id="${esc(String(r.id))}">↺ Rétablir</button></div>`).join('')}</div>`);
  body.querySelectorAll('.dup-hrow button').forEach(b => b.onclick = () => { if (mergedInto.has(b.dataset.id)){ unmerged.add(b.dataset.id); saveUnmerged(); } deleted.delete(b.dataset.id); saveDeleted(); refreshAll(); toast('↺ Recette rétablie'); renderDupPanel(); });
  body.querySelectorAll('.dup-r').forEach(d => d.onclick = () => openDetail(d.dataset.id));
  body.querySelectorAll('.dup-pair').forEach(pe => pe.querySelectorAll('button').forEach(b => b.onclick = () => {
    const { a, b: bb } = pairs[+pe.dataset.i];
    const act = b.dataset.act;
    if (act === 'no'){ dupIgnore.add(pairKey(a, bb)); saveDupIgnore(); }
    else if (act === 'hideA' || act === 'hideB'){ const h = act === 'hideA' ? a : bb; deleted.add(String(h.id)); saveDeleted(); refreshAll(); toast('🙈 « ' + h.t + ' » masquée (rétablissable en bas de cette page)'); }
    else if (act === 'group') groupRecipes(a, bb);
    renderDupPanel();
  }));
}
function groupRecipes(a, b){
  const fa = FAMS.get(String(a.id)), fb = FAMS.get(String(b.id));
  const base = fa || fb;
  const ids = [...new Set([...(fa ? fa.ids : [String(a.id)]), ...(fb ? fb.ids : [String(b.id)])])];
  const name = base ? base.name : [a.t, b.t].sort((x, y) => x.length - y.length)[0].replace(/\s*\(.*?\)\s*/g, ' ').trim();
  userFams = userFams.filter(f => !f.ids.some(id => ids.includes(id)));
  userFams.push({ name, ids });
  saveUserFams(); refreshAll();
  toast('🔀 Regroupées dans « ' + name + ' »');
}

/* ---------- partager une recette ---------- */
const SHP = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SharePlugin;
function recipeShareText(r){
  const x = recipeRating(r);
  const head = [r.t, [x ? `⭐ ${fmtRate(x.v)}/5` : '', totalMinutes(r) ? `⏱️ ${fmtMin(totalMinutes(r))}` : '', baseServ(r) ? `🍽️ ${servWanted(r)} pers.` : ''].filter(Boolean).join(' · ')].join('\n');
  const ings = ingDisplayItems(r).map(it => it.head ? `\n${it.head.toUpperCase()}` : `• ${it.text}`).join('\n');
  let n = 0;
  const steps = stepItems(r.steps).map(it => it.head ? `\n${it.head}` : `${++n}. ${it.text}`).join('\n');
  return `${head}\n\n🛒 INGRÉDIENTS\n${ings}\n\n👩‍🍳 PRÉPARATION\n${steps}${r.url ? `\n\n🔗 ${r.url}` : ''}`;
}
async function loadBitmap(src){
  try {
    const res = await fetch(src); if (!res.ok) return null;
    return await createImageBitmap(await res.blob());
  } catch(e){ return null; }
}
function wrapText(ctx, text, maxW){
  const words = String(text).split(/\s+/), lines = []; let cur = '';
  for (const w of words){ const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur){ lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}
async function recipeCardImage(r){
  const W = 1080, P = 64;
  const bmp = r.img ? await loadBitmap(r.img) : null;
  const c = document.createElement('canvas'); c.width = W; c.height = 3000;
  const ctx = c.getContext('2d');
  const F = '-apple-system,Roboto,"Segoe UI",sans-serif';
  ctx.fillStyle = '#1a120b'; ctx.fillRect(0, 0, W, 3000);
  let y = 0;
  if (bmp){
    const H = 640, s = Math.max(W / bmp.width, H / bmp.height);
    ctx.drawImage(bmp, (W - bmp.width * s) / 2, (H - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
    const g = ctx.createLinearGradient(0, H - 200, 0, H); g.addColorStop(0, 'rgba(26,18,11,0)'); g.addColorStop(1, 'rgba(26,18,11,1)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 200, W, 200);
    y = H - 40;
  } else y = P + 20;
  ctx.fillStyle = '#f3e9df'; ctx.font = `800 64px ${F}`;
  for (const l of wrapText(ctx, r.t, W - 2 * P).slice(0, 3)){ y += 72; ctx.fillText(l, P, y); }
  const x = recipeRating(r);
  const meta = [x ? `⭐ ${fmtRate(x.v)}/5 (${x.n} avis)` : '', totalMinutes(r) ? `⏱️ ${fmtMin(totalMinutes(r))}` : '', baseServ(r) ? `🍽️ ${servWanted(r)} pers.` : '', difficulty(r).ico + ' ' + difficulty(r).lbl].filter(Boolean).join('   ');
  ctx.font = `500 36px ${F}`; ctx.fillStyle = '#e0a070'; y += 64; ctx.fillText(meta, P, y);
  y += 70; ctx.fillStyle = '#e07a3f'; ctx.font = `800 40px ${F}`; ctx.fillText('INGRÉDIENTS', P, y); y += 20;
  ctx.font = `400 36px ${F}`;
  const items = ingDisplayItems(r);
  let shown = 0;
  for (const it of items){
    if (shown >= 22){ y += 50; ctx.fillStyle = '#b9a892'; ctx.fillText(`… et ${items.length - shown} autres`, P, y); break; }
    if (it.head){ y += 58; ctx.fillStyle = '#e0a070'; ctx.font = `700 34px ${F}`; ctx.fillText(it.head, P, y); ctx.font = `400 36px ${F}`; continue; }
    ctx.fillStyle = '#f3e9df';
    const ls = wrapText(ctx, it.text, W - 2 * P - 40).slice(0, 2);
    ls.forEach((l, k) => { y += 50; ctx.fillText((k ? '   ' : '•  ') + l, P, y); });
    shown++;
  }
  y += 80; ctx.fillStyle = '#b9a892'; ctx.font = `400 30px ${F}`;
  ctx.fillText('Recette complète dans le message · app Recettes', P, y);
  y += P;
  const out = document.createElement('canvas'); out.width = W; out.height = y;
  out.getContext('2d').drawImage(c, 0, 0);
  try { return out.toDataURL('image/jpeg', 0.88); } catch(e){ return null; }   // image distante « tainted » : pas d'image
}
async function shareRecipe(r, asImage){
  const text = recipeShareText(r);
  const sp = SHP();
  if (asImage){
    toast('Préparation de l\'image…');
    const img = await recipeCardImage(r);
    if (img && sp && sp.shareImage){ try { await sp.shareImage({ image: img, text, title: r.t }); return; } catch(e){} }
    if (img && navigator.canShare){
      try { const b = await (await fetch(img)).blob(); const f = new File([b], 'recette.jpg', { type: 'image/jpeg' });
        if (navigator.canShare({ files: [f] })){ await navigator.share({ files: [f], text, title: r.t }); return; } } catch(e){ if (e && e.name === 'AbortError') return; }
    }
    if (img){ const a = document.createElement('a'); a.href = img; a.download = (r.t || 'recette').replace(/[^\w\- ]+/g, '') + '.jpg'; a.click(); toast('Image enregistrée'); return; }
  }
  await shareTextOut(text, r.t, 'Recette copiée, prête à coller ✓');
}
async function shareTextOut(text, title, copied = 'Copié, prêt à coller ✓'){          // vrai si le texte est parti (ou copié)
  const sp = SHP();
  if (sp && sp.shareText){ try { await sp.shareText({ text, title }); return true; } catch(e){} }
  if (navigator.share){ try { await navigator.share({ text, title }); return true; } catch(e){ if (e && e.name === 'AbortError') return false; } }
  try { await navigator.clipboard.writeText(text); toast(copied); return true; } catch(e){ toast('Partage impossible'); return false; }
}
function openShareSheet(r){
  let el = document.getElementById('share-sheet');
  if (!el){ el = document.createElement('div'); el.id = 'share-sheet'; el.className = 'ck-overlay'; document.body.appendChild(el); }
  el.innerHTML = `<div class="ck-sheet"><div class="ck-t">📤 Partager « ${esc(r.t)} »</div>
    <div class="sh-opts"><button data-m="img">🖼️ En image<small>photo + ingrédients, le texte complet en plus</small></button>
    <button data-m="txt">📝 En texte<small>ingrédients et étapes, pour WhatsApp, SMS, e-mail</small></button></div>
    <div class="ck-actions"><button class="ck-cancel">Annuler</button></div></div>`;
  el.hidden = false;
  el.onclick = (e) => { if (e.target === el) el.hidden = true; };
  el.querySelector('.ck-cancel').onclick = () => { el.hidden = true; };
  el.querySelectorAll('.sh-opts button').forEach(b => b.onclick = () => { el.hidden = true; shareRecipe(r, b.dataset.m === 'img'); });
}

/* =====================================================================
   v4.25 — ⚡ Vite, une idée ! (une proposition à la fois)
   ===================================================================== */
let qiTime = +(localStorage.getItem('qiTime') || 20), qiMood = '';
let qiRefused = JSON.parse(localStorage.getItem('qiRefused') || '{}');   // id → date du refus
let qiDeck = [], qiPos = 0, qiShown = new Set();
const QI_SKIP = /\b(guide|technique|sauce|marinade|boisson|cocktail|mocktail|milkshake|punch|smoothie|jus|confiture|pain|tartinade|epice|assaisonnement|pate a|base)\b/;
const QI_MOODS = [['', '🍽️ Peu importe'], ['leger', '🥗 Léger'], ['reconfort', '🧀 Réconfortant'], ['vege', '🥦 Végétarien'], ['sucre', '🍰 Sucré']];
function qiSaveRefused(){
  const lim = Date.now() - 7 * 86400000;
  for (const k in qiRefused) if (qiRefused[k] < lim) delete qiRefused[k];
  try { localStorage.setItem('qiRefused', JSON.stringify(qiRefused)); } catch(e){}
}
// Selon l'heure : sucré au goûter et le matin, plats aux repas.
function qiMoment(){
  const h = new Date().getHours();
  if (h < 10) return { lbl: 'petit-déjeuner', sweet: true };
  if (h >= 15 && h < 18) return { lbl: 'goûter', sweet: true };
  return { lbl: h < 15 ? 'déjeuner' : 'dîner', sweet: false };
}
function qiEligible(r){
  const t = totalMinutes(r);
  if (!t || t > qiTime) return false;
  if (restMinutes(r) > 0) return false;                       // repos, marinade, nuit au frais…
  if (/\b(\d+\s*h\b|\d+\s*heures?|une nuit|toute la nuit|la veille|frigo|refrigerateur|congelateur|prendre|figer)/.test(qkHay(r).steps.replace(/riz( cuit)?( de)? la veille/g, 'riz'))) return false;
  if (/\b(aperitif|bouchee|canape|amuse|rillettes|dip|tartinade|verrine|sirop|remede|toux)/.test(norm(r.cat || '') + ' ' + qkHay(r).title)) return false;
  if (!(r.ing || []).length || !stepTexts(r.steps).length) return false;
  if (QI_SKIP.test(norm(r.cat || ''))) return false;
  const c = cookedInfo(r); if (c && Date.now() - c.last < 5 * 86400000) return false;
  if (qiRefused[String(r.id)]) return false;
  const sweet = qkSweet(r) || /\b(dessert|gateau|patisserie|biscuit|cookie|gouter)\b/.test(norm(r.cat || ''));
  if (qiMood === 'sucre') return sweet;
  if (qiMood) return !sweet && (qiMood === 'vege' ? checkDiet(r, 'vegetarien') : qiMood === 'leger' ? (QK.leger.test(qkHay(r).all) || /salade|soupe|veloute|poisson|legume/.test(qkHay(r).title)) : QK.reconfort.test(qkHay(r).all + ' ' + qkHay(r).title));
  return qiMoment().sweet ? true : !sweet;
}
function qiBuild(){
  const have = stockHaveList();
  const urg = new Map(have.map(p => [p.name, stockUrgency(p)]));
  const mo = monthNow(), list = [];
  for (const r of ALL){
    if (!qiEligible(r)) continue;
    let s = Math.max(ratingScore(r), 3.6) + (isRealPhoto(r) ? 0.8 : 0) + (favs.has(r.id) ? 0.4 : 0);
    let cov = null;
    if (have.length){
      cov = recipeStockCoverage(r, have);
      if (cov && cov.covered){
        let u = 0; cov.used.forEach((_, n) => { u += urg.get(n) || 0; });
        const miss = cov.total - cov.covered;
        s += u * 0.35 + cov.pct * 2 + (miss <= 2 ? 1.2 : 0);
      }
    }
    s += seasonFit(r, mo) * 1.2;
    s += Math.random() * 1.4;                                 // varier d'une fois à l'autre
    list.push({ r, s, cov });
  }
  list.forEach(x => { x.back = backSeat(x.r); });
  qiDeck = list.sort((a, b) => a.back - b.back || b.s - a.s);
  qiPos = 0; qiShown.clear();
}
function openQuickIdea(surprise){
  let el = document.getElementById('qi-panel');
  el.hidden = false; document.body.style.overflow = 'hidden';
  if (surprise){ qiMood = ''; }
  qiBuild();
  if (surprise && qiDeck.length){                             // 🎲 : au hasard parmi les 30 meilleures
    const i = Math.floor(Math.random() * Math.min(30, qiDeck.length));
    [qiDeck[0], qiDeck[i]] = [qiDeck[i], qiDeck[0]];
  }
  renderQuickIdea();
}
function closeQuickIdea(){ const el = document.getElementById('qi-panel'); if (el) el.hidden = true; document.body.style.overflow = ''; }
function renderQuickIdea(){
  const el = document.getElementById('qi-panel');
  const m = qiMoment();
  const it = qiDeck[qiPos];
  const chips = (arr, cur, cls) => arr.map(([v, l]) => `<button class="${cls}${String(v) === String(cur) ? ' on' : ''}" data-v="${v}">${l}</button>`).join('');
  let card;
  if (!it){
    card = `<div class="qi-empty">😕 Plus d'idée avec ces critères.<br><small>Allonge le temps ou change d'envie.</small><button class="qi-reset">↺ Revoir les idées écartées</button></div>`;
  } else {
    const r = it.r, x = recipeRating(r), d = difficulty(r);
    const cov = it.cov && it.cov.covered ? it.cov : null;
    const miss = cov ? cov.missing.filter(l => !STAPLE_RE.test(norm(l))) : [];
    card = `<div class="qi-card" data-id="${esc(String(r.id))}">
      <div class="qi-img">${r.img ? `<img src="${esc(r.img)}" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=qi-ph>🍲</div>'">` : '<div class="qi-ph">🍲</div>'}
        <div class="qi-time">⏱️ ${fmtMin(totalMinutes(r))}</div></div>
      <div class="qi-body">
        <div class="qi-t">${esc(r.t)}</div>
        <div class="qi-meta">${x ? `⭐ ${fmtRate(x.v)} <small>(${x.n} avis)</small> · ` : ''}${d.ico} ${d.lbl} · ${(r.ing || []).length} ingr.${favs.has(r.id) ? ' · ❤️' : ''}</div>
        ${cov ? `<div class="qi-have">🧺 Tu as : ${cov.matched.slice(0, 5).map(esc).join(', ')}</div>
          <div class="qi-miss">${miss.length ? `🛒 Il te manque : ${miss.slice(0, 4).map(l => esc(l)).join(', ')}${miss.length > 4 ? '…' : ''}` : '✅ Tu as tout ce qu\'il faut'}</div>` : ''}
        <div class="qi-hint">Touche la carte pour la recette · glisse ← pour une autre</div>
      </div></div>`;
  }
  el.innerHTML = `<div class="qi-head"><button class="qi-close" aria-label="Fermer">←</button><div class="qi-title">⚡ Vite, une idée ! <small>${m.lbl}</small></div><button class="qi-dice" aria-label="Surprends-moi">🎲</button></div>
    <div class="qi-chips">${chips([[15, '15 min'], [20, '20 min'], [30, '30 min'], [45, '45 min']], qiTime, 'qi-t-btn')}</div>
    <div class="qi-chips">${chips(QI_MOODS, qiMood, 'qi-m-btn')}</div>
    <div class="qi-count">${qiDeck.length ? `${qiPos + 1} / ${qiDeck.length} idées` : ''}</div>
    ${card}
    ${it ? `<div class="qi-acts"><button class="qi-no" aria-label="Une autre">✕</button><button class="qi-fav" aria-label="Favori">${favs.has(it.r.id) ? '❤️' : '🤍'}</button><button class="qi-go">👩‍🍳 Je cuisine</button></div>` : ''}`;
  el.querySelector('.qi-close').onclick = closeQuickIdea;
  el.querySelector('.qi-dice').onclick = () => openQuickIdea(true);
  el.querySelectorAll('.qi-t-btn').forEach(b => b.onclick = () => { qiTime = +b.dataset.v; try { localStorage.setItem('qiTime', qiTime); } catch(e){} qiBuild(); renderQuickIdea(); });
  el.querySelectorAll('.qi-m-btn').forEach(b => b.onclick = () => { qiMood = b.dataset.v; qiBuild(); renderQuickIdea(); });
  const rs = el.querySelector('.qi-reset'); if (rs) rs.onclick = () => { qiRefused = {}; qiSaveRefused(); qiBuild(); renderQuickIdea(); };
  if (!it) return;
  const next = () => { qiRefused[String(it.r.id)] = Date.now(); qiSaveRefused(); qiPos++; renderQuickIdea(); };
  el.querySelector('.qi-no').onclick = next;
  el.querySelector('.qi-fav').onclick = () => { if (favs.has(it.r.id)) favs.delete(it.r.id); else { favs.add(it.r.id); toast('❤️ Ajoutée aux favoris'); } saveFavs(); renderQuickIdea(); };
  el.querySelector('.qi-go').onclick = () => { closeQuickIdea(); openDetail(it.r.id); openCook(it.r.id); };
  const cardEl = el.querySelector('.qi-card');
  let x0 = null, y0 = 0, dx = 0;
  cardEl.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; }, { passive: true });
  cardEl.addEventListener('touchmove', e => { if (x0 == null) return; dx = e.touches[0].clientX - x0; if (Math.abs(dx) > Math.abs(e.touches[0].clientY - y0)) cardEl.style.transform = `translateX(${dx}px) rotate(${dx / 25}deg)`; }, { passive: true });
  cardEl.addEventListener('touchend', () => {
    if (x0 == null) return; x0 = null;
    if (dx < -90){ cardEl.style.transform = 'translateX(-120%) rotate(-12deg)'; setTimeout(next, 160); }
    else if (dx > 90){ if (!favs.has(it.r.id)){ favs.add(it.r.id); saveFavs(); toast('❤️ Ajoutée aux favoris'); } cardEl.style.transform = ''; renderQuickIdea(); }
    else { cardEl.style.transform = ''; if (Math.abs(dx) < 8){ closeQuickIdea(); openDetail(it.r.id); } }
  });
  cardEl.addEventListener('click', e => { if (!('ontouchstart' in window)){ closeQuickIdea(); openDetail(it.r.id); } });
}

/* ---------- doublons fusionnés : favori et historique passent sur la recette gardée ---------- */
function moveMergedData(){
  let fv = false, ck = false;
  mergedInto.forEach((k, a) => {
    if (favs.has(a)){ favs.delete(a); favs.add(k); fv = true; }
    if (cookedLog[a]){ cookedLog[k] = [...(cookedLog[k] || []), ...cookedLog[a]].sort((x, y) => x.ts - y.ts); delete cookedLog[a]; ck = true; }
  });
  if (fv) saveFavs();
  if (ck) try { localStorage.setItem('cookedLog', JSON.stringify(cookedLog)); } catch(e){}
}

/* ---------- tri des recettes sans source : une par une, Garder ou Masquer ---------- */
let triKept = new Set(JSON.parse(localStorage.getItem('triKept') || '[]'));
function saveTriKept(){ try { localStorage.setItem('triKept', JSON.stringify([...triKept])); } catch(e){} }
const TRI_KINDS = [['', 'Toutes'], ['Plat', 'Plats'], ['Dessert', 'Desserts'], ['Entrée', 'Entrées'], ['Apéritif', 'Apéro'], ['Accompagnement', 'Accompagnements'], ['Sauce', 'Sauces']];
let tri = null;
function triAll(){                                             // toutes les recettes sans source, masquées comprises
  const hid = BASE.filter(r => deleted.has(String(r.id)) && noSource(r)).map(r => tidyRecipe(applyPatch(r, edits[r.id])));
  const seen = new Set(hid.map(r => String(r.id)));
  return ALL.filter(r => noSource(r) && !seen.has(String(r.id))).concat(hid);
}
const triPlanned = (id)=> Object.values(mealPlan || {}).some(d => Object.values(d || {}).map(String).includes(id));
const triMarks = (r)=> [favs.has(r.id) ? '❤️ Dans tes favoris' : '', cookedInfo(r) ? '✅ Déjà cuisinée' : '', triPlanned(String(r.id)) ? '📅 Au planning' : ''].filter(Boolean);
function openTri(firstId){
  let el = document.getElementById('tri-panel');
  if (!el){ el = document.createElement('div'); el.id = 'tri-panel'; el.className = 'editview'; document.body.appendChild(el); }
  // Favoris et recettes déjà cuisinées en dernier : ce sont celles qu'on garde le plus souvent.
  const all = triAll().map((r, i) => ({ r, i, k: String(r.id) === firstId ? -1 : triMarks(r).length ? 1 : 0 })).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.r);
  tri = { all, tab: 'todo', kind: '', skip: new Set(), last: null, dirty: false };
  el.hidden = false; el.scrollTop = 0; document.body.style.overflow = 'hidden';
  renderTri();
}
function closeTri(){
  const el = document.getElementById('tri-panel'); if (el) el.hidden = true;
  document.body.style.overflow = '';
  if (tri && tri.dirty) refreshAll();
  tri = null;
}
const triState = (r)=> deleted.has(String(r.id)) ? 'hidden' : triKept.has(String(r.id)) ? 'kept' : 'todo';
function triSet(r, st){
  const id = String(r.id), was = triState(r);
  if (st === 'hidden') deleted.add(id); else deleted.delete(id);
  if (st === 'kept') triKept.add(id); else triKept.delete(id);
  saveDeleted(); saveTriKept(); tri.dirty = true;
  return was;
}
function renderTri(){
  const el = document.getElementById('tri-panel'); if (!el || !tri) return;
  const by = { todo: [], kept: [], hidden: [] };
  tri.all.forEach(r => by[triState(r)].push(r));
  const inKind = (r)=> !tri.kind || catList(r).includes(tri.kind);
  const tabs = [['todo', 'À trier'], ['kept', 'Gardées'], ['hidden', 'Masquées']].map(([k, l]) => `<button class="tri-tab${tri.tab === k ? ' on' : ''}" data-v="${k}">${l} · ${by[k].length}</button>`).join('');
  let body;
  if (tri.tab === 'todo'){
    let list = by.todo.filter(inKind);
    if (list.length && list.every(r => tri.skip.has(String(r.id)))) tri.skip.clear();
    list = list.filter(r => !tri.skip.has(String(r.id)));
    const r = tri.cur = list[0] || null;
    const done = by.kept.length + by.hidden.length;
    const kinds = TRI_KINDS.map(([v, l]) => [v, l, v ? by.todo.filter(x => catList(x).includes(v)).length : by.todo.length]).filter(x => !x[0] || x[2] || x[0] === tri.kind);
    const t = r ? totalMinutes(r) : 0, marks = r ? triMarks(r) : [];
    body = `<div class="qi-chips">${kinds.map(([v, l, n]) => `<button class="tri-kind${tri.kind === v ? ' on' : ''}" data-v="${v}">${l} ${n}</button>`).join('')}</div>
      <div class="tri-bar"><i style="width:${tri.all.length ? Math.round(done / tri.all.length * 100) : 100}%"></i></div>` +
      (r ? `<div class="qi-card tri-card" data-id="${esc(String(r.id))}">
        <div class="qi-img">${r.img ? `<img src="${esc(r.img)}" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=qi-ph>🍲</div>'">` : '<div class="qi-ph">🍲</div>'}</div>
        <div class="qi-body"><div class="qi-t">${esc(r.t)}</div>
          <div class="qi-meta">${[t ? '⏱️ ' + fmtMin(t) : '', (r.ing || []).length + ' ingr.', esc(catList(r).slice(0, 3).join(' · '))].filter(Boolean).join(' · ')}</div>
          ${marks.length ? `<div class="tri-marks">${marks.map(m => `<span>${m}</span>`).join('')}</div>` : ''}
          <div class="qi-hint">Touche la carte pour voir la recette</div></div></div>
        <div class="tri-acts"><button class="tri-hide">🙈 Masquer</button><button class="tri-later">Plus tard</button><button class="tri-keep">👍 Garder</button></div>
        <button class="tri-swap">🔁 Remplacer par une recette avec source</button>`
      : `<div class="qi-empty">${tri.kind ? 'Plus rien à trier dans cette catégorie.' : '🎉 Tout est trié !'}</div>`) +
      (tri.last ? `<button class="tri-undo">↩ Annuler : « ${esc(tri.last.r.t)} » ${tri.last.by ? 'remplacée' : tri.last.st === 'hidden' ? 'masquée' : 'gardée'}</button>` : '') +
      `<div class="dup-help">Ces recettes sont dans l'appli sans page d'origine connue. Rien n'est effacé : une recette masquée se rétablit dans l'onglet « Masquées ».</div>`;
  } else {
    const list = by[tri.tab];
    body = list.length ? list.map(r => `<div class="dup-hrow"><span>${esc(r.t)}${triMarks(r).length ? `<small>${triMarks(r).join(' · ')}</small>` : ''}</span><button class="tri-back" data-id="${esc(String(r.id))}">${tri.tab === 'hidden' ? '↺ Rétablir' : '↺ À trier'}</button></div>`).join('')
      : `<div class="qi-empty">${tri.tab === 'hidden' ? 'Aucune recette masquée.' : 'Aucune recette gardée pour l’instant.'}</div>`;
  }
  el.innerHTML = `<div class="edit-head"><button class="tri-close">← Fermer</button><h2>Recettes sans source</h2><span style="width:70px"></span></div>
    <div class="tri-body"><div class="tri-tabs">${tabs}</div>${body}</div>`;
  const on = (sel, fn)=> el.querySelectorAll(sel).forEach(b => { b.onclick = ()=> fn(b); });
  on('.tri-close', closeTri);
  on('.tri-tab', b => { tri.tab = b.dataset.v; el.scrollTop = 0; renderTri(); });
  on('.tri-kind', b => { tri.kind = b.dataset.v; renderTri(); });
  on('.tri-card', b => openDetail(b.dataset.id));
  const act = (st)=> { const r = tri.cur; triSet(r, st); tri.last = { r, st }; renderTri(); };
  on('.tri-hide', () => act('hidden'));
  on('.tri-keep', () => act('kept'));
  on('.tri-swap', () => { const r = tri.cur; openReplace(r, (c, undo) => { tri.last = { r, st: 'hidden', by: c, undo }; toast(`🔁 Remplacée par « ${c.t} »`); renderTri(); }); });
  on('.tri-later', () => { tri.skip.add(String(tri.cur.id)); renderTri(); });
  on('.tri-undo', () => { const r = tri.last.r; if (tri.last.undo) tri.last.undo(); triSet(r, 'todo'); tri.last = null; tri.all = [r, ...tri.all.filter(x => x !== r)]; tri.skip.delete(String(r.id)); renderTri(); });
  on('.tri-back', b => { const r = tri.all.find(x => String(x.id) === b.dataset.id); triSet(r, 'todo'); tri.last = null; toast(tri.tab === 'hidden' ? '↺ Recette rétablie' : '↺ De nouveau à trier'); renderTri(); });
}
