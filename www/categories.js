/* Catégories : classement automatique (ingrédient principal, type de plat, cuisine, régime…) et
   filtres combinés. Le classement est calculé à l'affichage, jamais écrit dans les données : il vaut
   donc aussi pour les recettes importées et celles qui arrivent par la synchronisation.
   Une catégorie réglée à la main (catManual) n'est jamais complétée. */
'use strict';

/* ---------- noms : doublons fusionnés, parents ajoutés ---------- */
const CAT_ALIAS = {
  'Aubergines':'Aubergine', 'Pommes':'Pomme', 'Pommes de terre':'Pomme de terre', 'Oeufs':'Œufs', 'Préparation Oeuf':'Œufs',
  'Volaille':'Viande', 'Riz':'Riz & risotto', 'Risotto':'Riz & risotto', 'Tarte salée':'Tarte salée & quiche', 'Quiche':'Tarte salée & quiche',
  'Filet mignon':'Porc', 'Effiloché':'Viande', 'Pot-au-feu':'Plat mijoté', 'Potée':'Plat mijoté', 'Cocotte':'Œuf cocotte',
  'BBQ':'Barbecue', 'Amérique du Sud':'Amériques', 'Amérique latine':'Amériques', 'Monde':'', 'Express':'', 'Protéines':'Santé',
  'Soupes':'Soupe', 'Salades':'Salade', 'Desserts':'Dessert', 'Plats':'Plat', 'Entrées':'Entrée', 'Boisson':'Boissons', 'Pates':'Pâtes',
  'Veggie':'Végétarien', 'Air Fryer':'Airfryer', 'Air fryer':'Airfryer',
};
const _PARENTS = {
  'Viande': ['Bœuf','Veau','Porc','Agneau','Poulet','Dinde','Canard','Lapin','Charcuterie'],
  'Poisson': ['Saumon','Thon','Cabillaud','Truite','Dorade','Colin','Sardine','Maquereau'],
  'Fruits de mer': ['Crevette','Moules','Saint-Jacques','Calamar','Crabe','Homard','Huître'],
  'Œufs': ['Omelette','Œuf cocotte','Œufs farcis'],
  'Soupe': ['Velouté'], 'Tartinade': ['Rillettes'], 'Tarte salée & quiche': ['Tatin salée'],
  'Asie': ['Japon','Chine','Vietnam','Corée','Inde','Philippines','Singapour','Thaïlande','Indonésie'],
  'Europe': ['France','Corse','Italie','Espagne','Majorque','Portugal','Grèce','Allemagne','Grande-Bretagne','Belgique','Pays-Bas','Bulgarie','Hongrie','Roumanie'],
  'Maghreb & Moyen-Orient': ['Maghreb','Monde arabe','Iran','Liban','Turquie'],
  'Amériques': ['Brésil','Argentine','Mexique','Pérou','États-Unis','Caraïbes'],
  'Afrique': ['Sénégal'],
};
const PARENT_OF = {};
Object.entries(_PARENTS).forEach(([p, l]) => l.forEach(c => { PARENT_OF[c] = p; }));

