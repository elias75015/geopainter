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
function montre(v){ S.vue = v; for (const x of VUES) $(x).hidden = x !== v; loupe(false); scrollTo(0, 0); tcSync(); if (v === 'jeu') tcShut(); }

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
function tirage(tk = techn()){
  const vus = boite.lit('vus', []), non = ecartes(), J = T.filter(t => !non.includes(t.id) && (!t.k || tk[t.k])), pays = {}, pris = [], cp = {}, ck = {}, ca = new Set(); let autres = 0;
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
const COUL = ['#1f4fd1', '#c2410c', '#7c3aed', '#cf1f7a', '#8a6100', '#26303d'], VRAI = '#0d6b52';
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
  if (moi) moi.setLatLng(p); else { moi = L.marker(p, {icon:epingle(COUL[N ? N.moi : M ? monRang() : 0]), draggable:true, keyboard:false}).addTo(traces); moi.on('dragend', () => { if (S.r === r && !r.fini && !r.envoye) pose(moi.getLatLng()); }); }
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
    if (p.nom && reps.length < 4) m.bindTooltip(esc(p.nom), {permanent:true, direction:'top', offset:[0, -36], className:'nom'});
  }
  carte.invalidateSize({pan:false}); carte.fitBounds(L.latLngBounds(pts), {padding:[46, 50], maxZoom:7, animate:false});
}

/* ---------- un tableau : commun au solo, au duel et au salon ---------- */
const cleTour = () => N ? [N.code, N.s.n, N.s.i].join() : M ? [M.code, M.s.id, M.s.i].join() : 'solo';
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
    if (!N && !M && !r.fin && (S.echecs = (S.echecs || 0) + 1) <= 5) { const autre = tirage().find(x => !S.ids.includes(x)); if (autre) { S.ids[S.i] = autre; return ouvreTour(autre, indices); } }
    $('imgE').textContent = 'Le tableau n’a pas pu être chargé. Vérifie ta connexion.'; part(true);
  };
  im.src = image(t); setTimeout(part, N || M ? 8000 : 20000, false);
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
  if (N || M) { r.envoye = true; clearInterval(tic); horloge(); peintIndices(); $('valider').disabled = true; if (moi) moi.dragging.disable(); }
  if (M) { const d = x => x == null ? null : Math.round(x*1e4)/1e4; attendSalon(); return agis({rep:[d(r.la), d(r.lo), Math.round(r.ms), r.h]}); }
  if (N) { attendAutre(); return faire({t:'rep', la:r.la, lo:r.lo, ms:Math.round(r.ms), h:r.h}); }
  r.km = r.la == null ? null : km(r.la, r.lo, r.t); r.pts = points(r.km, r.ms, r.h); r.fini = true; clearInterval(tic);
  S.res.push({id:r.t.id, la:r.la, lo:r.lo, km:r.km, ms:r.ms, h:r.h, pts:r.pts}); revele(r.t, [{...S.res[S.i], i:0}]);
}
const detail = x => x.km == null ? 'Aucun repère posé' : `${dist(x.km)} en ${Math.max(1, Math.round(x.ms/1000))} s` + (x.h ? `, ${[x.h & 1 ? 'peintre' : '', x.h & 2 ? 'titre' : ''].filter(Boolean).join(' et ')} demandé${x.h === 3 ? 's' : ''}` : '');
function revele(t, reps){
  $('ctl').hidden = true; $('rep').hidden = false; $('bas').scrollTop = 0; entete(); horloge();
  const E = (N || M)?.s; $('gain').className = M ? 'rangs' : '';
  $('gain').innerHTML = M ? [...reps].sort((a, b) => b.pts - a.pts).map(x => `<p>${pastille(x.i)}<b>${esc(x.nom)}</b><span>${court(x)}</span><strong>+${nb(x.pts)}</strong></p>`).join('') : reps.map(x => `<div>${x.nom ? esc(x.nom) + '<br>' : ''}<b>+${nb(x.pts)}</b><br>${detail(x)}</div>`).join('');
  $('rT').textContent = lieu(t); $('rL').textContent = `« ${t.t} », ${t.a}${t.y ? `, ${t.y}` : ''}${t.k ? ` (${TECHN[t.k].toLowerCase()})` : ''}`; $('rS').innerHTML = sources(t); boutonEcarte(t.id);
  $('suite').disabled = false; $('suite').textContent = (E || S).i + 1 < TOURS ? 'Tableau suivant' : 'Voir le résultat';
  corrige(t, reps); const n = (E || S).ids[(E || S).i + 1]; if (n) new Image().src = image(parId.get(n));
}
function entete(){
  const i = ((N || M)?.s || S).i; $('vs').hidden = !N && !M; $('vs').className = M ? 'tous' : ''; $('jeu').classList.toggle('vu', !!M && M.s.ph === 'vu');
  if (M) { $('pts').textContent = `${i + 1}/${TOURS}`; $('vs').innerHTML = M.jetons = jetons(); return; }
  if (N) { $('pts').textContent = `${i + 1}/${TOURS}`; $('vs').innerHTML = N.s.noms.map((n, j) => `<span>${esc(n)} : ${nb(total(j))}</span>`).join(''); }
  else $('pts').textContent = `${i + 1}/${TOURS} · ${nb(S.res.reduce((a, x) => a + x.pts, 0))}`;
}
function loupe(oui){ const d = $('loupe'); if (!oui) { d.classList.remove('grand'); if (d.open) d.close(); return; } if ($('img').style.visibility) return; d.firstElementChild.src = $('img').src; d.classList.remove('grand'); d.showModal(); }

