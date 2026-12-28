#!/usr/bin/env python3
"""Contrôle les photos et les liens sources des recettes et écrit un rapport Markdown.

Un lien n'est dit « mort » que si le site répond 404 ou 410, ou si son nom de domaine n'existe plus.
Un lien qui mène à un autre site, ou à l'accueil, est signalé à part : la page a souvent disparu.
Un refus (403, 429…) ou une panne passagère est compté à part : beaucoup de sites bloquent les robots.
Usage : python3 scripts/check_links.py rapport.md
"""
import collections, json, pathlib, socket, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'www' / 'data'
UA = 'Mozilla/5.0 (compatible; recettes-link-check/1.0)'


def load():
    base = json.loads((ROOT / 'recipes.json').read_text(encoding='utf-8'))['recipes']
    extra = json.loads((ROOT / 'recipes-extra.json').read_text(encoding='utf-8'))
    gone = set(map(str, extra.get('delete', []))) | set(map(str, extra.get('merged', {})))
    rec = {str(r['id']): dict(r) for r in base}
    for o in extra.get('overrides', []):
        if str(o['id']) in rec:
            rec[str(o['id'])].update(o)
    for r in extra.get('recipes', []):
        rec.setdefault(str(r['id']), r)
    return [r for i, r in rec.items() if i not in gone]


DEST = {}  # adresse redirigée -> page d'arrivée


def moved(a, b):
    """Vrai si on arrive sur un autre site, ou sur l'accueil alors qu'on demandait une page."""
    def site(host):
        return '.'.join((host or '').split('.')[-2:])
    if a.hostname == 'pin.it':  # lien court : il mène normalement à pinterest.com
        return 'pinterest.' not in (b.hostname or '')
    return site(a.hostname) != site(b.hostname) or (len(a.path) > 1 and b.path in ('', '/') and not b.query)


def probe(url):
    parts = urllib.parse.urlsplit(url)
    safe = urllib.parse.urlunsplit(parts._replace(path=urllib.parse.quote(parts.path, safe="/%:@!$&'()*+,;=~"),
                                                  query=urllib.parse.quote(parts.query, safe="/%:@!$&'()*+,;=~?"), fragment=''))
    try:
        socket.getaddrinfo(parts.hostname, 443)
    except socket.gaierror as e:
        return 'mort' if e.errno in (socket.EAI_NONAME, getattr(socket, 'EAI_NODATA', -5)) else 'incertain'
    except (OSError, UnicodeError):
        return 'incertain'
    try:
        req = urllib.request.Request(safe, headers={'User-Agent': UA, 'Accept': '*/*', 'Range': 'bytes=0-1023'})
        with urllib.request.urlopen(req, timeout=15) as res:
            res.read(1024)
            if moved(parts, urllib.parse.urlsplit(res.geturl())):
                DEST[url] = res.geturl()
                return 'redirigé'
            return 'ok'
    except urllib.error.HTTPError as e:
        return 'mort' if e.code in (404, 410) else 'ok' if e.code == 416 else 'incertain'
    except Exception:
        return 'incertain'


def check_host(urls):
    """Les adresses d'un même site sont testées l'une après l'autre, sans se presser."""
    out = {}
    for u in urls:
        out[u] = probe(u)
        time.sleep(0.15)
    return out


def main(dest):
    recs = load()
    uses = collections.defaultdict(list)
    for r in recs:
        for kind, key in (('photo', 'img'), ('source', 'url')):
            if kind == 'source' and r.get('gone'):  # disparition déjà connue de l'app
                continue
            u = str(r.get(key) or '').strip()
            if u.startswith('http'):
                uses[u].append((kind, r.get('t', ''), str(r['id'])))
    hosts = collections.defaultdict(list)
    for u in uses:
        hosts[urllib.parse.urlsplit(u).netloc].append(u)
    res = {}
    with ThreadPoolExecutor(24) as ex:
        for d in ex.map(check_host, sorted(hosts.values(), key=len, reverse=True)):
            res.update(d)
    count = collections.Counter(res.values())
    lines = [f"{len(uses)} adresses contrôlées : {count['ok']} bonnes, {count['mort']} mortes, "
             f"{count['redirigé']} redirigées ailleurs, "
             f"{count['incertain']} sans réponse claire (site qui bloque les robots ou panne passagère).", '']
    for state, kind, title in (('mort', 'photo', 'Photos disparues'), ('mort', 'source', 'Pages sources disparues'),
                               ('redirigé', 'photo', 'Photos redirigées ailleurs'),
                               ('redirigé', 'source', 'Pages sources redirigées ailleurs')):
        rows = [(t, i, u) for u in uses if res[u] == state for k, t, i in uses[u] if k == kind]
        lines += [f'## {title} ({len(rows)})', '']
        lines += [f"- {t.replace('|', ' ').strip()} (`{i}`) : <{u}>" + (f' → <{DEST[u]}>' if u in DEST else '') for t, i, u in sorted(rows)[:100]] or ['Aucune.']
        if len(rows) > 100:
            lines.append(f'- … et {len(rows) - 100} autres')
        lines.append('')
    hosts = collections.Counter(urllib.parse.urlsplit(u).netloc for u in uses
                                if res[u] == 'incertain' and any(k == 'photo' for k, _, _ in uses[u]))
    lines += [f'## Photos sans réponse claire, par site ({sum(hosts.values())})', '']
    lines += [f'- {h} : {n}' for h, n in hosts.most_common(40)] or ['Aucune.']
    lines += ['', 'Ces photos peuvent très bien s\'afficher dans l\'app : seul le robot est refusé.', '']
    pathlib.Path(dest).write_text('\n'.join(lines), encoding='utf-8')
    print(lines[0])


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'rapport-liens.md')
