/* ---------- fiche recette : onglets, « je l'ai », planifier, ajouter aux courses ---------- */

/* Case cochée = « je l'ai ». Sans choix, un produit en stock est coché d'office.
   ingHave : id → { ts, s, o: { rang de l'ingrédient: 1 (je l'ai) | 0 (à acheter) } } */
let ingHave = JSON.parse(localStorage.getItem('ingHave') || '{}');
let shopExtra = JSON.parse(localStorage.getItem('shopExtra') || '[]');   // recettes ajoutées aux courses hors planning
const _ingSig = r => (r.ing || []).length + ':' + (r.ing || []).join('').length;   // recette modifiée → cases remises à zéro
const isPlanned = id => { const t = dateKey(new Date()); return Object.entries(mealPlan).some(([d, s]) => d >= t && Object.values(s).map(String).includes(String(id))); };
function haveOf(r){
  const h = ingHave[String(r.id)];
  if (!h || h.s !== _ingSig(r)) return {};
  // Hors courses et planning, les cases d'hier ne valent plus.
  if (Date.now() - h.ts > 864e5 && !shopExtra.includes(String(r.id)) && !isPlanned(r.id)) return {};
  return h.o;
}
const hasIt = (o, k, hits) => k in o ? !!o[k] : hits.length > 0;
function setHave(r, k, v){
  ingHave[String(r.id)] = { ts: Date.now(), s: _ingSig(r), o: Object.assign({}, haveOf(r), { [k]: v ? 1 : 0 }) };
  for (const id in ingHave){ const x = recipeById(id); if (!x || !Object.keys(haveOf(x)).length) delete ingHave[id]; }
  try { localStorage.setItem('ingHave', JSON.stringify(ingHave)); } catch(e){}
}
// Ingrédients à lister dans les courses ; buy : décoché exprès, donc à acheter même s'il est en stock.
function shopLines(r){
  const o = haveOf(r);
  return ingDisplayItems(r).map((it, k) => ({ k, text: it.text, buy: o[k] === 0, skip: o[k] === 1 })).filter(x => x.text && !x.skip);
}
function toBuyCount(r){
  const o = haveOf(r);
  return ingDisplayItems(r).filter((it, k) => it.text && !hasIt(o, k, stockHitsForLine(it.text))).length;
}
function saveShopExtra(){ try { localStorage.setItem('shopExtra', JSON.stringify(shopExtra)); } catch(e){} }
function removeShopExtra(id){ shopExtra = shopExtra.filter(x => x !== String(id)); saveShopExtra(); }
function toggleShop(r){
  const id = String(r.id), n = toBuyCount(r);
  if (shopExtra.includes(id)){ removeShopExtra(id); toast(isPlanned(id) ? 'Elle reste dans les courses : elle est au planning' : 'Retirée des courses'); }
  else if (isPlanned(id)) toast('Déjà dans les courses : elle est au planning');
  else {
    shopExtra.push(id); saveShopExtra();
    toast(n ? `🛒 ${n} ingrédient${n > 1 ? 's' : ''} à acheter, ajouté${n > 1 ? 's' : ''} aux courses` : '🛒 Ajoutée aux courses : tu as déjà tout');
  }
  updateFicheBar(r);
}
function updateFicheBar(r){
  const b = elDetail.querySelector('.d-shop-btn'), p = elDetail.querySelector('.d-plan-btn'); if (!b || !p) return;
  const pl = isPlanned(r.id), on = pl || shopExtra.includes(String(r.id));
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  b.innerHTML = `<span>🛒</span>Courses${on ? ' ✓' : ''}`;
  p.classList.toggle('on', pl);
  p.innerHTML = `<span>📅</span>${pl ? 'Planifiée ✓' : 'Planifier'}`;
}