/* ---------- solo ---------- */
function solo(){ N = null; const ids = tirage(); retiens(ids); S = {vue:'jeu', ids, i:0, res:[], ind:$('avecInd').checked}; try { sessionStorage.removeItem('geopainter-tour'); } catch {} ouvreTour(ids[0], S.ind); }
function suite(){ if (N) return pret(); if (M) return pretSalon(); if (++S.i < TOURS) ouvreTour(S.ids[S.i], S.ind); else finSolo(); }
function finSolo(){
  clearInterval(tic); S.r = null; montre('fin'); $('podium').hidden = true; const s = S.res.reduce((a, x) => a + x.pts, 0), k = S.ind ? 'avec' : 'sans', rec = boite.lit('record', {}), mieux = !S.note && s > (rec[k] || 0);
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
let N = null, M = null, minuteur = 0; // N : duel, M : salon
const LETTRES = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE_N = 8;
const jeton = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => LETTRES[x % LETTRES.length]).join('');
const joli = c => c.slice(0, 4) + '-' + c.slice(4), litCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''), bonCode = c => c.length === CODE_N && [...c].every(x => LETTRES.includes(x));
const codeUrl = () => { const c = litCode(location.hash.match(/^#(?:duel|salon)-([A-Za-z0-9-]{8,9})$/)?.[1] || ''); return bonCode(c) ? c : ''; };
const ancre = h => { try { history.replaceState(null, '', h || location.pathname + location.search); } catch {} };
const propre = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);
const pid = boite.lit('pid', null) || jeton(16); boite.met('pid', pid);
const deSalon = c => c[0] === 'S'; // les codes de salon commencent par S, ceux de duel jamais
const nouveauCode = grp => { let c; do c = jeton(CODE_N); while (deSalon(c)); return grp ? 'S' + c.slice(1) : c; };
const adresse = code => location.href.split('#')[0] + (deSalon(code) ? '#salon-' : '#duel-') + code;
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
      if (brut.length < 30 || brut.length > 24000) return null;
      try {
        const u = new Uint8Array(brut), m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM', iv:u.slice(0, 12), additionalData:te.encode(ou)}, cle, u.slice(12))));
        if (!m || typeof m.sid !== 'string' || !Number.isInteger(m.n) || !m.o || typeof m.o !== 'object') return null;
        if (m.n <= (vus.get(m.sid) || 0) || !vus.has(m.sid) && vus.size > 200) return null;
        vus.set(m.sid, m.n); return m;
      } catch { return null; }
    }
  };
}
async function chargeMqtt(){
  if (!window.mqtt) await new Promise((ok, non) => { const s = document.createElement('script'); s.src = 'mqtt.min.js'; s.onload = ok; s.onerror = () => non(Error('script')); document.head.append(s); });
}
async function salle(code, hote, recoit, statut){
  await chargeMqtt();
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
function prepare(code, grp){ // code : invitation reçue ; grp : salon plutôt que duel
  if (code) grp = deSalon(code); S = {vue:'net', grp}; clearInterval(tic); montre('net'); $('prep').hidden = false; $('attente').hidden = $('code').hidden = $('joueurs').hidden = $('regl').hidden = $('lancer').hidden = true; $('netL').hidden = false; $('partage').className = 'b1';
  $('netL').textContent = grp ? 'De 2 à 6 joueurs, les mêmes dix tableaux pour tous, 30 secondes chacun. Le meilleur total gagne.' : 'Les mêmes dix tableaux pour vous deux, 30 secondes chacun. Le meilleur total gagne.';
  $('netT').textContent = code ? (grp ? 'Rejoins le salon' : 'Rejoins le duel') : grp ? 'Mode salon' : 'Mode duel'; $('creer').textContent = grp ? 'Créer un salon' : 'Créer un duel'; $('nom').value = boite.lit('nom', ''); $('recu').value = code ? joli(code) : ''; etat('');
  $('indDuel').checked = boite.lit('ind', true); $('indDuelL').hidden = $('avDuel').hidden = !!code; $('creer').hidden = !!code; $('rejoindre').className = code ? 'b1' : 'b2';
}
function rejoint(c){ if (!deSalon(c)) return connecte(false, c); const d = [onglet.lit(), boite.lit('salon', null)].find(d => d?.code === c && Date.now() - d.le < 72e5); ouvreSalon(c, false, d); }
async function connecte(hote, code, garde){
  const nom = propre($('nom').value) || garde?.nom || (hote ? 'Joueur 1' : 'Joueur 2'); boite.met('nom', nom); N?.lien?.ferme(); fermeSalon(true);
  const ici = N = {hote, moi:hote ? 0 : 1, code, nom, k:0, a:null, s:garde?.s || {n:0, ph:'attente', k:0, g:'', noms:[nom, ''], ind:$('indDuel').checked ? 1 : 0, ids:[], i:0, f:[null, null], res:[], ok:[0, 0]}};
  ancre('#duel-' + code); $('prep').hidden = true; $('attente').hidden = !hote; $('code').hidden = false; $('code').textContent = joli(code); $('netL').hidden = true;
  $('netT').textContent = hote ? 'Envoie ce code à ton ami' : 'Duel'; $('lien').textContent = adresse(code); $('partage').textContent = navigator.share ? 'Partager le lien' : 'Copier le lien'; etat(hote ? 'En attente de ton ami…' : 'Connexion au duel…');
  try {
    const l = await salle(code, hote, m => { if (N !== ici) return; try { m ? recu(m) : absent(true); } catch (e) { console.warn('message ignoré', e); } }, (t, e) => { if (N === ici) { etat(t, e); } });
    if (N !== ici) return l.ferme(); N.lien = l; envoie(); if (hote && N.s.ph !== 'attente') change();
    if (!hote) setTimeout(() => { if (N === ici && !N.vu) etat('Personne avec ce code pour l’instant. Vérifie-le, ou attends que ton ami ouvre le duel.', true); }, 9000);
  } catch { if (N !== ici) return; N = null; prepare(hote ? '' : code); etat('Impossible de lancer la connexion. Recharge la page et réessaie.', true); }
}
const envoie = () => N.lien?.met(N.hote ? {hote:1, pid, s:N.s} : {pid, n:N.nom, a:N.a});
const gardeDuel = () => boite.met('duel', {hote:N.hote, code:N.code, nom:N.nom, s:N.hote ? N.s : null, le:Date.now()});
function offreReprise(){ // la partie à plusieurs la plus récente, pendant deux heures
  const d = [boite.lit('duel', null), boite.lit('salon', null)].filter(d => d && bonCode(d.code) && Date.now() - d.le < 72e5).sort((a, b) => b.le - a.le)[0], b = $('reprise'); b.hidden = !d; if (!d) return;
  const grp = deSalon(d.code); b.textContent = `Reprendre le ${grp ? 'salon' : 'duel'} ${joli(d.code)}`; b.onclick = () => { prepare(d.code); $('nom').value = d.nom; grp ? ouvreSalon(d.code, false, d) : connecte(d.hote, d.code, d); };
}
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
    if (x.g && x.g !== pid) { const c = N.code; N.lien?.ferme(); N = null; prepare(c); return etat('Ce duel a déjà deux joueurs.', true); }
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
  clearInterval(tic); S = {vue:'fin'}; montre('fin'); $('podium').hidden = true; const s = N.s, a = total(N.moi), b = total(1 - N.moi);
  $('score').textContent = `${nb(a)} – ${nb(b)}`; $('score').style.fontSize = 'clamp(38px,11.5vw,96px)'; $('finT').textContent = a > b ? `Tu gagnes contre ${autre()} !` : a < b ? `${autre()} gagne cette fois.` : `Égalité avec ${autre()}.`; $('copie').textContent = 'Copier le score';
  $('bilan').innerHTML = s.res.map((x, i) => ligne(parId.get(s.ids[i]), `<em>${nb(x[N.moi]?.pts || 0)}<small>toi</small>${nb(x[1 - N.moi]?.pts || 0)}<small>${esc(autre())}</small></em>`)).join('');
}

