/* Couleurs : conversions, écart Delta E 2000 et lecture d'une photo (sans dépendance).
   Fonctions pures : elles servent à l'appli (navigateur) et à outils/verifications.js (Node). */
(function (racine) {
  'use strict';

  function hexVersRgb(h) {
    let s = String(h).replace('#', '');
    if (s.length === 3) s = s.split('').map((x) => x + x).join('');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }

  function rgbVersHex(r, g, b) {
    const x = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + x(r) + x(g) + x(b);
  }

  // sRGB (0-255) → CIELAB, blanc de référence D65
  const LIN = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    LIN[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  const EPS = 216 / 24389, KAPPA = 24389 / 27;
  function f(t) { return t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116; }

  function rgbVersLab(r, g, b) {
    const R = LIN[Math.max(0, Math.min(255, Math.round(r)))];
    const G = LIN[Math.max(0, Math.min(255, Math.round(g)))];
    const B = LIN[Math.max(0, Math.min(255, Math.round(b)))];
    const X = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
    const Y = R * 0.2126729 + G * 0.7151522 + B * 0.0721750;
    const Z = (R * 0.0193339 + G * 0.1191920 + B * 0.9503041) / 1.08883;
    const fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function hexVersLab(h) {
    const c = hexVersRgb(h);
    return rgbVersLab(c[0], c[1], c[2]);
  }

  // Écart de couleur CIEDE2000 entre deux couleurs [L, a, b]
  // (Sharma, Wu, Dalal, 2005 : voir README, section Crédits)
  function deltaE2000(lab1, lab2) {
    const rad = Math.PI / 180, deg = 180 / Math.PI;
    const L1 = lab1[0], a1 = lab1[1], b1 = lab1[2];
    const L2 = lab2[0], a2 = lab2[1], b2 = lab2[2];
    const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
    const Cm7 = Math.pow((C1 + C2) / 2, 7);
    const G = 0.5 * (1 - Math.sqrt(Cm7 / (Cm7 + Math.pow(25, 7))));
    const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
    const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
    const teinte = (b, ap) => {
      if (b === 0 && ap === 0) return 0;
      const h = Math.atan2(b, ap) * deg;
      return h < 0 ? h + 360 : h;
    };
    const h1p = teinte(b1, a1p), h2p = teinte(b2, a2p);
    const dLp = L2 - L1, dCp = C2p - C1p;
    let dhp = 0;
    if (C1p * C2p !== 0) {
      dhp = h2p - h1p;
      if (dhp > 180) dhp -= 360;
      else if (dhp < -180) dhp += 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * rad / 2);
    const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
    let hbp;
    if (C1p * C2p === 0) hbp = h1p + h2p;
    else if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbp = (h1p + h2p + 360) / 2;
    else hbp = (h1p + h2p - 360) / 2;
    const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad)
      + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
    const dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
    const Cbp7 = Math.pow(Cbp, 7);
    const Rc = 2 * Math.sqrt(Cbp7 / (Cbp7 + Math.pow(25, 7)));
    const Sl = 1 + 0.015 * Math.pow(Lbp - 50, 2) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
    const Sc = 1 + 0.045 * Cbp;
    const Sh = 1 + 0.015 * Cbp * T;
    const Rt = -Math.sin(2 * dTheta * rad) * Rc;
    const x = dLp / Sl, y = dCp / Sc, z = dHp / Sh;
    return Math.sqrt(x * x + y * y + z * z + Rt * y * z);
  }

  // Balance des blancs : la couleur du papier blanc devient (255, 255, 255)
  function balanceBlancs(rgb, papier) {
    return rgb.map((v, i) => (papier[i] < 50 ? v : Math.min(255, v * 255 / papier[i])));
  }

  function mediane(histo, total) {
    let cumul = 0;
    for (let v = 0; v < 256; v++) {
      cumul += histo[v];
      if (cumul >= total / 2) return v;
    }
    return 255;
  }

  // Couleur du papier : médiane des 30 % de pixels les plus clairs
  function estimerPapier(img) {
    const d = img.data, n = img.width * img.height;
    const lum = new Uint32Array(256);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      lum[((d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000) | 0]++;
    }
    let cumul = 0, seuil = 0;
    for (let l = 255; l >= 0; l--) {
      cumul += lum[l];
      if (cumul >= n * 0.3) { seuil = l; break; }
    }
    const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      if (((d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000) >= seuil) {
        hr[d[p]]++; hg[d[p + 1]]++; hb[d[p + 2]]++; total++;
      }
    }
    return [mediane(hr, total), mediane(hg, total), mediane(hb, total)];
  }

  function eroder(masque, w, h) {
    const sortie = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (masque[i] && masque[i - 1] && masque[i + 1] && masque[i - w] && masque[i + w]) sortie[i] = 1;
      }
    }
    return sortie;
  }

  // Fond de la photo, mesuré par blocs : la lumière change d'un coin à l'autre de la page
  // (ombre, reflet), donc la couleur du papier aussi. Chaque bloc prend la couleur la plus
  // claire et la plus neutre de son voisinage (3 x 3 blocs), ce qui ignore les taches de couleur.
  function fondLocal(img) {
    const w = img.width, h = img.height, d = img.data;
    const B = Math.max(16, Math.round(Math.min(w, h) / 28));
    const nx = Math.ceil(w / B), ny = Math.ceil(h / B);
    const brut = new Float32Array(nx * ny * 3), score = new Float32Array(nx * ny);
    const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
    const pas = B >= 32 ? 2 : 1;
    for (let by = 0; by < ny; by++) {
      for (let bx = 0; bx < nx; bx++) {
        hr.fill(0); hg.fill(0); hb.fill(0);
        let total = 0;
        for (let y = by * B; y < Math.min(h, by * B + B); y += pas) {
          for (let x = bx * B; x < Math.min(w, bx * B + B); x += pas) {
            const p = (y * w + x) * 4;
            hr[d[p]]++; hg[d[p + 1]]++; hb[d[p + 2]]++; total++;
          }
        }
        const q = (hh) => {
          let c = 0;
          for (let v = 0; v < 256; v++) { c += hh[v]; if (c >= total * 0.75) return v; }
          return 255;
        };
        const r = q(hr), g = q(hg), b = q(hb), i = by * nx + bx;
        brut[i * 3] = r; brut[i * 3 + 1] = g; brut[i * 3 + 2] = b;
        score[i] = (299 * r + 587 * g + 114 * b) / 1000 - (Math.max(r, g, b) - Math.min(r, g, b));
      }
    }
    const couleur = new Float32Array(nx * ny * 3), lab = new Float32Array(nx * ny * 3);
    for (let by = 0; by < ny; by++) {
      for (let bx = 0; bx < nx; bx++) {
        let meilleur = -1e9, bi = by * nx + bx;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const x = bx + dx, y = by + dy;
            if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
            if (score[y * nx + x] > meilleur) { meilleur = score[y * nx + x]; bi = y * nx + x; }
          }
        }
        const i = by * nx + bx;
        couleur[i * 3] = brut[bi * 3]; couleur[i * 3 + 1] = brut[bi * 3 + 1]; couleur[i * 3 + 2] = brut[bi * 3 + 2];
        const L = rgbVersLab(couleur[i * 3], couleur[i * 3 + 1], couleur[i * 3 + 2]);
        lab[i * 3] = L[0]; lab[i * 3 + 1] = L[1]; lab[i * 3 + 2] = L[2];
      }
    }
    function interp(tab, x, y, sortie) {
      const fx = Math.max(0, Math.min(nx - 1, x / B - 0.5)), fy = Math.max(0, Math.min(ny - 1, y / B - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(nx - 1, x0 + 1), y1 = Math.min(ny - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      for (let k = 0; k < 3; k++) {
        const haut = tab[(y0 * nx + x0) * 3 + k] * (1 - tx) + tab[(y0 * nx + x1) * 3 + k] * tx;
        const bas = tab[(y1 * nx + x0) * 3 + k] * (1 - tx) + tab[(y1 * nx + x1) * 3 + k] * tx;
        sortie[k] = haut * (1 - ty) + bas * ty;
      }
    }
    return {
      rgbEn: (x, y) => { const o = [0, 0, 0]; interp(couleur, x, y, o); return o; },
      labEn: (x, y, sortie) => interp(lab, x, y, sortie),
      moyen: () => {
        const med = (k) => {
          const v = [];
          for (let i = 0; i < nx * ny; i++) v.push(couleur[i * 3 + k]);
          v.sort((a, b) => a - b);
          return Math.round(v[v.length >> 1]);
        };
        return [med(0), med(1), med(2)];
      }
    };
  }

  // Légende en colonne ou en ligne : les carrés se touchent parfois (ombre, bord de page) et certains
  // ne sont alors pas repérés. Quand au moins 4 carrés sont alignés à intervalle régulier, on prolonge
  // la file aux deux bouts tant que la place voulue contient un aplat de couleur différent du fond.
  function prolonger(img, fond, elements) {
    if (elements.length < 4) return;
    const w = img.width, h = img.height, d = img.data;
    const cote = Math.sqrt(elements.map((e) => e.aire).sort((a, b) => a - b)[elements.length >> 1]) + 2;
    const vertical = (() => {
      const xs = elements.map((e) => e.cx), ys = elements.map((e) => e.cy);
      const etendue = (v) => Math.max(...v) - Math.min(...v);
      return etendue(ys) >= etendue(xs);
    })();
    const ax = vertical ? 'cy' : 'cx', bx = vertical ? 'cx' : 'cy';
    const file = elements.slice().sort((a, b) => a[ax] - b[ax]);
    // On ne garde que ceux alignés sur la médiane de l'autre coordonnée
    const med = file.map((e) => e[bx]).sort((a, b) => a - b)[file.length >> 1];
    const ligne = file.filter((e) => Math.abs(e[bx] - med) < 0.5 * cote);
    if (ligne.length < 4) return;
    const pas = [];
    for (let i = 1; i < ligne.length; i++) pas.push(ligne[i][ax] - ligne[i - 1][ax]);
    const pasMed = pas.slice().sort((a, b) => a - b)[pas.length >> 1];
    if (pasMed < 0.9 * cote) return;                      // pas une file de carrés espacés
    const lab = [0, 0, 0];
    const echant = (x, y, minDE) => {
      const r = Math.max(2, Math.round(0.3 * cote));
      const x0 = Math.round(x), y0 = Math.round(y);
      if (x0 - r < 0 || y0 - r < 0 || x0 + r >= w || y0 + r >= h) return null;
      const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256), hl = new Uint32Array(256);
      let total = 0;
      for (let j = y0 - r; j <= y0 + r; j++) for (let i = x0 - r; i <= x0 + r; i++) {
        const p = (j * w + i) * 4;
        hr[d[p]]++; hg[d[p + 1]]++; hb[d[p + 2]]++; hl[Math.round((299 * d[p] + 587 * d[p + 1] + 114 * d[p + 2]) / 1000)]++; total++;
      }
      const quart = (hh, q) => { let c = 0; for (let v = 0; v < 256; v++) { c += hh[v]; if (c >= total * q) return v; } return 255; };
      if (quart(hl, 0.75) - quart(hl, 0.25) > 45) return null;       // pas un aplat
      const rgb = [mediane(hr, total), mediane(hg, total), mediane(hb, total)];
      fond.labEn(x, y, lab);
      const l = rgbVersLab(rgb[0], rgb[1], rgb[2]);
      if (Math.hypot(l[0] - lab[0], l[1] - lab[1], l[2] - lab[2]) < minDE) return null;   // c'est du fond
      return rgb;
    };
    const gauche = (x, y) => {                              // le bord de la page autour doit être du fond
      const dx = vertical ? 0.95 * cote : 0, dy = vertical ? 0 : 0.95 * cote;
      let bon = 0;
      for (const sg of [-1, 1]) {
        const xx = Math.round(x + sg * dx), yy = Math.round(y + sg * dy);
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const p = (yy * w + xx) * 4;
        fond.labEn(xx, yy, lab);
        const l = rgbVersLab(d[p], d[p + 1], d[p + 2]);
        if (Math.hypot(l[0] - lab[0], l[1] - lab[1], l[2] - lab[2]) < 10) bon++;
      }
      return bon >= 1;
    };
    // Trous au milieu de la file : carrés pâles manqués entre deux carrés repérés
    for (let i = 1; i < ligne.length; i++) {
      const p0 = ligne[i - 1], p1 = ligne[i];
      const manque = Math.round((p1[ax] - p0[ax]) / pasMed) - 1;
      for (let k = 1; k <= manque; k++) {
        const t = k / (manque + 1);
        const pos = { [ax]: p0[ax] + t * (p1[ax] - p0[ax]), [bx]: p0[bx] + t * (p1[bx] - p0[bx]) };
        const x = vertical ? pos[bx] : pos[ax], y = vertical ? pos[ax] : pos[bx];
        const rgb = echant(x, y, 5);
        if (!rgb) continue;
        const eq = balanceBlancs(rgb, fond.rgbEn(x, y));
        elements.push({ c: rgbVersHex(eq[0], eq[1], eq[2]), cx: x, cy: y, aire: Math.round(cote * cote), haut: Math.round(cote), ajoute: true });
      }
    }
    for (const sens of [-1, 1]) {
      let a = sens < 0 ? ligne[0] : ligne[ligne.length - 1];
      let b = sens < 0 ? ligne[1] : ligne[ligne.length - 2];
      let pasCourant = Math.abs(a[ax] - b[ax]);
      for (let k = 0; k < 20; k++) {
        const pos = { [ax]: a[ax] + sens * pasCourant, [bx]: a[bx] + (a[bx] - b[bx]) };
        const x = vertical ? pos[bx] : pos[ax], y = vertical ? pos[ax] : pos[bx];
        const rgb = echant(x, y, 14);
        if (!rgb || !gauche(x, y)) break;
        const eq = balanceBlancs(rgb, fond.rgbEn(x, y));
        const nouveau = { c: rgbVersHex(eq[0], eq[1], eq[2]), cx: x, cy: y, aire: Math.round(cote * cote), haut: Math.round(cote), ajoute: true };
        elements.push(nouveau);
        pasCourant = Math.max(0.8 * pasCourant, Math.min(1.2 * pasCourant, pasCourant * (sens < 0 ? 0.97 : 1.03)));
        b = a; a = nouveau;
      }
    }
  }

  // Repère les taches de couleur sur du papier clair : carrés coloriés de chaque feutre
  // (mode « traits ») ou carrés / pastilles d'une légende (mode « pastilles »).
  // Les chiffres écrits à côté sont fins : l'érosion les efface ; les chiffres imprimés dans une
  // pastille ne gênent pas (couleur médiane). Les taches qui ne ressemblent pas aux autres (traits du
  // dessin, ombres, bords de la page) sont écartées : forme pleine, taille proche de la plupart.
  // Renvoie { papier, elements: [{ c, cx, cy, aire }] } dans l'ordre de lecture.
  function analyserImage(img, options) {
    const o = options || {};
    const pastilles = o.mode === 'pastilles';
    const reglage = pastilles ? { seuil: 7, erosion: 1, aireMin: 0.0001 } : { seuil: 18, erosion: 2, aireMin: 0.0004 };
    const w = img.width, h = img.height, d = img.data, n = w * h;
    const fond = o.fond || fondLocal(img);
    const papier = fond.moyen();

    let masque = new Uint8Array(n);
    const lb = [0, 0, 0];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        fond.labEn(x, y, lb);
        const lab = rgbVersLab(d[p], d[p + 1], d[p + 2]);
        if (Math.hypot(lab[0] - lb[0], lab[1] - lb[1], lab[2] - lb[2]) > reglage.seuil) masque[y * w + x] = 1;
      }
    }
    for (let k = 0; k < reglage.erosion; k++) masque = eroder(masque, w, h);

    const vu = new Uint8Array(n), pile = new Int32Array(n);
    const aireMin = Math.max(12, Math.round(reglage.aireMin * n)), aireMax = 0.25 * n;
    let candidats = [];
    for (let s = 0; s < n; s++) {
      if (!masque[s] || vu[s]) continue;
      let haut = 0;
      pile[haut++] = s; vu[s] = 1;
      const idx = [];
      let x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0;
      while (haut) {
        const i = pile[--haut];
        idx.push(i);
        const x = i % w, y = (i - x) / w;
        sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && masque[i - 1] && !vu[i - 1]) { vu[i - 1] = 1; pile[haut++] = i - 1; }
        if (x < w - 1 && masque[i + 1] && !vu[i + 1]) { vu[i + 1] = 1; pile[haut++] = i + 1; }
        if (y > 0 && masque[i - w] && !vu[i - w]) { vu[i - w] = 1; pile[haut++] = i - w; }
        if (y < h - 1 && masque[i + w] && !vu[i + w]) { vu[i + w] = 1; pile[haut++] = i + w; }
      }
      if (idx.length < aireMin || idx.length > aireMax) continue;
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (idx.length / (bw * bh) < 0.5 || bw / bh < 0.3 || bw / bh > 3.4) continue;   // pas un carré plein
      candidats.push({ idx: idx, cx: sx / idx.length, cy: sy / idx.length, haut: bh });
    }
    // Taille : on garde les taches proches de la taille la plus courante
    if (candidats.length >= 3) {
      let ref = 0, meilleur = 0;
      candidats.forEach((c) => {
        const nb = candidats.filter((e) => e.idx.length >= 0.55 * c.idx.length && e.idx.length <= 1.8 * c.idx.length).length;
        if (nb > meilleur || (nb === meilleur && c.idx.length > ref)) { meilleur = nb; ref = c.idx.length; }
      });
      if (meilleur >= 3) candidats = candidats.filter((c) => c.idx.length >= 0.5 * ref && c.idx.length <= 2 * ref);
    }

    const elements = candidats.map((c) => {
      const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
      for (const i of c.idx) {
        const p = i * 4;
        hr[d[p]]++; hg[d[p + 1]]++; hb[d[p + 2]]++;
      }
      const rgb = [mediane(hr, c.idx.length), mediane(hg, c.idx.length), mediane(hb, c.idx.length)];
      const eq = balanceBlancs(rgb, fond.rgbEn(c.cx, c.cy));
      return { c: rgbVersHex(eq[0], eq[1], eq[2]), cx: c.cx, cy: c.cy, aire: c.idx.length, haut: c.haut };
    });

    if (pastilles) prolonger(img, fond, elements);

    // Ordre de lecture : lignes de haut en bas, de gauche à droite dans une ligne
    elements.sort((a, b) => a.cy - b.cy);
    const hauteurs = elements.map((e) => e.haut).sort((a, b) => a - b);
    const tol = hauteurs.length ? 0.6 * hauteurs[hauteurs.length >> 1] : 0;
    const ordre = [];
    let ligne = [], ref2 = null;
    const vider = () => { ligne.sort((a, b) => a.cx - b.cx); ordre.push(...ligne); ligne = []; };
    for (const e of elements) {
      if (ref2 === null || e.cy - ref2 > tol) { vider(); ref2 = e.cy; }
      ligne.push(e);
    }
    vider();
    return { papier, elements: ordre.map((e) => ({ c: e.c, cx: e.cx, cy: e.cy, aire: e.aire })) };
  }

  // Pour chaque couleur de la légende ({ n, c }), le feutre ({ n, c }) le plus proche en Delta E 2000.
  // Renvoie [{ n, c, feutre, ecart }] dans l'ordre de la légende ; feutre = null s'il n'y a aucun feutre.
  const SEUIL_PROCHE = 3, SEUIL_ALERTE = 8;
  function correspondance(legende, feutres) {
    const labs = feutres.map((f) => hexVersLab(f.c));
    return legende.map((l) => {
      const lab = hexVersLab(l.c);
      let meilleur = null, ecart = Infinity;
      labs.forEach((fl, i) => {
        const e = deltaE2000(lab, fl);
        if (e < ecart) { ecart = e; meilleur = feutres[i]; }
      });
      return { n: l.n, c: l.c, feutre: meilleur, ecart: meilleur ? ecart : null };
    });
  }

  // Couleur touchée sur la photo (médiane d'un petit carré), avec balance des blancs
  function echantillon(img, x, y, papier, rayon) {
    const r = rayon || Math.max(2, Math.round(Math.min(img.width, img.height) * 0.008));
    const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
    let total = 0;
    for (let j = Math.max(0, Math.round(y) - r); j <= Math.min(img.height - 1, Math.round(y) + r); j++) {
      for (let i = Math.max(0, Math.round(x) - r); i <= Math.min(img.width - 1, Math.round(x) + r); i++) {
        const p = (j * img.width + i) * 4;
        hr[img.data[p]]++; hg[img.data[p + 1]]++; hb[img.data[p + 2]]++; total++;
      }
    }
    if (!total) return '#ffffff';
    const blanc = papier && papier.rgbEn ? papier.rgbEn(x, y) : papier;
    const eq = balanceBlancs([mediane(hr, total), mediane(hg, total), mediane(hb, total)], blanc);
    return rgbVersHex(eq[0], eq[1], eq[2]);
  }

  // Nuancier imprimé : une grille de pastilles avec leur numéro écrit dessous (ex. cartes Nicety).
  // On repère les chiffres (petites taches sombres de même hauteur), on les regroupe en étiquettes,
  // on lit la grille (lignes, colonnes) et on prélève la couleur de la pastille au-dessus de chaque
  // étiquette : les pastilles très pâles sont donc trouvées aussi. Les numéros se déduisent de la
  // position (ordre de lecture) : l'appli ne lit pas les chiffres eux-mêmes.
  // Renvoie null si la photo n'a pas cette forme, sinon
  // { elements: [{ c, cx, cy, dec }], colonnes, lignes, manquants: [dec…] } où dec = rang dans la grille (0 = premier).
  function analyserNuancier(img) {
    const w = img.width, h = img.height, d = img.data, n = w * h;
    const lum = new Uint8Array(n), histo = new Uint32Array(256);
    for (let i = 0; i < n; i++) {
      const p = i * 4, l = ((d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000) | 0;
      lum[i] = l; histo[l]++;
    }
    let cumul = 0, clair = 255;
    for (let l = 255; l >= 0; l--) { cumul += histo[l]; if (cumul >= n * 0.3) { clair = l; break; } }
    const sombre = Math.round(clair * 0.55);

    // Taches sombres (composantes connexes, sans garder la liste des pixels)
    const vu = new Uint8Array(n), pile = new Int32Array(n), taches = [];
    for (let s = 0; s < n; s++) {
      if (lum[s] >= sombre || vu[s]) continue;
      let haut = 0, aire = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0;
      pile[haut++] = s; vu[s] = 1;
      while (haut) {
        const i = pile[--haut], x = i % w, y = (i - x) / w;
        aire++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && lum[i - 1] < sombre && !vu[i - 1]) { vu[i - 1] = 1; pile[haut++] = i - 1; }
        if (x < w - 1 && lum[i + 1] < sombre && !vu[i + 1]) { vu[i + 1] = 1; pile[haut++] = i + 1; }
        if (y > 0 && lum[i - w] < sombre && !vu[i - w]) { vu[i - w] = 1; pile[haut++] = i - w; }
        if (y < h - 1 && lum[i + w] < sombre && !vu[i + w]) { vu[i + w] = 1; pile[haut++] = i + w; }
      }
      taches.push({ aire: aire, x0: x0, x1: x1, y0: y0, y1: y1, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: sx / aire, cy: sy / aire });
    }

    // Hauteur d'un chiffre : la hauteur la plus fréquente parmi les petites taches plus hautes que larges
    const hist = new Uint32Array(130);
    taches.forEach((t) => { if (t.aire >= 8 && t.h >= 6 && t.h < 128 && t.w <= 1.3 * t.h) hist[t.h]++; });
    let ref = 0, meilleur = 0;
    for (let k = 6; k < 127; k++) {
      const sc = hist[k - 1] + hist[k] + hist[k + 1];
      if (sc > meilleur) { meilleur = sc; ref = k; }
    }
    if (meilleur < 18) return null;
    const tolH = Math.max(2, 0.2 * ref);
    // Deux chiffres qui se touchent (« 44 ») forment une seule tache, deux fois plus large
    const chiffres = taches.filter((t) => Math.abs(t.h - ref) <= tolH && t.w <= 2.4 * ref && t.aire >= ref)
      .map((t) => { t.nb = t.w > 1.9 * ref ? 3 : (t.w > 1.2 * ref ? 2 : 1); return t; })
      .sort((a, b) => a.cx - b.cx);

    // Étiquettes : chiffres voisins sur une même ligne
    const parent = chiffres.map((_, i) => i);
    const racine = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    for (let i = 0; i < chiffres.length; i++) {
      for (let j = i + 1; j < chiffres.length && chiffres[j].cx - chiffres[i].cx < 3 * ref; j++) {
        const ecart = chiffres[j].x0 - chiffres[i].x1;
        if (Math.abs(chiffres[i].cy - chiffres[j].cy) < 0.35 * ref && ecart <= 0.9 * ref && ecart >= -0.3 * ref) parent[racine(j)] = racine(i);
      }
    }
    const groupes = {};
    chiffres.forEach((t, i) => { (groupes[racine(i)] = groupes[racine(i)] || []).push(t); });
    const etiquettes = [];
    Object.keys(groupes).forEach((k) => {
      const g = groupes[k];
      const nbChiffres = g.reduce((a, t) => a + t.nb, 0);
      if (nbChiffres < 2 || nbChiffres > 4) return;
      const x0 = Math.min.apply(null, g.map((t) => t.x0)), x1 = Math.max.apply(null, g.map((t) => t.x1));
      etiquettes.push({ nb: nbChiffres, cx: (x0 + x1) / 2, cy: g.reduce((a, t) => a + t.cy, 0) / g.length, x0: x0, x1: x1,
        y0: Math.min.apply(null, g.map((t) => t.y0)), y1: Math.max.apply(null, g.map((t) => t.y1)) });
    });
    if (etiquettes.length < 6) return null;
    // Les vrais numéros se ressemblent (même nombre de chiffres, même largeur) : on écarte le reste (titres, texte)
    const parNb = {};
    etiquettes.forEach((e) => { parNb[e.nb] = (parNb[e.nb] || 0) + 1; });
    let nbType = 0;
    Object.keys(parNb).forEach((k) => { if (!nbType || parNb[k] > parNb[nbType]) nbType = +k; });
    const memeNb = etiquettes.filter((e) => e.nb === nbType);
    const largeurs = memeNb.map((e) => e.x1 - e.x0).sort((a, b) => a - b);
    const largeurMed = largeurs[largeurs.length >> 1];
    const etiquettesOk = memeNb.filter((e) => e.x1 - e.x0 >= 0.55 * largeurMed && e.x1 - e.x0 <= 1.5 * largeurMed);
    etiquettes.length = 0;
    etiquettesOk.forEach((e) => etiquettes.push(e));
    if (etiquettes.length < 6) return null;

    // Inclinaison de la photo : pente médiane entre une étiquette et sa voisine de droite
    const angles = [];
    etiquettes.forEach((a) => {
      let best = null;
      etiquettes.forEach((b) => {
        const dx = b.cx - a.cx, dy = b.cy - a.cy;
        if (dx >= 2 * ref && dx <= 14 * ref && Math.abs(dy) < 0.25 * dx && (!best || dx < best.dx)) best = { dx: dx, dy: dy };
      });
      if (best) angles.push(Math.atan2(best.dy, best.dx));
    });
    angles.sort((a, b) => a - b);
    const theta = angles.length ? angles[angles.length >> 1] : 0;
    const co = Math.cos(theta), si = Math.sin(theta);
    etiquettes.forEach((e) => { e.xr = e.cx * co + e.cy * si; e.yr = -e.cx * si + e.cy * co; });

    // Lignes de haut en bas, puis colonnes
    etiquettes.sort((a, b) => a.yr - b.yr);
    let lignes = [], courante = [etiquettes[0]];
    for (let i = 1; i < etiquettes.length; i++) {
      if (etiquettes[i].yr - etiquettes[i - 1].yr > 2.2 * ref) { lignes.push(courante); courante = []; }
      courante.push(etiquettes[i]);
    }
    lignes.push(courante);
    lignes = lignes.filter((l) => l.length >= 3);
    if (!lignes.length) return null;
    const effectifs = {};
    lignes.forEach((l) => { effectifs[l.length] = (effectifs[l.length] || 0) + 1; });
    let L = 0;
    Object.keys(effectifs).forEach((k) => {
      if (!L || effectifs[k] > effectifs[L] || (effectifs[k] === effectifs[L] && +k > L)) L = +k;
    });
    const pleines = lignes.filter((l) => l.length === L);
    const centres = [];
    for (let c = 0; c < L; c++) {
      const xs = pleines.map((l) => l.slice().sort((a, b) => a.xr - b.xr)[c].xr).sort((a, b) => a - b);
      centres.push(xs[xs.length >> 1]);
    }
    const pas = L > 1 ? (centres[L - 1] - centres[0]) / (L - 1) : 4 * ref;
    // Chaque étiquette va dans sa colonne ; une ligne qui en garde trop peu n'est pas une ligne du nuancier
    // (titres, texte de la carte…) et ne compte pas dans la numérotation.
    const minLigne = Math.max(3, Math.ceil(0.4 * L));
    const retenues = [];
    lignes.forEach((l) => {
      const prises = {};
      l.forEach((e) => {
        let c = 0;
        for (let k = 1; k < L; k++) if (Math.abs(e.xr - centres[k]) < Math.abs(e.xr - centres[c])) c = k;
        const dist = Math.abs(e.xr - centres[c]);
        if (dist > 0.6 * pas) return;
        if (!prises[c] || dist < prises[c].dist) prises[c] = { e: e, dist: dist };
      });
      if (Object.keys(prises).length >= minLigne) retenues.push(prises);
    });
    if (!retenues.length) return null;
    const grille = [];
    retenues.forEach((prises, r) => {
      Object.keys(prises).forEach((c) => grille.push({ e: prises[c].e, dec: r * L + (+c) }));
    });

    // Couleur de chaque pastille : au-dessus de son numéro ; le papier est mesuré autour du numéro
    const decal = 2.3 * ref, demiL = 1.6 * ref, demiH = 0.8 * ref;
    const mediane2 = (v) => { v.sort((a, b) => a - b); return v[v.length >> 1]; };
    const elements = [];
    let colores = 0;
    grille.sort((a, b) => a.dec - b.dec).forEach((g) => {
      const e = g.e;
      const rx = [], gx = [], bx = [];
      const mx = e.cx + decal * si, my = e.cy - decal * co;
      for (let v = -demiH; v <= demiH; v += 1) {
        for (let u = -demiL; u <= demiL; u += 1) {
          const x = Math.round(mx + u * co - v * si), y = Math.round(my + u * si + v * co);
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const p = (y * w + x) * 4;
          rx.push(d[p]); gx.push(d[p + 1]); bx.push(d[p + 2]);
        }
      }
      if (rx.length < 20) return;
      const lums = [], pix = [];
      const ex = Math.round(0.5 * ref);
      for (let y = Math.max(0, e.y0 - ex); y <= Math.min(h - 1, e.y1 + ex); y++) {
        for (let x = Math.max(0, e.x0 - ex); x <= Math.min(w - 1, e.x1 + ex); x++) {
          const p = y * w + x;
          lums.push(lum[p]); pix.push(p);
        }
      }
      const seuilP = mediane2(lums.slice());
      const pr = [], pg = [], pb = [];
      pix.forEach((p) => { if (lum[p] >= seuilP) { pr.push(d[p * 4]); pg.push(d[p * 4 + 1]); pb.push(d[p * 4 + 2]); } });
      const papier = [mediane2(pr), mediane2(pg), mediane2(pb)];
      const brut = [mediane2(rx), mediane2(gx), mediane2(bx)];
      const eq = balanceBlancs(brut, papier);
      const lb = rgbVersLab(brut[0], brut[1], brut[2]), lp = rgbVersLab(papier[0], papier[1], papier[2]);
      if (Math.hypot(lb[0] - lp[0], lb[1] - lp[1], lb[2] - lp[2]) > 6) colores++;
      elements.push({ c: rgbVersHex(eq[0], eq[1], eq[2]), cx: mx, cy: my, dec: g.dec });
    });
    if (elements.length < 6 || colores < 0.6 * elements.length) return null;
    const presents = new Set(elements.map((x) => x.dec));
    const manquants = [];
    const dernier = elements[elements.length - 1].dec;
    for (let k = elements[0].dec; k <= dernier; k++) if (!presents.has(k)) manquants.push(k);
    return { elements: elements, colonnes: L, lignes: retenues.length, manquants: manquants };
  }

  const API = { hexVersRgb, rgbVersHex, rgbVersLab, hexVersLab, deltaE2000, balanceBlancs, estimerPapier, fondLocal, analyserImage, analyserNuancier, echantillon, correspondance, SEUIL_PROCHE, SEUIL_ALERTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Couleurs = API;
})(typeof window !== 'undefined' ? window : this);