/* ---------- mots-clés (texte sans accents, en minuscules) ---------- */
const _w = (s) => new RegExp('\\b(?:' + s + ')\\b');
const _ING_NOT = /\b(bouillons?|fonds? de|fumet|cubes?|kub|aromes?|graisse|saindoux|jus de (?:viande|poulet|roti|cuisson)|sauces? (?:de |du |d |aux? )?(?:poissons?|huitres?)|nuoc|gelatine|facultati|optionnel|pour servir|accompagn|epices? a|assaisonnement|sel de)/;
const MAIN_MEAT = {
  'Poulet': _w('poulets?|poulardes?|chapons?|coquelets?|coq au|pilons?|chicken|pollo|frango'),
  'Dinde': _w('dindes?|dindonneau'),
  'Canard': _w('canards?|magrets?|canette'),
  'Lapin': _w('lapins?|lapereau'),
  'Agneau': _w('agneau|gigots?|moutons?|cordero'),
  'Veau': _w('veau|(?<!facon )osso.?buc?co|vitello'),
  'Bœuf': _w('boeuf|entrecotes?|bavettes?|rumsteaks?|rumsteck|paleron|tournedos|picanha|brisket|pastrami|bresaola|beef|bourguignon|bistecca|rosbif'),
  'Porc': _w('porc|porcelet|cochon|echine|rouelle|travers|cerdo|pork|porco|jambonneau'),
  'Charcuterie': _w('lardons?|jambons?|jamon|bacons?|saucisses?|saucissons?|chorizos?|merguez|boudins?|chipolatas?|pancetta|speck|prosciutto|coppa|guanciale|salami|pepperoni|mortadelle|andouilles?|andouillettes?|figatelli|figatellu|lonzu|soubressade|sobrasada|linguica|chouricos?|morcela|farinheira|alheira|presunto|diots?|ventreche|sobrassada|figatelle'),
};
const MAIN_SEA = {
  'Saumon': _w('saumons?|salmon|gravlax'), 'Thon': _w('thons?|atun'), 'Cabillaud': _w('cabillauds?|morue|bacalhau|bacalao|brandade'),
  'Truite': _w('truites?'), 'Dorade': _w('dorades?|daurades?'), 'Colin': _w('colin|lieu noir|lieu jaune|merlus?'), 'Sardine': _w('sardines?'),
  'Maquereau': _w('maquereaux?'), 'Crevette': _w('crevettes?|gambas|langoustines?|ebi'), 'Moules': /\bmoules (?!a |en silicone|individuel|beurr)|\bmoules$|\bmejillones\b/,
  'Saint-Jacques': _w('saint.jacques|st.jacques'), 'Calamar': _w('calamars?|calmars?|encornets?|seiches?|poulpes?|pieuvres?|polbo|pulpo|chipirons?'),
  'Crabe': _w('crabes?|tourteaux?'), 'Homard': _w('homards?|langoustes?'), 'Huître': /\bhuitres?\b/,
};
const OTHER_FISH = _w('poissons?|lotte|rougets?|limandes?|soles?|haddock|eglefin|espadon|fletan|turbot|sandre|brochet|panga|tilapia|harengs?|filets? de bar|raie|rascasse|loups?|denti|murenes?|barramundi|branzino|peixe');
const MAIN_VEG = {
  'Carotte': _w('carottes?'), 'Courgette': _w('courgettes?|zucchini'), 'Tomate': _w('tomates?'), 'Pomme de terre': _w('pommes? de terres?|patatas|papas|rostis?|pdt'),
  'Patate douce': _w('patates? douces?'), 'Poireau': _w('poireaux?'), 'Aubergine': _w('aubergines?|melanzane|moussaka'),
  'Champignon': _w('champignons?|cepes?|girolles?|morilles?|pleurotes?|shiitakes?'), 'Brocoli': _w('brocolis?'), 'Chou-fleur': _w('choux?.fleurs?|couve.flor'),
  'Chou': /\bchoux? (?!fleur|a la creme|chantilly|craquelin|sucre|fourr)(?:rouge|vert|blanc|farci|chinois|frise|de bruxelles|kale|romanesco)|\bchoucroute\b|\bchou farci/,
  'Épinard': _w('epinards?'), 'Haricot vert': _w('haricots? verts?'), 'Petit pois': _w('petits?.pois'), 'Courge': _w('courges?|potirons?|butternuts?|potimarrons?|citrouilles?'),
  'Concombre': _w('concombres?'), 'Poivron': _w('poivrons?'), 'Fenouil': _w('fenouils?'), 'Artichaut': _w('artichauts?'), 'Asperge': _w('asperges?'), 'Betterave': _w('betteraves?'),
  'Endive': _w('endives?'), 'Blette': _w('blettes?|bettes?'), 'Avocat': _w('avocats?|guacamole'), 'Lentille': _w('lentilles?|dahl|dal'), 'Pois chiche': _w('pois chiches?|houmous|falafels?'),
  'Haricots secs': _w('haricots? (?:blancs?|rouges?|noirs?|secs?|coco)|flageolets?|feijoada|loubia'),
};
const _VEG_NOT = /\b(concentre|coulis|sauce|jus|fecule|huile|ketchup|sechees?|poudre|bouillon|farine)\b/;
const MAIN_FRUIT = {
  'Pomme': _w('pommes?'), 'Poire': _w('poires?'), 'Banane': _w('bananes?'), 'Fraise': _w('fraises?|fraisier'), 'Framboise': _w('framboises?|framboisier'),
  'Pêche': _w('peches?'), 'Abricot': _w('abricots?'), 'Citron': _w('citrons?|citronnade|citronnee?s?|lemon|yuzu'), 'Orange': _w('oranges?|orangettes?|clementines?|mandarines?'), 'Mangue': _w('mangues?'),
  'Ananas': _w('ananas'), 'Cerise': _w('(?<!tomates? )cerises?|griottes?'), 'Myrtille': _w('myrtilles?'), 'Kiwi': _w('kiwis?'), 'Melon': _w('melons?|pasteques?'), 'Rhubarbe': _w('rhubarbe'),
  'Coco': _w('coco'), 'Prune': _w('prunes?|mirabelles?|quetsches?|pruneaux?'), 'Figue': _w('figues?'), 'Fruits rouges': _w('fruits rouges|fruits des bois'), 'Châtaigne': _w('chataignes?|marrons?'),
};
const _FRUIT_NOT = /\b(jus|zestes?|extrait|aromes?|huile|vinaigre|liqueur|fleur|eau|decor|confiture|facultati)/;
const CHOCO_RX = _w('chocolats?|cacao|nutella|brownies?|foret noire|ganache|toblerone');
const _MIJOTE = _w('mijotee?s?|ragouts?|blanquette|bourguignon|daube|tajines?|tagine|pot.au.feu|potee|cassoulet|curry|goulash|gulyas|navarin|carbonn?ade|estouffade|osso.?buc?co|marengo|basquaise|chili|colombo|rougail|butter chicken|tikka|stufatu|stifado|feijoada');

const SWEET_CATS = new Set(['Dessert','Gâteaux','Viennoiserie','Biscuit','Flan','Crème dessert','Tarte sucrée','Crêpe sucrée','Tiramisu','Cheesecake','Charlotte','Confiserie','Caramel','Biscuit roulé','Glacé','Boissons','Smoothie','Milkshake','Cocktail','Cocktail sans alcool','Punch']);
const COURSE_CATS = new Set(['Plat','Entrée','Dessert','Apéritif','Boissons','Accompagnement','Sauce','Marinade','Technique','Guide','Condiment','Petit-déjeuner','Pain','Boulangerie','Viennoiserie','Tartinade','Rillettes','Pâte à Pizza','Pâte à crêpes','Pâte maison','Smoothie','Milkshake','Cocktail','Cocktail sans alcool']);
const _SWEET_TITLE = _w('gateaux?|tiramisu|cookies?|brownies?|muffins?|crumble|clafoutis|panna cotta|mousse au|fondants?|moelleux|buche|galette des rois|beignets?|gaufres?|pancakes?|madeleines?|meringues?|sables?|biscuits?|cheesecake|flan|charlotte|creme brulee|compote|confiture|glace|sorbet|truffes?|financiers?|macarons?|eclairs?|brioche|donuts?|cupcakes?|churros|sirop|riz au lait');