/* ---------- salon : 2 à 6 joueurs ----------
   Même principe que le salon de « Deux maillots, un joueur ». Tout le monde parle sur un même canal. Un joueur, l'hôte,
   tient l'état officiel M.s ; chacun diffuse aussi sa propre action du tableau en cours (M.a), de sorte que si l'hôte
   part, le joueur suivant reprend la partie là où elle en est. */
const MAXJ = 6, PERDU = 14000; // PERDU : sans nouvelles depuis 14 s, un joueur est absent
const onglet = {lit(){ try { const v = JSON.parse(sessionStorage.getItem('geopainter-salon')); return v && Date.now() - v.le < 72e5 ? v : null; } catch { return null; } }, met(v){ try { v ? sessionStorage.setItem('geopainter-salon', JSON.stringify(v)) : sessionStorage.removeItem('geopainter-salon'); } catch {} }};

async function canal(code, recoit, statut){
  await chargeMqtt();
  const C = await coffre(code), ou = C.sujet, sid = jeton(12); let sortie = null, n = 0, echo = 0;
  const envoi = async () => { if (!sortie) return; const t = await C.ferme({sid, n:++n, o:sortie}, ou); for (const c of liens) if (c.connected) c.publish(ou, t); };
  const liens = RELAIS.map(url => {
    const c = window.mqtt.connect(url, {clientId:'gp-' + jeton(16), clean:true, keepalive:30, connectTimeout:8000, reconnectPeriod:2500});
    c.on('connect', () => c.subscribe(ou, envoi)); c.on('error', () => {});
    c.on('message', async (_, brut) => { const m = await C.ouvre(brut, ou); if (!m) return; if (m.sid === sid) echo = Date.now(); else recoit(m.o); });
    return c;
  });
  const pouls = setInterval(envoi, 3000), lent = setTimeout(() => { if (!echo) statut('Connexion difficile. Vérifie ton réseau, l’essai continue…', true); }, 9000);
  const reveil = () => { if (!document.hidden) { for (const c of liens) if (!c.connected) c.reconnect(); envoi(); } };
  document.addEventListener('visibilitychange', reveil);
  // vivant : nos propres messages nous reviennent, donc un silence vient bien des autres
  return {met:o => { sortie = o; envoi(); }, vivant:() => Date.now() - echo < 8000, ferme:() => { clearInterval(pouls); clearTimeout(lent); document.removeEventListener('visibilitychange', reveil); liens.forEach(c => c.end(true)); }};
}

// l'état vient du réseau : on ne garde que des valeurs attendues
const compact = s => ({...s, res:s.res.map(l => l.map(x => x ? [x.la, x.lo, x.ms, x.h] : 0))});
const reponse = (x, t) => Array.isArray(x) ? saineRep({la:x[0], lo:x[1], ms:x[2], h:x[3]}, t) : null;
function sainSalon(s){
  if (!s || !['salon', 'jeu', 'vu', 'fin'].includes(s.ph) || !Array.isArray(s.P)) return null;
  const l = x => Array.isArray(x) ? x : [], P = s.P.slice(0, MAXJ).map(p => ({id:String(p?.id ?? '').slice(0, 20), n:propre(p?.n) || 'Joueur'})); if (!P.length) return null;
  const ids = l(s.ids).filter(x => parId.has(x)).slice(0, TOURS), i = Math.floor(borne(s.i, 0, TOURS - 1)), jeu = s.ph !== 'salon';
  const res = jeu ? l(s.res).slice(0, TOURS).map((x, j) => P.map((_, q) => reponse(l(x)[q], parId.get(ids[j])))) : [];
  if (jeu && (ids.length !== TOURS || res.length !== i + (s.ph === 'jeu' ? 0 : 1))) return null;
  return {id:String(s.id).slice(0, 12), ep:Math.floor(borne(s.ep, 0, 1e6)), ver:Math.floor(borne(s.ver, 0, 1e9)), hote:String(s.hote).slice(0, 20), ph:s.ph, P, ind:s.ind ? 1 : 0, tk:Object.keys(TECHN).filter(k => String(s.tk).includes(k)).join(''), ids:jeu ? ids : [], i:jeu ? i : 0, f:P.map((_, q) => l(s.f)[q] ? 1 : 0), ok:P.map((_, q) => l(s.ok)[q] ? 1 : 0), res};
}
const suisHote = () => M.s?.hote === M.pid, monRang = () => M.s ? M.s.P.findIndex(p => p.id === M.pid) : -1;
const vuA = id => { if (!M.vus.has(id)) M.vus.set(id, Date.now()); return M.vus.get(id); };
const present = id => id === M.pid || Date.now() - vuA(id) < PERDU;
const nomHote = () => M.s.P.find(p => p.id === M.s.hote)?.n || 'L’hôte';
const totalS = j => M.s.res.reduce((a, l) => a + (l[j]?.pts || 0), 0);
const monAction = () => { const s = M.s; if (!M.a || M.a.id !== s.id || M.a.i !== s.i) M.a = {id:s.id, i:s.i}; return M.a; };
const dis = () => M.lien?.met({pid:M.pid, n:M.nom, a:M.a, s:suisHote() ? compact(M.s) : undefined, c:tcWire()});
function publie(){ M.s = JSON.parse(JSON.stringify(M.s)); M.s.ver++; monAction(); dis(); gardeSalon(); vueSalon(); }
function gardeSalon(){
  const v = {code:M.code, nom:M.nom, pid:M.pid, s:compact(M.s), a:M.a, x:suisHote() ? M.x : null, le:Date.now()};
  onglet.met(v); if (M.s.ph !== 'salon' && monRang() >= 0) boite.met('salon', v);
}

