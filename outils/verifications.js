// Vérifications rapides, sans navigateur : node outils/verifications.js
'use strict';
const C = require('../js/couleurs.js');
const P = require('../js/partage.js');

let echecs = 0, total = 0;
function verifier(nom, ok, detail) {
  total++;
  if (!ok) { echecs++; console.log('✗ ' + nom + (detail ? ' : ' + detail : '')); }
}
const proche = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. Conversions
verifier('hex → rgb', C.hexVersRgb('#2B6FD6').join() === '43,111,214');
verifier('hex court', C.hexVersRgb('#fff').join() === '255,255,255');
verifier('rgb → hex', C.rgbVersHex(43, 111, 214) === '#2b6fd6');
verifier('rgb → hex borné', C.rgbVersHex(300, -5, 127.6) === '#ff0080');
{
  const b = C.rgbVersLab(255, 255, 255), n = C.rgbVersLab(0, 0, 0), r = C.rgbVersLab(255, 0, 0);
  verifier('Lab du blanc', proche(b[0], 100, 0.01) && proche(b[1], 0, 0.01) && proche(b[2], 0, 0.01), b.join());
  verifier('Lab du noir', proche(n[0], 0, 0.01) && proche(n[1], 0, 0.01), n.join());
  verifier('Lab du rouge sRGB', proche(r[0], 53.24, 0.05) && proche(r[1], 80.09, 0.05) && proche(r[2], 67.20, 0.05), r.join());
}

// 2. Delta E 2000 : jeu de test de Sharma, Wu et Dalal (2005)
const SHARMA = [
  [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
  [[50, 2.8361, -74.0200], [50, 0, -82.7485], 3.4412],
  [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0000],
  [[50, -1.1848, -84.8006], [50, 0, -82.7485], 1.0000],
  [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
  [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[50, 2.5, 0], [61, -5, 29], 22.8977],
  [[50, 2.5, 0], [56, -27, -3], 31.9030],
  [[50, 2.5, 0], [58, 24, 15], 19.4535],
  [[50, 0, 0], [50, -1, 2], 2.3669]
];
SHARMA.forEach((t, i) => {
  const e = C.deltaE2000(t[0], t[1]);
  verifier('Sharma n°' + (i + 1), proche(e, t[2], 0.0001), e.toFixed(4) + ' au lieu de ' + t[2]);
  verifier('Sharma n°' + (i + 1) + ' (sens inverse)', proche(C.deltaE2000(t[1], t[0]), t[2], 0.0001));
});
verifier('écart nul', C.deltaE2000(C.hexVersLab('#2b6fd6'), C.hexVersLab('#2b6fd6')) === 0);
verifier('deux feutres identiques', C.deltaE2000(C.hexVersLab('#e4312b'), C.hexVersLab('#E4312B')) === 0);
verifier('rouge loin du bleu', C.deltaE2000(C.hexVersLab('#e4312b'), C.hexVersLab('#2b6fd6')) > 40);

// 3. Lecture d'une photo synthétique
function image(w, h, rgb) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = 255; }
  return { width: w, height: h, data };
}
function rect(img, x0, y0, x1, y1, rgb) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const p = (y * img.width + x) * 4;
    img.data[p] = rgb[0]; img.data[p + 1] = rgb[1]; img.data[p + 2] = rgb[2];
  }
}
const ecart = (hex, rgb) => C.deltaE2000(C.hexVersLab(hex), C.rgbVersLab(rgb[0], rgb[1], rgb[2]));

