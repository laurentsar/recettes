/* Planning de cuisson (« à table à 20 h ») et menu complet (entrée, plat, dessert). */

/* ---------- planning de cuisson ---------- */
// Une recette = ses phases dans l'ordre : préparation (il faut être là), cuisson et repos (ça se fait seul).
function phasesOf(r){
  const rest = restMinutes(r), sp = timeSplit(r);
  let prep, cook;
  if (sp){ prep = Math.max(0, sp.prep); cook = sp.cook; }
  else { cook = Math.min(stepTimes(r).cook, +r.min || 0); prep = Math.max(0, (+r.min || 0) - cook - (restIncluded(r) ? rest : 0)); }
  if (!prep) prep = Math.min(10, +r.min || 10);
  // Le repos vient après la cuisson (dessert au frais) si c'est la dernière chose dont parlent les étapes.
  const steps = stepTexts(r.steps).map(norm), last = (re) => steps.reduce((a, s, i) => re.test(s) ? i : a, -1);
  const restLast = rest && last(_REST_RE) > last(_COOK_RE);
  const ph = [{ k: 'prep', min: prep }];
  if (rest && !restLast) ph.push({ k: 'rest', min: rest });
  if (cook) ph.push({ k: 'cook', min: cook });
  if (rest && restLast) ph.push({ k: 'rest', min: rest });
  return ph;
}
function ovenOf(r){
  const st = norm(stepTexts(r.steps).join(' '));
  if (!/\b(enfourn\w*|au four|le four|four (?:prechauffe|chaud)|prechauffe\w*)\b/.test(st) || /air ?fryer|friteuse a air/.test(st)) return null;
  const m = st.match(/(\d{3})\s*°/); return { t: m ? +m[1] : 0 };
}
/* items : [{ r, serve }] (serve = heure en ms). On part de l'heure du repas et on remonte le temps ;
   on ne prépare qu'une recette à la fois, donc une préparation peut être avancée. */
function buildTimeline(items){
  const jobs = items.map(({ r, serve }) => {
    const ph = phasesOf(r), after = ph.slice(1).reduce((a, p) => a + p.min, 0);
    return { r, serve, ph, due: serve - after * 60000, prep: ph[0].min * 60000 };
  }).sort((a, b) => b.due - a.due);
  let free = Infinity; const ev = [], ovens = [];
  for (const j of jobs){
    const end = Math.min(j.due, free), start = end - j.prep; free = start;
    ev.push({ at: start, k: 'prep', r: j.r, min: j.ph[0].min });
    let t = j.due;
    for (const p of j.ph.slice(1)){
      ev.push({ at: t, k: p.k, r: j.r, min: p.min, end: t + p.min * 60000 });
      if (p.k === 'cook'){ const o = ovenOf(j.r); if (o) ovens.push({ r: j.r, a: t, b: t + p.min * 60000, t: o.t }); }
      t += p.min * 60000;
    }
    ev.push({ at: j.serve, k: 'serve', r: j.r });
  }
  const order = { serve: 0, cook: 1, rest: 2, prep: 3 };
  ev.sort((a, b) => a.at - b.at || order[a.k] - order[b.k]);
  const clash = [];
  ovens.forEach((x, i) => ovens.slice(i + 1).forEach(y => { if (x.a < y.b && y.a < x.b) clash.push({ x, y, diff: x.t && y.t && Math.abs(x.t - y.t) > 15 }); }));
  return { ev, clash, start: ev.length ? ev[0].at : 0 };
}
const TL_CAT = (r) => { const c = catList(r); return c.includes('Dessert') ? 2 : c.includes('Apéritif') || (c.includes('Entrée') && !c.includes('Plat')) ? 0 : 1; };
// Heure de service de chaque plat : entrée à l'heure dite, plat 25 min plus tard, dessert 40 min après le plat.
function serveTimes(list, at){
  const hasE = list.some(r => TL_CAT(r) === 0), hasP = list.some(r => TL_CAT(r) === 1);
  return list.map(r => { const c = TL_CAT(r); return { r, serve: at + 60000 * (c === 0 ? 0 : c === 1 ? (hasE ? 25 : 0) : (hasE ? 25 : 0) + (hasP ? 40 : 0)) }; });
}
let tl = { ids: [], time: localStorage.getItem('tlTime') || '20:00', shift: 0 };
function tlServe(){
  if (tl.exact) return tl.exact;
  const [h, m] = tl.time.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0);
  if (d.getTime() < Date.now() - 5 * 60000) d.setDate(d.getDate() + 1);
  return d.getTime() + tl.shift * 86400000;
}
const hm = (ms) => { const d = new Date(ms); return d.getHours() + '\u00a0h\u00a0' + String(d.getMinutes()).padStart(2, '0'); };
function dayWord(ms, ref){
  const a = new Date(ms), b = new Date(ref); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0);
  const n = Math.round((a - b) / 86400000);
  return n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : n === -1 ? 'Hier' : new Date(ms).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