async function ouvreSalon(code, cree, garde){
  const nom = propre($('nom').value) || garde?.nom || 'Joueur'; boite.met('nom', nom); clearTimeout(minuteur); N?.lien?.ferme(); N = null; fermeSalon();
  const s0 = garde ? sainSalon(garde.s) : null;
  const ici = M = {code, nom, pid:garde?.pid || jeton(16), s:s0, a:s0 && garde.a || null, x:garde?.x || {f:[]}, vus:new Map(), dern:new Map(), debut:Date.now(), ne:Date.now(), depuis:0, perduA:0, pas:''};
  if (cree) M.s = {id:jeton(12), ep:1, ver:1, hote:M.pid, ph:'salon', P:[{id:M.pid, n:nom}], ind:$('indDuel').checked ? 1 : 0, tk:Object.entries(techn()).filter(x => x[1]).map(x => x[0]).join(''), ids:[], i:0, f:[0], ok:[0], res:[]};
  ancre('#salon-' + code); tcOpen(ici); cadreSalon(); etat(cree ? '' : 'Connexion au salon…');
  try {
    const l = await canal(code, m => { if (M === ici) try { entend(m); } catch (e) { console.warn('message ignoré', e); } }, (t, e) => { if (M === ici) etat(t, e); });
    if (M !== ici) return l.ferme();
    M.lien = l; M.boucle = setInterval(() => { if (M === ici) battement(); }, 400); dis(); if (M.s) vueSalon();
  } catch { if (M !== ici) return; M = null; prepare(cree ? '' : code, true); etat('Impossible de lancer la connexion. Recharge la page et réessaie.', true); }
}
function fermeSalon(adieu){ if (!M) return; const m = M; M = null; tcSync(); $('off').hidden = true; clearInterval(m.boucle); clearInterval(tic); if (adieu) m.lien?.met({pid:m.pid, bye:1}); setTimeout(() => m.lien?.ferme(), adieu ? 500 : 0); }
function quitteSalon(){ fermeSalon(true); onglet.met(null); boite.met('salon', null); ancre(''); accueil(); }

/* messages */
function plusRecent(s){
  const c = M.s; if (!c || s.ep !== c.ep) return !c || s.ep > c.ep;
  return s.hote === c.hote ? s.ver > c.ver : c.P.findIndex(p => p.id === s.hote) < c.P.findIndex(p => p.id === c.hote);
}
function entend(o){
  if (typeof o.pid !== 'string' || !o.pid || o.pid.length > 20 || o.pid === M.pid || !M.vus.has(o.pid) && M.vus.size > 60) return;
  if (o.bye) { M.vus.set(o.pid, 1); return battement(); }
  M.vus.set(o.pid, Date.now()); M.dern.set(o.pid, o.a);
  if (o.s && o.s.hote === o.pid && (!M.s || M.s.P.some(p => p.id === o.pid))) { // l'état officiel ne peut venir que d'un joueur connu
    const s = sainSalon(o.s);
    if (!s) etat('Ta version du jeu n’est pas la même que celle de l’hôte. Recharge la page.', true);
    else if (plusRecent(s)) { M.s = s; monAction(); M.perduA = 0; gardeSalon(); vueSalon(); }
  }
  if (!suisHote()) return void tcHear(o.pid, o.c);
  const s = M.s, i = s.P.findIndex(p => p.id === o.pid);
  if (i >= 0) absorbe(i, o.a);
  else if (s.ph === 'salon' && s.P.length < MAXJ) {
    const base = propre(o.n) || 'Joueur'; let n = base, k = 2; while (s.P.some(p => p.n === n)) n = base.slice(0, 12) + ' ' + k++;
    s.P.push({id:o.pid, n}); s.f.push(0); s.ok.push(0); publie();
  }
  tcHear(o.pid, o.c);
}
function agis(x){ Object.assign(monAction(), x); if (suisHote()) absorbe(monRang(), M.a); dis(); gardeSalon(); }

