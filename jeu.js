// GeoPainter. Copyright (C) 2026 elias75015. SPDX-License-Identifier: AGPL-3.0-or-later
{
const SECS = 30, TOURS = 10, PAUSE = 30; // PAUSE : passage automatique au tableau suivant, en duel
const PRIX = [200, 400], PRES = 25, PORTEE = 1200;

/* Points d'un tableau : la distance d'abord, puis le temps, puis les indices. */
const parDistance = km => 1000 * Math.exp(-Math.max(0, km - PRES) / PORTEE);
function points(km, ms, h){
  if (km == null) return 0;
  const reste = Math.max(0, Math.min(1, 1 - ms / (SECS*1000)));
  return Math.max(0, Math.round(parDistance(km) * (.6 + .4*reste)) - (h & 1 ? PRIX[0] : 0) - (h & 2 ? PRIX[1] : 0));
}
function km(la, lo, t){
  const r = Math.PI/180, s = Math.sin((t.la - la)*r/2)**2 + Math.cos(la*r)*Math.cos(t.la*r)*Math.sin((t.lo - lo)*r/2)**2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const nb = n => Math.round(n).toLocaleString('fr-FR');
const dist = d => d == null ? 'Pas de repère' : d < 1 ? 'Moins de 1 km' : nb(d) + ' km';
// Les tableaux viennent directement de Wikimedia Commons : miniature à une largeur standard, ou fichier d'origine s'il est plus petit.
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/';
const fichier = t => COMMONS + t.h + '/' + encodeURIComponent(t.f.replace(/ /g, '_'));
const image = (t, l = 960) => { const n = encodeURIComponent(t.f.replace(/ /g, '_')), tif = /\.tiff?$/i.test(t.f); return `${COMMONS}thumb/${t.h}/${n}/${tif ? 'lossy-page1-' : ''}${l}px-${n}${tif ? '.jpg' : ''}`; };
// Commons refuse une miniature plus large que l'original : dans ce cas, on prend l'original
document.addEventListener('error', e => { const i = e.target, o = i.dataset?.o; if (i.tagName === 'IMG' && o && i.src !== o) i.src = o; }, true);
const lieu = t => t.p + (t.c && t.c !== t.p ? ', ' + t.c : '');
const boite = {lit(k, d){ try { return JSON.parse(localStorage.getItem('geopainter-' + k)) ?? d; } catch { return d; } }, met(k, v){ try { localStorage.setItem('geopainter-' + k, JSON.stringify(v)); } catch {} }};
const melange = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

let T = [], parId = new Map(), S = {vue:'accueil'}, carte, moi = null, traces, tic = 0;
const VUES = ['accueil', 'net', 'jeu', 'fin', 'coll'];
function montre(v){ S.vue = v; for (const x of VUES) $(x).hidden = x !== v; loupe(false); scrollTo(0, 0); }

/* ---------- sources ---------- */
const wd = 'https://www.wikidata.org/wiki/';
function sources(t){
  const l = [[wd + t.id + '#P180', 'Source du lieu'], [wd + t.pq + '#P625', 'Source des coordonnées']];
  if (t.w) l.push([t.w, 'Article Wikipédia']);
  if (t.m) l.push([t.m, 'Notice de référence']);
  l.push(['https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(t.f.replace(/ /g, '_')), 'Image']);
  return l.filter(x => /^https?:\/\//.test(x[0])).map(([u, n]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join('');
}

/* ---------- tirage : techniques choisies, continents équilibrés, jamais deux fois le même artiste ---------- */
const ANONYME = 'Artiste inconnu'; // pas d'indice à vendre dans ce cas
const TECHN = {e:'Estampe', g:'Gravure', d:'Dessin', t:'Tapisserie'}; // t.k ; absent pour une peinture
const techn = () => { const v = boite.lit('techn', {}); return Object.fromEntries(Object.keys(TECHN).map(k => [k, v?.[k] !== false])); };
// t.z : EU Europe, AS Asie, AF Afrique subsaharienne, AN Afrique du Nord, NA Amérique du Nord, SA Amérique latine, OC Océanie
const ZONES = ['EU', 'EU', 'AS', 'AS', 'AF', 'AN', 'NA', 'SA', 'OC'], AUTRES = 4; // AUTRES : au plus 4 œuvres par partie qui ne sont pas des peintures
const ecartes = () => { const l = boite.lit('ecartes', []); return Array.isArray(l) ? l.filter(x => parId.has(x)).slice(0, T.length - 100) : []; };
function ecarte(id){ const l = ecartes(); boite.met('ecartes', l.includes(id) ? l.filter(x => x !== id) : [...l, id]); boutonEcarte(id); }
const boutonEcarte = id => { $('ecarte').textContent = ecartes().includes(id) ? 'Tableau écarté. Annuler' : 'Écarter ce tableau du jeu'; $('ecarte').onclick = () => ecarte(id); };
function tirage(){
  const vus = boite.lit('vus', []), non = ecartes(), tk = techn(), J = T.filter(t => !non.includes(t.id) && (!t.k || tk[t.k])), pays = {}, pris = [], cp = {}, ck = {}, ca = new Set(); let autres = 0;
  for (const t of J) pays[t.c] = (pays[t.c] || 0) + 1;
  const sac = J.map(t => [Math.random() ** (Math.sqrt(pays[t.c])) - (vus.includes(t.id) ? 1 : 0), t]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  const prend = (z, max) => {
    const t = sac.find(t => (!z || t.z === z) && !pris.includes(t) && (cp[t.c] || 0) < max && (t.a === ANONYME || !ca.has(t.a)) && (!t.k || autres < AUTRES && (ck[t.k] || 0) < 2)); if (!t) return;
    pris.push(t); ca.add(t.a); cp[t.c] = (cp[t.c] || 0) + 1; if (t.k) { autres++; ck[t.k] = (ck[t.k] || 0) + 1; }
  };
  for (const z of melange([...ZONES, melange([...new Set(ZONES)])[0]])) prend(z, 2);
  for (let i = 0; pris.length < TOURS && i < 3*TOURS; i++) prend('', i < TOURS ? 2 : 9);
  return melange(pris).map(t => t.id);
}
const retiens = ids => boite.met('vus', [...ids, ...boite.lit('vus', []).filter(x => !ids.includes(x))].slice(0, Math.floor(T.length * .6)));

/* ---------- carte ---------- */
const epingle = (c, cote) => L.divIcon({className:'pin', iconSize:[30, 40], iconAnchor:[15, 39], html:`<svg viewBox="0 0 30 40" width="30" height="40"><path d="M15 39C12 29 2 24 2 14a13 13 0 0 1 26 0c0 10-10 15-13 25Z" fill="${c}" stroke="#fff" stroke-width="2"/>${cote ? '<path d="M15 6.5l2.3 4.9 5.2.6-3.9 3.6 1 5.3-4.6-2.6-4.6 2.6 1-5.3L7.500 12l5.2-.6z" fill="#fff"/>' : '<circle cx="15" cy="14" r="4.500" fill="#fff"/>'}</svg>`});
const COUL = ['#1f4fd1', '#c2410c'], VRAI = '#0d6b52';
let fond;
function ouvreCarte(){
  if (carte) return carte.invalidateSize();
  carte = L.map('carte', {zoomControl:false, minZoom:.5, zoomSnap:.5, maxZoom:12, worldCopyJump:true, maxBounds:[[-85, -Infinity], [85, Infinity]], maxBoundsViscosity:1, attributionControl:true});
  carte.attributionControl.setPrefix(false); L.control.zoom({position:'topright', zoomInTitle:'Zoomer', zoomOutTitle:'Dézoomer'}).addTo(carte);
  fond.addTo(carte); traces = L.layerGroup().addTo(carte);
  carte.on('click', e => { const r = S.r; if (!r || r.fini || r.envoye) return; pose(e.latlng); });
  new ResizeObserver(() => carte.invalidateSize({pan:false})).observe($('carte'));
}
function pose(p){
  const r = S.r; r.la = p.lat; r.lo = ((p.lng + 180) % 360 + 360) % 360 - 180;
  if (moi) moi.setLatLng(p); else { moi = L.marker(p, {icon:epingle(COUL[N ? N.moi : 0]), draggable:true, keyboard:false}).addTo(traces); moi.on('dragend', () => { if (S.r === r && !r.fini && !r.envoye) pose(moi.getLatLng()); }); }
  $('valider').disabled = false; $('valider').textContent = 'Valider'; gardeTour();
}
function vueMonde(){ traces.clearLayers(); moi = null; carte.setView([28, 12], carte.getSize().x > 700 ? 2 : 1, {animate:false}); }
// reps : [{la, lo, km, nom, i}], tracées vers le vrai lieu
function corrige(t, reps){
  traces.clearLayers(); moi = null; const pts = [[t.la, t.lo]];
  L.marker([t.la, t.lo], {icon:epingle(VRAI, true), zIndexOffset:1000, interactive:false}).addTo(traces);
  for (const p of reps) {
    if (p.la == null) continue;
    let lo = p.lo; if (lo - t.lo > 180) lo -= 360; if (lo - t.lo < -180) lo += 360;
    pts.push([p.la, lo]); L.polyline([[p.la, lo], [t.la, t.lo]], {color:COUL[p.i], weight:3, dashArray:'6 7', interactive:false}).addTo(traces);
    const m = L.marker([p.la, lo], {icon:epingle(COUL[p.i]), interactive:false}).addTo(traces);
    if (p.nom) m.bindTooltip(esc(p.nom), {permanent:true, direction:'top', offset:[0, -36], className:'nom'});
  }
  carte.invalidateSize({pan:false}); carte.fitBounds(L.latLngBounds(pts), {padding:[46, 50], maxZoom:7, animate:false});
}

/* ---------- un tableau : commun au solo et au duel ---------- */
const cleTour = () => N ? [N.code, N.s.n, N.s.i].join() : 'solo';
const gardeTour = () => { const r = S.r; try { sessionStorage.setItem('geopainter-tour', JSON.stringify({k:cleTour(), id:r.t.id, fin:r.fin, la:r.la, lo:r.lo, h:r.h})); } catch {} };
function litTour(id){ try { const x = JSON.parse(sessionStorage.getItem('geopainter-tour')); return x && x.k === cleTour() && x.id === id && x.fin ? x : null; } catch { return null; } }
function ouvreTour(id, indices){
  const t = parId.get(id), r = S.r = {t, h:0, la:null, lo:null, fin:0, fini:false, indices};
  montre('jeu'); ouvreCarte(); vueMonde(); entete();
  $('ctl').hidden = false; $('rep').hidden = true; $('msg').textContent = ''; $('indices').hidden = !indices; peintIndices();
  $('valider').disabled = true; $('valider').textContent = 'Place ton repère sur la carte';
  const im = $('img'); im.style.visibility = 'hidden'; $('imgE').hidden = false; $('imgE').textContent = 'Chargement du tableau…';
  const vieux = litTour(id); clearInterval(tic); horloge();
  // le chrono part quand le tableau est visible, ou après une attente de 8 s en duel et 20 s en solo
  const part = ok => { if (S.r !== r || r.fin) return; r.fin = vieux?.fin || Date.now() + SECS*1000; if (vieux) { r.h = indices ? vieux.h : 0; peintIndices(); if (vieux.la != null) pose({lat:vieux.la, lng:vieux.lo}); } gardeTour(); tic = setInterval(horloge, 100); if (!ok) $('imgE').textContent = 'Le tableau tarde à arriver…'; };
  im.onload = () => { if (S.r !== r) return; im.style.visibility = ''; $('imgE').hidden = true; part(true); };
  im.onerror = () => {
    if (S.r !== r || r.fini) return;
    if (!r.repli && !/\.tiff?$/i.test(t.f)) { r.repli = true; im.src = fichier(t); return; }
    if (!N && !r.fin && (S.echecs = (S.echecs || 0) + 1) <= 5) { const autre = tirage().find(x => !S.ids.includes(x)); if (autre) { S.ids[S.i] = autre; return ouvreTour(autre, indices); } }
    $('imgE').textContent = 'Le tableau n’a pas pu être chargé. Vérifie ta connexion.'; part(true);
  };
  im.src = image(t); setTimeout(part, N ? 8000 : 20000, false);
}
function horloge(){
  const r = S.r; if (!r) return; const reste = !r.fin ? SECS*1000 : r.fini || r.envoye ? SECS*1000 - (r.ms ?? SECS*1000) : Math.max(0, r.fin - Date.now());
  $('sec').textContent = Math.ceil(reste/1000); $('fil').firstElementChild.style.transform = `scaleX(${reste/SECS/1000})`;
  $('barre').classList.toggle('vite', !r.fini && !r.envoye && reste <= 10000);
  if (r.fin && !r.fini && !r.envoye && reste <= 0) valide();
}
function peintIndices(){
  const {t, h} = S.r, bouton = (b, bit, nom, val, prix) => { b.className = h & bit ? 'vu' : ''; b.disabled = !!(h & bit) || !!S.r.envoye; b.innerHTML = h & bit ? `<small>${nom}</small>${esc(val)}` : `${nom}<small>−${prix} points</small>`; };
  if (t.a === ANONYME) { $('h1').className = 'vu'; $('h1').disabled = true; $('h1').innerHTML = '<small>Artiste</small>Inconnu'; } else bouton($('h1'), 1, 'Artiste', t.a, PRIX[0]); bouton($('h2'), 2, t.y ? 'Titre et date' : 'Titre', t.t + (t.y ? `, ${t.y}` : ''), PRIX[1]);
}
function indice(bit){ const r = S.r; if (!r || r.fini || r.envoye || !r.indices || !r.fin) return; r.h |= bit; peintIndices(); gardeTour(); }
function valide(){
  const r = S.r; if (!r || r.fini || r.envoye || !r.fin) return;
  r.ms = Math.min(SECS*1000, Math.max(0, SECS*1000 - (r.fin - Date.now()))); loupe(false);
  if (N) { r.envoye = true; clearInterval(tic); horloge(); peintIndices(); $('valider').disabled = true; if (moi) moi.dragging.disable(); attendAutre(); return faire({t:'rep', la:r.la, lo:r.lo, ms:Math.round(r.ms), h:r.h}); }
  r.km = r.la == null ? null : km(r.la, r.lo, r.t); r.pts = points(r.km, r.ms, r.h); r.fini = true; clearInterval(tic);
  S.res.push({id:r.t.id, la:r.la, lo:r.lo, km:r.km, ms:r.ms, h:r.h, pts:r.pts}); revele(r.t, [{...S.res[S.i], i:0}]);
}
const detail = x => x.km == null ? 'Aucun repère posé' : `${dist(x.km)} en ${Math.max(1, Math.round(x.ms/1000))} s` + (x.h ? `, ${[x.h & 1 ? 'peintre' : '', x.h & 2 ? 'titre' : ''].filter(Boolean).join(' et ')} demandé${x.h === 3 ? 's' : ''}` : '');
function revele(t, reps){
  $('ctl').hidden = true; $('rep').hidden = false; $('bas').scrollTop = 0; entete(); horloge();
  $('gain').innerHTML = reps.map(x => `<div>${x.nom ? esc(x.nom) + '<br>' : ''}<b>+${nb(x.pts)}</b><br>${detail(x)}</div>`).join('');
  $('rT').textContent = lieu(t); $('rL').textContent = `« ${t.t} », ${t.a}${t.y ? `, ${t.y}` : ''}${t.k ? ` (${TECHN[t.k].toLowerCase()})` : ''}`; $('rS').innerHTML = sources(t); boutonEcarte(t.id);
  $('suite').disabled = false; $('suite').textContent = (N ? N.s.i : S.i) + 1 < TOURS ? 'Tableau suivant' : 'Voir le résultat';
  corrige(t, reps); const ids = N ? N.s.ids : S.ids, n = ids[(N ? N.s.i : S.i) + 1]; if (n) new Image().src = image(parId.get(n));
}
function entete(){
  const i = N ? N.s.i : S.i; $('vs').hidden = !N;
  if (N) { $('pts').textContent = `${i + 1}/${TOURS}`; $('vs').innerHTML = N.s.noms.map((n, j) => `<span>${esc(n)} : ${nb(total(j))}</span>`).join(''); }
  else $('pts').textContent = `${i + 1}/${TOURS} · ${nb(S.res.reduce((a, x) => a + x.pts, 0))}`;
}
function loupe(oui){ const d = $('loupe'); if (!oui) { d.classList.remove('grand'); if (d.open) d.close(); return; } if ($('img').style.visibility) return; d.firstElementChild.src = $('img').src; d.classList.remove('grand'); d.showModal(); }

/* ---------- solo ---------- */
function solo(){ N = null; const ids = tirage(); retiens(ids); S = {vue:'jeu', ids, i:0, res:[], ind:$('avecInd').checked}; try { sessionStorage.removeItem('geopainter-tour'); } catch {} ouvreTour(ids[0], S.ind); }
function suite(){ if (N) return pret(); if (++S.i < TOURS) ouvreTour(S.ids[S.i], S.ind); else finSolo(); }
function finSolo(){
  clearInterval(tic); S.r = null; montre('fin'); const s = S.res.reduce((a, x) => a + x.pts, 0), k = S.ind ? 'avec' : 'sans', rec = boite.lit('record', {}), mieux = !S.note && s > (rec[k] || 0);
  if (mieux) { rec[k] = s; boite.met('record', rec); } S.note = true;
  $('score').textContent = nb(s); $('finT').textContent = `sur 10 000 points${S.ind ? '' : ', sans indices'}.${mieux ? ' Nouveau record !' : ` Ton record : ${nb(rec[k] || 0)}.`}`;
  $('encore').disabled = false; $('encore').textContent = 'Rejouer'; $('copie').textContent = 'Copier mon score';
  $('bilan').innerHTML = S.res.map(x => ligne(parId.get(x.id), `<em>${nb(x.pts)}<small>${dist(x.km)}</small></em>`)).join('');
}
const ligne = (t, droite = '') => `<li><img src="${image(t, 250)}" alt="" loading="lazy" data-o="${fichier(t)}"><div><b>${esc(t.t)}</b><span>${esc(t.a)}${t.y ? ', ' + esc(t.y) : ''}${t.k ? ' (' + TECHN[t.k].toLowerCase() + ')' : ''}</span><span>${esc(lieu(t))}</span><div class="src">${sources(t)}</div></div>${droite}</li>`;

/* ---------- accueil et collection ---------- */
function accueil(){
  clearInterval(tic); N = null; S = {vue:'accueil'}; montre('accueil'); const r = boite.lit('record', {});
  $('record').textContent = r.avec || r.sans ? 'Record : ' + [r.avec ? `${nb(r.avec)} avec indices` : '', r.sans ? `${nb(r.sans)} sans indices` : ''].filter(Boolean).join(', ') + '.' : ''; offreReprise();
}
let montres = 0, filtre = [];
const plat = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function collection(){ S = {vue:'coll'}; montre('coll'); $('collT').textContent = `${nb(T.length)} œuvres`; $('cherche').value = ''; cherche(); const e = ecartes(); $('copieE').hidden = !e.length; $('copieE').textContent = `Copier les ${e.length} tableaux écartés`; $('copieE').onclick = () => copie($('copieE'), e.map(x => { const t = parId.get(x); return `${t.id} ${t.a}, ${t.t}`; }).join('\n'), 'Liste copiée'); }
function cherche(){ const q = plat($('cherche').value).trim(); filtre = T.filter(t => !q || plat([t.t, t.a, t.p, t.c, t.y, TECHN[t.k] || 'Peinture'].join(' ')).includes(q)); montres = 0; $('collL').innerHTML = ''; $('collN').textContent = `${nb(filtre.length)} tableau${filtre.length > 1 ? 'x' : ''}`; encoreColl(); }
function encoreColl(){ $('collL').insertAdjacentHTML('beforeend', filtre.slice(montres, montres += 40).map(t => ligne(t)).join('')); $('plus').hidden = montres >= filtre.length; }

/* ---------- duel ----------
   Même principe que « Deux maillots, un joueur » : l'hôte tient l'état officiel N.s et le diffuse en entier
   à chaque changement ; l'invité renvoie sa dernière action, numérotée. Une coupure se répare toute seule. */
let N = null, minuteur = 0;
const LETTRES = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE_N = 8;
const jeton = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => LETTRES[x % LETTRES.length]).join('');
const joli = c => c.slice(0, 4) + '-' + c.slice(4), litCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''), bonCode = c => c.length === CODE_N && [...c].every(x => LETTRES.includes(x));
const codeUrl = () => { const c = litCode(location.hash.match(/^#duel-([A-Za-z0-9-]{8,9})$/)?.[1] || ''); return bonCode(c) ? c : ''; };
const ancre = h => { try { history.replaceState(null, '', h || location.pathname + location.search); } catch {} };
const propre = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);
const pid = boite.lit('pid', null) || jeton(16); boite.met('pid', pid);
const adresse = code => location.href.split('#')[0] + '#duel-' + code;
const total = j => N.s.res.reduce((a, x) => a + (x[j]?.pts || 0), 0);
const autre = () => N.s.noms[1 - N.moi] || 'ton ami';
function etat(t, err){ $('etat').textContent = t; $('etat').classList.toggle('err', !!err); }

/* Relais MQTT publics, en WebSocket chiffré, comme « Deux maillots ». On parle à tous à la fois : un seul suffit.
   Tout y passe chiffré (AES-GCM). La clé et l'adresse du duel viennent du code d'invitation, qui n'est jamais envoyé.
   Un message illisible, trop gros ou rejoué est ignoré. */
const RELAIS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
async function coffre(code){
  const te = new TextEncoder(), base = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:te.encode('geopainter/1'), iterations:250000}, base, 384));
  const cle = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), vus = new Map();
  return {
    sujet:'geopainter/1/' + [...bits.slice(32)].map(x => x.toString(16).padStart(2, '0')).join(''),
    async ferme(o, ou){ const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:te.encode(ou)}, cle, te.encode(JSON.stringify(o)))), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return r; },
    async ouvre(brut, ou){
      if (brut.length < 30 || brut.length > 20000) return null;
      try {
        const u = new Uint8Array(brut), m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM', iv:u.slice(0, 12), additionalData:te.encode(ou)}, cle, u.slice(12))));
        if (!m || typeof m.sid !== 'string' || !Number.isInteger(m.n) || !m.o || typeof m.o !== 'object') return null;
        if (m.n <= (vus.get(m.sid) || 0) || !vus.has(m.sid) && vus.size > 200) return null;
        vus.set(m.sid, m.n); return m;
      } catch { return null; }
    }
  };
}
async function salle(code, hote, recoit, statut){
  if (!window.mqtt) await new Promise((ok, non) => { const s = document.createElement('script'); s.src = 'mqtt.min.js'; s.onload = ok; s.onerror = () => non(Error('script')); document.head.append(s); });
  const C = await coffre(code), moi_ = C.sujet + (hote ? '/h' : '/g'), lui = C.sujet + (hote ? '/g' : '/h'), sid = jeton(12);
  let sortie = null, n = 0, entendu = 0, de = '', dernier = '', relie = false;
  const envoi = async () => { if (!sortie) return; const t = await C.ferme({sid, n:++n, o:sortie}, moi_); for (const c of liens) if (c.connected) c.publish(moi_, t); };
  const liens = RELAIS.map(url => {
    const c = window.mqtt.connect(url, {clientId:'gp-' + jeton(16), clean:true, keepalive:30, connectTimeout:8000, reconnectPeriod:2500});
    c.on('connect', () => { if (!relie) { relie = true; statut(hote ? 'En attente de ton ami…' : 'Connexion au duel…'); } c.subscribe(lui, envoi); });
    c.on('error', () => {});
    c.on('message', async (_, brut) => {
      const m = await C.ouvre(brut, lui); if (!m) return;
      if (hote && N?.s.g && m.o.pid !== N.s.g) return; // un troisième joueur : ignoré
      const retour = m.sid !== de || !entendu, t = JSON.stringify(m.o); de = m.sid; entendu = Date.now();
      if (retour) envoi(); if (retour || t !== dernier) { dernier = t; recoit(m.o); }
    });
    return c;
  });
  const pouls = setInterval(() => { envoi(); if (entendu && Date.now() - entendu > 14000) { entendu = 0; recoit(null); } }, 4000);
  const lent = setTimeout(() => { if (!relie) statut('Connexion difficile. Vérifie ton réseau, l’essai continue…', true); }, 9000);
  const reveil = () => { if (!document.hidden) { for (const c of liens) if (!c.connected) c.reconnect(); envoi(); } };
  document.addEventListener('visibilitychange', reveil);
  return {met:o => { sortie = o; envoi(); }, ferme:() => { clearInterval(pouls); clearTimeout(lent); document.removeEventListener('visibilitychange', reveil); liens.forEach(c => c.end(true)); }};
}
function salon(code){
  clearInterval(tic); S = {vue:'net'}; montre('net'); $('prep').hidden = false; $('attente').hidden = $('code').hidden = true; $('netL').hidden = false;
  $('netT').textContent = code ? 'Rejoins le duel' : 'Mode duel'; $('nom').value = boite.lit('nom', ''); $('recu').value = code ? joli(code) : ''; etat('');
  $('indDuel').checked = boite.lit('ind', true); $('indDuelL').hidden = $('avDuel').hidden = !!code; $('creer').hidden = !!code; $('rejoindre').className = code ? 'b1' : 'b2';
}
async function connecte(hote, code, garde){
  const nom = propre($('nom').value) || garde?.nom || (hote ? 'Joueur 1' : 'Joueur 2'); boite.met('nom', nom); N?.lien?.ferme();
  const ici = N = {hote, moi:hote ? 0 : 1, code, nom, k:0, a:null, s:garde?.s || {n:0, ph:'attente', k:0, g:'', noms:[nom, ''], ind:$('indDuel').checked ? 1 : 0, ids:[], i:0, f:[null, null], res:[], ok:[0, 0]}};
  ancre('#duel-' + code); $('prep').hidden = true; $('attente').hidden = !hote; $('code').hidden = false; $('code').textContent = joli(code); $('netL').hidden = true;
  $('netT').textContent = hote ? 'Envoie ce code à ton ami' : 'Duel'; $('lien').textContent = adresse(code); $('partage').textContent = navigator.share ? 'Partager le lien' : 'Copier le lien'; etat(hote ? 'En attente de ton ami…' : 'Connexion au duel…');
  try {
    const l = await salle(code, hote, m => { if (N !== ici) return; try { m ? recu(m) : absent(true); } catch (e) { console.warn('message ignoré', e); } }, (t, e) => { if (N === ici) { etat(t, e); } });
    if (N !== ici) return l.ferme(); N.lien = l; envoie(); if (hote && N.s.ph !== 'attente') change();
    if (!hote) setTimeout(() => { if (N === ici && !N.vu) etat('Personne avec ce code pour l’instant. Vérifie-le, ou attends que ton ami ouvre le duel.', true); }, 9000);
  } catch { if (N !== ici) return; N = null; salon(hote ? '' : code); etat('Impossible de lancer la connexion. Recharge la page et réessaie.', true); }
}
const envoie = () => N.lien?.met(N.hote ? {hote:1, pid, s:N.s} : {pid, n:N.nom, a:N.a});
const gardeDuel = () => boite.met('duel', {hote:N.hote, code:N.code, nom:N.nom, s:N.hote ? N.s : null, le:Date.now()});
function offreReprise(){ const d = boite.lit('duel', null), b = $('reprise'); b.hidden = !(d && bonCode(d.code) && Date.now() - d.le < 72e5); if (!b.hidden) { b.textContent = `Reprendre le duel ${joli(d.code)}`; b.onclick = () => { salon(d.code); $('nom').value = d.nom; connecte(d.hote, d.code, d); }; } }
function quitteDuel(){ absent(false); clearTimeout(minuteur); N?.lien?.ferme(); N = null; boite.met('duel', null); ancre(''); accueil(); }
function absent(oui){ if (N) N.loin = oui; $('off').hidden = !oui || !N?.s.noms[1]; if (oui && N) $('off').textContent = `Connexion perdue avec ${autre()}. Le duel reprendra à son retour.`; }