/* ---------- végétarien : viande, poisson et dérivés cachés ---------- */
const VEG_NO = new RegExp('\\b(?:' + [
  // viandes et charcuteries
  'poulet|poularde|chapon|coq\\b|volaille|dinde|dindonneau|boeuf|veau|porc|cochon|agneau|mouton|canard|magret|lapin|gibier|cerf|sanglier|chevreuil|pigeon|pintade|cailles?\\b|oie\\b',
  'jambon|jamon|lard\\b|lardon|bacon|saucisse|saucisson|chorizo|merguez|steak|viande|foie|rognon|gesier|tripes|boudin|andouill|chipolata|mortadell|rillette|pancetta|coppa\\b|bresaola|prosciutto|speck|guanciale|salami|pepperoni|figatell|lonzu|soubressade|sobrasada|linguica|chourico|morcela|farinheira|alheira|presunto|knack|cervelas|cordon bleu|kebab|pate de campagne|escargots?|cargolade|marcassin|cabri|chevreau|cuissot|bistecca|diots?\\b|ventreche|sobrassada|charcuterie|figatelle|chicken|beef\\b|rosbif|roti de (?:porc|boeuf|veau)|chair a|grenouille|autruche|bison',
  'entrecote|bavette|rumste|paleron|tournedos|gigot|echine|rouelle|filet mignon|jarret|joue de|escalope|nuggets|osso|moelle|carpaccio|picanha|pastrami',
  // poissons et fruits de mer
  'poisson|saumon|thon\\b|cabillaud|morue|bacalhau|bacalao|sardine|maquereau|anchois|anchoiade|crevette|gambas|moules\\b(?! a )|palourde|coques\\b|praire|homard|langouste|langoustine|crabe|tourteau|lotte|seiche|poulpe|calamar|calmar|encornet|chipiron|merlu|merlan|daurade|dorade|colin|lieu noir|lieu jaune|truite|limande|soles?\\b|haddock|eglefin|espadon|fletan|turbot|sandre|brochet|panga|tilapia|hareng|surimi|saint.jacques|st.jacques|petoncle|huitre|oursin|bulot|anguille|rouget|raie\\b|filets? de bar\\b|ecrevisse|fruits de mer|tarama|oeufs? de (?:lompe|saumon|truite)|caviar(?! d)|bonite|loups?\\b(?! \\w* ?garou)|denti\\b|mur[e]nes?|barramundi|branzino|pieuvre|polbo|pulpo|peixe|bouillabaisse|perche\\b|omble|roussette|eperlan|katsuobushi|dashi',
  // dérivés cachés
  'gelatine|nuoc|nam pla|worcester|saindoux|suif|fond (?:de|brun)|fumet|sauce huitre|bouillon (?:de |cube |kub )?(?:boeuf|volaille|poule|viande)|poule\\b|bolognaise|bovril|chamallow|guimauve|marshmallow',
].join('|') + ')');
const VEG_OK = /\b(?:steaks?|saucisses?|nuggets|lardons?|escalopes?|viande|haches?) (?:vege|vegetal|vegetari|vegan|de soja|de tofu|de seitan)\w*|\bsans (?:viande|poisson|gelatine|lardons?)\b|\bfoies? gras vegetal\w*|\bpattes? d.oie\b|\bmarinade a poulet\b|\bmoules? a\b|\bcarpaccio (?:de |d.)(?:courgette|betterave|ananas|tomate|orange|fruit|legume)\w*|\bjoues? de (?!boeuf|porc|lotte|veau)/g;
// Bouillon ou fond dont la nature n'est pas précisée : on ne peut pas l'affirmer végétarien.
const VEG_DOUBT = /\b(?:kubor|bouillons?(?! (?:cube )?(?:de |aux )?legumes?)|cubes? kub|bouillon cube(?! (?:de |aux )?legumes?))\b/;
const VEGAN_NO = /\b(oeufs?|jaunes?|blancs? (?:d|en neige)|laits?(?! (?:de |d )?(?:coco|amandes?|soja|avoine|riz|noisettes?|cajou|epeautre|vegetal))|laitier|cremes?(?! (?:de |d )?(?:coco|soja|avoine|riz|cassis|marrons?|chataignes?|tartre|balsamique|vegetale))|chantilly|beurre(?! (?:de |d )?(?:cacahuetes?|cacao|amandes?|coco|cajou|sesame|vegetal))|fromages?|yaourts?|yogourts?|skyr|kefir|miel|parmesan|parmigiano|pecorino|emmental|gruyere|comte|cantal|beaufort|ricotta|mozzarella|mozza|mascarpone|feta|chevre|brebis|brocciu|brousse|halloumi|burrata|cheddar|reblochon|raclette|roquefort|gorgonzola|bleu|camembert|brie|boursin|kiri|philadelphia|petit suisse|faisselle|scamorza|provolone|provola|taleggio|fontina|edam|gouda|mimolette|graviera|kasseri|kefalotiri|sirene|telemea|abondance|appenzell\w*|tomme|ghee|mayonnaise|vacherin|cancoillotte|nutella|chocolat au lait|chocolat blanc|brioches?|caramel)\b/;
function isVegan(r){ return isVegetarian(r) && !VEGAN_NO.test((_flatN(r.t) + ' | ' + r.ing.map(_flatN).join(' | ')).replace(/pois chiches?/g, ' ')); }
const _flatN = (s) => norm(String(s || '')).replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();
const _vegCache = new WeakMap();
function isVegetarian(r){
  if (!(r.ing || []).length) return false;
  let c = _vegCache.get(r.ing);
  if (c && c.t === r.t) return c.v;
  const hay = (_flatN(r.t) + ' | ' + r.ing.map(_flatN).join(' | ')).replace(VEG_OK, ' ');
  c = { t: r.t, v: r.ing.length >= 2 && !VEG_NO.test(hay) && !VEG_DOUBT.test(hay) };
  _vegCache.set(r.ing, c);
  return c.v;
}

