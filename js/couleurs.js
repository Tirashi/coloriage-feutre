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

  // Repère les taches de couleur sur du papier clair : carrés coloriés de chaque feutre
  // (mode « traits ») ou pastilles d'une légende (mode « pastilles »).
  // Les chiffres écrits à côté sont fins : l'érosion les efface.
  // Renvoie { papier, elements: [{ c, cx, cy, aire }] } dans l'ordre de lecture.
  function analyserImage(img, options) {
    const o = options || {};
    const pastilles = o.mode === 'pastilles';
    const reglage = pastilles ? { seuil: 10, erosion: 1, aireMin: 0.0001 } : { seuil: 18, erosion: 2, aireMin: 0.0004 };
    const w = img.width, h = img.height, d = img.data, n = w * h;
    const papier = o.papier || estimerPapier(img);
    const labP = rgbVersLab(papier[0], papier[1], papier[2]);

    let masque = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const lab = rgbVersLab(d[p], d[p + 1], d[p + 2]);
      if (Math.hypot(lab[0] - labP[0], lab[1] - labP[1], lab[2] - labP[2]) > reglage.seuil) masque[i] = 1;
    }
    for (let k = 0; k < reglage.erosion; k++) masque = eroder(masque, w, h);

    const vu = new Uint8Array(n), pile = new Int32Array(n);
    const aireMin = Math.max(12, Math.round(reglage.aireMin * n)), aireMax = 0.25 * n;
    const elements = [];
    for (let s = 0; s < n; s++) {
      if (!masque[s] || vu[s]) continue;
      let haut = 0;
      pile[haut++] = s; vu[s] = 1;
      const idx = [];
      let miny = h, maxy = 0, sx = 0, sy = 0;
      while (haut) {
        const i = pile[--haut];
        idx.push(i);
        const x = i % w, y = (i - x) / w;
        sx += x; sy += y;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
        if (x > 0 && masque[i - 1] && !vu[i - 1]) { vu[i - 1] = 1; pile[haut++] = i - 1; }
        if (x < w - 1 && masque[i + 1] && !vu[i + 1]) { vu[i + 1] = 1; pile[haut++] = i + 1; }
        if (y > 0 && masque[i - w] && !vu[i - w]) { vu[i - w] = 1; pile[haut++] = i - w; }
        if (y < h - 1 && masque[i + w] && !vu[i + w]) { vu[i + w] = 1; pile[haut++] = i + w; }
      }
      if (idx.length < aireMin || idx.length > aireMax) continue;
      const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
      for (const i of idx) {
        const p = i * 4;
        hr[d[p]]++; hg[d[p + 1]]++; hb[d[p + 2]]++;
      }
      const rgb = [mediane(hr, idx.length), mediane(hg, idx.length), mediane(hb, idx.length)];
      const eq = balanceBlancs(rgb, papier);
      elements.push({ c: rgbVersHex(eq[0], eq[1], eq[2]), cx: sx / idx.length, cy: sy / idx.length, aire: idx.length, haut: maxy - miny + 1 });
    }

    // Ordre de lecture : lignes de haut en bas, de gauche à droite dans une ligne
    elements.sort((a, b) => a.cy - b.cy);
    const hauteurs = elements.map((e) => e.haut).sort((a, b) => a - b);
    const tol = hauteurs.length ? 0.6 * hauteurs[hauteurs.length >> 1] : 0;
    const ordre = [];
    let ligne = [], ref = null;
    const vider = () => { ligne.sort((a, b) => a.cx - b.cx); ordre.push(...ligne); ligne = []; };
    for (const e of elements) {
      if (ref === null || e.cy - ref > tol) { vider(); ref = e.cy; }
      ligne.push(e);
    }
    vider();
    return { papier, elements: ordre.map((e) => ({ c: e.c, cx: e.cx, cy: e.cy, aire: e.aire })) };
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
    const eq = balanceBlancs([mediane(hr, total), mediane(hg, total), mediane(hb, total)], papier);
    return rgbVersHex(eq[0], eq[1], eq[2]);
  }

  const API = { hexVersRgb, rgbVersHex, rgbVersLab, hexVersLab, deltaE2000, balanceBlancs, estimerPapier, analyserImage, echantillon };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Couleurs = API;
})(typeof window !== 'undefined' ? window : this);
