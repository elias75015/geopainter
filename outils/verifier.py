#!/usr/bin/env python3
# GeoPainter. Copyright (C) 2026 elias75015. SPDX-License-Identifier: AGPL-3.0-or-later
"""Vérifie les images des tableaux auprès de Wikimedia Commons, depuis ton ordinateur.

    python3 outils/verifier.py

Demande la licence et la taille de chaque fichier (une vingtaine de requêtes), puis copie une vignette
de 250 px par tableau dans controle/, une à la fois. Rien n'est utilisé par le jeu : cela sert au contrôle à l'œil.
On peut l'arrêter et le relancer, il reprend où il en était. S'il est refusé, il attend le délai demandé, puis s'arrête.
"""
import json, pathlib, sys, time, urllib.error, urllib.parse, urllib.request

AGENT = 'GeoPainterBot/1.0 (https://elias75015.github.io)'
RACINE = pathlib.Path(__file__).resolve().parent.parent
SORTIE = RACINE / 'controle'

def lit(url, donnees=None):
    for essai in range(5):
        time.sleep(1)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, donnees, {'User-Agent': AGENT}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503): return None
            attente = e.headers.get('Retry-After', ''); attente = max(5, int(attente) if attente.isdigit() else 30) * (essai + 1)
            print(f'  Wikimedia demande d’attendre, pause de {attente} s'); time.sleep(attente)
    sys.exit('Wikimedia refuse les demandes pour le moment. Relance plus tard.')

def main():
    SORTIE.mkdir(exist_ok=True)
    tableaux = json.loads((RACINE / 'tableaux.json').read_text('utf-8')); infos = {}
    for i in range(0, len(tableaux), 50):
        lot = tableaux[i:i+50]
        q = dict(action='query', format='json', formatversion='2', prop='imageinfo', iiprop='size|extmetadata', iiextmetadatafilter='LicenseShortName', maxlag='5', titles='|'.join('File:' + t['f'] for t in lot))
        rep = json.loads(lit('https://commons.wikimedia.org/w/api.php', urllib.parse.urlencode(q).encode()) or '{}').get('query', {})
        noms = {n['from']: n['to'] for n in rep.get('normalized', [])}; pages = {p['title']: p for p in rep.get('pages', [])}
        for t in lot:
            titre = 'File:' + t['f']; info = (pages.get(noms.get(titre, titre), {}).get('imageinfo') or [None])[0]
            infos[t['id']] = {'largeur': info['width'], 'hauteur': info['height'], 'licence': info.get('extmetadata', {}).get('LicenseShortName', {}).get('value')} if info else None
        print(f'Licences : {min(i + 50, len(tableaux))}/{len(tableaux)}')
    (SORTIE / 'licences.json').write_text(json.dumps(infos, ensure_ascii=False, indent=0), 'utf-8')
    for k, t in enumerate(tableaux, 1):
        f = SORTIE / (t['id'] + '.jpg')
        if f.exists(): continue
        n = t['f'].replace(' ', '_'); u = urllib.parse.quote(n); tif = n.lower().endswith(('.tif', '.tiff'))
        d = lit(f"https://upload.wikimedia.org/wikipedia/commons/thumb/{t['h']}/{u}/{'lossy-page1-' if tif else ''}250px-{u}{'.jpg' if tif else ''}")
        if d: f.write_bytes(d)
        else: print('Introuvable :', t['id'], t['f'])
        if k % 25 == 0: print(f'Vignettes : {k}/{len(tableaux)}')
    print('Terminé. Envoie le dossier controle/ dans le dépôt pour le contrôle.')

if __name__ == '__main__': main()
