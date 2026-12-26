/* Coloriage-feutre : interface (maquette 1, direction A). Tout reste sur l'appareil (localStorage), sauf une boîte que l'on envoie par lien. */
(function () {
  'use strict';
  const C = window.Couleurs, P = window.Partage;
  const $ = (s) => document.querySelector(s);
  const CLE_F = 'coloriage-feutres', CLE_P = 'coloriage-projets', CLE_B = 'coloriage-boites';

  const hexOk = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
  const numOk = (n) => typeof n === 'string' && /^[0-9A-Za-z]{1,6}$/.test(n);
  const norm = (n) => (/^\d{1,3}$/.test(n) ? n.padStart(3, '0') : n);   // 7 → 007, comme sur les feutres
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pluriel = (n, un, plus) => n + ' ' + (n > 1 ? plus : un);
  const comparer = (a, b) => {
    const x = parseInt(a.n, 10), y = parseInt(b.n, 10);
    if (isFinite(x) && isFinite(y) && x !== y) return x - y;
    return a.n.localeCompare(b.n, 'fr', { numeric: true });
  };
  const prochain = (tab) => {
    const m = tab.map((l) => parseInt(l.n, 10)).filter(isFinite);
    return m.length ? Math.max.apply(null, m) + 1 : 1;
  };

  function lire(cle) {
    try {
      const v = JSON.parse(localStorage.getItem(cle));
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function ecrire(cle, v) {
    try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* stockage refusé : on garde en mémoire */ }
  }

  const etat = {
    boites: [],      // [{ id, nom, feutres: [{ n, c, src }] }] : les feutres de chaque boîte
    courante: null,  // id de la boîte ouverte (ou en cours d'ajout par photo)
    projets: lire(CLE_P).filter((p) => p && typeof p.titre === 'string' && Array.isArray(p.legende)),
    brouillon: { titre: '', legende: [] },
    rev: null,       // photo en cours de lecture : { cible, mode, lignes, canvas, data, papier }
    attente: null,   // photo demandée : { cible, mode }
    recue: null      // boîte arrivée par un lien, pas encore ajoutée : { nom, feutres, code }
  };
  // Compatibilité : les anciens feutres (sans boîte) vont dans la première boîte, « Ma boîte » au départ.
  let vu = '';         // ce que cet onglet connaît du stockage
  const stocke = () => { try { return localStorage.getItem(CLE_B) + '\n' + localStorage.getItem(CLE_F); } catch (e) { return vu; } };
  function charger() {
    const lues = lire(CLE_B).filter((b) => b && typeof b.id === 'string' && typeof b.nom === 'string');
    etat.boites = lues.map((b) => ({ id: b.id, nom: b.nom, feutres: [] }));
    if (!etat.boites.length) etat.boites.push({ id: 'b1', nom: 'Ma boîte', feutres: [] });
    lire(CLE_F).filter((f) => f && numOk(f.n) && hexOk(f.c)).forEach((f) => {
      const b = etat.boites.find((x) => x.id === f.b) || etat.boites[0];
      b.feutres.push({ n: norm(f.n), c: f.c, src: f.src });
    });
    etat.boites.forEach((b) => b.feutres.sort(comparer));
    vu = stocke();
  }
  charger();
  // etat.feutres = les feutres de la boîte courante (les écrans « boîte » et « photo » n'en voient qu'une)
  Object.defineProperty(etat, 'feutres', {
    get: () => (etat.boites.find((b) => b.id === etat.courante) || etat.boites[0]).feutres,
    set: (v) => { (etat.boites.find((b) => b.id === etat.courante) || etat.boites[0]).feutres = v; }
  });
  const sauverFeutres = () => {
    ecrire(CLE_B, etat.boites.map((b) => ({ id: b.id, nom: b.nom })));
    ecrire(CLE_F, [].concat.apply([], etat.boites.map((b) => b.feutres.map((f) => ({ n: f.n, c: f.c, src: f.src, b: b.id })))));
    vu = stocke();
  };
  const sauverProjets = () => ecrire(CLE_P, etat.projets);
  const boiteCourante = () => etat.boites.find((b) => b.id === etat.courante);
  const nbFeutres = () => etat.boites.reduce((t, b) => t + b.feutres.length, 0);

  // ----- Listes modifiables (numéro, couleur, retrait) -----
  function lier(conteneur, getTab, o) {
    conteneur.addEventListener('input', (e) => {
      const el = e.target, tab = getTab(), l = tab[+el.dataset.i];
      if (!l) return;
      if (el.dataset.k === 'n') l.n = el.value.trim();
      else if (el.dataset.k === 'c') {
        l.c = el.value;
        const hx = el.closest('.ligne').querySelector('.hex');
        if (hx) hx.textContent = el.value.toUpperCase();
      }
      if (o.apres) o.apres();
    });
    conteneur.addEventListener('click', (e) => {
      const b = e.target.closest('[data-suppr]');
      if (!b) return;
      const tab = getTab(), i = +b.dataset.suppr;
      if (o.avant && !o.avant(tab[i])) return;
      tab.splice(i, 1);
      if (o.apres) o.apres();
      o.rendre();
    });
  }

  function htmlEditable(tab, nom, rect) {
    return tab.map((l, i) =>
      '<div class="ligne">' +
      '<input type="color" class="pastille' + (rect ? ' rect' : '') + '" value="' + l.c + '" data-i="' + i + '" data-k="c" aria-label="Couleur du ' + nom + ' ' + esc(l.n) + '">' +
      '<span class="hex">' + l.c.toUpperCase() + '</span>' +
      '<label class="num">N° <input type="text" inputmode="numeric" maxlength="6" value="' + esc(l.n) + '" data-i="' + i + '" data-k="n" aria-label="Numéro du ' + nom + '"></label>' +
      '<button type="button" class="x" data-suppr="' + i + '" aria-label="Retirer le ' + nom + ' ' + esc(l.n) + '">✕</button>' +
      '</div>').join('');
  }

  // ----- Mes boîtes -----
  function rendreBoites() {
    $('#boites-compte').textContent = pluriel(etat.boites.length, 'boîte', 'boîtes') + ' · ' + pluriel(nbFeutres(), 'feutre', 'feutres');
    $('#liste-boites').innerHTML = etat.boites.map((b) =>
      '<button type="button" class="boite" data-boite="' + esc(b.id) + '"><div class="texte"><div class="nom">' + esc(b.nom) + '</div>' +
      '<div class="petit">' + pluriel(b.feutres.length, 'feutre', 'feutres') + '</div>' +
      '<div class="bande">' + b.feutres.slice(0, 18).map((f) => '<i style="background:' + f.c + '"></i>').join('') + '</div></div>' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>').join('');
  }
  $('#liste-boites').addEventListener('click', (e) => {
    const b = e.target.closest('[data-boite]');
    if (b) location.hash = '#boite/' + b.dataset.boite;
  });
  $('#btn-nouvelle-boite').addEventListener('click', () => {
    const f = $('#form-boite');
    f.hidden = !f.hidden;
    if (!f.hidden) { $('#boite-nom').value = ''; $('#boite-nom').focus(); }
  });
  $('#form-boite').addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = $('#boite-nom').value.trim();
    if (!nom) return;
    const b = { id: 'b' + Date.now().toString(36), nom: nom.slice(0, 40), feutres: [] };
    etat.boites.push(b);
    sauverFeutres();
    $('#form-boite').hidden = true;
    location.hash = '#boite/' + b.id;
  });

  // ----- Recevoir une boîte (lien #recevoir/<code>) -----
  function erreurBoites(t) { const p = $('#boites-erreur'); p.textContent = t; p.hidden = !t; }
  function rendreRecue() {
    const r = etat.recue, bloc = $('#boite-recue');
    bloc.hidden = !r;
    if (!r) { bloc.innerHTML = ''; return; }
    const deja = etat.boites.some((b) => P.coder(b) === r.code);
    bloc.innerHTML = '<div class="petit">On t\'envoie une boîte</div><div class="nom">' + esc(r.nom) + '</div>' +
      '<div class="petit">' + pluriel(r.feutres.length, 'feutre', 'feutres') + (deja ? ' · tu as déjà cette boîte, identique' : '') + '</div>' +
      '<div class="bande">' + r.feutres.slice(0, 18).map((f) => '<i style="background:' + f.c + '"></i>').join('') + '</div>' +
      '<div class="deux"><button type="button" class="bouton principal compact" data-recue="oui">Ajouter</button>' +
      '<button type="button" class="bouton compact" data-recue="non">Non merci</button></div>';
  }
  function nomLibre(nom) {
    const pris = (x) => etat.boites.some((b) => b.nom === x);
    let x = nom;
    for (let k = 2; pris(x); k++) x = nom.slice(0, 34) + ' (' + k + ')';
    return x;
  }
  $('#boite-recue').addEventListener('click', (e) => {
    const b = e.target.closest('[data-recue]'), r = etat.recue;
    if (!b || !r) return;
    let cible = '#feutres';
    if (b.dataset.recue === 'oui') {
      const n = { id: 'b' + Date.now().toString(36), nom: nomLibre(r.nom), feutres: r.feutres.map((f) => ({ n: norm(f.n), c: f.c, src: f.src })).sort(comparer) };
      etat.boites.push(n);
      sauverFeutres();
      cible = '#boite/' + n.id;
    }
    history.replaceState(null, '', '#feutres');   // recharger la page ne repropose pas la boîte
    if (cible !== '#feutres') location.hash = cible; else route();
  });
  $('#btn-recevoir').addEventListener('click', () => {
    const f = $('#form-recevoir');
    f.hidden = !f.hidden;
    erreurBoites('');
    if (!f.hidden) { $('#recevoir-lien').value = ''; $('#recevoir-lien').focus(); }
  });
  $('#form-recevoir').addEventListener('submit', (e) => {
    e.preventDefault();
    const r = P.decoder($('#recevoir-lien').value);
    if (!r) return erreurBoites(LIEN_ABIME);
    $('#form-recevoir').hidden = true;
    if (location.hash === '#recevoir/' + r.code) route(); else location.hash = '#recevoir/' + r.code;
  });
  const LIEN_ABIME = 'Ce lien est incomplet ou abîmé. Copie-le en entier, ou demande qu\'on te le renvoie.';

  // ----- Une boîte -----
  function rendreFeutres() {
    const b = boiteCourante();
    $('#boite-titre').textContent = b.nom;
    $('#feutres-compte').textContent = pluriel(etat.feutres.length, 'feutre enregistré', 'feutres enregistrés');
    $('#liste-feutres').innerHTML = etat.feutres.length ? etat.feutres.map((f, i) =>
      '<div class="ligne">' +
      '<input type="color" class="pastille" value="' + f.c + '" data-i="' + i + '" data-k="c" aria-label="Couleur du feutre ' + esc(f.n) + '">' +
      '<div class="texte"><div class="nom">N° ' + esc(f.n) + '</div><div class="hex">' + f.c.toUpperCase() + '</div></div>' +
      '<span class="puce">' + (f.src === 'photo' ? 'd\'après photo' : 'saisi') + '</span>' +
      '<button type="button" class="x" data-suppr="' + i + '" aria-label="Supprimer le feutre ' + esc(f.n) + '">✕</button>' +
      '</div>').join('') : '<p class="vide">Aucun feutre pour l\'instant. Commence par la photo d\'un nuancier.</p>';
  }
  lier($('#liste-feutres'), () => etat.feutres, {
    rendre: rendreFeutres, apres: sauverFeutres,
    avant: (f) => confirm('Supprimer le feutre N° ' + f.n + ' ?')
  });

  $('#btn-renommer').addEventListener('click', () => {
    const b = boiteCourante(), nom = prompt('Nom de la boîte', b.nom);
    if (nom === null || !nom.trim()) return;
    b.nom = nom.trim().slice(0, 40);
    sauverFeutres();
    rendreFeutres();
  });
  $('#btn-suppr-boite').addEventListener('click', () => {
    const b = boiteCourante();
    if (etat.boites.length < 2) return message('Il faut garder au moins une boîte.');
    if (!confirm('Supprimer la boîte « ' + b.nom + ' » et ses ' + pluriel(b.feutres.length, 'feutre', 'feutres') + ' ?')) return;
    etat.boites = etat.boites.filter((x) => x !== b);
    etat.courante = null;
    sauverFeutres();
    location.hash = '#feutres';
  });

  // ----- Envoyer une boîte -----
  function messageEnvoi(t) { const p = $('#envoi-message'); p.textContent = t; p.hidden = !t; }
  $('#btn-envoyer').addEventListener('click', async () => {
    const b = boiteCourante();
    if (!b.feutres.length) return messageEnvoi('Cette boîte est vide : ajoute d\'abord des feutres.');
    const faux = b.feutres.find((f) => !numOk(f.n));
    if (faux) return messageEnvoi('Numéro à corriger avant l\'envoi : « ' + faux.n + ' ».');
    messageEnvoi('');
    const lien = location.href.split('#')[0] + '#recevoir/' + P.coder(b);
    if (navigator.share) {
      try { await navigator.share({ title: 'Boîte de feutres : ' + b.nom, url: lien }); return; } catch (e) {
        if (e.name === 'AbortError') return;       // partage annulé
      }
    }
    try {
      await navigator.clipboard.writeText(lien);
      messageEnvoi('Lien copié : colle-le dans un message.');
    } catch (e) { prompt('Copie ce lien et envoie-le :', lien); }
  });

  function message(texte) {
    const m = $('#feutres-message');
    m.textContent = texte; m.hidden = !texte;
    clearTimeout(message.t);
    if (texte) message.t = setTimeout(() => { m.hidden = true; }, 6000);
  }

  $('#btn-main-feutre').addEventListener('click', () => {
    const f = $('#form-main');
    f.hidden = !f.hidden;
    if (!f.hidden) { $('#main-n').value = norm(String(prochain(etat.feutres))); $('#main-n').focus(); }
  });
  $('#form-main').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = norm($('#main-n').value.trim()), c = $('#main-c').value;
    if (!numOk(n) || !hexOk(c)) return message('Numéro : lettres et chiffres, 6 caractères au plus.');
    etat.feutres = etat.feutres.filter((f) => f.n !== n);
    etat.feutres.push({ n: n, c: c.toLowerCase(), src: 'main' });
    etat.feutres.sort(comparer);
    sauverFeutres();
    $('#form-main').hidden = true;
    rendreFeutres();
    message('Feutre N° ' + n + ' ajouté.');
  });

  // ----- Lecture d'une photo -----
  function demanderPhoto(cible, mode) {
    etat.attente = { cible: cible, mode: mode };
    const f = $('#fichier');
    f.value = '';
    f.click();
  }

  function chargerImage(fichier) {
    return new Promise((ok, ko) => {
      const url = URL.createObjectURL(fichier), im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); ok(im); };
      im.onerror = () => { URL.revokeObjectURL(url); ko(new Error('image illisible')); };
      im.src = url;
    });
  }

  const suivant = () => prochain((etat.rev.cible === 'feutres' ? etat.feutres : etat.brouillon.legende).concat(etat.rev.lignes));

  // Copie réduite (560 px au plus) pour la lecture des carrés et des pastilles
  function reduire(cv) {
    const k = Math.min(1, 560 / Math.max(cv.width, cv.height));
    const pt = document.createElement('canvas');
    pt.width = Math.max(1, Math.round(cv.width * k)); pt.height = Math.max(1, Math.round(cv.height * k));
    const ctx = pt.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(cv, 0, 0, pt.width, pt.height);
    return { k: k, data: ctx.getImageData(0, 0, pt.width, pt.height) };
  }

  async function traiterPhoto(fichier) {
    const att = etat.attente;
    if (!att) return;
    try {
      const im = await chargerImage(fichier);
      const k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(im.naturalWidth * k));
      cv.height = Math.max(1, Math.round(im.naturalHeight * k));
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(im, 0, 0, cv.width, cv.height);
      const data = ctx.getImageData(0, 0, cv.width, cv.height);

      if (!etat.rev || etat.rev.cible !== att.cible) etat.rev = { cible: att.cible, lignes: [] };
      const rev = etat.rev;
      rev.lignes.forEach((l) => { delete l.x; delete l.y; delete l.dec; });
      rev.mode = att.mode; rev.canvas = cv; rev.data = data;
      rev.papier = C.fondLocal(data);
      rev.trouves = 0; rev.grille = null; rev.depart = 1;
      if (att.mode === 'traits') rev.grille = C.analyserNuancier(data);
      if (rev.grille) {
        rev.grille.elements.forEach((el) => rev.lignes.push({ n: norm(String(rev.depart + el.dec)), c: el.c, x: el.cx, y: el.cy, dec: el.dec }));
        rev.trouves = rev.grille.elements.length;
      } else if (att.mode !== 'un') {
        const pt = reduire(cv);
        const res = C.analyserImage(pt.data, { mode: att.mode });
        res.elements.forEach((el) => rev.lignes.push({
          n: att.cible === 'feutres' ? norm(String(suivant())) : String(suivant()), c: el.c, x: el.cx / pt.k, y: el.cy / pt.k
        }));
        rev.trouves = res.elements.length;
      }
      if (location.hash === '#photo') afficher('photo'); else location.hash = '#photo';
    } catch (e) {
      const m = $('#feutres-message');
      m.textContent = 'Cette photo n\'a pas pu être lue. Essaie une autre photo.';
      m.hidden = false;
    }
  }
  $('#fichier').addEventListener('change', (e) => { if (e.target.files[0]) traiterPhoto(e.target.files[0]); });

  function dessinerPhoto() {
    const rev = etat.rev, cv = $('#photo-canvas');
    cv.width = rev.canvas.width; cv.height = rev.canvas.height;
    const ctx = cv.getContext('2d'), u = cv.width / 560;
    ctx.drawImage(rev.canvas, 0, 0);
    const dense = rev.lignes.length > 40;   // grande grille : de petits ronds, sans numéros
    ctx.font = 'bold ' + Math.round(13 * u) + 'px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    rev.lignes.forEach((l) => {
      if (l.x == null) return;
      ctx.beginPath(); ctx.arc(l.x, l.y, (dense ? 4 : 13) * u, 0, Math.PI * 2);
      if (dense) { ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#17806D'; ctx.stroke(); return; }
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
      ctx.lineWidth = 3 * u; ctx.strokeStyle = '#17806D'; ctx.stroke();
      ctx.fillStyle = '#1F1D18'; ctx.fillText(l.n, l.x, l.y + u);
    });
  }

  function rendrePhoto() {
    const rev = etat.rev, feutres = rev.cible === 'feutres', n = rev.lignes.length;
    $('#photo-titre').textContent = feutres ? 'Ajouter des feutres' : 'Photo de la légende';
    dessinerPhoto();
    let info;
    const premier = $('#photo-premier');
    premier.hidden = !rev.grille;
    if (rev.grille && document.activeElement !== $('#premier-n')) $('#premier-n').value = String(rev.depart);
    if (rev.grille) {
      const g = rev.grille, pris = new Set(rev.lignes.map((l) => l.n));
      const manq = g.manquants.map((d) => norm(String(rev.depart + d))).filter((m) => !pris.has(m));
      info = pluriel(rev.trouves, 'feutre repéré', 'feutres repérés') + ' (' + g.lignes + ' lignes de ' + g.colonnes + ') d\'après les numéros imprimés. ' +
        'Les numéros suivent l\'ordre de la grille : vérifie le premier.' +
        (manq.length ? ' Pas repérés : ' + manq.slice(0, 8).join(', ') + (manq.length > 8 ? '…' : '') + '. Touche la photo pour les ajouter.' : '');
    } else if (rev.mode === 'un') info = n ? 'Vérifie le numéro. Touche la photo pour ajouter un autre feutre.' : 'Touche le carré colorié du feutre sur la photo.';
    else if (!rev.trouves && !n) info = 'Aucune couleur repérée. Touche les carrés coloriés sur la photo, ou refais la photo à plat, en pleine lumière.';
    else info = (rev.trouves ? pluriel(rev.trouves, 'couleur repérée', 'couleurs repérées') + ' sur la photo. ' : '') + 'Vérifie les numéros. Touche la photo pour en ajouter une.';
    $('#photo-info').textContent = info;
    $('#photo-liste').innerHTML = htmlEditable(rev.lignes, feutres ? 'feutre' : 'numéro', !feutres);
    const v = $('#photo-valider');
    v.textContent = feutres ? 'Ajouter ' + (n > 1 ? 'ces ' + n + ' feutres' : n === 1 ? 'ce feutre' : 'les feutres') : 'Ajouter ' + (n > 1 ? 'ces ' + n + ' couleurs' : n === 1 ? 'cette couleur' : 'les couleurs') + ' à la légende';
    v.setAttribute('aria-disabled', n ? 'false' : 'true');
    $('#photo-erreur').hidden = true;
  }
  lier($('#photo-liste'), () => (etat.rev ? etat.rev.lignes : []), { rendre: rendrePhoto, apres: () => { if (etat.rev) dessinerPhoto(); } });

  $('#photo-canvas').addEventListener('click', (e) => {
    const rev = etat.rev, cv = $('#photo-canvas'), r = cv.getBoundingClientRect();
    if (!rev) return;
    const x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
    let ligne = { c: C.echantillon(rev.data, x, y, rev.papier), x: x, y: y };
    const pris = new Set(rev.lignes.map((l) => l.n));
    const libre = rev.grille ? rev.grille.manquants.map((d) => norm(String(rev.depart + d))).filter((m) => !pris.has(m)) : [];
    ligne.n = libre.length ? libre[0] : (rev.cible === 'feutres' ? norm(String(suivant())) : String(suivant()));
    rev.lignes.push(ligne);
    rendrePhoto();
  });

  $('#premier-n').addEventListener('input', (e) => {
    const rev = etat.rev, v = parseInt(e.target.value, 10);
    if (!rev || !rev.grille || !isFinite(v) || v < 0 || v > 9999) return;
    rev.depart = v;
    rev.lignes.forEach((l) => { if (l.dec != null) l.n = norm(String(v + l.dec)); });
    $('#photo-liste').innerHTML = htmlEditable(rev.lignes, 'feutre', false);
    dessinerPhoto();
  });

  function erreurPhoto(t) { const p = $('#photo-erreur'); p.textContent = t; p.hidden = false; }
  $('#photo-valider').addEventListener('click', () => {
    const rev = etat.rev;
    if (!rev || !rev.lignes.length) return erreurPhoto('Aucune couleur à ajouter. Touche la photo pour en choisir une.');
    const vus = new Set();
    if (rev.cible === 'feutres') rev.lignes.forEach((l) => { l.n = norm(String(l.n).trim()); });
    for (const l of rev.lignes) {
      if (!numOk(l.n)) return erreurPhoto('Un numéro manque ou est trop long (lettres et chiffres, 6 au plus).');
      if (vus.has(l.n)) return erreurPhoto('Le numéro ' + l.n + ' est utilisé deux fois.');
      vus.add(l.n);
    }
    const n = rev.lignes.length;
    if (rev.cible === 'feutres') {
      etat.feutres = etat.feutres.filter((f) => !vus.has(f.n)).concat(rev.lignes.map((l) => ({ n: l.n, c: l.c.toLowerCase(), src: 'photo' })));
      etat.feutres.sort(comparer);
      sauverFeutres();
      etat.rev = null;
      message(pluriel(n, 'feutre ajouté', 'feutres ajoutés') + '.');
      location.hash = '#boite/' + etat.courante;
    } else {
      const b = etat.brouillon;
      b.legende = b.legende.filter((l) => !vus.has(l.n)).concat(rev.lignes.map((l) => ({ n: l.n, c: l.c.toLowerCase() })));
      b.legende.sort(comparer);
      etat.rev = null;
      location.hash = '#nouveau';
    }
  });
  $('#photo-autre').addEventListener('click', () => {
    const rev = etat.rev;
    demanderPhoto(rev.cible, rev.mode === 'un' ? (rev.cible === 'feutres' ? 'traits' : 'pastilles') : rev.mode);
  });
  $('#photo-retour').addEventListener('click', () => {
    const rev = etat.rev;
    if (rev && rev.lignes.length && !confirm('Abandonner ces ' + rev.lignes.length + ' couleurs ?')) return;
    const cible = rev ? rev.cible : 'feutres';
    etat.rev = null;
    location.hash = cible === 'feutres' ? '#boite/' + etat.courante : '#nouveau';
  });
  $('#btn-photo-feutres').addEventListener('click', () => demanderPhoto('feutres', 'traits'));
  $('#btn-un-feutre').addEventListener('click', () => demanderPhoto('feutres', 'un'));

  // ----- Nouveau coloriage -----
  function rendreNouveau() {
    const b = etat.brouillon;
    $('#titre').value = b.titre;
    $('#liste-legende').innerHTML = htmlEditable(b.legende, 'numéro', true);
    $('#legende-compte').textContent = pluriel(b.legende.length, 'couleur dans la légende', 'couleurs dans la légende');
    $('#nouveau-erreur').hidden = true;
  }
  lier($('#liste-legende'), () => etat.brouillon.legende, { rendre: rendreNouveau });
  $('#titre').addEventListener('input', (e) => { etat.brouillon.titre = e.target.value; });

  function ajouterLigneLegende() {
    const b = etat.brouillon;
    b.legende.push({ n: String(prochain(b.legende)), c: '#ffffff' });
    rendreNouveau();
    const champs = $('#liste-legende').querySelectorAll('input[data-k=n]');
    if (champs.length) champs[champs.length - 1].focus();
  }
  $('#btn-photo-legende').addEventListener('click', () => demanderPhoto('legende', 'pastilles'));
  $('#btn-main-legende').addEventListener('click', ajouterLigneLegende);
  $('#btn-ajout-couleur').addEventListener('click', ajouterLigneLegende);
  $('#nouveau-retour').addEventListener('click', () => {
    const b = etat.brouillon;
    if ((b.titre.trim() || b.legende.length) && !confirm('Abandonner ce coloriage ?')) return;
    etat.brouillon = { titre: '', legende: [] };
    location.hash = '#coloriages';
  });
  $('#btn-creer').addEventListener('click', () => {
    const b = etat.brouillon, titre = b.titre.trim(), e = $('#nouveau-erreur');
    const fail = (t) => { e.textContent = t; e.hidden = false; };
    if (!titre) return fail('Donne un titre au coloriage.');
    if (!b.legende.length) return fail('Ajoute au moins une couleur à la légende.');
    const vus = new Set();
    for (const l of b.legende) {
      if (!numOk(l.n)) return fail('Un numéro de la légende manque ou est trop long.');
      if (vus.has(l.n)) return fail('Le numéro ' + l.n + ' est utilisé deux fois.');
      vus.add(l.n);
    }
    etat.projets.unshift({
      id: Date.now().toString(36), titre: titre,
      legende: b.legende.map((l) => ({ n: l.n, c: l.c.toLowerCase() })).sort(comparer),
      maj: new Date().toISOString()
    });
    sauverProjets();
    etat.brouillon = { titre: '', legende: [] };
    location.hash = '#coloriages';
  });

  // ----- Mes coloriages -----
  function rendreColoriages() {
    $('#coloriages-compte').textContent = pluriel(etat.projets.length, 'coloriage', 'coloriages');
    $('#liste-coloriages').innerHTML = etat.projets.length ? etat.projets.map((p, i) =>
      '<div class="projet"><div class="texte"><div class="nom">' + esc(p.titre) + '</div>' +
      '<div class="petit">' + pluriel(p.legende.length, 'couleur', 'couleurs') + ' · ' + new Date(p.maj).toLocaleDateString('fr-FR') + '</div>' +
      '<div class="bande">' + p.legende.filter((l) => hexOk(l.c)).map((l) => '<i style="background:' + l.c + '"></i>').join('') + '</div></div>' +
      '<button type="button" class="bouton compact" data-corr="' + esc(p.id) + '">Quel feutre ?</button>' +
      '<button type="button" class="x" data-suppr="' + i + '" aria-label="Supprimer ' + esc(p.titre) + '">✕</button></div>').join('')
      : '<p class="vide">Aucun coloriage pour l\'instant.</p>';
  }
  lier($('#liste-coloriages'), () => etat.projets, {
    rendre: rendreColoriages, apres: sauverProjets,
    avant: (p) => confirm('Supprimer « ' + p.titre + ' » ?')
  });
  $('#btn-nouveau').addEventListener('click', () => { location.hash = '#nouveau'; });
  $('#liste-coloriages').addEventListener('click', (e) => {
    const b = e.target.closest('[data-corr]');
    if (b) location.hash = '#correspondance/' + b.dataset.corr;
  });

  // ----- Quel feutre prendre ? -----
  function rendreCorrespondance(id) {
    const p = etat.projets.find((x) => x.id === id);
    const liste = $('#corr-liste');
    if (!p) { location.hash = '#coloriages'; return; }
    etat.corrId = id;
    const sans = Array.isArray(p.sans) ? p.sans : [];
    const legende = p.legende.filter((l) => numOk(l.n) && hexOk(l.c));
    const pioche = [];
    etat.boites.forEach((b) => { if (sans.indexOf(b.id) < 0) b.feutres.forEach((f) => pioche.push({ n: f.n, c: f.c, boite: b.nom })); });
    $('#corr-boites').innerHTML = '<div class="gras">Boîtes utilisées pour ce coloriage</div>' + etat.boites.map((b) => {
      const on = sans.indexOf(b.id) < 0;
      return '<div class="inter"><div class="texte"><div class="nom">' + esc(b.nom) + '</div><div class="petit">' + pluriel(b.feutres.length, 'feutre', 'feutres') + '</div></div>' +
        '<button type="button" class="bascule" role="switch" aria-checked="' + on + '" data-bascule="' + esc(b.id) + '" aria-label="Utiliser la boîte ' + esc(b.nom) + '"><i></i></button></div>';
    }).join('');
    $('#corr-sous').textContent = p.titre + ' · ' + pluriel(legende.length, 'couleur', 'couleurs') + ', ' + pluriel(pioche.length, 'feutre comparé', 'feutres comparés');
    if (!pioche.length) {
      liste.innerHTML = '<p class="vide">' + (nbFeutres() ? 'Aucune boîte utilisée : active-en au moins une.' : 'Aucun feutre enregistré : ajoute d\'abord ta boîte dans « Mes feutres ».') + '</p>';
      return;
    }
    const plusieurs = etat.boites.length > 1;
    liste.innerHTML = C.correspondance(legende, pioche).map((r) => {
      const niveau = r.ecart <= C.SEUIL_PROCHE ? '' : r.ecart <= C.SEUIL_ALERTE ? ' moyen' : ' alerte';
      const texte = niveau === '' ? 'Très proche' : niveau === ' moyen' ? 'Un peu différent' : 'Aucun assez proche';
      return '<div class="carte' + (niveau === ' alerte' ? ' alerte' : '') + '">' +
        '<div class="case">Case<b>' + esc(r.n) + '</b></div>' +
        '<div class="duo"><i style="background:' + r.c + '"></i><i style="background:' + r.feutre.c + '"></i></div>' +
        '<div class="feutre">Feutre<b>' + esc(r.feutre.n) + '</b><span class="etat' + niveau + '">' + texte + '</span>' +
        '<span>écart ' + r.ecart.toFixed(1).replace('.', ',') + '</span>' + (plusieurs ? '<span class="dans">' + esc(r.feutre.boite) + '</span>' : '') + '</div></div>';
    }).join('');
  }
  $('#corr-boites').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bascule]');
    const p = b && etat.projets.find((x) => x.id === etat.corrId);
    if (!p) return;
    const sans = Array.isArray(p.sans) ? p.sans.slice() : [], i = sans.indexOf(b.dataset.bascule);
    if (i >= 0) sans.splice(i, 1); else sans.push(b.dataset.bascule);
    p.sans = sans;
    sauverProjets();
    rendreCorrespondance(p.id);
  });
  $('#corr-retour').addEventListener('click', () => { location.hash = '#coloriages'; });

  // ----- Écrans -----
  function afficher(nom) {
    document.querySelectorAll('.ecran').forEach((s) => { s.hidden = s.id !== 'ecran-' + nom; });
    $('#nav').hidden = nom !== 'feutres' && nom !== 'coloriages' && nom !== 'boite';
    $('#nav-feutres').setAttribute('aria-current', nom === 'feutres' || nom === 'boite' ? 'page' : 'false');
    $('#nav-coloriages').setAttribute('aria-current', nom === 'coloriages' ? 'page' : 'false');
    if (nom === 'feutres') { rendreBoites(); rendreRecue(); }
    else if (nom === 'boite') { messageEnvoi(''); rendreFeutres(); }
    else if (nom === 'coloriages') rendreColoriages();
    else if (nom === 'nouveau') rendreNouveau();
    else if (nom === 'photo') rendrePhoto();
    else if (nom === 'correspondance') rendreCorrespondance(location.hash.split('/')[1] || '');
    window.scrollTo(0, 0);
  }
  function route() {
    let nom = (location.hash.slice(1) || 'feutres').split('/')[0];
    // Le lien reste dans l'adresse tant qu'on n'a pas répondu : « Ouvrir dans le navigateur » le garde.
    etat.recue = nom === 'recevoir' ? P.decoder(location.hash) : null;
    erreurBoites(nom === 'recevoir' && !etat.recue ? LIEN_ABIME : '');
    if (['feutres', 'boite', 'coloriages', 'nouveau', 'photo', 'correspondance'].indexOf(nom) < 0) nom = 'feutres';
    if (nom === 'boite') {
      const id = location.hash.split('/')[1];
      if (etat.boites.some((b) => b.id === id)) etat.courante = id; else { nom = 'feutres'; history.replaceState(null, '', '#feutres'); }
    }
    if (nom === 'photo' && !etat.rev) { nom = 'feutres'; history.replaceState(null, '', '#feutres'); }
    afficher(nom);
  }
  window.addEventListener('hashchange', route);
  // Un lien reçu s'ouvre souvent dans un nouvel onglet : l'ancien relit les boîtes, sinon il les écraserait.
  function relire() {
    if (document.hidden || stocke() === vu) return;
    charger();
    if (!/^#(photo|nouveau)/.test(location.hash)) route();
  }
  window.addEventListener('storage', relire);
  document.addEventListener('visibilitychange', relire);
  route();
})();
