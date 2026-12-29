#!/usr/bin/env python3
"""Verrou des photos : www/data/photos-lock.json retient la photo choisie pour chaque recette.

  python3 scripts/photos_lock.py            contrôle (fait échouer la construction si une photo verrouillée a changé)
  python3 scripts/photos_lock.py --add      verrouille les photos des nouvelles recettes, sans toucher aux autres
  python3 scripts/photos_lock.py --change ID [ID…]   accepte volontairement la nouvelle photo de ces recettes

L'appli applique aussi le verrou : une synchronisation de recipes.json ne peut pas remplacer une photo.
Une photo mise à la main sur le téléphone reste prioritaire.
"""
import json, os, sys
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
LOCK = os.path.join(W, 'data', 'photos-lock.json')
load = lambda n: json.load(open(os.path.join(W, 'data', n), encoding='utf8'))

def main(a):
    base, extra = load('recipes.json')['recipes'], load('recipes-extra.json')
    lock = json.load(open(LOCK, encoding='utf8')) if os.path.exists(LOCK) else {}
    gone = {str(i) for i in extra.get('delete', [])}
    own = {str(r['id']): r.get('img') or '' for r in base if str(r['id']) not in gone}
    ours = {}                                                    # photos écrites dans recipes-extra.json
    for o in extra.get('overrides', []):
        if 'img' in o and str(o['id']) in own: ours[str(o['id'])] = o['img'] or ''
    for r in extra.get('recipes', []):
        if str(r['id']) not in own: ours[str(r['id'])] = r.get('img') or ''
    now = {**own, **ours}
    if a[:1] == ['--change']:
        for i in a[1:]:
            if i not in now: sys.exit(f'Recette inconnue : {i}')
            print(i, ':', lock.get(i), '→', now[i])
            if now[i]: lock[i] = now[i]
            else: lock.pop(i, None)
    elif a == ['--add']:
        new = [i for i, u in now.items() if u and i not in lock]
        lock.update({i: now[i] for i in new}); print(len(new), 'photos ajoutées au verrou')
    elif a: sys.exit(__doc__)
    if a:
        with open(LOCK, 'w', encoding='utf8') as f: json.dump(dict(sorted(lock.items())), f, ensure_ascii=False, indent=0)
    bad = [(i, u, ours[i]) for i, u in lock.items() if i in ours and ours[i] != u]
    lost = [(i, u) for i, u in lock.items() if not u.startswith(('http', 'data:')) and not os.path.exists(os.path.join(W, u))]
    kept = [i for i, u in lock.items() if i in own and i not in ours and own[i] != u]
    print(f'{len(lock)} photos verrouillées, {len(kept)} rétablies malgré la synchronisation, {sum(1 for i, u in now.items() if u and i not in lock)} pas encore verrouillées')
    for i, u, v in bad: print(f'::error::photo verrouillée modifiée : {i}\n   avant {u}\n   après {v or "(vide)"}')
    for i, u in lost: print(f'::error::fichier de photo disparu : {i} {u}')
    return 1 if bad or lost else 0
sys.exit(main(sys.argv[1:]))