{
  // Papier jaunâtre (lumière chaude) : les couleurs vues sont les vraies multipliées par le papier
  const papier = [235, 228, 205];
  const vraies = [[200, 30, 40], [40, 160, 70], [40, 80, 200]];
  const vue = (c) => c.map((v, i) => Math.round(v * papier[i] / 255));
  const img = image(220, 170, papier);
  vraies.forEach((c, k) => {
    rect(img, 20, 15 + k * 50, 50, 45 + k * 50, vue(c));      // carré colorié de 30 px
    rect(img, 80, 20 + k * 50, 81, 40 + k * 50, [30, 30, 30]); // chiffre écrit fin (1 px)
    rect(img, 90, 28 + k * 50, 93, 30 + k * 50, [30, 30, 30]); // trait de plume épais (3 px)
  });
  const r = C.analyserImage(img, { mode: 'traits' });
  verifier('3 carrés repérés', r.elements.length === 3, r.elements.length + ' trouvés');
  verifier('papier estimé', r.papier.every((v, i) => proche(v, papier[i], 2)), r.papier.join());
  if (r.elements.length === 3) {
    vraies.forEach((c, k) => verifier('couleur ' + (k + 1) + ' corrigée', ecart(r.elements[k].c, c) < 4, r.elements[k].c + ' (écart ' + ecart(r.elements[k].c, c).toFixed(1) + ')'));
    verifier('ordre de haut en bas', r.elements[0].cy < r.elements[1].cy && r.elements[1].cy < r.elements[2].cy);
  }
  const t = C.echantillon(img, 35, 30, r.papier);
  verifier('couleur touchée', ecart(t, vraies[0]) < 4, t);
}
{
  const papier = [250, 250, 250];
  const rien = C.analyserImage(image(120, 90, papier), { mode: 'traits' });
  verifier('page blanche : aucun trait', rien.elements.length === 0, rien.elements.length + ' trouvés');
}
{
  // Deux feutres de même couleur côte à côte : deux éléments, lus de gauche à droite
  const img = image(200, 100, [245, 245, 245]);
  rect(img, 20, 30, 50, 60, [228, 49, 43]);
  rect(img, 100, 32, 130, 62, [228, 49, 43]);
  const r = C.analyserImage(img, { mode: 'traits' });
  verifier('deux feutres identiques', r.elements.length === 2 && r.elements[0].c === r.elements[1].c && r.elements[0].cx < r.elements[1].cx);
}
{
  // Légende : quatre pastilles de 20 px avec un chiffre sombre au milieu
  const papier = [248, 246, 240];
  const vraies = [[191, 227, 245], [244, 198, 215], [127, 178, 229], [232, 210, 166]];
  const img = image(220, 90, papier);
  vraies.forEach((c, k) => {
    rect(img, 15 + k * 50, 30, 35 + k * 50, 50, c);
    rect(img, 23 + k * 50, 35, 26 + k * 50, 45, [40, 40, 40]);
  });
  const r = C.analyserImage(img, { mode: 'pastilles' });
  verifier('4 pastilles repérées', r.elements.length === 4, r.elements.length + ' trouvées');
  if (r.elements.length === 4) {
    vraies.forEach((c, k) => verifier('pastille ' + (k + 1), ecart(r.elements[k].c, c) < 5, r.elements[k].c));
    verifier('pastilles de gauche à droite', r.elements[0].cx < r.elements[1].cx && r.elements[2].cx < r.elements[3].cx);
  }
}

{
  // Correspondance : feutre le plus proche, feutre identique = écart 0, seuils, aucun feutre
  const boite = [{ n: '001', c: '#ff0000' }, { n: '002', c: '#00aa00' }, { n: '003', c: '#0000ff' }];
  const r = C.correspondance([{ n: '1', c: '#fe0101' }, { n: '2', c: '#00aa00' }, { n: '3', c: '#ffd000' }], boite);
  verifier('correspondance : le rouge proche', r[0].feutre.n === '001' && r[0].ecart < 2, r[0].feutre.n + ' ' + r[0].ecart);
  verifier('correspondance : feutre identique, écart 0', r[1].feutre.n === '002' && r[1].ecart < 0.001);
  verifier('correspondance : jaune loin de la boîte = alerte', r[2].ecart > C.SEUIL_ALERTE, String(r[2].ecart));
  verifier('correspondance : sans feutre', C.correspondance([{ n: '1', c: '#ffffff' }], [])[0].feutre === null);
}

{
  // Légende en colonne, page dans l'ombre (fond dégradé), un carré gris pâle au milieu et un carré
  // collé au bord : les 7 carrés doivent être trouvés, dans l'ordre de haut en bas.
  const img = image(120, 300, [190, 195, 205]);
  for (let y = 0; y < 300; y++) for (let x = 0; x < 120; x++) {
    const k = 1 - 0.25 * (1 - y / 300);
    const p = (y * 120 + x) * 4;
    img.data[p] *= k; img.data[p + 1] *= k; img.data[p + 2] *= k;
  }
  const vraies = [[40, 40, 40], [120, 120, 125], [175, 178, 185], [165, 172, 180], [100, 150, 220], [190, 70, 85], [220, 140, 10]];
  vraies.forEach((c, k) => {
    const y = 20 + k * 38;
    rect(img, 50, y, 74, y + 24, c.map((v, j) => v * (1 - 0.25 * (1 - (y + 12) / 300))));
    rect(img, 60, y + 6, 64, y + 18, [235, 235, 235]);
  });
  const r = C.analyserImage(img, { mode: 'pastilles' });
  verifier('légende en colonne : 7 carrés', r.elements.length === 7, r.elements.length + ' trouvés');
  if (r.elements.length === 7) verifier('légende en colonne : de haut en bas', r.elements.every((e, k) => k === 0 || e.cy > r.elements[k - 1].cy));
}

