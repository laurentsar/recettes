/* ---------- navigation : barre du bas (Accueil, Recettes, Stocks, Planning, Courses) ----------
   Accueil et Recettes sont deux vues de la page ; Stocks, Planning et Courses sont les écrans
   plein écran existants, ouverts « en onglet » (sans flèche retour, barre du bas visible). */
let navTab = 'home';
const _navY = { home: 0, recipes: 0 };
const _navPanel = { stocks: 'frigo', plan: 'plan', courses: 'plan' };

function navTo(tab){
  const prev = navTab, frigo = document.getElementById('frigo'), plan = document.getElementById('plan');
  if (tab === prev && (tab === 'home' || tab === 'recipes')){ window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (prev in _navY) _navY[prev] = window.scrollY;
  navTab = tab;
  document.body.dataset.nav = tab;
  document.querySelectorAll('#nav button').forEach(b => {
    const on = b.dataset.nav === tab;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const panel = _navPanel[tab];
  if (panel !== 'frigo' && frigo.classList.contains('tabbed')){
    frigo.hidden = true; frigo.classList.remove('tabbed');
    renderCellarHome(); if (stockSort) renderGrid(true);          // les stocks ont pu changer
  }
  if (panel !== 'plan'){ plan.hidden = true; planWeekOffset = 0; }
  document.getElementById('nav-back').hidden = tab !== 'recipes';   // RETOUR Android : Recettes → Accueil
  if (tab === 'stocks'){ frigo.classList.add('tabbed'); showFrigo(); }
  if (panel === 'plan'){
    plan.hidden = false;
    document.getElementById('plan-title').textContent = tab === 'courses' ? '🛒 Courses' : '📅 Planning';
    switchPlanTab(tab === 'courses' ? 'courses' : 'week');
  }
  elSearch.hidden = tab === 'recipes' && appMode === 'cocktails';
  if (tab === 'home') renderHomeHead();
  if (tab === 'recipes' && appMode !== 'cocktails' && !elGrid.children.length) _gridAppendPage();
  if (tab in _navY) window.scrollTo(0, _navY[tab]);
}
function renderHomeHead(){
  const h = new Date().getHours();
  document.getElementById('hero-title').textContent = h >= 18 || h < 5 ? 'Bonsoir 👋' : 'Bonjour 👋';
}
// Recettes, triées par ce qui est en stock ; sans stock, on propose d'abord d'en saisir.
function goWithStocks(){
  if (!getAllStorageIngs().length){ toast('🧺 Ajoute d\'abord ce que tu as au frigo, au congélo ou au cellier'); navTo('stocks'); return; }
  resetRecipes(); setSort('stock'); navTo('recipes');
}
function resetRecipes(){
  state.cats = []; state.fav = false; state.ing = null; state.diet = null; state.season = null; state.q = ''; elSearch.value = '';
  _navY.recipes = 0;
  switchMode('recipes');
}
function setSort(v){
  stockSort = v === 'stock'; rateSort = v === 'rate';
  try { localStorage.setItem('stockSort', stockSort ? '1' : '0'); localStorage.setItem('rateSort', rateSort ? '1' : '0'); } catch(e){}
  renderChips(); renderGrid();
}
function initNav(){
  document.querySelectorAll('#nav button').forEach(b => b.addEventListener('click', () => navTo(b.dataset.nav)));
  const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);
  on('home-stock', goWithStocks);
  on('home-batch', openBatch);
  on('home-panier', openPanier);
  on('home-week', () => { planWeekOffset = 0; openWeek(); });
  on('quick-btn', () => openQuick());
  on('scroll-btn', openScroll);
  on('season-btn', () => { state.season = monthNow(); renderChips(); renderGrid(); });
  document.getElementById('home-shortcuts').innerHTML = QK_SHORTCUTS.map((x, i) => x.answers.envie === 'stock' ? '' : `<button class="chip" data-i="${i}">${x.label}</button>`).join('');
  document.querySelectorAll('#home-shortcuts [data-i]').forEach(b => b.addEventListener('click', () => { const x = QK_SHORTCUTS[+b.dataset.i]; if (x.answers.envie === 'saison') openSeason(); else openQuick(x); }));
  // Rubriques : les premières, puis toutes.
  on('rub-more', () => { const open = document.getElementById('mode-tabs').classList.toggle('open'); document.getElementById('rub-more').innerHTML = open ? '<span>➖</span>Réduire' : '<span>➕</span>Tout voir'; });
  // Chercher depuis l'accueil mène à l'écran Recettes.
  elSearch.addEventListener('focus', () => {
    if (navTab !== 'home') return;
    state.fav = false; state.ing = null; state.season = null; switchMode('recipes');      // on cherche dans toutes les recettes
    _navY.recipes = 0; navTo('recipes');
  });
  elSearch.addEventListener('keydown', e => { if (e.key === 'Enter') elSearch.blur(); });
  // « Gérer mes recettes » : ces écrans s'ouvrent à la place des Paramètres.
  document.querySelectorAll('.manage-list button').forEach(b => b.addEventListener('click', closeSettings));
  // Clavier affiché : la barre du bas s'efface.
  let full = window.innerHeight, w = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth !== w){ w = window.innerWidth; full = 0; }
    full = Math.max(full, window.innerHeight);
    document.body.classList.toggle('kb', window.innerHeight < full * 0.75);
  });
  renderHomeHead();
}