// l'état vient du réseau : on ne garde que des valeurs attendues
const borne = (x, a, b) => Number.isFinite(+x) ? Math.min(b, Math.max(a, +x)) : a;
function saineRep(x, t){ if (!x || typeof x !== 'object') return null; const pos = Number.isFinite(x.la) && Number.isFinite(x.lo), la = pos ? borne(x.la, -90, 90) : null, lo = pos ? borne(x.lo, -180, 180) : null, ms = borne(x.ms, 0, SECS*1000), h = x.h & 3, d = pos ? km(la, lo, t) : null; return {la, lo, ms, h, km:d, pts:points(d, ms, h)}; }
function sain(s){
  if (!s || !['attente', 'jeu', 'vu', 'fin'].includes(s.ph)) return null; const l = x => Array.isArray(x) ? x : [], ids = l(s.ids).filter(x => parId.has(x)).slice(0, TOURS), i = borne(s.i | 0, 0, TOURS - 1);
  if (s.ph !== 'attente' && ids.length !== TOURS) return null; const res = l(s.res).slice(0, TOURS).map((x, j) => [0, 1].map(q => saineRep(l(x)[q], parId.get(ids[j]))));
  if (['vu', 'fin'].includes(s.ph) && res.length !== i + 1) return null;
  return {n:s.n | 0, ph:s.ph, k:borne(s.k | 0, 0, 1e9), g:String(s.g ?? '').slice(0, 20), noms:[propre(s.noms?.[0]) || 'Joueur 1', propre(s.noms?.[1]) || 'Joueur 2'], ind:s.ind ? 1 : 0, ids, i, f:[0, 1].map(q => l(s.f)[q] ? 1 : null), res, ok:[0, 1].map(q => l(s.ok)[q] ? 1 : 0)};
}
function recu(m){
  const s = N.s;
  if (N.hote) {
    const p = String(m.pid || '').slice(0, 20); if (!p) return;
    if (!s.g) { s.g = p; let n = propre(m.n) || 'Joueur 2'; if (n === N.nom) n = n.slice(0, 12) + ' 2'; s.noms = [N.nom, n]; nouvelle(); change(); }
    if (p !== s.g) return; if (N.loin) { absent(false); envoie(); }
    if (m.a && m.a.k > s.k) { s.k = m.a.k; agit(1, m.a); change(); }
  } else {
    const x = sain(m.s); if (!x) return; N.vu = true;
    if (x.g && x.g !== pid) { const c = N.code; N.lien?.ferme(); N = null; salon(c); return etat('Ce duel a déjà deux joueurs.', true); }
    absent(false); N.k = Math.max(N.k, x.k); N.s = x; if (x.ph !== 'attente') { gardeDuel(); vueDuel(); }
  }
}
function faire(a){ a.n = N.s.n; a.i = N.s.i; if (N.hote) { agit(0, a); change(); } else { N.a = {...a, k:++N.k}; envoie(); } }
function change(){ N.s = JSON.parse(JSON.stringify(N.s)); envoie(); gardeDuel(); vueDuel(); }
// règles, chez l'hôte seulement
function nouvelle(){ const s = N.s; clearTimeout(minuteur); Object.assign(s, {n:s.n + 1, ph:'jeu', ids:tirage(), i:0, f:[null, null], res:[], ok:[0, 0]}); }
function agit(q, a){
  const s = N.s; if (a.n !== s.n || a.i !== s.i) return;
  if (a.t === 'rep' && s.ph === 'jeu' && !s.f[q]) { s.f[q] = saineRep(a, parId.get(s.ids[s.i])); if (s.f[0] && s.f[1]) compte(); }
  else if (a.t === 'ok' && (s.ph === 'vu' || s.ph === 'fin')) { s.ok[q] = 1; if (s.ok[0] && s.ok[1]) avance(); }
}
function compte(){ const s = N.s; clearTimeout(minuteur); s.res.push(s.f); s.f = [null, null]; s.ok = [0, 0]; s.ph = 'vu'; }
function avance(){ const s = N.s; clearTimeout(minuteur); s.ok = [0, 0]; if (s.ph === 'fin') return nouvelle(); if (s.i + 1 >= TOURS) s.ph = 'fin'; else { s.i++; s.ph = 'jeu'; s.f = [null, null]; } }
function plusTard(ph, ms, f){ // tant que l'autre est absent, le duel attend
  clearTimeout(minuteur); const ici = N, i = N.s.i; minuteur = setTimeout(function essai(){ if (N !== ici || N.s.ph !== ph || N.s.i !== i) return; if (N.loin) { minuteur = setTimeout(essai, 2000); return; } f(); change(); }, ms);
}
// affichage
function vueDuel(){
  const s = N.s, pas = [s.n, s.i, s.ph].join(), neuf = N.pas !== pas; N.pas = pas;
  if (s.ph === 'jeu') {
    if (neuf) { if (N.hote) plusTard('jeu', SECS*1000 + 12000, compte); if (!s.i) retiens(s.ids); S = {vue:'jeu'}; ouvreTour(s.ids[s.i], !!s.ind); if (s.f[N.moi]) { S.r.envoye = true; S.r.fin = 1; clearInterval(tic); peintIndices(); } }
    if (S.r?.envoye) attendAutre(); else if (s.f[1 - N.moi]) $('msg').textContent = `${autre()} a répondu.`; entete();
  } else if (s.ph === 'vu') {
    if (neuf) { if (N.hote) plusTard('vu', PAUSE*1000, avance); clearInterval(tic); loupe(false); if (S.vue !== 'jeu') { S = {vue:'jeu'}; montre('jeu'); ouvreCarte(); } const t = parId.get(s.ids[s.i]), x = s.res[s.i]; $('img').src = image(t); $('img').style.visibility = ''; $('imgE').hidden = true; S.r = {t, fini:true, ms:x[N.moi]?.ms, fin:1};
      N.jusqua = Date.now() + PAUSE*1000; revele(t, x.map((y, q) => ({...(y || {la:null, km:null, pts:0, ms:0, h:0}), nom:s.noms[q], i:q}))); tic = setInterval(boutonPret, 500); } boutonPret();
  } else if (s.ph === 'fin') { if (neuf) finDuel(); boutonPret(); }
}
function attendAutre(){ $('valider').disabled = true; $('valider').textContent = `En attente de ${autre()}…`; $('msg').textContent = ''; }
function boutonPret(){
  if (!N) return; const s = N.s, f = s.ph === 'fin', b = f ? $('encore') : $('suite'), mien = s.ok[N.moi] || N.dit === N.pas, r = Math.max(0, Math.ceil((N.jusqua - Date.now())/1000)); b.disabled = !!mien;
  b.textContent = mien ? `En attente de ${autre()}…` : f ? (s.ok[1 - N.moi] ? `${autre()} veut sa revanche !` : 'Revanche') : (s.i + 1 < TOURS ? 'Tableau suivant' : 'Voir le résultat') + (r ? ` (${r})` : '');
}
function pret(){ if (N.dit === N.pas) return; N.dit = N.pas; faire({t:'ok'}); if (N) boutonPret(); }
function finDuel(){
  clearInterval(tic); S = {vue:'fin'}; montre('fin'); const s = N.s, a = total(N.moi), b = total(1 - N.moi);
  $('score').textContent = `${nb(a)} – ${nb(b)}`; $('score').style.fontSize = 'clamp(38px,11.5vw,96px)'; $('finT').textContent = a > b ? `Tu gagnes contre ${autre()} !` : a < b ? `${autre()} gagne cette fois.` : `Égalité avec ${autre()}.`; $('copie').textContent = 'Copier le score';
  $('bilan').innerHTML = s.res.map((x, i) => ligne(parId.get(s.ids[i]), `<em>${nb(x[N.moi]?.pts || 0)}<small>toi</small>${nb(x[1 - N.moi]?.pts || 0)}<small>${esc(autre())}</small></em>`)).join('');
}