{
  // Nuancier imprimé : 3 lignes de 6 pastilles, numéro de 3 chiffres sous chacune, papier jaunâtre.
  // Une étiquette (ligne 2, colonne 3) est volontairement absente.
  const papier = [238, 232, 214];
  const img = image(520, 380, papier);
  const vraies = [];
  for (let k = 0; k < 18; k++) vraies.push([60 + (k * 37) % 180, 40 + (k * 71) % 190, 50 + (k * 113) % 200]);
  vraies[0] = [250, 250, 255];                                       // une pastille presque blanche
  const vue = (c) => c.map((v, i) => Math.round(v * papier[i] / 255));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const k = r * 6 + c, x = 50 + c * 80, y = 70 + r * 110;
      rect(img, x - 20, y - 37, x + 20, y - 13, vue(vraies[k]));    // pastille (40 x 24)
      if (k === 8) continue;                                         // étiquette manquante
      for (let g = -1; g <= 1; g++) {                                // trois « chiffres » creux de 7 x 11
        const gx = x + g * 10 - 3;
        rect(img, gx, y - 5, gx + 7, y + 6, [30, 30, 30]);
        rect(img, gx + 2, y - 3, gx + 5, y + 4, papier);
      }
    }
  }
  const r = C.analyserNuancier(img);
  verifier('nuancier imprimé reconnu', !!r);
  if (r) {
    verifier('17 pastilles (une étiquette manque)', r.elements.length === 17, r.elements.length + '');
    verifier('grille 3 lignes de 6', r.colonnes === 6 && r.lignes === 3, r.lignes + ' x ' + r.colonnes);
    verifier('numéro manquant signalé', r.manquants.join() === '8', r.manquants.join());
    const pris = r.elements.filter((e) => e.dec !== 8);
    verifier('rang dans la grille', r.elements.every((e) => e.dec >= 0 && e.dec < 18) && r.elements[r.elements.length - 1].dec === 17);
    const mauvais = r.elements.filter((e) => ecart(e.c, vraies[e.dec]) > 4);
    verifier('couleurs corrigées', mauvais.length === 0, mauvais.map((e) => e.dec + ':' + e.c).join(' '));
    verifier('pastille pâle lue', r.elements[0].dec === 0 && ecart(r.elements[0].c, vraies[0]) < 4, r.elements[0].c);
    verifier('sans doublon', pris.length === new Set(r.elements.map((e) => e.dec)).size);
  }
  verifier('page blanche : pas de nuancier', C.analyserNuancier(image(200, 150, [245, 245, 245])) === null);
  const carres = image(220, 170, [235, 228, 205]);
  rect(carres, 20, 15, 50, 45, [200, 30, 40]);
  verifier('un seul carré : pas de nuancier', C.analyserNuancier(carres) === null);
}

// Boîte envoyée par lien
{
  const f = (n, c, src) => ({ n: n, c: c, src: src || 'photo' });
  const tour = (b) => { const r = P.decoder('Voici : https://exemple.fr/#recevoir/' + P.coder(b) + '. Bisous'); return r && JSON.stringify({ nom: r.nom, feutres: r.feutres }) === JSON.stringify(b); };
  const grande = { nom: 'Nicety 180', feutres: [] };
  for (let k = 1; k <= 180; k++) grande.feutres.push(f(String(k).padStart(3, '0'), C.rgbVersHex(k, 255 - k, (k * 37) % 256)));
  const code = P.coder(grande);
  verifier('lien : 180 feutres', tour(grande));
  verifier('lien : longueur raisonnable', code.length < 1400, code.length + '');
  verifier('lien : numéros variés, accents', tour({ nom: 'Boîte d\'été 🎨 <b>', feutres: [f('007', '#ff0000'), f('A12', '#00ff00', 'main'), f('0012', '#0000ff'), f('013', '#123456'), f('013', '#abcdef', 'main'), f('999', '#000000'), f('1000', '#ffffff'), f('999999', '#010203')] }));
  verifier('lien coupé refusé', [1, 5, 9, 200, 1000].every((k) => P.decoder(code.slice(0, -k)) === null));
  verifier('lien abîmé refusé', P.decoder(code.replace('p', 'm')) === null && P.decoder(code + 'a') === null);
  verifier('texte sans lien refusé', P.decoder('') === null && P.decoder('bonjour') === null);
}

if (echecs) {
  console.log('\n' + echecs + ' vérification(s) en échec sur ' + total + '.');
  process.exit(1);
}
console.log(total + ' vérifications : Tout est bon.');
