/* ---------- v4.39 : ma semaine en une touche ---------- */
let wk = null;
const wkDays = off => { const mon = getMondayOfWeek(off), today = dateKey(new Date()), out = []; for (let i = 0; i < 7; i++){ const dk = dateKey(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)); if (dk >= today && !(mealPlan[dk] || {}).dinner) out.push(dk); } return out; };
const wkMax = dk => { const d = new Date(dk + 'T12:00').getDay(); return d === 0 || d === 6 ? 180 : 60; };
// D'abord ce qui attend au frigo (3 soirs au plus, le reste perdrait en variété), puis des plats de saison.
function weekPicks(days, ban = new Set()){
  const taken = new Set(Object.values(mealPlan).flatMap(s => Object.values(s)).map(String)), rows = [], fams = new Set();
  const stock = getAllStorageIngs().length ? antiGaspiPicks(24, monthOfKey(days[0])) : [];
  for (const dk of days.slice(0, 3)){
    const i = stock.findIndex(c => { const id = String(c.r.id), t = totalMinutes(c.r), f = FAMS.get(id); return !taken.has(id) && !ban.has(id) && t && t <= wkMax(dk) && !(f && fams.has(f)) && !outOfSeason(c.r, monthOfKey(dk)).length && catList(c.r).includes('Plat'); });
    if (i < 0) break;
    const c = stock.splice(i, 1)[0]; taken.add(String(c.r.id)); const f = FAMS.get(String(c.r.id)); if (f) fams.add(f);
    rows.push({ dk, r: c.r, uses: [...c.used.keys()].slice(0, 3) });
  }
  const rest = days.slice(rows.length);
  return rows.concat(!rest.length ? [] : seasonDinners(rest, rows.map(x => x.r), ban));
}
function openWeek(){
  const off = wkDays(planWeekOffset).length > 1 || planWeekOffset ? planWeekOffset : 1;   // week-end entamé : on propose la suivante
  let el = document.getElementById('week-panel');
  if (!el){ el = document.createElement('div'); el.id = 'week-panel'; el.className = 'editview'; el.hidden = true; document.body.appendChild(el); }
  wk = { off, rows: [], seen: new Set() };
  wkFill(); el.hidden = false; el.scrollTop = 0; document.body.style.overflow = 'hidden';
}
function closeWeek(){ const el = document.getElementById('week-panel'); if (el) el.hidden = true; document.body.style.overflow = ''; wk = null; }
function wkFill(){
  const days = wkDays(wk.off); let got = days.length ? weekPicks(days, wk.seen) : [];
  if (got.length < days.length && wk.seen.size){ wk.seen.clear(); got = weekPicks(days); }     // tout a été vu : on recommence
  wk.rows = days.map(dk => got.find(x => x.dk === dk) || { dk, r: null });
  got.forEach(x => wk.seen.add(String(x.r.id)));
  renderWeek();
}
function wkSwap(i){
  const row = wk.rows[i], others = wk.rows.filter((x, j) => j !== i && x.r).map(x => x.r);
  let p = seasonDinners([row.dk], others, wk.seen)[0];
  if (!p){ wk.seen.clear(); p = seasonDinners([row.dk], others, new Set(row.r ? [String(row.r.id)] : []))[0]; }
  if (!p){ toast('Pas d’autre idée pour ce soir-là'); return; }
  wk.seen.add(String(p.r.id)); wk.rows[i] = p; renderWeek();
}
function renderWeek(){
  const el = document.getElementById('week-panel'); if (!el || !wk) return;
  const y = el.scrollTop, n = wk.rows.filter(x => x.r).length;
  const day = dk => new Date(dk + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
  const why = x => { const t = totalMinutes(x.r), s = seasonStars(x.r, monthOfKey(x.dk)); return [t ? '⏱️ ' + fmtMin(t) : '', x.uses ? `<b>♻️ ${esc(x.uses.join(', '))}</b>` : s.length ? `<b>🌿 ${esc(seasonList(s))}</b>` : ''].filter(Boolean).join(' · '); };
  el.innerHTML = `<div class="edit-head"><button class="wk-close">← Fermer</button><h2>Ma semaine</h2><span style="width:70px"></span></div>
    <div class="wk-body"><div class="tri-tabs">${[[0, 'Cette semaine'], [1, 'Semaine prochaine']].map(([o, l]) => `<button class="tri-tab${wk.off === o ? ' on' : ''}" data-off="${o}">${l}</button>`).join('')}</div>
    ${wk.rows.length ? wk.rows.map((x, i) => `<div class="wk-row${x.r ? '' : ' off'}" data-i="${i}">
      <div class="wk-img">${x.r && x.r.img ? `<img src="${esc(x.r.img)}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.outerHTML='🍲'">` : x.r ? '🍲' : '🌙'}</div>
      <div class="wk-main"><div class="wk-day">${day(x.dk)}</div><div class="wk-t">${x.r ? esc(x.r.t) : 'Rien de prévu'}</div>${x.r ? `<div class="wk-why">${why(x)}</div>` : ''}</div>
      <div class="wk-btns"><button class="wk-swap" aria-label="${x.r ? 'Changer ce plat' : 'Proposer un plat'}">${x.r ? '🔁' : '＋'}</button>${x.r ? '<button class="wk-off" aria-label="Laisser ce soir libre">✕</button>' : ''}</div></div>`).join('')
      + `<div class="dup-help">🔁 change un plat, ✕ laisse le soir libre. Rien n’est enregistré avant « Valider ». Les soirs déjà prévus ne bougent pas.</div>`
      : '<div class="qi-empty">Tous les soirs de cette semaine sont déjà prévus.</div>'}</div>
    ${wk.rows.length ? `<div class="wk-foot"><button class="wk-all" aria-label="Proposer une autre semaine">🎲</button><button class="wk-ok"${n ? '' : ' disabled'}>Valider ${n} dîner${n > 1 ? 's' : ''} et voir les courses</button></div>` : ''}`;
  el.scrollTop = y;
  const on = (sel, fn) => el.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); }), idx = b => +b.closest('.wk-row').dataset.i;
  on('.wk-close', closeWeek);
  on('[data-off]', b => { wk.off = +b.dataset.off; wk.seen.clear(); wkFill(); });
  on('.wk-swap', b => wkSwap(idx(b)));
  on('.wk-off', b => { const i = idx(b); wk.rows[i] = { dk: wk.rows[i].dk, r: null }; renderWeek(); });
  on('.wk-main', b => { const r = wk.rows[idx(b)].r; if (r) openDetail(r.id); });
  on('.wk-all', () => wkFill());
  on('.wk-ok', wkSave);
}
function wkSave(){
  const picks = wk.rows.filter(x => x.r && !(mealPlan[x.dk] || {}).dinner); if (!picks.length) return;
  const before = JSON.stringify(mealPlan), off = wk.off;
  picks.forEach(x => { (mealPlan[x.dk] = mealPlan[x.dk] || {}).dinner = String(x.r.id); });
  saveMealPlan(); closeWeek(); planWeekOffset = off; navTo('courses');
  showUndoBar(`📅 ${picks.length} dîner${picks.length > 1 ? 's' : ''} au planning`, ['La liste de courses de la semaine est prête.'],
    () => { mealPlan = JSON.parse(before); saveMealPlan(); if (navTab === 'plan' || navTab === 'courses') switchPlanTab(_planTab); toast('Planning restauré'); });
}

