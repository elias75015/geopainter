// GeoPainter. Copyright (C) 2026 elias75015. SPDX-License-Identifier: AGPL-3.0-or-later
// GeoPainter : installation sur l'écran d'accueil et partage, comme les autres jeux du site.
// Le lien à partager finit par #installer : il ouvre directement l'écran d'installation, adapté à l'appareil.
{
const ua = navigator.userAgent, installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
const integre = /FBAN|FBAV|Instagram|Snapchat|TikTok|musical_ly|Line\/|; wv\)/.test(ua); // navigateur intégré à une autre appli : pas d'installation possible
const LIEN = location.origin + location.pathname + '#installer', el = id => document.getElementById(id);
let demande = null, fait = false;
const guide = () => fait ? ['C’est installé', [], 'Ouvre le jeu depuis ton écran d’accueil.']
  : integre ? ['Ouvre d’abord ton navigateur', ['Touche le menu de cette page (••• ou ⋮)', `Choisis « Ouvrir dans ${ios ? 'Safari' : 'Chrome'} » ou « Ouvrir dans le navigateur »`], 'L’installation n’est pas possible depuis cette appli.']
  : demande ? ['', [], '']
  : ios ? ['Sur iPhone ou iPad', ['Touche Partager (le carré avec une flèche vers le haut)', 'Choisis « Sur l’écran d’accueil »', 'Touche « Ajouter »'], 'Tu ne vois pas Partager ? Il est peut-être dans le menu ••• du navigateur.']
  : android ? ['Sur Android', ['Ouvre le menu ⋮ du navigateur', 'Choisis « Installer l’application » ou « Ajouter à l’écran d’accueil »', 'Confirme'], 'Déjà installé ? Ouvre le jeu depuis ton écran d’accueil.']
  : ['Sur ordinateur', ['Dans Chrome ou Edge, clique sur l’icône d’installation dans la barre d’adresse', 'Dans Safari sur Mac, ouvre le menu Fichier puis « Ajouter au Dock »'], 'Pour l’avoir sur ton téléphone, ouvre ce lien dessus.'];
function peins(){
  const [titre, etapes, note] = guide();
  el('instGo').hidden = installee || fait; el('appGo').hidden = !demande || fait;
  el('appH').textContent = titre; el('appH').hidden = !titre; el('appHint').textContent = note;
  el('appSteps').replaceChildren(...etapes.map(t => { const li = document.createElement('li'); li.textContent = t; return li; })); el('appSteps').hidden = !etapes.length;
  el('appX').textContent = fait ? 'Fermer' : 'Jouer sans installer';
}
function ouvre(){ peins(); el('appli').hidden = false; document.documentElement.style.overflow = 'hidden'; el('appli').scrollTop = 0; el('appX').focus({preventScroll:true}); }
function ferme(){ el('appli').hidden = true; document.documentElement.style.overflow = ''; if (location.hash === '#installer') history.replaceState(null, '', location.pathname + location.search); }
const depuisLien = () => location.hash === '#installer' && !installee ? ouvre() : ferme(); // un lien d'invitation passe devant l'écran d'installation
async function installe(){
  const d = demande; if (!d) return ouvre();
  demande = null; await d.prompt(); if ((await d.userChoice).outcome === 'accepted') fait = true; peins();
}
async function partage(e){
  const b = e.currentTarget, dis = t => { b.textContent = t; setTimeout(() => { b.textContent = 'Partager le jeu'; }, 2500); };
  if (navigator.share) { try { await navigator.share({title:'GeoPainter', text:'Un paysage peint, une carte du monde : où le peintre était-il ?', url:LIEN}); return; } catch (x) { if (x.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(LIEN); dis('Lien copié'); } catch { dis(LIEN.replace('https://', '')); }
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); demande = e; peins(); });
addEventListener('appinstalled', () => { demande = null; fait = true; peins(); });
addEventListener('hashchange', depuisLien);
for (const id of ['instGo', 'appGo']) el(id).addEventListener('click', installe);
for (const id of ['instShare', 'appShare']) el(id).addEventListener('click', partage);
el('appX').addEventListener('click', ferme);
el('appli').addEventListener('keydown', e => { if (e.key === 'Escape') ferme(); });
peins(); depuisLien();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