/* ---------- classement d'une recette ---------- */
function normCats(str){
  const out = [];
  String(str || '').split(',').map(s => s.trim()).filter(Boolean).forEach(c => {
    const k = c in CAT_ALIAS ? CAT_ALIAS[c] : c;
    if (k && !out.includes(k)) out.push(k);
  });
  return out;
}
function addParents(cats){
  cats.slice().forEach(c => { const p = PARENT_OF[c]; if (p && !cats.includes(p)) cats.push(p); });
  return cats;
}
function computeCats(r){
  const cats = normCats(r.cat);
  if (r.catManual) return addParents(cats);
  const add = (c) => { if (!cats.includes(c)) cats.push(c); };
  const has = (...l) => l.some(c => cats.includes(c));
  const t = _flatN(r.t);
  const lines = (r.ing || []).map(_flatN).filter(Boolean);
  // Appareils et occasion : d'après le titre seulement.
  if (/\bair ?fryer\b|\bfriteuse a air\b|\bfriteuse sans huile\b/.test(t)) add('Airfryer');
  if (/\bthermomix\b/.test(t)) add('Thermomix');
  if (/\bsous vide\b/.test(t)) add('Sous vide');
  if (/\bnoel\b|\bbuches?\b/.test(t)) add('Noël');
  if (has('Technique', 'Guide')) return addParents(cats);

  const known = cats.some(c => COURSE_CATS.has(c));
  let sweet = cats.some(c => SWEET_CATS.has(c)) && !has('Plat', 'Entrée');
  if (!known && !sweet && _SWEET_TITLE.test(t) && !/\bsale|courgette|epinard|legume|poulet|saumon|thon|crevette|jambon|morue|pomme de terre/.test(t)) sweet = true;
  const bread = has('Pain', 'Boulangerie', 'Pâte à Pizza', 'Pâte à crêpes', 'Pâte maison', 'Viennoiserie');

  if (!sweet){
    const body = lines.filter(l => !_ING_NOT.test(l));
    const inIng = (rx) => body.some(l => rx.test(l));
    // « saucisse de poulet », « lardons de dinde »… : la viande citée compte aussi.
    for (const [c, rx] of Object.entries(MAIN_MEAT)) if (rx.test(t) || inIng(rx)) add(c);
    if (/\bfilets? mignons?\b/.test(t + ' ' + body.join(' ')) && !has('Bœuf', 'Veau')) add('Porc');
    if (body.some(l => /\b(viandes? hachees?|steaks?)\b/.test(l) && !/\b(porc|veau|agneau|poulet|dinde|volaille|thon|soja|vegeta\w*|vegan)\b/.test(l)) && !has('Agneau', 'Veau', 'Porc')) add('Bœuf');
    if (/\b(volailles?|viandes?|pintades?|cailles?|sanglier|marcassin|cerf|chevreuil|cabri|foie gras)\b/.test(t) || inIng(/\b(blancs? de volaille|escalopes? de volaille|pintades?|cailles|sanglier|cerf|chevreuil|cabri|foie gras)\b/)) add('Viande');
    for (const [c, rx] of Object.entries(MAIN_SEA)) if (rx.test(t) || inIng(rx)) add(c);
    if (/\bfruits de mer\b/.test(t) || inIng(/\bfruits de mer|palourdes?|coques\b/)) add('Fruits de mer');
    if (OTHER_FISH.test(t) || inIng(OTHER_FISH)) add('Poisson');
    if (!bread){
      // Légume principal : dans le titre, ou en tête de la liste des ingrédients.
      const head = lines.slice(0, 2).filter(l => !_VEG_NOT.test(l) && !_ING_NOT.test(l));
      for (const [c, rx] of Object.entries(MAIN_VEG)) if (rx.test(t) || head.some(l => rx.test(l))) add(c);
    }
    const t2 = t.replace(/pommes? de terres?/g, ' ');
    if (!has('Sauce', 'Marinade')) for (const [c, rx] of Object.entries(MAIN_FRUIT)) if (rx.test(t2)) add(c);
    // Type de plat
    if (!bread && !has('Sauce', 'Marinade', 'Condiment', 'Tartinade')){
      if (/\bgratins?\b/.test(t)) add('Gratin');
      if (/\b(riz|rice|risottos?|paella|arroz|biryani|jambalaya|donburi|onigiris?|sushis?|makis?|arancini|kabsa)\b/.test(t) && !/\b(farine|feuilles?|galettes?|nouilles|vermicelles?|vinaigre) de riz\b|\bpates? a\b/.test(t)) add('Riz & risotto');
      if ((/\bpates\b(?! a | feuille| brise| sable| de | maison)/.test(t) || /\b(pasta|spaghettis?|tagliatelles?|lasagnes?|macaronis?|pennes?|linguines?|raviolis?|gnocchis?|cannellonis?|orecchiettes?|coquillettes|fusillis?|nouilles|ramen|udon|pad thai|yakisoba|carbonara|tortellinis?|vermicelles?)\b/.test(t)) && !has('Briouate', 'Samoussa') && !/\bfacon carbonara|pizza|sauce\b/.test(t)) add('Pâtes');
      if (/\b(quiches?|tartes?|tourtes?|flamiche|flammekueche|pissaladiere|tartelettes?)\b/.test(t)) add('Tarte salée & quiche');
      if (/\bpizzas?\b/.test(t) && !/\bpates? (a|de) pizza\b|\b(facon|a la|rouleaux de) pizza\b/.test(t)) add('Pizza');
      if (/\b(soupes?|potages?|gaspacho|minestrone|bisque|harira|chorba|ramen|caldo verde|garbure)\b/.test(t)) add('Soupe');
      if (/^veloutes?\b|\bveloute d/.test(t)){ add('Velouté'); }
      if (/\bsalades?\b|\btaboule\b/.test(t) && !has('Wrap')) add('Salade');
      if (/\b(burgers?|hamburgers?|cheeseburgers?)\b/.test(t) && !/\bpains?|buns?\b/.test(t)) add('Burger');
      if (/\b(omelettes?|frittata|tortilla (espagnole|de patatas))\b/.test(t)) add('Omelette');
      if (/\bbrochettes?\b/.test(t)) add('Brochette');
      if (/\bwraps?\b/.test(t)) add('Wrap');
      if (_MIJOTE.test(t) && !has('Apéritif', 'Wrap', 'Panini', 'Empanada', 'Samoussa', 'Briouate', 'Cake salé', 'Brochette', 'Crêpe salée', 'Œuf cocotte', 'Moules', 'Tartinade')) add('Plat mijoté');
    }
    if (/\boeufs?\b/.test(t) && !/\b(sans|aux) oeufs?\b|nouilles|pates/.test(t)) add('Œufs');
  } else {
    const t2 = t.replace(/fleurs? d oranger/g, ' ');
    if (CHOCO_RX.test(t) || lines.some(l => CHOCO_RX.test(l) && !/\b(decor|facultati|servir)/.test(l))) add('Chocolat');
    const head = lines.slice(0, 3).filter(l => !_FRUIT_NOT.test(l) && !/pommes? de terre/.test(l));
    for (const [c, rx] of Object.entries(MAIN_FRUIT)) if (rx.test(t2) || (c !== 'Citron' && c !== 'Coco' && head.some(l => rx.test(l)))) add(c);
    if (/\b(tartes?|tartelettes?)\b/.test(t)) add('Tarte sucrée');
    if (/\bcookies?|sables?|biscuits?\b/.test(t) && !/\bbiscuit (roule|de savoie)|genoise/.test(t) && !has('Boissons', 'Milkshake', 'Tiramisu', 'Cheesecake')) add('Biscuit');
    if (/\b(gateaux?|brownies?|fondants?|moelleux|muffins?|cupcakes?|quatre quarts|marbre|buche)\b/.test(t) && !/\bbuche glacee\b/.test(t) && !/\bcookies?\b/.test(t) && !has('Flan', 'Pain', 'Viennoiserie', 'Tiramisu', 'Milkshake', 'Crêpe sucrée')) add('Gâteaux');
    if (/\b(glaces?|sorbets?|glacee?s?)\b/.test(t) && !/\bsucre glace|marrons? glaces?|cafe glace|the glace|citron glace/.test(t)) add('Glacé');
  }
  if (Object.keys(MAIN_VEG).some(c => cats.includes(c))) add('Légumes');
  if (sweet && Object.keys(MAIN_FRUIT).some(c => cats.includes(c))) add('Fruits');
  // Recette importée sans type de repas : déduit du reste, jamais imposé quand rien ne l'indique.
  if (!known && lines.length){
    if (sweet) add('Dessert');
    else if (/\b(sauce|vinaigrette|mayonnaise|pesto)\b/.test(t) && !has('Viande', 'Poisson', 'Fruits de mer', 'Pâtes', 'Riz & risotto')) add('Sauce');
    else if (has('Soupe', 'Salade') || /\b(verrines?|tartare|carpaccio|terrine)\b/.test(t)) add('Entrée');
    else if (has('Viande', 'Bœuf', 'Veau', 'Porc', 'Agneau', 'Poulet', 'Dinde', 'Canard', 'Lapin', 'Saumon', 'Poisson', 'Thon', 'Cabillaud', 'Crevette', 'Gratin', 'Riz & risotto', 'Pâtes', 'Tarte salée & quiche', 'Pizza', 'Burger', 'Omelette', 'Plat mijoté', 'Wrap')) add('Plat');
  }
  if (isVegetarian(r)) add('Végétarien');
  return addParents(cats);
}
// Mémoire : le classement n'est refait que si le titre, les catégories ou les ingrédients changent.
const _catMemo = new Map();
function classify(r){
  const id = String(r.id), m = _catMemo.get(id);
  if (m && m.t === r.t && m.cat === r.cat && m.ing === r.ing && m.man === !!r.catManual) return m.out;
  const out = computeCats(r).join(', ');
  _catMemo.set(id, { t: r.t, cat: r.cat, ing: r.ing, man: !!r.catManual, out });
  return out;
}