/* règles, chez l'hôte seulement */
function lanceSalon(){
  const s = M.s, n = s.P.length; if (!suisHote() || s.ph !== 'salon' || n < 2) return;
  Object.assign(s, {id:jeton(12), ph:'jeu', ids:tirage(Object.fromEntries(Object.keys(TECHN).map(k => [k, s.tk.includes(k)]))), i:0, f:s.P.map(() => 0), ok:s.P.map(() => 0), res:[]}); M.x = {f:[]}; publie();
}
function absorbe(q, a){ // relire deux fois la même action ne change rien
  const s = M.s; if (q < 0 || !a || a.id !== s.id || a.i !== s.i) return;
  if (s.ph === 'jeu' && a.rep && !M.x.f[q]) { const r = reponse(a.rep, parId.get(s.ids[s.i])); if (r) { if (!s.ind) { r.h = 0; r.pts = points(r.km, r.ms, 0); } M.x.f[q] = r; s.f[q] = 1; publie(); } }
  else if (s.ph === 'vu' && a.ok && !s.ok[q]) { s.ok[q] = 1; publie(); }
}
function etapeHote(){
  const s = M.s, age = Date.now() - M.debut;
  if (s.ph === 'salon') { const P = s.P.filter(p => present(p.id)); if (P.length < s.P.length) { s.P = P; s.f = P.map(() => 0); s.ok = P.map(() => 0); publie(); } }
  else if (s.ph === 'jeu') { if (age > SECS*1000 + 12000 || s.P.every((p, q) => s.f[q] || !present(p.id))) { s.res.push(s.P.map((_, q) => M.x.f[q] || null)); M.x = {f:[]}; s.f = s.P.map(() => 0); s.ok = s.P.map(() => 0); s.ph = 'vu'; publie(); } }
  else if (s.ph === 'vu') { if (age > PAUSE*1000 || s.P.every((p, q) => s.ok[q] || !present(p.id))) { if (s.i + 1 >= TOURS) s.ph = 'fin'; else { s.i++; s.ph = 'jeu'; } s.ok = s.P.map(() => 0); publie(); } }
}
function releve(){ // l'hôte est parti : je continue avec ce que chacun a diffusé
  const s = M.s; s.ep++; s.hote = M.pid; M.x = {f:[]}; s.f = s.P.map(() => 0); M.perduA = 0; publie();
  M.s.P.forEach((p, q) => absorbe(q, p.id === M.pid ? M.a : M.dern.get(p.id)));
}
function rejoueSalon(){ const s = M.s; if (!suisHote() || s.ph !== 'fin') return; s.P = s.P.filter(p => present(p.id)); Object.assign(s, {ph:'salon', ids:[], i:0, f:s.P.map(() => 0), ok:s.P.map(() => 0), res:[]}); publie(); }
function battement(){
  const t = Date.now(), s = M.s; if (!M.lien?.vivant()) M.depuis = 0; else if (!M.depuis) M.depuis = t;
  const lie = M.depuis ? t - M.depuis : 0; if (lie) M.lieA = t;
  if (!s) { if (t - M.ne > 9000) etat('Personne dans ce salon pour l’instant. Vérifie le code, ou attends que ton ami l’ouvre.', true); return; }
  const coupe = s.ph !== 'salon' && !lie && t - (M.lieA || M.ne) > 4000; $('off').hidden = !coupe; if (coupe) $('off').textContent = 'Connexion perdue. Le salon reprendra dès qu’elle reviendra.';
  peintSalon();
  if (suisHote()) { if (lie > 4000 || s.ph !== 'salon' && lie && s.P.every(p => present(p.id))) etapeHote(); return; }
  if (monRang() < 0 || present(s.hote)) { M.perduA = 0; return; }
  if (lie < 7000) return; M.perduA ||= t; // chacun son tour, dans l'ordre de la liste
  if (t - M.perduA >= s.P.filter((p, j) => j < monRang() && p.id !== s.hote && present(p.id)).length*4000) releve();
}

