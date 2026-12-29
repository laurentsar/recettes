/* ---------- produits frais de saison, à la date où l'on cuisine ----------
   Le calendrier est SEASON ci-dessous. Seuls les produits frais comptent : une conserve, un surgelé
   ou un concentré de tomate n'est ni de saison ni hors saison. */
const SEASON = {
  1:['poireau','carotte','chou','chou-fleur','brocoli','navet','betterave','panais','endive','mache','epinard','courge','potiron','butternut','topinambour','oignon','echalote','pomme','poire','orange','clementine','mandarine','kiwi','citron'],
  2:['poireau','carotte','chou','chou-fleur','endive','mache','epinard','betterave','navet','panais','topinambour','courge','oignon','echalote','pomme','poire','orange','clementine','kiwi','citron'],
  3:['poireau','carotte','chou','chou-fleur','brocoli','epinard','blette','betterave','navet','endive','radis','oignon','echalote','pomme','poire','kiwi','citron','orange'],
  4:['asperge','radis','epinard','blette','carotte','chou','navet','oignon','laitue','salade','petit pois','artichaut','rhubarbe','pomme','kiwi','citron'],
  5:['asperge','radis','epinard','blette','courgette','concombre','petit pois','feve','artichaut','navet','carotte','oignon','laitue','salade','fraise','rhubarbe','cerise'],
  6:['courgette','aubergine','tomate','concombre','poivron','haricot vert','petit pois','feve','artichaut','asperge','blette','betterave','carotte','fenouil','radis','laitue','salade','epinard','oignon','ail','echalote','fraise','cerise','abricot','framboise','groseille','melon','peche','nectarine','rhubarbe','cassis','myrtille'],
  7:['courgette','aubergine','tomate','concombre','poivron','haricot vert','mais','fenouil','betterave','carotte','radis','laitue','salade','oignon','ail','fraise','cerise','abricot','framboise','groseille','melon','peche','nectarine','prune','mure','myrtille','cassis','pasteque','figue'],
  8:['courgette','aubergine','tomate','concombre','poivron','haricot vert','mais','fenouil','betterave','carotte','radis','brocoli','laitue','salade','oignon','ail','peche','nectarine','prune','mirabelle','figue','raisin','melon','pasteque','framboise','mure','myrtille','abricot','pomme','poire'],
  9:['courgette','aubergine','tomate','poivron','haricot vert','mais','brocoli','chou','fenouil','betterave','carotte','radis','blette','epinard','courge','potiron','oignon','ail','raisin','figue','prune','mirabelle','pomme','poire','peche','framboise','noisette','mure'],
  10:['courge','potiron','butternut','citrouille','brocoli','chou','chou-fleur','poireau','carotte','betterave','navet','panais','epinard','blette','champignon','oignon','ail','pomme','poire','raisin','coing','chataigne','noix','kiwi','figue'],
  11:['courge','potiron','butternut','poireau','carotte','chou','chou-fleur','brocoli','navet','panais','betterave','endive','mache','epinard','topinambour','champignon','oignon','echalote','pomme','poire','clementine','mandarine','orange','kiwi','coing','chataigne','noix'],
  12:['poireau','carotte','chou','chou-fleur','endive','mache','betterave','navet','panais','courge','potiron','butternut','topinambour','champignon','oignon','echalote','ail','pomme','poire','orange','clementine','mandarine','kiwi','citron'],
};
/* Produits de la mer : affiches « espèces sauvages recommandées » de Mr.Goodfish (Nausicaá) pour le printemps, l'été
   et l'automne 2026 et l'hiver 2026-2027 (mrgoodfish.com/ressources) ; coquille Saint-Jacques : d'octobre à mai
   (aussi Pavillon France). Un mois à cheval sur deux saisons prend les deux affiches.
   m = mois de saison, absent = recommandé aux quatre saisons. Sans calendrier publié (saumon, truite, cabillaud,
   huître, crevettes d'élevage…) : aucun avis. */