/* ---------- branchements ---------- */
const clic = (id, f) => $(id).addEventListener('click', f);
async function copie(b, txt, ok){ try { await navigator.clipboard.writeText(txt); b.textContent = ok; } catch { b.textContent = 'Copie impossible ici'; } }
clic('solo', () => { $('score').style.fontSize = ''; solo(); }); clic('duel', () => salon()); clic('voirColl', collection); clic('collRet', accueil); clic('plus', encoreColl); $('cherche').addEventListener('input', cherche);
clic('netRet', () => N ? quitteDuel() : (ancre(''), accueil())); clic('creer', () => { boite.met('ind', $('indDuel').checked); connecte(true, jeton(CODE_N)); });
clic('rejoindre', () => { const c = litCode($('recu').value); bonCode(c) ? connecte(false, c) : etat('Le code compte 8 lettres ou chiffres, sans I, L, O, 0 ni 1.', true); });
for (const x of ['nom', 'recu']) $(x).addEventListener('keydown', e => { if (e.key === 'Enter') ($('recu').value ? $('rejoindre') : $('creer')).click(); });
clic('partage', async () => { const url = adresse(N.code); if (navigator.share) { try { await navigator.share({title:'GeoPainter', text:`Rejoins mon duel, code ${joli(N.code)}`, url}); } catch {} return; } copie($('partage'), url, 'Lien copié'); });
clic('h1', () => indice(1)); clic('h2', () => indice(2)); clic('valider', valide); clic('suite', suite); clic('toile', () => loupe(true));
clic('loupe', () => $('loupe').classList.contains('grand') ? loupe(false) : $('loupe').classList.add('grand'));
clic('encore', () => N ? pret() : solo()); clic('retour', () => N ? quitteDuel() : accueil());
clic('copie', () => copie($('copie'), N ? `GeoPainter : ${N.s.noms[0]} ${nb(total(0))} – ${nb(total(1))} ${N.s.noms[1]}` : `GeoPainter : ${nb(S.res.reduce((a, x) => a + x.pts, 0))} sur 10 000${S.ind ? '' : ', sans indices'}\n` + S.res.map(x => x.pts >= 700 ? '🟩' : x.pts >= 300 ? '🟨' : '🟥').join(''), 'Copié'));
clic('quitter', () => { const b = $('quitter'); if (!b.dataset.sur) { b.dataset.sur = 1; b.textContent = 'Quitter ?'; setTimeout(() => { delete b.dataset.sur; b.textContent = 'Quitter'; }, 3000); return; } delete b.dataset.sur; b.textContent = 'Quitter'; N ? quitteDuel() : accueil(); });
for (const d of document.querySelectorAll('.avance')) { // mêmes réglages en solo et en duel
  d.insertAdjacentHTML('beforeend', Object.entries({e:'Estampes', g:'Gravures', d:'Dessins', t:'Tapisseries'}).map(([k, n]) => `<label class="opt"><input type="checkbox" data-k="${k}"><span>${n}<small></small></span></label>`).join(''));
  d.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { boite.met('techn', {...techn(), [k]:e.target.checked}); peintTechn(); } });
}
function peintTechn(){ const v = techn(); for (const i of document.querySelectorAll('.avance input')) { i.checked = v[i.dataset.k]; i.nextElementSibling.lastElementChild.textContent = nb(T.filter(t => t.k === i.dataset.k).length) + ' dans la collection'; } }
$('avecInd').checked = boite.lit('ind', true); $('avecInd').addEventListener('change', e => boite.met('ind', e.target.checked));
document.addEventListener('keydown', e => { if (e.key === 'Enter' && S.vue === 'jeu' && !e.target.closest?.('button,a')) (S.r?.fini ? $('suite') : $('valider')).click(); });
addEventListener('hashchange', () => { const c = codeUrl(); if (T.length && c && c !== N?.code) { N?.lien?.ferme(); N = null; salon(c); } });
new MutationObserver(() => fond?.redraw()).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => fond?.redraw());