/* ---------- menu : 6 entrées (+ temps et raccourcis) ---------- */
const _tmin = new WeakMap();
function minutesOf(r){ if (!_tmin.has(r)) _tmin.set(r, r.min ? totalMinutes(r) : 0); return _tmin.get(r); }
const _diet = new WeakMap();
function dietOf(r, d){
  let m = _diet.get(r); if (!m) _diet.set(r, m = {});
  if (!(d in m)) m[d] = checkDiet(r, d);
  return m[d];
}
// Filtres calculés (pas des catégories enregistrées).
const VIRTUAL = {
  '≤ 15 min': r => { const m = minutesOf(r); return m > 0 && m <= 15; },
  '≤ 30 min': r => { const m = minutesOf(r); return m > 0 && m <= 30; },
  '≤ 45 min': r => { const m = minutesOf(r); return m > 0 && m <= 45; },
  '≤ 1 h': r => { const m = minutesOf(r); return m > 0 && m <= 60; },
  'Vegan': r => dietOf(r, 'vegan'), 'Sans gluten': r => dietOf(r, 'sansgluten'), 'Riche en protéines': r => dietOf(r, 'proteines'), 'Keto': r => dietOf(r, 'keto'),
  'Bien notées': r => { const x = recipeRating(r); return !!x && x.v >= 4; },
  'Source vérifiée': r => sourceInfo(r).ok, 'Sans source': r => noSource(r),
};
const FILTER_SECTIONS = [
  { k:'temps', label:'⏱️ Temps', one:true, groups:[[null, ['≤ 15 min','≤ 30 min','≤ 45 min','≤ 1 h']]] },
  { k:'type', label:'🍽️ Type de plat', groups:[
    ['Repas', ['Entrée','Plat','Accompagnement','Dessert','Apéritif','Petit-déjeuner','Boissons']],
    ['Plats', ['Gratin','Pâtes','Riz & risotto','Tarte salée & quiche','Tatin salée','Pizza','Pinsa','Plat mijoté','Soupe','Velouté','Salade','Burger','Omelette','Œuf cocotte','Crêpe salée','Cake salé']],
    ['Apéro et à partager', ['Bouchée','Brochette','Wrap','Roulés de tortillas','Tartine','Tartinade','Rillettes','Panini','Samoussa','Briouate','Empanada','Chausson','Blinis','Allumettes','Tapas','Œufs farcis']],
    ['Desserts', ['Gâteaux','Tarte sucrée','Biscuit','Biscuit roulé','Crème dessert','Flan','Tiramisu','Cheesecake','Charlotte','Crêpe sucrée','Viennoiserie','Confiserie','Glacé']],
    ['Accompagnements', ['Frites','Pommes de terre au four','Pommes de terre écrasées']],
    ['Pains et pâtes', ['Pain','Tortilla','Pâte à Pizza','Pâte à crêpes','Pâte maison']],
    ['Sauces', ['Sauce','Marinade','Condiment']],
    ['Boissons', ['Smoothie','Milkshake','Cocktail','Cocktail sans alcool','Punch']],
    ['Savoir-faire', ['Technique','Guide']],
  ] },
  { k:'ingr', label:'🥕 Ingrédient principal', groups:[
    ['Viande', ['Viande', ..._PARENTS['Viande']]],
    ['Poisson et fruits de mer', ['Poisson', ..._PARENTS['Poisson'], 'Fruits de mer', ..._PARENTS['Fruits de mer']]],
    ['Légumes', ['Légumes', ...Object.keys(MAIN_VEG)]],
    ['Œufs', ['Œufs']],
    ['Sucré', ['Chocolat','Caramel','Café','Pistache','Fruits', ...Object.keys(MAIN_FRUIT)]],
  ] },
  { k:'pays', label:'🌍 Cuisine du monde', groups: Object.entries(_PARENTS).filter(([p]) => ['Europe','Maghreb & Moyen-Orient','Asie','Amériques','Afrique'].includes(p)).map(([p, l]) => [p, [p, ...l]]).concat([['Océanie', ['Australie']]]) },
  { k:'regime', label:'🥗 Régime', all:true, note:'Déduit des ingrédients : en cas d’allergie, vérifie les étiquettes.', groups:[[null, ['Végétarien','Vegan','Sans gluten','Riche en protéines','Keto','Santé','Sans lactose']]] },
  { k:'appareil', label:'🔌 Appareil', groups:[[null, ['Airfryer','Thermomix','Sous vide','Barbecue','Sans cuisson']]] },
  { k:'occasion', label:'🎉 Occasion', groups:[[null, ['Noël','Été','Automne','Junior','Goûter','Streetfood']]] },
  { k:'plus', label:'✨ Sélection', all:true, groups:[[null, ['Bien notées','Source vérifiée','Sans source']]] },
];
const SECTION_OF = {};
FILTER_SECTIONS.forEach(s => s.groups.forEach(([, l]) => l.forEach(c => { SECTION_OF[c] = s; })));
const catShown = (c) => ({ 'Junior':'Enfants', 'Plat mijoté':'Mijoté, curry, tajine', 'Coco':'Noix de coco', 'Orange':'Orange, clémentine', 'Charcuterie':'Lardons, jambon, saucisse' })[c] || c;