/* ---------- tri : remplacer une recette sans source par une recette publiée proche ---------- */
const _RP_STOP = new Set('avec dans pour sans facon maison recette facile rapide simple cuillere cuilleres soupe cafe sachet verre pincee gousse gousses gros petit petite petits grand frais fraiche poivre sucre beurre farine huile olive oeufs oeuf boite tranche tranches morceaux environ'.split(' '));
const _rpT = new WeakMap();
function rpTokens(r){
  let x = _rpT.get(r); if (x) return x;
  const tk = s => new Set(norm(s).split(/[^a-z]+/).filter(w => w.length > 3 && !_RP_STOP.has(w)).map(w => w.replace(/[sx]$/, '')));
  _rpT.set(r, x = { t: tk(r.t), i: tk((r.ing || []).join(' ')) }); return x;
}
const RP_COURSE = /^(Plat|Dessert|Entrée|Apéritif|Accompagnement|Sauce|Boisson|Petit-déjeuner)$/;
function similarSourced(r, n = 4){
  const a = rpTokens(r), course = catList(r).filter(c => RP_COURSE.test(c)), out = [];
  const inter = (x, y) => { let k = 0; x.forEach(w => { if (y.has(w)) k++; }); return k; };
  for (const c of ALL){
    if (c === r || noSource(c) || deleted.has(String(c.id)) || (course.length && !catList(c).some(x => course.includes(x)))) continue;
    const b = rpTokens(c), t = inter(a.t, b.t), k = inter(a.i, b.i) / Math.max(1, Math.min(a.i.size, b.i.size));
    if (!t || (t < Math.min(a.t.size, b.t.size) && t / a.t.size < 0.5) || (k < 0.4 && t < a.t.size)) continue;
    const s = 3 * t / Math.max(1, Math.min(a.t.size, b.t.size)) + 2 * t / (a.t.size + b.t.size - t) + 2 * k + (recipeRating(c) ? ratingScore(c) * 0.08 : 0);
    if (s >= 2.4) out.push([s, c]);
  }
  return out.sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
}
// L'ancienne est masquée (rétablissable) ; favori et planning passent sur la nouvelle.
function triReplace(r, c){
  const a = String(r.id), b = String(c.id), plan = JSON.stringify(mealPlan), fav = favs.has(r.id), hadFav = favs.has(c.id);
  triSet(r, 'hidden');
  if (fav){ favs.delete(r.id); favs.add(c.id); saveFavs(); }
  Object.values(mealPlan).forEach(d => Object.keys(d).forEach(k => { if (String(d[k]) === a) d[k] = b; }));
  const moved = JSON.stringify(mealPlan) !== plan; if (moved) saveMealPlan();
  return () => { if (fav){ favs.add(r.id); if (!hadFav) favs.delete(c.id); saveFavs(); } if (moved){ mealPlan = JSON.parse(plan); saveMealPlan(); } };
}
function openReplace(r, done){
  const list = similarSourced(r);
  const el = bottomSheet('replace-sheet', `<div class="ck-t">🔁 Remplacer « ${esc(r.t)} »</div>
    ${list.length ? list.map(c => `<div class="rp-row" data-id="${esc(String(c.id))}"><div class="wk-img">${c.img ? `<img src="${esc(c.img)}" alt="" referrerpolicy="no-referrer" onerror="this.outerHTML='🍲'">` : '🍲'}</div><div class="rp-see"><b>${esc(c.t)}</b><small>${[recipeRating(c) ? '⭐ ' + String(recipeRating(c)).replace('.', ',') : '', totalMinutes(c) ? fmtMin(totalMinutes(c)) : '', esc(rpHost(c))].filter(Boolean).join(' · ')}</small></div><button>Choisir</button></div>`).join('') + '<p class="ck-sub">L’ancienne sera masquée (tu peux la rétablir). Favori et planning passent sur la nouvelle.</p>'
      : '<p class="ck-sub">Aucune recette assez proche avec une page d’origine dans l’appli.</p>'}`);
  el.querySelectorAll('.rp-row').forEach(x => {
    const c = recipeById(x.dataset.id);
    x.querySelector('.rp-see').onclick = () => { el.hidden = true; openDetail(c.id); };
    x.querySelector('button').onclick = () => { el.hidden = true; done(c, triReplace(r, c)); };
  });
}
const rpHost = c => { try { return new URL(c.url).hostname.replace(/^www\./, ''); } catch(e){ return adaptedFrom(c) ? 'adaptée d’une recette publiée' : ''; } };
