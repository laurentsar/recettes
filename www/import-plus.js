/* =====================================================================
   Import « façon My Recipe Box » (v4.22)
   - Partager depuis Chrome, Instagram, Pinterest, la galerie… → Recettes
     (plugin Android SharePlugin) : le lien est importé tout seul.
   - Récupération de la page : en direct dans l'APK (CapacitorHttp), sinon
     via des relais CORS successifs.
   - Extraction : JSON-LD, microdonnées, cartes WP Recipe Maker / Tasty /
     Mediavine, puis repli « sélection manuelle ».
   - Sélection manuelle : le texte de la page (ou collé, ou lu sur une photo)
     est découpé en lignes ; on touche les lignes pour dire Titre /
     Ingrédients / Étapes / Description / Ignorer (pré-rempli automatiquement).
   - Import en lot : une liste de liens, importés d'un coup, doublons évités.
   Chargé avant app.js : n'utilise les fonctions de app.js qu'à l'appel.
   ===================================================================== */

/* ---------- récupération d'une page ---------- */
const PAGE_RELAYS = [
  u => u,                                                                   // APK : CapacitorHttp, pas de CORS
  u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
  u => 'https://corsproxy.io/?url=' + encodeURIComponent(u),
  u => 'https://api.allorigins.win/get?url=' + encodeURIComponent(u),
];
async function fetchPageHtml(url){
  let lastErr = null;
  for (const relay of PAGE_RELAYS){
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
      const res = await fetch(relay(url), { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(tm);
      if (!res.ok) { lastErr = new Error('HTTP ' + res.status); continue; }
      let txt = await res.text();
      if (/allorigins\.win\/get/.test(relay(url))) { try { txt = JSON.parse(txt).contents || ''; } catch(e){} }
      if (txt && txt.length > 500 && /<html|<body|<head/i.test(txt)) return txt;
    } catch(e){ lastErr = e; }
  }
  throw lastErr || new Error('Page inaccessible');
}

/* ---------- extraction ---------- */
const _txt = (h) => decodeEntities(String(h || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
function _attr(html, re){ const m = html.match(re); return m ? decodeEntities(m[1]).trim() : ''; }
function _ogImage(html){
  return _attr(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
      || _attr(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
}
function _ogTitle(html){
  return _attr(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
      || _attr(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)
      || _attr(html, /<title[^>]*>([^<]+)<\/title>/i);
}
// Microdonnées schema.org (itemprop) : anciens sites, blogs Overblog / Canalblog…
function parseMicrodata(html){
  if (!/itemprop=["'](recipeIngredient|ingredients)["']/i.test(html)) return null;
  const all = (prop) => [...html.matchAll(new RegExp(`<([a-z0-9]+)[^>]*itemprop=["']${prop}["'][^>]*>([\\s\\S]*?)</\\1>`, 'gi'))].map(m => _txt(m[2])).filter(Boolean);
  const ing = [...all('recipeIngredient'), ...all('ingredients')];
  const steps = all('recipeInstructions');
  if (!ing.length) return null;
  return { t: all('name')[0] || _ogTitle(html), desc: '', ing: ing.map(i => '– ' + i), steps: steps.join('\n'), img: _ogImage(html), min: 0, serv: 0, cat: '' };
}
// Cartes de recette des extensions WordPress les plus courantes.
function parseRecipeCards(html){
  const cards = [
    { ing: /class="[^"]*wprm-recipe-ingredient(?:\s|")[^>]*>([\s\S]*?)<\/li>/gi, step: /class="[^"]*wprm-recipe-instruction-text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi, name: /class="[^"]*wprm-recipe-name[^"]*"[^>]*>([\s\S]*?)<\//i },
    { ing: /<li[^>]*>([\s\S]*?)<\/li>/gi, scope: /class="tasty-recipes-ingredients[\s\S]*?<\/ul>/i, step: /<li[^>]*>([\s\S]*?)<\/li>/gi, stepScope: /class="tasty-recipes-instructions[\s\S]*?<\/ol>/i, name: /class="tasty-recipes-title[^"]*"[^>]*>([\s\S]*?)<\//i },
    { ing: /<li[^>]*>([\s\S]*?)<\/li>/gi, scope: /class="mv-create-ingredients[\s\S]*?<\/ul>/i, step: /<li[^>]*>([\s\S]*?)<\/li>/gi, stepScope: /class="mv-create-instructions[\s\S]*?<\/ol>/i, name: /class="mv-create-title[^"]*"[^>]*>([\s\S]*?)<\//i },
  ];
  for (const c of cards){
    const ingSrc = c.scope ? (html.match(c.scope) || [''])[0] : html;
    const stepSrc = c.stepScope ? (html.match(c.stepScope) || [''])[0] : html;
    const ing = [...ingSrc.matchAll(c.ing)].map(m => _txt(m[1])).filter(Boolean);
    if (ing.length < 2) continue;
    const steps = [...stepSrc.matchAll(c.step)].map(m => _txt(m[1])).filter(Boolean);
    const nm = html.match(c.name);
    return { t: nm ? _txt(nm[1]) : _ogTitle(html), desc: '', ing: ing.map(i => '– ' + i), steps: steps.join('\n'), img: _ogImage(html), min: 0, serv: 0, cat: '' };
  }
  return null;
}
function cleanImported(d){
  if (!d) return d;
  d.t = decodeEntities(d.t || '').replace(/\s*[|–-]\s*[^|–-]{2,40}$/, '').trim() || d.t;
  d.desc = decodeEntities(d.desc || '');
  d.ing = (d.ing || []).map(i => decodeEntities(String(i)).replace(/\s+/g, ' ').trim()).filter(i => i.replace(/^[–-]\s*/, ''));
  d.steps = decodeEntities(String(d.steps || '')).replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
  if (Array.isArray(d.img)) d.img = d.img[0];
  if (d.img && typeof d.img === 'object') d.img = d.img.url || '';
  return d;
}
function extractRecipe(html){
  const d = parseJsonLdRecipe(html) || parseMicrodata(html) || parseRecipeCards(html);
  if (d && (d.ing || []).length){ if (!d.img) d.img = _ogImage(html); return cleanImported(d); }
  return null;
}
// Texte lisible d'une page, ligne par ligne (pour la sélection manuelle).
function pageLines(html){
  let h = String(html).replace(/<(script|style|noscript|svg|nav|header|footer|form|iframe|aside)[\s\S]*?<\/\1>/gi, ' ');
  h = h.replace(/<(br|\/p|\/li|\/h[1-6]|\/div|\/tr|li|p|h[1-6]|tr)\b[^>]*>/gi, '\n');
  const out = [];
  for (let l of decodeEntities(h.replace(/<[^>]+>/g, ' ')).split('\n')){
    l = l.replace(/\s+/g, ' ').trim();
    if (l.length < 2 || l.length > 900) continue;
    if (out[out.length - 1] === l) continue;
    out.push(l);
  }
  // On démarre un peu avant le premier « Ingrédients » : le menu du site passe à la trappe.
  const i = out.findIndex(l => /^ingr[ée]dients?\b/i.test(l));
  const from = i > 25 ? i - 25 : 0;
  return out.slice(from, from + 500);
}

/* ---------- sélection manuelle ---------- */
const SEL_KINDS = [
  { k: 't', ico: '🏷️', lbl: 'Titre' },
  { k: 'ing', ico: '🥕', lbl: 'Ingrédients' },
  { k: 'st', ico: '👣', lbl: 'Étapes' },
  { k: 'd', ico: '📝', lbl: 'Description' },
  { k: 'x', ico: '🚫', lbl: 'Ignorer' },
];
let _sel = null;   // { lines, kind[], tool, range, last, meta }
function guessKinds(lines){
  const kinds = lines.map(() => 'x');
  const ingHead = /^(ingr[eé]dients?|composition|il vous faut|pour la p[aâ]te|pour la garniture)\b/i;
  const stepHead = /^(pr[eé]paration|[eé]tapes?|instructions?|m[eé]thode|r[eé]alisation|recette)\b/i;
  const ingPat = /^\s*[-–•*·]\s*\S|^(\d+[\d.,/½¼¾ ]*|un|une|deux|trois|quelques|1\/2|½)\s*(g|kg|cl|dl|ml|l|c\.|cs|cc|cuil|tasse|verre|pinc|botte|bo[îi]te|sachet|tranche|filet|bouquet|brin|gousse|cube|œufs?|oeufs?)?\b/i;
  let mode = null, titled = false;
  lines.forEach((l, i) => {
    if (ingHead.test(l) && l.length < 40){ mode = 'ing'; return; }
    if (stepHead.test(l) && l.length < 40){ mode = 'st'; return; }
    if (!titled && l.length >= 4 && l.length <= 90 && !mode){ kinds[i] = 't'; titled = true; return; }
    if (mode === 'ing'){ if (l.length <= 120 && (ingPat.test(l) || l.length < 60)) kinds[i] = 'ing'; else if (l.length > 60) { mode = 'st'; kinds[i] = 'st'; } return; }
    if (mode === 'st'){ if (l.length > 15) kinds[i] = 'st'; return; }
  });
  return kinds;
}
function openSelection(lines, meta){
  if (!lines.length){ impError('Aucun texte à analyser.'); return; }
  _sel = { lines, kind: guessKinds(lines), tool: 'ing', range: false, last: -1, meta: meta || {} };
  renderSelection();
}
function renderSelection(){
  const el = document.getElementById('imp-result'); if (!el || !_sel) return;
  el.hidden = false;
  const counts = {}; _sel.kind.forEach(k => counts[k] = (counts[k] || 0) + 1);
  el.innerHTML = `<div class="sel-wrap">
    <div class="sel-help">✋ <b>Sélection manuelle</b> : choisis un outil puis touche les lignes. J'ai déjà coloré ce que j'ai reconnu, corrige si besoin.</div>
    <div class="sel-tools">${SEL_KINDS.map(x => `<button class="sel-tool k-${x.k}${_sel.tool === x.k ? ' on' : ''}" data-k="${x.k}">${x.ico} ${x.lbl}${x.k !== 'x' && counts[x.k] ? ` <span>${counts[x.k]}</span>` : ''}</button>`).join('')}
      <button class="sel-range${_sel.range ? ' on' : ''}" title="Touche une 1re ligne puis une 2e : tout l'intervalle prend l'outil choisi">⇕ Plage</button></div>
    <div class="sel-lines">${_sel.lines.map((l, i) => `<div class="sel-line k-${_sel.kind[i]}${i === _sel.last && _sel.range ? ' anchor' : ''}" data-i="${i}">${esc(l)}</div>`).join('')}</div>
    <div class="sel-actions"><button class="imp-go" id="sel-ok">✓ Continuer vers l'aperçu</button></div>
  </div>`;
  el.querySelectorAll('.sel-tool').forEach(b => b.onclick = () => { _sel.tool = b.dataset.k; renderSelectionKeepScroll(); });
  el.querySelector('.sel-range').onclick = () => { _sel.range = !_sel.range; _sel.last = -1; renderSelectionKeepScroll(); };
  el.querySelectorAll('.sel-line').forEach(d => d.onclick = () => {
    const i = +d.dataset.i;
    if (_sel.range && _sel.last >= 0){
      const [a, b] = _sel.last < i ? [_sel.last, i] : [i, _sel.last];
      for (let k = a; k <= b; k++) _sel.kind[k] = _sel.tool;
      _sel.last = -1;
    } else {
      if (_sel.tool === 't') _sel.kind = _sel.kind.map(k => k === 't' ? 'x' : k);   // un seul titre
      _sel.kind[i] = _sel.kind[i] === _sel.tool && !_sel.range ? 'x' : _sel.tool;
      _sel.last = i;
    }
    renderSelectionKeepScroll();
  });
  el.querySelector('#sel-ok').onclick = () => {
    const pick = k => _sel.lines.filter((_, i) => _sel.kind[i] === k);
    const data = Object.assign({ cat: '', min: 0, serv: 0 }, _sel.meta, {
      t: pick('t')[0] || _sel.meta.t || '',
      ing: pick('ing').map(l => '– ' + l.replace(/^\s*[-–•*·]\s*/, '')),
      steps: pick('st').map(l => l.replace(/^\d+[.)]\s*/, '')).join('\n'),
      desc: pick('d').join(' ') || _sel.meta.desc || '',
    });
    _sel = null;
    showImportPreview(data);
  };
  const first = el.querySelector('.sel-line.k-ing, .sel-line.k-t');
  if (first && !renderSelection._kept) first.scrollIntoView({ block: 'center' });
}
function renderSelectionKeepScroll(){
  const box = document.querySelector('.sel-lines'); const y = box ? box.scrollTop : 0;
  const body = document.getElementById('import'); const by = body ? body.scrollTop : 0;
  renderSelection._kept = true; renderSelection(); renderSelection._kept = false;
  const nb = document.querySelector('.sel-lines'); if (nb) nb.scrollTop = y;
  if (body) body.scrollTop = by;
}

/* ---------- import d'un lien ---------- */
async function importFromUrl(url){
  impLoading('Récupération de la page…');
  let html;
  try { html = await fetchPageHtml(url); }
  catch(e){ impError('Impossible d\'ouvrir la page. Copie le texte de la recette et utilise l\'onglet ✋ Sélection.'); return; }
  const d = extractRecipe(html);
  if (d){ d.url = url; showImportPreview(d); return; }
  // Pas de recette structurée : on passe en sélection manuelle sur le texte de la page.
  openSelection(pageLines(html), { url, img: _ogImage(html), t: decodeEntities(_ogTitle(html)) });
}

/* ---------- import en lot ---------- */
function recipeFromData(d, url){
  const ing = (d.ing || []).map(s => String(s).trim()).filter(Boolean);
  return { id: 'imp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), t: d.t, cat: d.cat || 'Importé', desc: d.desc || '',
    ing, steps: d.steps || '', img: d.img || '', min: d.min || 0, serv: d.serv || 0, url: url || '', vid: d.vid || '', area: '' };
}
async function importBatch(urls){
  urls = [...new Set(urls.map(u => u.trim()).filter(u => /^https?:\/\//.test(u)))];
  if (!urls.length){ impError('Aucun lien valide (un par ligne).'); return; }
  const rep = [];
  let ok = 0;
  for (let i = 0; i < urls.length; i++){
    const u = urls[i];
    impLoading(`Import ${i + 1} / ${urls.length}…`);
    const dup = findDuplicate('', u);
    if (dup){ rep.push(`⏭️ Déjà là : ${dup.t}`); continue; }
    try {
      const d = extractRecipe(await fetchPageHtml(u));
      if (!d || !d.t){ rep.push(`⚠️ Pas de recette reconnue : ${u}`); continue; }
      const dup2 = findDuplicate(d.t, u);
      if (dup2){ rep.push(`⏭️ Déjà là : ${dup2.t}`); continue; }
      imports.push(recipeFromData(d, u)); saveImports(); ok++;
      rep.push(`✅ ${d.t}`);
    } catch(e){ rep.push(`⚠️ Page inaccessible : ${u}`); }
  }
  if (ok) refreshAll();
  impStatus(`<div class="imp-batch"><div class="imp-ok">${ok} recette${ok > 1 ? 's' : ''} importée${ok > 1 ? 's' : ''} sur ${urls.length}</div>${rep.map(r => `<div class="imp-batch-l">${esc(r)}</div>`).join('')}
    <div class="imp-note">Une page non reconnue ? Ouvre-la dans l'onglet 🌐 Site : tu pourras sélectionner les lignes à la main.</div></div>`);
}

/* ---------- partage Android → Recettes ---------- */
function handleShared(p){
  if (!p) return;
  if (p.action === 'quick'){ openQuickIdea(); return; }
  if (p.action === 'open'){
    if (!recipeById(p.id)){ toast('Recette introuvable dans cette version'); return; }
    if (p.fav && !favs.has(p.id)){ favs.add(p.id); saveFavs(); toast('❤️ Ajoutée aux favoris'); }
    openDetail(p.id); return;
  }
  const text = [p.subject, p.text].filter(Boolean).join('\n').trim();
  if (p.image){
    openImport(); selectImportTab('file');
    fetch(p.image).then(r => r.blob()).then(b => doImportImage(new File([b], 'partage.jpg', { type: b.type || 'image/jpeg' })));
    return;
  }
  if (!text) return;
  const m = text.match(/https?:\/\/[^\s<>"']+/);
  openImport();
  if (m){
    const url = m[0].replace(/[).,;!?]+$/, '');
    selectImportTab('url');
    const inp = document.getElementById('imp-url'); if (inp) inp.value = url;
    importFromUrl(url);
  } else {
    selectImportTab('text');
    const ta = document.getElementById('imp-text'); if (ta) ta.value = text;
    openSelection(text.split(/\r?\n/).map(l => l.trim()).filter(Boolean), {});
  }
}
function selectImportTab(tab){
  const b = document.querySelector(`.imp-tab[data-tab="${tab}"]`); if (b) b.click();
}
function initShareTarget(){
  const SP = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SharePlugin;
  if (!SP) return;
  try { SP.addListener('shared', handleShared); } catch(e){}
  try { SP.getPending().then(p => { if (p && (p.action || p.text || p.image)) setTimeout(() => handleShared(p), 600); }).catch(() => {}); } catch(e){}
}

/* ---------- presse-papier ---------- */
async function pasteFromClipboard(target){
  try {
    const t = (await navigator.clipboard.readText() || '').trim();
    if (!t){ toast('Presse-papier vide'); return ''; }
    const el = document.getElementById(target); if (el) el.value = t;
    return t;
  } catch(e){ toast('Appui long dans le champ puis « Coller »'); return ''; }
}