function openTimeline(ids){
  tl.ids = ids.map(String).filter(id => recipeById(id)); tl.shift = 0; tl.exact = 0;
  if (!tl.ids.length){ toast('Choisis d\'abord des recettes'); return; }
  document.getElementById('tl-panel').hidden = false; document.body.style.overflow = 'hidden'; renderTimeline();
}
function closeTimeline(){
  document.getElementById('tl-panel').hidden = true;
  if (['menu-panel', 'batch'].every(i => document.getElementById(i).hidden)) document.body.style.overflow = '';
}
function renderTimeline(){
  const el = document.getElementById('tl-panel'), list = tl.ids.map(recipeById).filter(Boolean);
  const serve = tlServe(), T = buildTimeline(serveTimes(list, serve)), now = Date.now(), late = T.start < now - 60000;
  const soon = now + 5 * 60000 + (serve - T.start);
  const TXT = {
    prep: e => `🔪 <b>Prépare</b> ${esc(e.r.t)} <small>${fmtMin(e.min)}</small>`,
    cook: e => `🔥 <b>Lance la cuisson</b> · ${esc(e.r.t)} <small>${fmtMin(e.min)}, prêt à ${hm(e.end)}</small>`,
    rest: e => `💤 <b>Laisse reposer</b> · ${esc(e.r.t)} <small>${fmtMin(e.min)}, jusqu'à ${hm(e.end)}</small>`,
    serve: e => `🍽️ <b>À table</b> · ${esc(e.r.t)}`,
  };
  let day = '';
  const rows = T.ev.map(e => {
    const d = dayWord(e.at, now), head = d !== day ? `<div class="tl-day">${esc(cap(d))}</div>` : ''; day = d;
    return `${head}<div class="tl-row k-${e.k}${e.at < now ? ' past' : ''}" data-id="${esc(String(e.r.id))}"><time>${hm(e.at)}</time><div>${TXT[e.k](e)}</div></div>`;
  }).join('');
  const est = list.some(r => r.minEst);
  el.innerHTML = `<div class="qi-head"><button class="qi-close" aria-label="Fermer">←</button><div class="qi-title">⏰ Planning de cuisson <small>${list.length} recette${list.length > 1 ? 's' : ''}</small></div></div>
    <label class="tl-at">À table à <input type="time" id="tl-time" value="${tl.exact ? new Date(serve).toTimeString().slice(0, 5) : tl.time}"></label>
    ${late ? `<div class="tl-warn">⏳ Il aurait fallu commencer à ${hm(T.start)}${dayWord(T.start, now) === 'Hier' ? ' hier' : ''}. En commençant maintenant, à table ${dayWord(soon, now) === "Aujourd'hui" ? '' : dayWord(soon, now).toLowerCase() + ' '}vers ${hm(soon)}.<br>
      <button class="tl-soon">Caler sur cette heure</button> <button class="tl-tom">Plutôt demain</button></div>` : ''}
    ${T.clash.map(c => `<div class="tl-warn">♨️ Le four sert à deux recettes en même temps : ${esc(c.x.r.t)}${c.x.t ? ` (${c.x.t} °C)` : ''} et ${esc(c.y.r.t)}${c.y.t ? ` (${c.y.t} °C)` : ''}.${c.diff ? ' Les températures diffèrent : cuis l\'une à l\'avance et réchauffe-la.' : ''}</div>`).join('')}
    <div class="tl-list">${rows}</div>
    <p class="settings-note">Durées lues dans les recettes${est ? ', certaines estimées' : ''} : garde un peu de marge.</p>
    <button class="fs-go tl-notif">🔔 Me prévenir à chaque étape</button>`;
  el.querySelector('.qi-close').onclick = closeTimeline;
  el.querySelector('#tl-time').onchange = e => { if (!e.target.value) return; tl.time = e.target.value; tl.shift = 0; tl.exact = 0; try { localStorage.setItem('tlTime', tl.time); } catch(x){} renderTimeline(); };
  const s = el.querySelector('.tl-soon'); if (s) s.onclick = () => { tl.exact = Math.ceil(soon / 300000) * 300000; renderTimeline(); };
  const m = el.querySelector('.tl-tom'); if (m) m.onclick = () => { tl.exact = 0; tl.shift++; renderTimeline(); };
  el.querySelector('.tl-notif').onclick = () => scheduleTimeline(T);
  el.querySelectorAll('.tl-row').forEach(x => x.onclick = () => { closeTimeline(); closeMenu(); if (!document.getElementById('batch').hidden) closeBatch(); openDetail(x.dataset.id); });
}
async function scheduleTimeline(T){
  const ln = LN(); if (!ln){ toast('Les rappels fonctionnent dans l\'app Android'); return; }
  if (!(await lnSetup())){ toast('Autorise les notifications pour Recettes'); return; }
  const lbl = { prep: '🔪 Prépare', cook: '🔥 Lance la cuisson', rest: '💤 Laisse reposer', serve: '🍽️ À table' };
  const list = T.ev.filter(e => e.at > Date.now() + 5000);
  try {
    const old = JSON.parse(localStorage.getItem('tlNotifs') || '[]');
    if (old.length) await ln.cancel({ notifications: old.map(id => ({ id })) });
    const base = Math.floor(Date.now() / 1000) % 1900000000 + 50000000;
    const ns = list.map((e, i) => ({ id: base + i, title: lbl[e.k], body: e.r.t + (e.min ? ' · ' + fmtMin(e.min) : ''), channelId: 'timers', schedule: { at: new Date(e.at), allowWhileIdle: true } }));
    if (ns.length) await ln.schedule({ notifications: ns });
    localStorage.setItem('tlNotifs', JSON.stringify(ns.map(n => n.id)));
    toast(ns.length ? `🔔 ${ns.length} rappels programmés` : 'Plus aucune étape à venir');
  } catch(e){ toast('Rappels impossibles sur cet appareil'); }
}