/* affichage */
function cadreSalon(){
  if (S.vue !== 'net') { clearInterval(tic); S = {vue:'net'}; montre('net'); }
  $('prep').hidden = $('netL').hidden = true; $('attente').hidden = $('code').hidden = false; $('code').textContent = joli(M.code); $('netT').textContent = 'Salon';
  $('lien').textContent = adresse(M.code); $('partage').textContent = navigator.share ? 'Partager le lien' : 'Copier le lien'; if (!M.s) $('joueurs').hidden = $('regl').hidden = $('lancer').hidden = true;
}
const pastille = i => `<i style="background:${COUL[i]}"></i>`;
function vueSalon(){
  const s = M.s, q = monRang(), pas = [s.id, s.i, s.ph].join(), neuf = M.pas !== pas; if (neuf) { M.pas = pas; M.debut = Date.now(); M.dit = false; }
  tcSync();
  if (s.ph === 'salon' || q < 0) return listeSalon();
  if (s.ph === 'jeu') {
    if (neuf) { if (!s.i) retiens(s.ids); S = {vue:'jeu'}; ouvreTour(s.ids[s.i], !!s.ind); if (M.a?.rep || s.f[q]) { S.r.envoye = true; S.r.fin = 1; clearInterval(tic); peintIndices(); } }
    entete(); attendSalon();
  } else if (s.ph === 'vu') {
    if (neuf) {
      clearInterval(tic); loupe(false); if (S.vue !== 'jeu') { S = {vue:'jeu'}; montre('jeu'); ouvreCarte(); }
      const t = parId.get(s.ids[s.i]), x = s.res[s.i]; $('img').onload = $('img').onerror = null; $('img').src = image(t); $('img').style.visibility = ''; $('imgE').hidden = true; S.r = {t, fini:true, ms:x[q]?.ms, fin:1};
      revele(t, x.map((y, j) => ({...(y || {la:null, km:null, pts:0, ms:0, h:0}), nom:s.P[j].n, i:j})));
    }
    entete(); peintSalon();
  } else { if (neuf) finSalon(); peintSalon(); }
}
function listeSalon(){
  const s = M.s, n = s.P.length, q = monRang(), libre = MAXJ - n; cadreSalon();
  const attente = s.ph !== 'salon'; $('attente').hidden = attente; if (attente) return etat('Une partie est en cours dans ce salon. Tu pourras entrer dès qu’elle sera finie.');
  $('joueurs').hidden = $('regl').hidden = false; $('lancer').hidden = !suisHote();
  $('joueurs').innerHTML = s.P.map((p, i) => `<li>${pastille(i)}<b>${esc(p.n)}</b>${p.id === M.pid ? 'toi' : p.id === s.hote ? 'hôte' : ''}</li>`).join('') + (libre ? `<li class="libre">${libre > 1 ? `Encore ${libre} places` : 'Encore une place'}</li>` : '');
  const tk = [...s.tk].map(k => ({e:'estampes', g:'gravures', d:'dessins', t:'tapisseries'})[k]); $('regl').textContent = `${s.ind ? 'Avec' : 'Sans'} indices. ${tk.length ? 'Peintures, ' + tk.join(', ') : 'Peintures seulement'}.`;
  $('lancer').disabled = n < 2; $('lancer').textContent = n < 2 ? 'En attente d’un autre joueur…' : `Lancer à ${n} joueurs`; $('partage').className = suisHote() && n > 1 ? 'b2' : 'b1';
  etat(suisHote() ? '' : q >= 0 ? `${nomHote()} va lancer la partie.` : n >= MAXJ ? `Ce salon est complet (${MAXJ} joueurs).` : 'Connexion au salon…', q < 0 && n >= MAXJ);
}
const enListe = l => l.length > 2 ? `${l.length} joueurs` : l.join(' et ');
const manque = l => enListe(M.s.P.filter((p, j) => p.id !== M.pid && !l[j] && present(p.id)).map(p => p.n));
function attendSalon(){
  const s = M.s; if (!S.r?.envoye) { const n = s.f.filter((x, j) => x && j !== monRang()).length; $('msg').textContent = n ? `${n > 1 ? `${n} joueurs ont` : `${s.P[s.f.findIndex((x, j) => x && j !== monRang())].n} a`} répondu.` : ''; return; }
  const m = manque(s.f); $('valider').disabled = true; $('valider').textContent = m ? `On attend ${m}…` : 'Réponse envoyée'; $('msg').textContent = '';
}
const jetons = () => { const s = M.s; return s.P.map((p, i) => { const ici = present(p.id); return `<span class="${ici ? '' : 'loin'}">${pastille(i)}<b>${esc(p.n)}</b>${!ici ? 'absent' : nb(totalS(i)) + (s.ph === 'jeu' && s.f[i] ? ' ✓' : '')}</span>`; }).join(''); };
function peintSalon(){ // ce qui change avec le temps : présences et compte à rebours
  const s = M.s; if (monRang() < 0 || s.ph === 'salon') return;
  if (S.vue === 'jeu') { const h = jetons(); if (h !== M.jetons || !$('vs').childElementCount) { M.jetons = h; $('vs').innerHTML = h; } }
  if (s.ph === 'jeu') attendSalon();
  else if (s.ph === 'vu') { const r = Math.max(0, Math.ceil(PAUSE - (Date.now() - M.debut)/1000)), mien = M.dit || M.a?.ok, m = manque(s.ok), b = $('suite'); b.disabled = !!mien; b.textContent = (mien ? (m ? `On attend ${m}…` : 'C’est parti…') : s.i + 1 < TOURS ? 'Tableau suivant' : 'Voir le classement') + (r && (!mien || m) ? ` (${r})` : ''); }
  else { $('encore').disabled = !suisHote(); $('encore').textContent = suisHote() ? 'Rejouer' : `${nomHote()} peut relancer`; }
}
function pretSalon(){ if (M.s.ph !== 'vu' || M.dit) return; M.dit = true; agis({ok:1}); if (M) peintSalon(); }
const ordre = f => M.s.P.map((_, i) => i).sort((a, b) => f(b) - f(a) || a - b);
const court = x => x.km == null ? 'Aucun repère' : `${dist(x.km)}, ${Math.max(1, Math.round(x.ms/1000))} s${x.h ? `, ${x.h === 3 ? '2 indices' : '1 indice'}` : ''}`;
function finSalon(){
  clearInterval(tic); S = {vue:'fin'}; montre('fin'); const s = M.s, q = monRang(), o = ordre(totalS), haut = totalS(o[0]), g = o.filter(i => totalS(i) === haut);
  $('score').textContent = nb(totalS(q)); $('score').style.fontSize = ''; $('copie').textContent = 'Copier le classement';
  $('finT').textContent = g.length > 1 ? `Égalité entre ${g.map(i => i === q ? 'toi' : s.P[i].n).join(' et ')}.` : g[0] === q ? 'Tu gagnes !' : `${s.P[g[0]].n} gagne, avec ${nb(haut)} points.`;
  $('podium').hidden = false; $('podium').innerHTML = o.map(i => `<li class="${i === q ? 'moi' : ''}"><em>${1 + o.filter(j => totalS(j) > totalS(i)).length}</em>${pastille(i)}<b>${esc(s.P[i].n)}</b><strong>${nb(totalS(i))}</strong></li>`).join('');
  $('bilan').innerHTML = s.res.map((x, i) => { const m = x.map((y, j) => [y?.pts || 0, j]).filter(y => y[1] !== q).sort((a, b) => b[0] - a[0])[0]; return ligne(parId.get(s.ids[i]), `<em>${nb(x[q]?.pts || 0)}<small>toi</small>${nb(m[0])}<small>${esc(s.P[m[1]].n)}</small></em>`); }).join('');
}
const scoreSalon = () => 'GeoPainter, mode salon :\n' + ordre(totalS).map((i, k) => `${k + 1}. ${M.s.P[i].n} ${nb(totalS(i))}`).join('\n');

/* ---------- tchat du salon, repris de « Deux maillots » ----------
   Éphémère : les messages ne vivent qu'en mémoire, jamais dans le stockage du navigateur ni dans l'état de la partie,
   et s'effacent au départ ou à la partie suivante. Ils voyagent dans les paquets du jeu, déjà chiffrés avec le code,
   avec un second chiffrement propre au tchat : chaque joueur tire une paire de clés à usage unique (ECDH P-256), dont
   la partie privée ne quitte pas la page. Retrouver le code plus tard ne permet donc pas de relire les messages.
   Chaque paquet reprend mes derniers messages : une coupure se répare toute seule, le numéro évite les doublons. */