function catHas(r, c){
  if (VIRTUAL[c]) return VIRTUAL[c](r);
  if (c === 'Airfryer' && r.af) return true;
  return catList(r).includes(c);
}
// « Et » entre les entrées du menu, « ou » à l'intérieur d'une même entrée (sauf Régime et Sélection : « et »).
function catGroups(sel){
  const g = new Map();
  sel.forEach(c => { const s = SECTION_OF[c]; const k = !s ? '?' : s.all ? c : s.k; if (!g.has(k)) g.set(k, []); g.get(k).push(c); });
  return [...g.values()];
}
function matchCats(r, groups){ return groups.every(g => g.some(c => catHas(r, c))); }
function toggleCat(sel, c){
  if (sel.includes(c)) return sel.filter(x => x !== c);
  const s = SECTION_OF[c];
  if (s && s.one) sel = sel.filter(x => SECTION_OF[x] !== s);
  // Une sous-catégorie précise son parent (Poulet remplace Viande), et inversement.
  const p = PARENT_OF[c], pre = _MEAL_OF[c];
  sel = sel.filter(x => x !== p && x !== pre && PARENT_OF[x] !== c && _MEAL_OF[x] !== c);
  return [...sel, c];
}
const _MEAL_OF = {};
FILTER_SECTIONS[1].groups.forEach(([n, l]) => { const m = { 'Plats':'Plat', 'Apéro et à partager':'Apéritif', 'Desserts':'Dessert', 'Accompagnements':'Accompagnement', 'Boissons':'Boissons' }[n]; if (m) l.forEach(c => { _MEAL_OF[c] = m; }); });

