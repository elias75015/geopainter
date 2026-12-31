// GeoPainter. Copyright (C) 2026 elias75015. SPDX-License-Identifier: AGPL-3.0-or-later
// Fond de carte dessiné dans la page : aucune tuile à télécharger. window.creerFond(donnees, villes) rend une couche Leaflet.
{
const lire = l => { let x = 0, y = 0; const o = []; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i+1]; o.push([x/500, y/500]); } return o; };
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const px = (la, lo, z) => { const s = 256 * 2**z, f = Math.sin(Math.max(-85, Math.min(85, la)) * Math.PI/180); return [(lo + 180)/360 * s, (.5 - Math.log((1+f)/(1-f)) / (4*Math.PI)) * s]; };

window.creerFond = (D, villes) => {
  const vt = (type, l) => geojsonvt({type:'FeatureCollection', features:l.map(c => ({type:'Feature', properties:null, geometry:{type, coordinates:type === 'Polygon' ? c.map(lire) : lire(c)}}))}, {maxZoom:12, indexMaxZoom:3, tolerance:4, buffer:80});
  const C = {terre:vt('Polygon', D.terre), lacs:vt('Polygon', D.lacs), front:vt('LineString', D.frontieres), fleuves:vt('LineString', D.fleuves), regions:vt('LineString', D.regions)};
  const seuil = [1e9, 1e9, 9e6, 5e6, 2e6, 7e5, 25e4, 9e4, 35e3, 0], noms = {}, mesure = document.createElement('canvas').getContext('2d');

  // placement des noms, calculé une fois par niveau de zoom pour que les tuiles voisines soient d'accord
  function places(z){
    if (noms[z]) return noms[z];
    const cases = new Map(), out = new Map(), cle = (x,y) => x + ',' + y;
    const essaie = (t, x, y, pays) => {
      mesure.font = pays ? '700 13px Figtree,sans-serif' : '500 12px Figtree,sans-serif';
      const w = mesure.measureText(t).width, b = pays ? [x - w/2 - 4, y - 9, x + w/2 + 4, y + 9] : [x - 5, y - 8, x + w + 9, y + 8], k = [];
      for (let i = Math.floor(b[0]/128); i <= Math.floor(b[2]/128); i++) for (let j = Math.floor(b[1]/128); j <= Math.floor(b[3]/128); j++) k.push(cle(i,j));
      for (const q of k) for (const o of cases.get(q) || []) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return;
      const l = {t, x, y, pays};
      for (const q of k) { if (!cases.has(q)) cases.set(q, []); cases.get(q).push(b); }
      for (let i = Math.floor(b[0]/256); i <= Math.floor(b[2]/256); i++) for (let j = Math.floor(b[1]/256); j <= Math.floor(b[3]/256); j++) { const q = cle(i,j); if (!out.has(q)) out.set(q, []); out.get(q).push(l); }
    };
    if (z > 1 && z < 8) for (const [n, lo, la, r] of D.pays) if (n && r <= z + 1) essaie(n, ...px(la, lo, z), true);
    const s = seuil[Math.min(z, 9)];
    for (const [n, la, lo, p] of villes) { if (p < s) break; essaie(n, ...px(la, lo, z), false); }
    return noms[z] = out;
  }

  const Fond = L.GridLayer.extend({createTile(c){
    const t = document.createElement('canvas'), d = Math.min(3, window.devicePixelRatio || 1), n = 2**c.z, x = ((c.x % n) + n) % n;
    t.width = t.height = 256*d; const g = t.getContext('2d'); g.scale(d, d);
    g.fillStyle = css('--mer'); g.fillRect(0, 0, 256, 256);
    if (c.y < 0 || c.y >= n) return t;
    const trace = k => { const q = C[k].getTile(c.z, x, c.y); if (!q) return false; g.beginPath(); for (const f of q.features) for (const r of f.geometry) r.forEach((p, i) => i ? g.lineTo(p[0]/16, p[1]/16) : g.moveTo(p[0]/16, p[1]/16)); return true; };
    const trait = (k, col, w, tirets = []) => { if (trace(k)) { g.strokeStyle = css(col); g.lineWidth = w; g.setLineDash(tirets); g.stroke(); g.setLineDash([]); } };
    g.lineJoin = 'round';
    if (trace('terre')) { g.fillStyle = css('--terre'); g.fill('evenodd'); }
    if (c.z >= 5) trait('regions', '--reg', 1);
    if (c.z >= 4) trait('fleuves', '--eau', c.z > 6 ? 1.8 : 1);
    if (c.z >= 3 && trace('lacs')) { g.fillStyle = css('--mer'); g.fill('evenodd'); }
    trait('terre', '--cote', .8); trait('front', '--front', c.z > 4 ? 1.5 : .9);
    // le tour de l'Antarctique et la ligne de date restent hors champ grâce à la marge des tuiles
    g.textBaseline = 'middle'; g.lineWidth = 3.5; g.strokeStyle = css('--halo');
    for (const l of places(c.z).get(x + ',' + c.y) || []) {
      const X = l.x - x*256, Y = l.y - c.y*256; g.fillStyle = css('--ville');
      if (l.pays) { g.font = '700 13px Figtree,sans-serif'; g.textAlign = 'center'; g.strokeText(l.t, X, Y); g.fillText(l.t, X, Y); }
      else { g.font = '500 12px Figtree,sans-serif'; g.textAlign = 'left'; g.beginPath(); g.arc(X, Y, 2.4, 0, 7); g.fill(); g.strokeText(l.t, X + 6, Y); g.fillText(l.t, X + 6, Y); }
    }
    return t;
  }});
  return new Fond({minZoom:0, minNativeZoom:1, maxZoom:12, attribution:'Natural Earth, GeoNames'});
};
}
