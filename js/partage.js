/* Coloriage-feutre : une boîte de feutres dans un lien (fonctions pures, sans dépendance).
   Code : 1.<nom en UTF-8, hexadécimal>.<feutres>.<contrôle>
   Un feutre = une lettre, son numéro s'il ne suit pas le précédent, sa couleur (6 chiffres hexa) :
     p / m : numéro suivant, d'après photo / saisi à la main
     P / M : idem, mais numéro écrit, précédé de sa longueur (ex. P3007ff0000 = n° 007, #ff0000)
   Que des lettres, des chiffres et des points : les messageries ne coupent pas le lien. */
(function (racine) {
  'use strict';
  const suivant = (n) => (/^\d{1,6}$/.test(n) ? String(parseInt(n, 10) + 1).padStart(3, '0') : null);

  // FNV-1a sur 32 bits : repère un lien coupé ou abîmé (ce n'est pas une signature)
  function controle(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
  }

  function coder(boite) {
    const nom = Array.from(new TextEncoder().encode(boite.nom), (o) => o.toString(16).padStart(2, '0')).join('');
    let prec = null, corps = '';
    boite.feutres.forEach((f) => {
      const photo = f.src === 'photo', suite = prec !== null && f.n === suivant(prec);
      corps += (suite ? (photo ? 'p' : 'm') : (photo ? 'P' : 'M') + f.n.length + f.n) + f.c.slice(1).toLowerCase();
      prec = f.n;
    });
    const debut = '1.' + nom + '.' + corps;
    return debut + '.' + controle(debut);
  }

  // Cherche un code dans un texte (lien seul, ou message entier collé) ; null si absent, coupé ou abîmé.
  function decoder(texte) {
    const m = /(1\.((?:[0-9a-f]{2})+)\.([0-9A-Za-z]+))\.([0-9a-f]{8})(?![0-9A-Za-z])/.exec(String(texte));
    if (!m || controle(m[1]) !== m[4]) return null;
    const nom = new TextDecoder().decode(Uint8Array.from(m[2].match(/../g), (o) => parseInt(o, 16))).trim().slice(0, 40);
    const feutres = [], re = /([pm])([0-9a-f]{6})|([PM])([1-6])/y;
    let i = 0, prec = null;
    while (i < m[3].length) {
      re.lastIndex = i;
      const x = re.exec(m[3]);
      if (!x) return null;
      let n, c;
      if (x[1]) { n = prec === null ? null : suivant(prec); c = x[2]; i += 7; }
      else {
        const l = +x[4];
        n = m[3].substr(i + 2, l); c = m[3].substr(i + 2 + l, 6); i += 8 + l;
      }
      if (!n || !/^[0-9A-Za-z]{1,6}$/.test(n) || !/^[0-9a-f]{6}$/.test(c)) return null;
      feutres.push({ n: n, c: '#' + c, src: (x[1] || x[3]).toLowerCase() === 'p' ? 'photo' : 'main' });
      prec = n;
    }
    return { nom: nom || 'Boîte reçue', feutres: feutres, code: m[0] };
  }

  const API = { coder, decoder };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Partage = API;
})(typeof window !== 'undefined' ? window : this);