/* ---------- panneau de filtres ---------- */
let _fsOpen = new Set(['temps']);
function _chipsHtml(s, sel, count){
  return s.groups.map(([n, l]) => {
    const chips = l.map(c => {
      const on = sel.includes(c), k = count ? count(c) : null;
      if (count && !k && !on) return '';
      return `<button class="fs-chip${on ? ' on' : ''}" data-c="${esc(c)}" aria-pressed="${on}">${esc(catShown(c))}${k !== null ? ` <small>${k}</small>` : ''}</button>`;
    }).join('');
    return chips ? `${n ? `<div class="fs-sub">${esc(n)}</div>` : ''}<div class="fs-chips">${chips}</div>` : '';
  }).join('') || '<div class="fs-none">Rien de plus avec les filtres choisis.</div>';
}
function openFilters(){
  if (appMode !== 'recipes'){                       // la rubrique ouverte devient un filtre, sans perdre la sélection
    const cats = state.cats, diet = state.diet;
    switchMode('recipes'); state.cats = cats; state.diet = diet;
  }
  if (navTab !== 'recipes') navTo('recipes');
  const el = document.getElementById('filter-sheet');
  state.cats.forEach(c => { const s = SECTION_OF[c]; if (s) _fsOpen.add(s.k); });
  el.hidden = false; document.body.style.overflow = 'hidden';
  renderFilters();
}
function closeFilters(){ document.getElementById('filter-sheet').hidden = true; document.body.style.overflow = ''; }
function renderFilters(){
  const el = document.getElementById('filter-sheet');
  const scroll = el.querySelector('.fs-body') ? el.querySelector('.fs-body').scrollTop : 0;
  const total = collapseVariants(filtered()).length;
  const all = state.cats, any = all.length || state.fav || state.ing || state.diet || state.season;
  const secHtml = FILTER_SECTIONS.map(s => {
    const mine = all.filter(c => SECTION_OF[c] === s), open = _fsOpen.has(s.k);
    let body = '';
    if (open){
      // Nombre de recettes que donnerait chaque choix, compte tenu des autres filtres.
      state.cats = s.all ? all : all.filter(c => SECTION_OF[c] !== s);
      const base = filtered(); const list = s.k === 'appareil' ? base : collapseVariants(base); state.cats = all;
      const n = {}; list.forEach(r => catList(r).forEach(c => { n[c] = (n[c] || 0) + 1; }));
      body = `<div class="fs-in">${s.note ? `<div class="fs-note">${esc(s.note)}</div>` : ''}${_chipsHtml(s, all, c => (VIRTUAL[c] || c === 'Airfryer') ? list.reduce((a, r) => a + (catHas(r, c) ? 1 : 0), 0) : (n[c] || 0))}</div>`;
    }
    return `<div class="fs-sec"><button class="fs-head" data-s="${s.k}" aria-expanded="${open}"><span>${s.label}</span><em>${esc(mine.map(catShown).join(', '))}</em><i>${open ? '▾' : '▸'}</i></button>${body}</div>`;
  }).join('');
  el.innerHTML = `<div class="fs-box" role="dialog" aria-label="Filtres">
    <div class="fs-top"><b>🏷️ Catégories et filtres</b>${any ? '<button class="fs-clear">Tout effacer</button>' : ''}<button class="fs-x" aria-label="Fermer">✕</button></div>
    <div class="fs-body">
      <div class="fs-chips fs-fav"><button class="fs-chip${state.fav ? ' on' : ''}" id="fs-fav">❤️ Favoris <small>${favs.size}</small></button><button class="fs-chip${state.season ? ' on' : ''}" id="fs-season">🌿 De saison</button><button class="fs-chip${state.ing ? ' on' : ''}" id="fs-ing">🥕 ${state.ing ? esc(cap(state.ing)) + ' ✕' : 'Un ingrédient précis…'}</button></div>
      ${secHtml}
    </div>
    <div class="fs-foot"><button class="fs-go"${total ? '' : ' disabled'}>${total ? `Voir ${total} recette${total > 1 ? 's' : ''}` : 'Aucune recette : retire un filtre'}</button></div></div>`;
  el.querySelector('.fs-body').scrollTop = scroll;
  el.onclick = (e) => { if (e.target === el) applyFilters(); };
  el.querySelector('.fs-x').onclick = applyFilters;
  el.querySelector('.fs-go').onclick = applyFilters;
  const cl = el.querySelector('.fs-clear'); if (cl) cl.onclick = () => { state.cats = []; state.fav = false; state.ing = null; state.diet = null; state.season = null; renderFilters(); };
  el.querySelector('#fs-fav').onclick = () => { state.fav = !state.fav; renderFilters(); };
  el.querySelector('#fs-season').onclick = () => { state.season = state.season ? null : monthNow(); renderFilters(); };
  el.querySelector('#fs-ing').onclick = () => { if (state.ing){ state.ing = null; renderFilters(); } else { closeFilters(); openIngPick(); } };
  el.querySelectorAll('.fs-head').forEach(b => b.onclick = () => { const k = b.dataset.s; _fsOpen.has(k) ? _fsOpen.delete(k) : _fsOpen.add(k); renderFilters(); });
  el.querySelectorAll('.fs-chip[data-c]').forEach(b => b.onclick = () => { state.cats = toggleCat(state.cats, b.dataset.c); renderFilters(); });
}
function applyFilters(){ closeFilters(); renderChips(); renderGrid(); }