/* ---------- menu complet ---------- */
const MN_COURSES = [['e', '🥗 Entrée'], ['p', '🍽️ Plat'], ['d', '🍰 Dessert']];
let mn = Object.assign({ time: 90, serv: 4, mood: '' }, JSON.parse(localStorage.getItem('menuPref') || '{}'), { pick: {}, lock: {}, tab: 'menu' });
function mnSave(){ try { localStorage.setItem('menuPref', JSON.stringify({ time: mn.time, serv: mn.serv, mood: mn.mood })); } catch(e){} }
const MN_NOT = /\b(guide|technique|marinade|boisson|cocktail|mocktail|milkshake|punch|smoothie|jus|confiture|condiment|confiserie|tartinade|petit-dejeuner|junior)\b/;
function mnCourse(r){
  const c = catList(r);
  if (c.includes('Dessert')) return 'd';
  if (c.includes('Plat')) return 'p';
  return c.includes('Entrée') || c.includes('Soupe') || c.includes('Salade') ? 'e' : '';
}
// Temps devant soi : le repos (frigo, levée, marinade) se fait à l'avance et ne compte pas.
const _mnWork = new WeakMap();
function mnWork(r){ if (!_mnWork.has(r)){ const p = phasesOf(r), g = k => p.filter(x => x.k === k).reduce((a, x) => a + x.min, 0); _mnWork.set(r, { prep: g('prep'), cook: g('cook'), rest: g('rest') }); } return _mnWork.get(r); }
function mnTime(list){
  const w = list.map(mnWork), prep = w.reduce((a, x) => a + x.prep, 0);
  return Math.max(prep, ...w.map(x => x.prep + x.cook));
}
const MN_MAINS = [...Object.keys(MAIN_MEAT), ...Object.keys(MAIN_SEA), ...Object.keys(MAIN_VEG), ...Object.keys(MAIN_FRUIT), 'Chocolat', 'Œufs'];
const MN_FORMS = ['Gratin', 'Tarte salée & quiche', 'Tarte sucrée', 'Pâtes', 'Riz & risotto', 'Pizza', 'Crêpe salée', 'Crêpe sucrée', 'Flan'];
const MN_SAME = { 'Tarte sucrée': 'Tarte salée & quiche', 'Crêpe sucrée': 'Crêpe salée' };
const MN_HEAVY = /\b(raclette|tartiflette|fondue|cassoulet|choucroute|gratin|lasagne|carbonara|burger|creme|frit|friture|beurre|lard|lardons|feuillet)/;
function mnScore(list){
  const cats = list.map(catList), seen = new Set(); let s = 0;
  cats.forEach(c => { new Set(c.filter(x => MN_MAINS.includes(x) || MN_FORMS.includes(x)).map(x => MN_SAME[x] || x)).forEach(x => { if (seen.has(x)) s -= 2.5; seen.add(x); }); });
  const area = list.map(r => norm(r.area || '')).filter(Boolean);
  if (area.length > 1 && new Set(area).size === 1) s += 1.2;                     // même pays : menu cohérent
  const heavy = list.filter(r => MN_HEAVY.test(norm(r.t))).length; if (heavy > 1) s -= (heavy - 1) * 1.5;
  return s;
}
let _mnPool = null, _mnKey = '';
function mnPool(){
  const key = mn.time + '|' + mn.mood + '|' + ALL.length;
  if (_mnPool && _mnKey === key) return _mnPool;
  const sk = SEASON[monthNow()] || [], P = { e: [], p: [], d: [] };
  for (const r of ALL){
    if (!r.min || !homeEligible(r) || MN_NOT.test(norm(r.cat || ''))) continue;
    const k = mnCourse(r); if (!k) continue;
    if (mn.mood === 'vege' && !checkDiet(r, 'vegetarien')) continue;
    if (mn.mood === 'gf' && !checkDiet(r, 'sansgluten')) continue;
    const w = mnWork(r);
    if (w.prep + w.cook > mn.time || w.rest > 24 * 60) continue;
    const s = Math.max(ratingScore(r), 3.6) + (favs.has(r.id) ? 0.5 : 0) + (seasonHitsInText((r.ing || []).join(' '), sk).length ? 0.6 : 0) + (sourceInfo(r).ok ? 0.3 : 0) - backSeat(r) * 3;
    P[k].push({ r, s });
  }
  _mnKey = key; return (_mnPool = P);
}
function mnBuild(only){
  const P = mnPool(), keep = {}; let best = null;
  for (const [k] of MN_COURSES) if (mn.pick[k] && (only ? k !== only : mn.lock[k]) && recipeById(mn.pick[k])) keep[k] = recipeById(mn.pick[k]);
  const avoid = only ? mn.pick[only] : null;
  for (let i = 0; i < 400; i++){
    const m = Object.assign({}, keep); let s = 0;
    for (const [k] of MN_COURSES) if (!m[k]){
      const L = P[k]; if (!L.length) continue;
      const x = L[Math.floor(Math.random() * L.length)]; if (String(x.r.id) === avoid) continue;
      m[k] = x.r; s += x.s;
    }
    const list = Object.values(m); if (!list.length) continue;
    const over = mnTime(list) - mn.time;
    s += mnScore(list) + Math.random() * 0.8 - (over > 0 ? 3 + over / 5 : 0) - (3 - list.length) * 6;
    if (!best || s > best.s) best = { s, m };
  }
  if (best) mn.pick = Object.fromEntries(Object.entries(best.m).map(([k, r]) => [k, String(r.id)]));
  else mn.pick = {};
}
const mnList = () => MN_COURSES.map(([k]) => mn.pick[k] && recipeById(mn.pick[k])).filter(Boolean);
// Les convives ne s'appliquent qu'aux recettes comptées en personnes (pas à « 50 beignets »).
const servIsPeople = (r) => !!baseServ(r) && /^\D*\d+(\s*(à|-|–)\s*\d+)?\s*(pers\w*|parts?|portions?|convives?|couverts?|assiettes?)?\.?$/i.test(String(r.serv).trim());
function mnApplyServ(){
  for (const r of mnList()) if (servIsPeople(r)){ if (mn.serv === baseServ(r)) delete servPref[String(r.id)]; else servPref[String(r.id)] = mn.serv; }
  saveServPref();
}
function openMenu(){
  document.getElementById('menu-panel').hidden = false; document.body.style.overflow = 'hidden';
  mn.tab = 'menu'; if (mnList().length < 2) mnBuild(); renderMenu();
}
function closeMenu(){ const el = document.getElementById('menu-panel'); if (el) el.hidden = true; document.body.style.overflow = ''; }
function renderMenu(){
  const el = document.getElementById('menu-panel'), list = mnList();
  const chips = (arr, cur, cls) => arr.map(([v, l]) => `<button class="${cls}${String(v) === String(cur) ? ' on' : ''}" data-v="${v}">${l}</button>`).join('');
  const head = `<div class="qi-head"><button class="qi-close" aria-label="Retour">←</button><div class="qi-title">🍽️ Menu complet <small>${mn.tab === 'menu' ? 'entrée, plat et dessert assortis' : 'liste de courses'}</small></div>${mn.tab === 'menu' ? '<button class="qi-dice" aria-label="Un autre menu">🎲</button>' : ''}</div>`;
  if (mn.tab === 'shop'){
    const groups = aggregateShopping(list.map(r => ({ r, tag: r.t })));
    el.innerHTML = `${head}<div class="shop-sum">Pour ${mn.serv} personne${mn.serv > 1 ? 's' : ''} · quantités cumulées</div>
      ${groups.map(([g, l]) => `<div class="plan-ing-section${/Déjà en stock/.test(g) ? ' shop-stock' : ''}"><div class="plan-ing-title">${esc(g)} <span class="feed-count">${l.length}</span></div>
        <ul class="plan-ing-list">${l.map(it => `<li class="plan-ing-item"><span class="plan-ing-check"></span><span><b>${esc(cap(it.name))}</b>${it.qtyTxt ? ` <span class="shop-q">${esc(it.qtyTxt)}</span>` : ''}<small class="shop-from">${esc(it.from.join(' · '))}</small></span></li>`).join('')}</ul></div>`).join('')}
      <button class="fs-go mn-copy">📋 Copier la liste</button>`;
    el.querySelector('.qi-close').onclick = () => { mn.tab = 'menu'; renderMenu(); };
    el.querySelectorAll('.plan-ing-item').forEach(li => li.onclick = () => li.classList.toggle('done'));
    el.querySelector('.mn-copy').onclick = () => navigator.clipboard.writeText('🛒 ' + list.map(r => r.t).join(' + ') + '\n\n' + shoppingText(groups)).then(() => toast('Liste copiée ✓')).catch(() => toast('Copie impossible'));
    el.scrollTop = 0; return;
  }
  const t = list.length ? mnTime(list) : 0;
  const unscaled = list.filter(r => !servIsPeople(r));
  el.innerHTML = `${head}
    <div class="qi-chips">${chips([[45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h'], [180, '3 h']], mn.time, 'mn-t')}</div>
    <div class="qi-chips">${chips([['', '🍽️ Peu importe'], ['vege', '🥦 Végétarien'], ['gf', '🌾 Sans gluten']], mn.mood, 'mn-m')}</div>
    <div class="serv-ctl mn-serv"><button class="serv-btn" data-d="-1" aria-label="Moins"${mn.serv <= 1 ? ' disabled' : ''}>−</button><span class="serv-val">👥 ${mn.serv} convive${mn.serv > 1 ? 's' : ''}</span><button class="serv-btn" data-d="1" aria-label="Plus">+</button></div>
    ${MN_COURSES.map(([k, lbl]) => { const r = mn.pick[k] && recipeById(mn.pick[k]); if (!r) return `<div class="mn-card none">${lbl}<br><small>Rien avec ces critères : allonge le temps.</small></div>`;
      const w = mnWork(r), x = recipeRating(r);
      return `<div class="mn-card" data-k="${k}"><button class="mn-open" aria-label="Ouvrir ${esc(r.t)}">${r.img ? `<img src="${esc(r.img)}" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=mn-ph>🍲</div>'">` : '<div class="mn-ph">🍲</div>'}
        <span class="mn-txt"><small>${lbl}</small><b>${esc(r.t)}</b><small>⏱️ ${fmtMin(w.prep + w.cook)}${x ? ` · ⭐ ${fmtRate(x.v)}` : ''}${w.rest >= 30 ? ` · 💤 à l'avance (${fmtMin(w.rest)})` : ''}</small></span></button>
        <span class="mn-side"><button class="mn-swap" aria-label="Changer">🔄</button><button class="mn-lock${mn.lock[k] ? ' on' : ''}" aria-label="Garder" aria-pressed="${!!mn.lock[k]}">${mn.lock[k] ? '🔒' : '🔓'}</button></span></div>`; }).join('')}
    ${list.length ? `<div class="shop-sum">≈ ${fmtMin(t)} en cuisine en menant les recettes ensemble, hors repos${t > mn.time ? ' (au-delà du temps choisi)' : ''}${unscaled.length ? `<br>Quantités non adaptées aux convives : ${unscaled.map(r => esc(r.t)).join(', ')}` : ''}</div>
    <div class="mn-acts"><button class="fs-go mn-shop">🛒 Courses</button><button class="fs-go mn-plan">⏰ Planning</button></div>` : ''}`;
  el.querySelector('.qi-close').onclick = closeMenu;
  el.querySelector('.qi-dice').onclick = () => { mnBuild(); renderMenu(); };
  el.querySelectorAll('.mn-t').forEach(b => b.onclick = () => { mn.time = +b.dataset.v; mnSave(); mnBuild(); renderMenu(); });
  el.querySelectorAll('.mn-m').forEach(b => b.onclick = () => { mn.mood = b.dataset.v; mn.lock = {}; mnSave(); mnBuild(); renderMenu(); });
  el.querySelectorAll('.mn-serv .serv-btn').forEach(b => b.onclick = () => { mn.serv = Math.max(1, Math.min(30, mn.serv + (+b.dataset.d))); mnSave(); renderMenu(); });
  el.querySelectorAll('.mn-card[data-k]').forEach(c => { const k = c.dataset.k;
    c.querySelector('.mn-open').onclick = () => { mnApplyServ(); closeMenu(); openDetail(mn.pick[k]); };
    c.querySelector('.mn-swap').onclick = () => { mn.lock[k] = false; mnBuild(k); renderMenu(); };
    c.querySelector('.mn-lock').onclick = () => { mn.lock[k] = !mn.lock[k]; renderMenu(); }; });
  const sh = el.querySelector('.mn-shop'); if (sh) sh.onclick = () => { mnApplyServ(); mn.tab = 'shop'; renderMenu(); };
  const pl = el.querySelector('.mn-plan'); if (pl) pl.onclick = () => { mnApplyServ(); openTimeline(list.map(r => r.id)); };
}