function bottomSheet(id, html){
  let el = document.getElementById(id);
  if (!el){ el = document.createElement('div'); el.id = id; el.className = 'ck-overlay'; el.hidden = true; document.body.appendChild(el); }
  el.innerHTML = `<div class="ck-sheet">${html}<div class="ck-actions"><button class="ck-cancel">Fermer</button></div></div>`;
  el.hidden = false;
  el.onclick = e => { if (e.target === el) el.hidden = true; };
  el.querySelector('.ck-cancel').onclick = () => { el.hidden = true; };
  return el;
}
function openFicheMenu(r){
  const el = bottomSheet('fiche-menu', `<div class="ck-t">${esc(r.t)}</div><div class="manage-list">
    <button class="f-edit">✏️ Modifier la recette</button>
    <button class="d-cats">🏷️ Changer les catégories</button>
    <button class="d-photo-btn">📷 Mettre ma photo</button>
    <button class="d-share-btn">📤 Partager</button>
    <button class="d-report">🚩 ${reportOf(r.id) ? 'Erreur signalée : modifier' : 'Signaler une erreur'}</button></div>`);
  el.querySelector('.d-report').onclick = () => { el.hidden = true; openReport(r); };
  const on = (s, fn) => { el.querySelector(s).onclick = () => { el.hidden = true; fn(); }; };
  on('.f-edit', () => openEdit(r.id)); on('.d-cats', () => openCatPick(r.id));
  on('.d-photo-btn', () => pickMyPhoto(r)); on('.d-share-btn', () => openShareSheet(r));
}
/* Planifier depuis la fiche : les 14 prochains jours, midi et soir. */
function openPlanSheet(r){
  const id = String(r.id), days = [];
  for (let i = 0; i < 14; i++){ const n = new Date(); days.push(new Date(n.getFullYear(), n.getMonth(), n.getDate() + i)); }
  const cell = (dk, meal, ico, lbl) => {
    const cur = (mealPlan[dk] || {})[meal], x = cur && recipeById(cur), me = String(cur) === id;
    return `<button class="ps-slot${me ? ' on' : ''}" data-d="${dk}" data-m="${meal}">${ico} ${me ? 'Prévue ✓' : lbl}${x && !me ? `<small>${esc(x.t)}</small>` : ''}</button>`;
  };
  const el = bottomSheet('plan-sheet', `<div class="ck-t">📅 Quand cuisiner « ${esc(r.t)} » ?</div>${[...new Set(days.map(d => d.getMonth() + 1))].map(m => outOfSeason(r, m).length ? `<div class="ps-note">🍂 Hors saison ${enMois(m)} : ${esc(seasonList(outOfSeason(r, m)))}</div>` : inSeason(r, m) ? `<div class="ps-note">🌿 De saison ${enMois(m)} : ${esc(seasonList(seasonStars(r, m)))}</div>` : '').join('')}<div class="ps-list">${days.map((d, i) => {
    const dk = dateKey(d), n = i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : cap(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }));
    return `<div class="ps-day"><b>${n}${inSeason(r, monthOfKey(dk)) ? ' 🌿' : ''}</b>${cell(dk, 'lunch', '🍽️', 'Midi')}${cell(dk, 'dinner', '🌙', 'Soir')}</div>`; }).join('')}</div>`);
  el.querySelectorAll('.ps-slot').forEach(b => b.onclick = () => {
    const { d, m } = b.dataset, before = JSON.stringify(mealPlan), cur = (mealPlan[d] || {})[m], old = cur && recipeById(cur);
    const when = b.parentElement.querySelector('b').textContent.replace(' 🌿', '').toLowerCase() + (m === 'lunch' ? ' midi' : ' soir');
    const done = () => { saveMealPlan(); updateFicheBar(r); if (navTab === 'plan') renderPlanWeek(); if (navTab === 'courses') renderPlanCourses(); };
    if (String(cur) === id){
      delete mealPlan[d][m]; if (!mealPlan[d].lunch && !mealPlan[d].dinner) delete mealPlan[d];
      done(); el.hidden = true; toast(`Retirée du planning (${when})`); return;
    }
    (mealPlan[d] = mealPlan[d] || {})[m] = id;
    if (shopExtra.includes(id)) removeShopExtra(id);             // elle vient désormais du planning
    done(); el.hidden = true;
    if (old) showUndoBar(`📅 Prévue ${when}`, [`Remplace « ${old.t} »`], () => { mealPlan = JSON.parse(before); done(); toast('Planning restauré'); });
    else toast(`📅 Prévue ${when}, ingrédients dans les courses`);
  });
}

/* Onglets : on garde celui qui est ouvert quand la même fiche est redessinée. */
function setFicheTab(k){
  const main = elDetail.querySelector('.d-main'), sc = elDetail.querySelector('.d-scroll');
  const btn = main.querySelector(`.d-tab[data-t="${k}"]`) || main.querySelector('.d-tab'); if (!btn) return;
  k = btn.dataset.t; elDetail.dataset.tab = k;
  main.querySelectorAll('.d-tab').forEach(b => { b.classList.toggle('on', b === btn); b.setAttribute('aria-selected', b === btn); });
  main.querySelectorAll('.d-pane').forEach(p => { p.hidden = p.dataset.t !== k; });
  if (elDetail.classList.contains('stuck')) sc.scrollTop += main.getBoundingClientRect().top - elDetail.querySelector('.d-bar').offsetHeight + 1;
}
function bindFicheTabs(r, tab){
  elDetail.querySelectorAll('.d-tab').forEach(b => b.addEventListener('click', () => setFicheTab(b.dataset.t)));
  elDetail.classList.remove('stuck');
  setFicheTab(tab);
  const sc = elDetail.querySelector('.d-scroll'), bar = elDetail.querySelector('.d-bar');
  sc.addEventListener('scroll', () => elDetail.classList.toggle('stuck', elDetail.querySelector('.d-title').getBoundingClientRect().bottom < bar.offsetHeight), { passive: true });
  elDetail.querySelectorAll('.d-main .d-ings li:not(.ing-head)').forEach(li => li.addEventListener('click', () => {
    const v = !li.classList.contains('done');
    li.classList.toggle('done', v); li.setAttribute('aria-checked', v); setHave(r, +li.dataset.k, v);
  }));
  elDetail.querySelector('.d-more').addEventListener('click', () => openFicheMenu(r));
  elDetail.querySelector('.d-plan-btn').addEventListener('click', () => openPlanSheet(r));
  elDetail.querySelector('.d-shop-btn').addEventListener('click', () => toggleShop(r));
  updateFicheBar(r);
}