/* ---------- choix des catégories d'une recette (fiche, modification) ---------- */
function mountCatTree(container, selected){
  const open = new Set(FILTER_SECTIONS.filter(s => s.groups.some(([, l]) => l.some(c => selected.has(c)))).map(s => s.k));
  const secs = FILTER_SECTIONS.map(s => Object.assign({}, s, { groups: s.groups.map(([n, l]) => [n, l.filter(c => !VIRTUAL[c])]).filter(([, l]) => l.length) })).filter(s => s.groups.length);
  const listed = new Set(secs.flatMap(s => s.groups.flatMap(([, l]) => l)));
  function render(){
    const sel = [...selected], other = sel.filter(c => !listed.has(c));
    container.innerHTML = secs.map(s => {
      const mine = sel.filter(c => SECTION_OF[c] && SECTION_OF[c].k === s.k && listed.has(c)), o = open.has(s.k);
      return `<div class="fs-sec"><button type="button" class="fs-head" data-s="${s.k}" aria-expanded="${o}"><span>${s.label}</span><em>${esc(mine.map(catShown).join(', '))}</em><i>${o ? '▾' : '▸'}</i></button>${o ? `<div class="fs-in">${_chipsHtml(s, sel, null)}</div>` : ''}</div>`;
    }).join('') + (other.length ? `<div class="fs-sub">Autres</div><div class="fs-chips">${other.map(c => `<button type="button" class="fs-chip on" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : '');
    container.querySelectorAll('.fs-head').forEach(b => b.onclick = () => { const k = b.dataset.s; open.has(k) ? open.delete(k) : open.add(k); render(); });
    container.querySelectorAll('.fs-chip').forEach(b => b.onclick = () => {
      const c = b.dataset.c;
      if (selected.has(c)){ selected.delete(c); (_PARENTS[c] || []).forEach(x => selected.delete(x)); }
      else { selected.add(c); if (PARENT_OF[c]) selected.add(PARENT_OF[c]); }
      render();
    });
  }
  render();
}

/* ---------- source ---------- */
const _SRC_NAMES = { 'food.com':'Food.com', 'platetrecette.fr':'Plat et Recette', 'recettesparisiennes.com':'Recettes Parisiennes', 'cuisine-addict.com':'Cuisine Addict', 'feelgoodfoodie.net':'Feel Good Foodie', 'leitesculinaria.com':'Leite’s Culinaria', 'themediterraneandish.com':'The Mediterranean Dish', 'amiraspantry.com':'Amira’s Pantry', 'tasteofartisan.com':'Taste of Artisan', 'whereismyspoon.co':'Where Is My Spoon', 'spainonafork.com':'Spain on a Fork', 'daringgourmet.com':'The Daring Gourmet', 'curiouscuisiniere.com':'Curious Cuisiniere', '750g.com':'750g', 'marmiton.org':'Marmiton', 'cuisine.journaldesfemmes.fr':'Journal des Femmes', 'recipetineats.com':'RecipeTin Eats', 'cuisineaz.com':'Cuisine AZ', 'espace-recettes.fr':'Espace Recettes', 'cuisineactuelle.fr':'Cuisine Actuelle' };
// « Vérifiée » : recette recopiée depuis sa page d'origine et contrôlée (ligne « 📌 Recette … » de la description).
function sourceInfo(r){
  let host = '';
  try { host = r.url ? new URL(r.url).hostname.replace(/^www\./, '') : ''; } catch(e){}
  return { host, name: _SRC_NAMES[host] || host, ok: !!host && !r.gone && /📌\s*Recette/.test(r.desc || '') };
}
// gone : la page d'origine n'existe plus ; on renvoie vers les copies de web.archive.org.
const archiveUrl = (u)=> 'https://web.archive.org/web/2024/' + u;
function sourceTag(r){
  const s = sourceInfo(r);
  if (s.ok) return `<span class="tag tag-src">✅ Source vérifiée · ${esc(s.name)}</span>`;
  if (s.host) return `<span class="tag">${r.gone ? '🗄️' : '🔗'} ${esc(s.name)}</span>`;
  const o = adaptedFrom(r);
  if (o) return `<button class="tag tag-from" data-id="${esc(String(o.id))}">↪️ Adaptée de « ${esc(o.t)} »</button>`;
  return noSource(r) ? '<button class="tag tag-nosrc" title="Trier les recettes sans source">❔ Sans source</button>' : '';
}
// from : adaptation (Airfryer, Thermomix…) d'une autre recette de l'appli.
const adaptedFrom = (r)=> r.from ? recipeById(r.from) : null;
// Recette fournie avec l'appli, sans page d'origine connue. Tes propres recettes ne sont jamais concernées.
function noSource(r){ return !r.url && !adaptedFrom(r) && !imports.some(x => String(x.id) === String(r.id)); }
// Passe après les autres dans les suggestions, sauf si tu l'as gardée, cuisinée ou mise en favori.
function backSeat(r){ return noSource(r) && !triKept.has(String(r.id)) && !favs.has(r.id) && !cookedInfo(r) ? 1 : 0; }