const TC = {len:120, out:5, log:60, gap:800, max:14}, enc8 = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...u)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let tc = null;
const tcOf = () => tc && tc.own === M ? tc : null, tcMe = () => M.pid, tcWire = () => tcOf()?.wire;
const tcPeers = () => M.s.P.map(p => p.id).filter(i => i !== M.pid);
const tcGame = () => M.s.id, tcTag = (from, to) => enc8.encode([tcGame(), from, to].join('|'));
const tcIn = () => !!tcOf() && !!M.s && monRang() >= 0 && M.s.P.length > 1;
// texte d'autrui : ni caractère de contrôle, ni invisible, ni inversion du sens de lecture, ni pile d'accents
function tcClean(x){
  if (typeof x !== 'string') return '';
  x = x.slice(0, TC.len*4).normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/[\p{Cf}\p{Cs}\p{Co}]/gu, c => c === '\u200d' || c >= '\u{e0020}' && c <= '\u{e007f}' ? c : '') // gardés : ce qui compose les émojis
    .replace(/(\p{M}{4})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(x) ? [...x].slice(0, TC.len).join('') : '';
}
function tcOpen(own){
  tcClose();
  const t = tc = {own, game:null, kp:null, pub:'', wire:undefined, peers:new Map(), pubs:new Map(), out:[], log:[], n:0, job:0, unread:0, sent:0, mute:false};
  (async () => {
    t.kp = await crypto.subtle.generateKey({name:'ECDH', namedCurve:'P-256'}, false, ['deriveBits']);
    t.pub = b64(new Uint8Array(await crypto.subtle.exportKey('raw', t.kp.publicKey))); if (tcOf() === t) await tcSeal();
  })().catch(e => console.warn('tchat indisponible', e));
}
function tcClose(){ tc = null; $('tcI').value = ''; tcShut(); tcList(); }
function tcWipe(t){ t.log = []; t.out = []; t.unread = 0; tcHush(); tcList(); tcSeal(); }
function tcSync(){
  if (tc && !tcOf()) tcClose();
  const on = tcIn(); if (on && tc.game !== tcGame()) { const first = tc.game == null; tc.game = tcGame(); first ? tcSeal() : tcWipe(tc); }
  if (!on) tcShut(); tcBadge();
}
async function tcKey(t, pub){
  const k = await crypto.subtle.importKey('raw', un64(pub), {name:'ECDH', namedCurve:'P-256'}, false, []);
  const base = await crypto.subtle.importKey('raw', await crypto.subtle.deriveBits({name:'ECDH', public:k}, t.kp.privateKey, 256), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF', hash:'SHA-256', salt:enc8.encode(t.own.code), info:enc8.encode('geopainter/tchat/1')}, base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
async function tcSeal(){ // prépare mes derniers messages pour chacun de leurs destinataires, puis les envoie
  const t = tcOf(); if (!t?.pub) return; const job = ++t.job, m = {};
  const jobs = !tcIn() ? [] : tcPeers().map(to => ({to, key:t.peers.get(t.pubs.get(to))?.key, tag:tcTag(tcMe(), to), l:t.out.filter(x => x.to.includes(to)).map(x => [x.n, x.t])})).filter(x => x.key && x.l.length);
  for (const x of jobs) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:x.tag}, x.key, enc8.encode(JSON.stringify(x.l))));
    m[x.to] = b64([...iv, ...c]);
  }
  if (tcOf() !== t || job !== t.job) return;
  t.wire = {k:t.pub, m}; dis();
}
async function tcHear(from, c){
  try {
    const t = tcOf(); if (!t?.pub || !tcIn() || typeof c?.k !== 'string' || c.k.length > 100 || !tcPeers().includes(from)) return;
    let p = t.peers.get(c.k);
    if (!p) { if (t.peers.size >= 40) return; t.peers.set(c.k, p = {key:null, last:0, done:'', hits:[]}); p.key = await tcKey(t, c.k); }
    if (!p.key || !tcIn() || tc !== t) return;
    if (t.pubs.get(from) !== c.k) { t.pubs.set(from, c.k); if (t.out.length) tcSeal(); }
    const box = c.m?.[tcMe()], game = tcGame(); if (typeof box !== 'string' || box.length > 4500 || box === p.done) return;
    const u = un64(box), l = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM', iv:u.slice(0,12), additionalData:tcTag(from, tcMe())}, p.key, u.slice(12))));
    if (!tcIn() || tc !== t || tcGame() !== game || !Array.isArray(l)) return;
    p.done = box;
    for (const [n, x] of l.slice(0, TC.out)) {
      if (!Number.isSafeInteger(n) || n <= p.last) continue;
      const now = Date.now(); p.hits = p.hits.filter(h => now - h < 10000); if (p.hits.length >= TC.max) { p.done = ''; break; } // trop de messages d'un coup : la suite attendra
      p.hits.push(now); p.last = n; const txt = tcClean(x); if (txt && !t.mute) tcAdd(M.s.P.find(q => q.id === from).n, txt);
    }
  } catch {} // illisible, falsifié ou d'une autre partie : ignoré
}
function tcSend(){
  const t = tcOf(), x = tcClean($('tcI').value); if (!x || !tcIn() || !t.pub || Date.now() - t.sent < TC.gap) return;
  t.sent = Date.now(); t.out = [...t.out, {n:++t.n, t:x, to:tcPeers()}].slice(-TC.out); $('tcI').value = ''; $('tcS').disabled = true; setTimeout(() => { $('tcS').disabled = false; }, TC.gap);
  tcAdd('', x); tcSeal();
}
/* affichage : toujours en texte brut, jamais en HTML, et sans lien cliquable */
let tcPopT = 0, tcFrom = null;
function tcAdd(who, x){ // who vide : c'est moi
  tc.log.push({who, x}); if (tc.log.length > TC.log) tc.log.shift(); tcList(); if (!who || !$('tchat').hidden) return;
  tc.unread++; tcBadge(); const r = S.vue === 'jeu' && S.r; if (r && !r.fini && !r.envoye) return; // en pleine recherche : la pastille suffit
  const [b, s] = $('tcPop').children; b.textContent = who; s.textContent = x; $('tcPop').hidden = false; clearTimeout(tcPopT); tcPopT = setTimeout(tcHush, 4500);
}
function tcHush(){ clearTimeout(tcPopT); $('tcPop').hidden = true; for (const e of $('tcPop').children) e.textContent = ''; }
function tcList(){
  $('tcL').replaceChildren(...(tc?.log || []).map(({who, x}) => { const li = document.createElement('li'); li.dir = 'auto'; if (who) { const b = document.createElement('b'); b.textContent = who; li.append(b); } else li.className = 'me'; li.append(x); return li; }));
  $('tcL').scrollTop = 1e6; $('tcM').textContent = tc?.mute ? 'Réactiver' : 'Couper'; $('tcM').setAttribute('aria-pressed', !!tc?.mute);
  $('tcN').textContent = tc?.mute ? 'Tchat coupé : tu ne reçois plus les messages.' : 'Réservé aux joueurs de la partie. Rien n’est enregistré : tout s’efface à la partie suivante ou quand tu quittes.';
}
function tcBadge(){ const on = tcIn(), n = on ? tc.unread : 0; for (const e of document.querySelectorAll('.tcb')) { const b = e.lastElementChild; e.hidden = !on; b.hidden = !n; b.textContent = n > 9 ? '9+' : n; e.setAttribute('aria-label', n ? `Tchat, ${n} non lu${n > 1 ? 's' : ''}` : 'Tchat'); } }
function tcShut(){ tcHush(); if ($('tchat').hidden) return; if ($('tchat').contains(document.activeElement)) document.activeElement.blur(); $('tchat').hidden = true; }
function tcShow(e){ if (!tcIn()) return; tcFrom = e?.currentTarget; tcHush(); tc.unread = 0; tcBadge(); $('tchat').hidden = false; tcList(); if (matchMedia('(pointer:fine)').matches) $('tcI').focus({preventScroll:true}); }
for (const b of document.querySelectorAll('.tcb')) b.addEventListener('click', e => $('tchat').hidden ? tcShow(e) : tcShut());
$('tcPop').addEventListener('click', tcShow);
$('tcX').addEventListener('click', () => { tcShut(); if (tcFrom?.offsetParent) tcFrom.focus({preventScroll:true}); });
$('tcM').addEventListener('click', () => { if (tcOf()) { tc.mute = !tc.mute; tcList(); } });
$('tcF').addEventListener('submit', e => { e.preventDefault(); tcSend(); });
$('tcS').addEventListener('pointerdown', e => e.preventDefault()); // garde le clavier ouvert
$('tchat').addEventListener('keydown', e => { if (e.key === 'Escape') $('tcX').click(); });
if (window.visualViewport) { // au-dessus du clavier du téléphone
  const fit = () => { const v = visualViewport, st = document.documentElement.style; st.setProperty('--kb', Math.max(0, innerHeight - v.height - v.offsetTop) + 'px'); st.setProperty('--vh', v.height + 'px'); };
  visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); fit();
}