const SEA = {
  'saint-jacques': { m: [10, 11, 12, 1, 2, 3, 4, 5], w: 'jacques', re: /\b(?:saint|st)e?s?[\s-]jacques\b/ },
  'moule': { m: [6, 7, 8, 9, 10, 11, 12], w: 'moule', re: /\bmoules? de bouchot|(?:\d|\bk?g|\bl|\blitres?|\bet)\s*(?:de )?moules\b(?! (?:a|en|ronds?|carres?|individuels?|pour)\b)/ },
  'sardine': { m: [6, 7, 8, 9, 10, 11, 12, 1, 2, 3], w: 'sardine', re: /\bsardines?\b/ },
  'anchois': { m: [6, 7, 8, 9, 10, 11, 12, 1, 2, 3], w: 'anchois', re: /\banchois frais\b/ },
  'rouget': { m: [6, 7, 8, 9, 10, 11, 12, 1, 2, 3], w: 'rouget', re: /\brougets?\b/ },
  'limande': { m: [9, 10, 11, 12, 1, 2, 3], w: 'limande', re: /\blimandes?\b/ },
  'langouste': { m: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6], w: 'langouste', re: /\blangoustes?\b/ },
  'maquereau': { m: [9, 10, 11, 12], w: 'maquereau', re: /\bmaquereaux?\b/ },
  'palourde': { w: 'palourde', re: /\bpalourdes?\b/ },
  'calamar': { w: '', re: /\b(?:calamars?|calmars?|encornets?|chipirons?|chipirones)\b/ },
  'seiche': { w: 'seiche', re: /(?<!encre de )\bseiches?\b/ },
  'poulpe': { w: 'poulpe', re: /\bpoulpes?\b/ },
  'homard': { w: 'homard', re: /\bhomards?\b/ },
  'lotte': { w: 'lotte', re: /\blottes?\b/ },
  'merlu': { w: 'merlu', re: /\bmerlus?\b/ },
  'merlan': { w: 'merlan', re: /\bmerlans?\b/ },
  'lieu noir': { w: '', re: /\b(?:lieux? noirs?|colins?)\b/ },
  'bar': { w: '', re: /\bbars?\b|\bloups? de mer\b/ },
  'daurade': { w: 'rade', re: /\b(?:daurades?|dorades?)\b/ },
  'sole': { w: 'sole', re: /(?<!limandes?[\s-])\bsoles?\b/ },
  'turbot': { w: 'turbot', re: /\bturbots?\b/ },
  'thon rouge': { w: 'thon', re: /\bthon (?:rouge|frais)\b|\b(?:paves?|steaks?) de thon\b/ },
};
// Ni bisque, ni fumé, ni mélange « au choix » de poissons : on ne sait pas ce qu'il y aura dans l'assiette.
const _notSea = /\b(bisque|fumet?s?|fumees?|surimi|varies|melanges?|poissons? (?:blancs?|fermes?|de roche)|fruits de mer|au naturel|pate d|en boite)\b/;
for (const k in SEA) (SEA[k].m || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).forEach(m => SEASON[m].push(k));
const _notFresh = /\b(boites?|conserves?|bocal|bocaux|surgele\w*|congele\w*|sec|secs|seche\w*|concentre\w*|coulis|passata|pulpe|pelees?|concassees?|sauces?|ketchup|confitures?|compotes?|gelee|jus|sirop|vinaigre|liqueur|creme de|eau de vie|poudre|aromes?|extrait|essence|graines?|huile|bouillon|chips|confit\w*|soupe|tonka|cacao|appertise\w*|farines?|fecule|semoule|polenta|glaces?|moulue?s?|marine\w*|beurre|chocolat|corinthe|rehydrate\w*|d eau|effiloche\w*)\b/;
// Trop courants ou trouvés toute l'année : ils ne font pas une recette « de saison »…
const SEASON_BASIC = new Set(['oignon', 'ail', 'echalote', 'citron', 'carotte', 'champignon', 'salade', 'laitue', ...Object.keys(SEA).filter(k => !SEA[k].m)]);
// … et ceux-ci ne rendent jamais une recette « hors saison ».
const SEASON_ALWAYS = new Set([...SEASON_BASIC, 'noix', 'noisette', 'chataigne', 'mais', 'moule', 'maquereau']);
const SEASON_ALL = [...new Set(Object.values(SEASON).flat())].map(k => SEA[k] ? { k, sea: 1, w: SEA[k].w, re: SEA[k].re } : ({ k, w: k.split(/[\s-]/)[0], re: new RegExp(
  k === 'chou' ? '\\bchoux?\\b(?![\\s-]*(?:fleur|rave))' :
  k === 'cerise' ? '(?<!tomates?[\\s-])\\bcerises?\\b' :
  k === 'orange' ? '(?<!(?:poivrons?|carottes?|cheddar)(?: \\S+)? )\\boranges?\\b' :
  k === 'mure' ? '(?:^|\\b(?:de|g|kg)\\s)mures?\\b' :
  k === 'noix' ? '\\bnoix\\b(?! d)' :
  '\\b' + k.split(/[\s-]+/).map(w => w + '[sx]?').join('[\\s-]+') + '\\b') }));