async function depart(){
  try {
    const [t, c, v] = await Promise.all(['tableaux.json', 'carte.json', 'villes.csv'].map(f => fetch(f).then(r => { if (!r.ok) throw Error(f); return f.endsWith('csv') ? r.text() : r.json(); })));
    T = t; parId = new Map(T.map(x => [x.id, x])); document.fonts?.load('500 12px Figtree').catch(() => {});
    fond = creerFond(c, v.trim().split('\n').slice(1).map(l => { const x = l.split(';'); return [x[0], +x[1], +x[2], +x[3]]; }));
  } catch (e) { console.error(e); $('charge').textContent = 'Les tableaux n’ont pas pu être chargés. Recharge la page.'; return; }
  $('salle').innerHTML = melange(T).slice(0, 5).map(t => `<img class="cadre" src="${image(t, 500)}" alt="" data-o="${fichier(t)}">`).join('');
  peintTechn();   $('voirColl').textContent = `Voir les ${nb(T.length)} œuvres et leurs sources`; $('charge').hidden = true; $('menu').hidden = false; accueil();
  const code = codeUrl(), d = boite.lit('duel', null);
  if (code) { if (d?.code === code && Date.now() - d.le < 72e5) $('reprise').onclick(); else salon(code); return; }
}
depart();
}
