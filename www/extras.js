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
  const b = baseServ(r); if (!b) return '';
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
let TIMERS = [];   // {id, lbl, end, total, done}
let _tmrTick = null, _tmrAudio = null;
function startTimer(sec, lbl){
  const id = Date.now() + Math.random();
  TIMERS.push({ id, lbl: lbl || 'Minuteur', end: Date.now() + sec * 1000, total: sec, done: false });
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch(e){}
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
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification('⏱️ ' + t.lbl, { body: 'Le minuteur est terminé' }); } catch(e){}
  toast(`🔔 ${t.lbl} : c'est prêt !`);
}
function renderTimers(){
  let bar = document.getElementById('timers-bar');
  if (!bar){ bar = document.createElement('div'); bar.id = 'timers-bar'; document.body.appendChild(bar); }
  const now = Date.now();
  TIMERS.forEach(t => { if (!t.done && now >= t.end){ t.done = true; ringTimer(t); } });
  if (!TIMERS.length){ bar.hidden = true; clearInterval(_tmrTick); _tmrTick = null; return; }
  bar.hidden = false;
  bar.innerHTML = TIMERS.map(t => {
    const left = (t.end - now) / 1000;
    return `<div class="tmr${t.done ? ' ring' : ''}" data-id="${t.id}">
      <span class="tmr-lbl">${esc(t.lbl)}</span>
      <span class="tmr-left">${t.done ? '🔔 Terminé' : fmtClock(left)}</span>
      ${t.done ? '' : `<button class="tmr-add" data-id="${t.id}" aria-label="Ajouter une minute">+1</button>`}
      <button class="tmr-x" data-id="${t.id}" aria-label="Arrêter">✕</button></div>`;
  }).join('');
  bar.querySelectorAll('.tmr-x').forEach(b => b.onclick = () => { TIMERS = TIMERS.filter(t => String(t.id) !== b.dataset.id); renderTimers(); });
  bar.querySelectorAll('.tmr-add').forEach(b => b.onclick = () => { const t = TIMERS.find(t => String(t.id) === b.dataset.id); if (t){ t.end += 60000; renderTimers(); } });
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
    <div class="ck-actions"><button class="ck-cancel">Annuler</button><button class="ck-save">Enregistrer</button></div>
  </div>`;
  el.hidden = false;
  const paint = () => el.querySelectorAll('.ck-star').forEach(b => { const on = +b.dataset.s <= stars; b.textContent = on ? '★' : '☆'; b.classList.toggle('on', on); });
  paint();
  el.querySelectorAll('.ck-star').forEach(b => b.onclick = () => { stars = +b.dataset.s === stars ? 0 : +b.dataset.s; paint(); });
  const close = () => { el.hidden = true; };
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelector('.ck-cancel').onclick = close;
  el.querySelector('.ck-save').onclick = () => {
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
function feedSection(key, title, list, sub){
  if (!list.length) return '';
  return `<div class="hf-sec" data-k="${key}"><div class="feed-label">${title} <span class="feed-count">${list.length}</span></div>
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
  liked.forEach(f => f.ids.forEach(id => { const r = ALL.find(x => String(x.id) === id); if (r && !cookedInfo(r) && r.img) discover.push(r); }));
  const quick = dayShuffle(pool.filter(r => { const t = totalMinutes(r); return t && t <= 30; }), 7)
    .sort((a, b) => (recipeRating(b) ? 1 : 0) - (recipeRating(a) ? 1 : 0)).slice(0, 15);
  const best = pool.filter(r => { const x = recipeRating(r); return x && x.n >= 20 && x.v >= 4.3; })
    .sort((a, b) => ratingScore(b) - ratingScore(a));
  const bestToday = dayShuffle(best.slice(0, 60), 3).slice(0, 15);
  el.innerHTML =
    feedSection('redo', '🔁 À refaire', redo, r => { const c = cookedInfo(r); return `${'★'.repeat(c.stars)} · ${agoTxt(c.last)}`; }) +
    feedSection('quick', '⚡ Prêt en 30 min', quick, timeSub) +
    feedSection('best', '⭐ Les mieux notées', bestToday, rateSub) +
    feedSection('disc', '🔀 À découvrir (familles que tu aimes)', discover.slice(0, 15), () => 'Jamais faite');
  el.querySelectorAll('.feed-card').forEach(c => c.addEventListener('click', () => openDetail(c.dataset.id)));
}

/* ---------- tri « mieux notées » ---------- */
let rateSort = localStorage.getItem('rateSort') === '1';
function toggleRateSort(){
  rateSort = !rateSort;
  try { localStorage.setItem('rateSort', rateSort ? '1' : '0'); } catch(e){}
  renderChips(); renderGrid();
}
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
function antiGaspiPicks(n){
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
    let best = null, bs = -1;
    for (const c of cands){
      if (picks.includes(c)) continue;
      let u = 0; c.used.forEach((_, name) => { u += w.get(name) || 0; });
      const miss = c.total - c.covered;
      const s = u * 2 + c.pct * 4 - Math.min(miss, 6) * 0.6 + (recipeRating(c.r) ? 0.5 : 0) + (isRealPhoto(c.r) ? 0.3 : 0);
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
  const picks = antiGaspiPicks(Math.min(5, free.length) + already.size).filter(c => !already.has(String(c.r.id))).slice(0, Math.min(5, free.length));
  if (!picks.length){ toast('Pas assez de produits en stock pour proposer des repas'); return; }
  const before = JSON.stringify(mealPlan);
  picks.forEach((c, i) => { const dk = free[i]; (mealPlan[dk] = mealPlan[dk] || {}).dinner = String(c.r.id); });
  saveMealPlan(); renderPlanWeek();
  showUndoBar(`♻️ ${picks.length} dîner${picks.length > 1 ? 's' : ''} anti-gaspi ajouté${picks.length > 1 ? 's' : ''}`,
    picks.map(c => `${c.r.t} — utilise ${[...c.used.keys()].slice(0, 3).join(', ')}`),
    () => { mealPlan = JSON.parse(before); saveMealPlan(); renderPlanWeek(); toast('Planning restauré'); });
}