const SEASON_NAMES = { 'saint-jacques': 'Saint-Jacques', epinard: 'épinard', chataigne: 'châtaigne', mache: 'mâche', feve: 'fève', peche: 'pêche', mais: 'maïs', mure: 'mûre', clementine: 'clémentine' };
const seasonName = k => SEASON_NAMES[k] || k;
// Tri rapide : la plupart des lignes (farine, beurre, viande…) ne citent aucun produit du calendrier.
const _maybeFresh = new RegExp(SEASON_ALL.map(x => x.w).filter(Boolean).join('|') + '|cala?mar|encornet|chipiron|lieu|colin|\\bbar|\\bloup');
function freshInText(txt){
  const out = [], low = norm(txt);
  if (!_maybeFresh.test(low)) return out;
  const noSea = _notSea.test(low);
  for (const p of splitIngLine(txt)){
    const t = stripPdt(norm(p).replace(/[’']/g, ' ')); if (_notFresh.test(t)) continue;
    SEASON_ALL.forEach(x => { if (!(x.sea && noSea) && t.includes(x.w) && !out.includes(x.k) && x.re.test(t)) out.push(x.k); });
  }
  return out;
}
const _fresh = new WeakMap(), _seasonSets = {};
function freshOf(r){
  let f = _fresh.get(r);
  if (!f){ f = [...new Set((r.ing || []).flatMap(freshInText))]; _fresh.set(r, f); }
  return f;
}
const seasonSet = m => _seasonSets[m] || (_seasonSets[m] = new Set(SEASON[m]));
const seasonStars = (r, m) => freshOf(r).filter(k => seasonSet(m).has(k) && !SEASON_BASIC.has(k));      // ce qui est de saison
const outOfSeason = (r, m) => freshOf(r).filter(k => !seasonSet(m).has(k) && !SEASON_ALWAYS.has(k));    // ce qui ne l'est pas
const inSeason = (r, m) => !outOfSeason(r, m).length && seasonStars(r, m).length > 0;
// 1 = de saison, 0 = sans produit frais marquant, négatif = produits hors saison.
const seasonFit = (r, m) => { const o = outOfSeason(r, m).length; return o ? -Math.min(o, 2) : seasonStars(r, m).length ? 1 : 0; };
const leafFor = (txt, m) => freshInText(txt).some(k => seasonSet(m).has(k));
const monthOfKey = dk => +dk.slice(5, 7);
const enMois = m => 'en ' + MONTHS[m - 1];
const seasonList = l => l.slice(0, 3).map(seasonName).join(', ');

function openSeason(m){ resetRecipes(); state.season = m || monthNow(); renderChips(); renderGrid(); navTo('recipes'); }
function seasonFeed(pool){
  const m = monthNow();
  return dayShuffle(pool.filter(r => inSeason(r, m)), 11)
    .map((r, i) => ({ r, s: ratingScore(r) + Math.min(seasonStars(r, m).length, 3) * 0.3 - backSeat(r) * 3 - i / 400 }))
    .sort((a, b) => b.s - a.s).slice(0, 15).map(x => x.r);
}
/* Planning : dîners de saison pour les soirs libres, selon le mois de chaque soir. */
// prior : plats déjà retenus (à varier) ; ban : plats déjà refusés.
function seasonDinners(days, prior = [], ban = new Set()){
  const used = plannedLately(), fams = new Set(), seen = new Map(), out = [];
  const pool = ALL.filter(r => homeEligible(r) && !PLAN_SKIP.test(norm(r.cat || '')) && catList(r).includes('Plat') && !catList(r).some(c => /^(Entrée|Apéritif|Accompagnement|Sauce|Petit-déjeuner|Dessert)$/.test(c)) && !/mimosa|tzatziki|houmous|\bdips?\b/.test(norm(r.t)) && !qkSweet(r) && !used.has(String(r.id)) && !ban.has(String(r.id)));
  const kinds = new Map(), addKind = r => mainKinds(r).forEach(k => kinds.set(k, (kinds.get(k) || 0) + 1));
  prior.forEach(r => { addKind(r); used.add(String(r.id)); const f = FAMS.get(String(r.id)); if (f) fams.add(f); seasonStars(r, monthOfKey(days[0])).forEach(k => seen.set(k, (seen.get(k) || 0) + 1)); });
  for (const dk of days){
    const m = monthOfKey(dk), wd = new Date(dk + 'T12:00').getDay(), max = wd === 0 || wd === 6 ? 180 : 60;
    let best = null, bs = -Infinity;
    for (const r of pool){
      const f = FAMS.get(String(r.id)), t = totalMinutes(r);
      if (used.has(String(r.id)) || (f && fams.has(f)) || !t || t > max || !inSeason(r, m)) continue;
      const st = seasonStars(r, m);
      const s = Math.max(ratingScore(r), 3.6) + Math.min(st.length, 3) * 0.3 + (sourceInfo(r).ok ? 0.3 : 0) - backSeat(r) * 3 - wkTired(r)
        - mainKinds(r).reduce((a, k) => a + (kinds.get(k) || 0), 0) * 0.5
        - st.reduce((a, k) => a + (seen.get(k) || 0), 0) * 0.8 + Math.random() * 1.2;       // varier les légumes d'un soir à l'autre
      if (s > bs){ bs = s; best = r; }
    }
    if (!best) continue;
    out.push({ dk, r: best }); used.add(String(best.id)); addKind(best);
    const f = FAMS.get(String(best.id)); if (f) fams.add(f);
    seasonStars(best, m).forEach(k => seen.set(k, (seen.get(k) || 0) + 1));
  }
  return out;
}
function fillSeasonWeek(){
  const mon = getMondayOfWeek(planWeekOffset), today = dateKey(new Date()), free = [];
  for (let i = 0; i < 7; i++){ const dk = dateKey(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)); if (dk >= today && !(mealPlan[dk] || {}).dinner) free.push(dk); }
  if (!free.length){ toast('Aucun soir libre à remplir cette semaine'); return; }
  const before = JSON.stringify(mealPlan), picks = seasonDinners(free);
  if (!picks.length){ toast('Aucune recette de saison trouvée'); return; }
  picks.forEach(p => { (mealPlan[p.dk] = mealPlan[p.dk] || {}).dinner = String(p.r.id); });
  saveMealPlan(); renderPlanWeek();
  showUndoBar(`🌿 ${picks.length} dîner${picks.length > 1 ? 's' : ''} de saison ajouté${picks.length > 1 ? 's' : ''}`,
    picks.map(p => `${p.r.t} — ${seasonList(seasonStars(p.r, monthOfKey(p.dk)))}`),
    () => { mealPlan = JSON.parse(before); saveMealPlan(); renderPlanWeek(); toast('Planning restauré'); });
}

// Légumes du mois (sans les fruits, ni l'ail et l'oignon qui vont partout).
const _notVeg = new Set(['oignon', 'ail', 'echalote', 'citron', 'pomme', 'poire', 'orange', 'clementine', 'mandarine', 'kiwi', 'rhubarbe', 'fraise', 'cerise', 'abricot', 'framboise', 'groseille', 'melon', 'peche',
  'nectarine', 'cassis', 'myrtille', 'prune', 'mure', 'pasteque', 'figue', 'mirabelle', 'raisin', 'coing', 'chataigne', 'noix', 'noisette']);
const seasonVeg = m => (SEASON[m] || []).filter(k => !_notVeg.has(k) && !SEA[k]).sort((a, b) => SEASON_BASIC.has(a) - SEASON_BASIC.has(b));
// Produits de la mer du mois, ceux qui ont une vraie saison d'abord ; seulement ceux qu'une recette utilise.
const seasonSea = m => { const used = new Set(ALL.flatMap(freshOf)); return (SEASON[m] || []).filter(k => SEA[k] && used.has(k)); };