/* ---------- branchements ---------- */
const clic = (id, f) => $(id).addEventListener('click', f);
async function copie(b, txt, ok){ try { await navigator.clipboard.writeText(txt); b.textContent = ok; } catch { b.textContent = 'Copie impossible ici'; } }
clic('solo', () => { $('score').style.fontSize = ''; solo(); }); clic('duel', () => prepare('')); clic('salon', () => prepare('', true)); clic('lancer', lanceSalon); clic('voirColl', collection); clic('collRet', accueil); clic('plus', encoreColl); $('cherche').addEventListener('input', cherche);
clic('netRet', () => N ? quitteDuel() : M ? quitteSalon() : (ancre(''), accueil())); clic('creer', () => { boite.met('ind', $('indDuel').checked); S.grp ? ouvreSalon(nouveauCode(true), true) : connecte(true, nouveauCode()); });
clic('rejoindre', () => { const c = litCode($('recu').value); bonCode(c) ? rejoint(c) : etat('Le code compte 8 lettres ou chiffres, sans I, L, O, 0 ni 1.', true); });
for (const x of ['nom', 'recu']) $(x).addEventListener('keydown', e => { if (e.key === 'Enter') ($('recu').value ? $('rejoindre') : $('creer')).click(); });
clic('partage', async () => { const code = (N || M).code, url = adresse(code); if (navigator.share) { try { await navigator.share({title:'GeoPainter', text:`Rejoins mon ${N ? 'duel' : 'salon'}, code ${joli(code)}`, url}); } catch {} return; } copie($('partage'), url, 'Lien copié'); });
clic('h1', () => indice(1)); clic('h2', () => indice(2)); clic('valider', valide); clic('suite', suite); clic('toile', () => loupe(true));
clic('loupe', () => $('loupe').classList.contains('grand') ? loupe(false) : $('loupe').classList.add('grand'));
const sors = () => N ? quitteDuel() : M ? quitteSalon() : accueil();
clic('encore', () => N ? pret() : M ? rejoueSalon() : solo()); clic('retour', sors);
clic('copie', () => copie($('copie'), M ? scoreSalon() : N ? `GeoPainter : ${N.s.noms[0]} ${nb(total(0))} – ${nb(total(1))} ${N.s.noms[1]}` : `GeoPainter : ${nb(S.res.reduce((a, x) => a + x.pts, 0))} sur 10 000${S.ind ? '' : ', sans indices'}\n` + S.res.map(x => x.pts >= 700 ? '🟩' : x.pts >= 300 ? '🟨' : '🟥').join(''), 'Copié'));
clic('quitter', () => { const b = $('quitter'); if (!b.dataset.sur) { b.dataset.sur = 1; b.textContent = 'Quitter ?'; setTimeout(() => { delete b.dataset.sur; b.textContent = 'Quitter'; }, 3000); return; } delete b.dataset.sur; b.textContent = 'Quitter'; sors(); });
for (const d of document.querySelectorAll('.avance')) { // mêmes réglages en solo et en duel
  d.insertAdjacentHTML('beforeend', Object.entries({e:'Estampes', g:'Gravures', d:'Dessins', t:'Tapisseries'}).map(([k, n]) => `<label class="opt"><input type="checkbox" data-k="${k}"><span>${n}<small></small></span></label>`).join(''));
  d.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { boite.met('techn', {...techn(), [k]:e.target.checked}); peintTechn(); } });
}
function peintTechn(){ const v = techn(); for (const i of document.querySelectorAll('.avance input')) { i.checked = v[i.dataset.k]; i.nextElementSibling.lastElementChild.textContent = nb(T.filter(t => t.k === i.dataset.k).length) + ' dans la collection'; } }
$('avecInd').checked = boite.lit('ind', true); $('avecInd').addEventListener('change', e => boite.met('ind', e.target.checked));
document.addEventListener('keydown', e => { if (e.key === 'Enter' && S.vue === 'jeu' && !e.target.closest?.('button,a,#tchat')) (S.r?.fini ? $('suite') : $('valider')).click(); });
addEventListener('hashchange', () => { const c = codeUrl(); if (T.length && c && c !== (N || M)?.code) { N?.lien?.ferme(); N = null; fermeSalon(true); prepare(c); } });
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
  if (code) { if (d?.code === code && Date.now() - d.le < 72e5) { prepare(code); $('nom').value = d.nom; connecte(d.hote, code, d); } else if (onglet.lit()?.code === code) { prepare(code); rejoint(code); } else prepare(code); return; }
}
depart();
}
