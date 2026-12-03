/*
 * Naslovnica: popis dovršenih pjesama po abecedi ili po temi.
 * „Poslušaj početak” pušta prvu pjevanu frazu iz snimke pjesme (bez
 * odbrojavanja). Zvuk se učitava tek na zahtjev; ponovni dodir zaustavlja
 * zvuk, a odabir druge pjesme prekida prvu.
 *
 * Podaci: pjesme/popis.js (izrađuje alati/izradi.mjs).
 */
(function () {
  'use strict';

  // Usporedni zapis sluša se u drugom sviraču na stranici pjesme.
  var POPIS = (window.POPIS_PJESAMA || []).filter(function (p) {
    return !p.adresa.startsWith('pjesme/usporedba-');
  });
  var TEME = [
    'došašće', 'Božić', 'Bogojavljenje', 'korizma', 'Uskrs', 'Uzašašće', 'Duhovi', 'misne',
    'euharistijske', 'marijanske', 'Srce Isusovo', 'Krist Kralj', 'svetačke', 'pokojničke',
  ];
  var kolator = new Intl.Collator('hr');
  var spremnik = document.getElementById('popis');
  var gumbAbeceda = document.getElementById('prikaz-abeceda');
  var gumbTema = document.getElementById('prikaz-tema');

  var trazilica = document.getElementById('trazi-pjesmu');
  var rezultat = document.getElementById('rezultat-pretrage');
  var zapamceno = window.history.state || {};
  trazilica.value = zapamceno.upitPjesmarice || '';

  var zvuk = null; // jedan <audio> za sve pjesme, izrađuje se na prvi zahtjev
  var aktivna = null; // { pjesma, gumb, poruka }
  var nadzor = null;

  function postaviGumb(gumb, svira, naslov) {
    gumb.setAttribute('aria-pressed', svira ? 'true' : 'false');
    gumb.setAttribute('aria-label', (svira ? 'Zaustavi početak: ' : 'Poslušaj početak: ') + naslov);
    gumb.querySelector('.tekst-gumba').textContent = svira ? 'Zaustavi' : 'Poslušaj početak';
    gumb.querySelector('.ikona').textContent = svira ? '■' : '♪';
  }

  function zaustavi() {
    if (nadzor !== null) {
      window.cancelAnimationFrame(nadzor);
      nadzor = null;
    }
    if (!aktivna) return;
    var a = aktivna;
    aktivna = null;
    if (zvuk && !zvuk.paused) zvuk.pause();
    postaviGumb(a.gumb, false, a.pjesma.naslov);
  }

  function ukloniZvuk() {
    if (!zvuk) return;
    zvuk.removeAttribute('src');
    zvuk.load();
    zvuk.remove();
    zvuk = null;
  }

  function ocistiReprodukciju() {
    zaustavi();
    ukloniZvuk();
  }

  window.addEventListener('pagehide', ocistiReprodukciju);
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) ocistiReprodukciju();
  });

  function greska(a, tekst) {
    if (aktivna !== a) return;
    zaustavi();
    a.poruka.textContent = tekst + ' Dodirnite gumb za ponovni pokušaj.';
    a.poruka.hidden = false;
  }

  function prati() {
    if (!aktivna) return;
    var p = aktivna.pjesma;
    if (zvuk.readyState >= 1 && zvuk.currentTime < p.pocetak[0] - 0.5) {
      zvuk.currentTime = p.pocetak[0];
    }
    if (zvuk.currentTime >= p.pocetak[1] || zvuk.ended) {
      zaustavi();
      return;
    }
    nadzor = window.requestAnimationFrame(prati);
  }

  function poslusaj(pjesma, gumb, poruka) {
    if (aktivna && aktivna.gumb === gumb) {
      zaustavi();
      return;
    }
    zaustavi();
    poruka.hidden = true;
    ukloniZvuk();
    var a = { pjesma: pjesma, gumb: gumb, poruka: poruka };
    var player = document.createElement('audio');
    zvuk = player;
    player.preload = 'auto';
    player.addEventListener('loadedmetadata', function () {
      if (aktivna === a && pjesma.pocetak[0] > 0) player.currentTime = pjesma.pocetak[0];
    });
    player.addEventListener('timeupdate', function () {
      if (aktivna === a && player.currentTime >= pjesma.pocetak[1]) zaustavi();
    });
    player.addEventListener('pause', function () {
      if (aktivna === a && player.paused) zaustavi();
    });
    player.addEventListener('ended', function () {
      if (aktivna === a) zaustavi();
    });
    player.addEventListener('error', function () {
      if (aktivna === a && player.error) greska(a, 'Snimka se ne može učitati.');
    });
    document.body.appendChild(player);
    aktivna = a;
    postaviGumb(gumb, true, pjesma.naslov);
    zvuk.src = pjesma.zvuk;
    var obecanje = zvuk.play();
    if (obecanje && obecanje.catch) {
      obecanje.catch(function (e) {
        if (e && e.name === 'AbortError') return; // prekinuto odabirom druge pjesme
        greska(a, e && e.name === 'NotAllowedError' ? 'Uređaj nije dopustio reprodukciju.' : 'Snimka se ne može pustiti.');
      });
    }
    nadzor = window.requestAnimationFrame(prati);
  }

  function redak(pjesma) {
    var li = document.createElement('li');
    var tekst = normaliziraj(pjesma.naslov + ' ' + pjesma.pocetniStih);
    // Oba su oblika uobičajena pri pisanju bez kvačica: „andjeo” i „andeo”.
    li.dataset.trazi = tekst.replace(/đ/g, 'dj') + ' ' + tekst.replace(/đ/g, 'd');
    var podaci = document.createElement('div');
    podaci.className = 'podaci';
    var a = document.createElement('a');
    a.className = 'naslov';
    a.href = pjesma.adresa.replace(/\/$/, '/index.html');
    a.textContent = pjesma.naslov;
    var opis = document.createElement('span');
    opis.className = 'opis';
    opis.textContent = pjesma.pocetniStih;
    var poruka = document.createElement('span');
    poruka.className = 'poruka';
    poruka.setAttribute('role', 'status');
    poruka.hidden = true;
    podaci.appendChild(a);
    podaci.appendChild(opis);
    podaci.appendChild(poruka);

    var gumb = document.createElement('button');
    gumb.type = 'button';
    gumb.className = 'poslusaj';
    gumb.innerHTML = '<span class="ikona" aria-hidden="true">♪</span> <span class="tekst-gumba">Poslušaj početak</span>';
    postaviGumb(gumb, false, pjesma.naslov);
    gumb.addEventListener('click', function () { poslusaj(pjesma, gumb, poruka); });

    li.appendChild(podaci);
    li.appendChild(gumb);
    return li;
  }

  function popisPjesama(pjesme) {
    var ul = document.createElement('ul');
    ul.className = 'popis';
    pjesme
      .slice()
      .sort(function (a, b) { return kolator.compare(a.naslov, b.naslov); })
      .forEach(function (p) { ul.appendChild(redak(p)); });
    return ul;
  }

  function normaliziraj(tekst) {
    return tekst.toLocaleLowerCase('hr').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9đ]+/g, ' ').trim();
  }

  function filtriraj() {
    var upit = normaliziraj(trazilica.value).replace(/đ/g, 'dj');
    var rijeci = upit ? upit.split(' ') : [];
    var pogodci = new Set();
    spremnik.querySelectorAll('ul.popis').forEach(function (ul) {
      var vidljiv = false;
      Array.from(ul.children).forEach(function (li) {
        li.hidden = !rijeci.every(function (r) { return li.dataset.trazi.includes(r); });
        if (!li.hidden) {
          vidljiv = true;
          pogodci.add(li.querySelector('a').href);
        }
      });
      ul.hidden = !vidljiv;
      var naslov = ul.previousElementSibling;
      if (naslov && naslov.classList.contains('tema')) naslov.hidden = !vidljiv;
    });
    if (aktivna && aktivna.gumb.closest('li').hidden) zaustavi();
    var n = upit ? pogodci.size : POPIS.length;
    var zadnja = n % 10;
    var oblik = zadnja === 1 && n % 100 !== 11 ? 'pjesma' :
      (zadnja >= 2 && zadnja <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'pjesme' : 'pjesama');
    rezultat.textContent = n || !upit ? n + ' ' + oblik : 'Nijedna pjesma ne odgovara upitu.';
    if (upit && n) rezultat.textContent += ' (ukupno ' + POPIS.length + ')';
  }

  function zapamti() {
    window.history.replaceState(Object.assign({}, window.history.state, {
      upitPjesmarice: trazilica.value,
      prikazPjesmarice: gumbTema.getAttribute('aria-selected') === 'true' ? 'tema' : 'abeceda'
    }), '');
  }

  function nacrtaj(prikaz) {
    zaustavi();
    gumbAbeceda.setAttribute('aria-selected', prikaz === 'abeceda' ? 'true' : 'false');
    gumbTema.setAttribute('aria-selected', prikaz === 'tema' ? 'true' : 'false');
    spremnik.textContent = '';
    if (!POPIS.length) {
      spremnik.textContent = 'Još nema dovršenih pjesama.';
      return;
    }
    if (prikaz === 'abeceda') {
      spremnik.appendChild(popisPjesama(POPIS));
      filtriraj();
      return;
    }
    TEME.forEach(function (tema) {
      var pjesme = POPIS.filter(function (p) { return p.teme.indexOf(tema) >= 0; });
      if (!pjesme.length) return;
      var h = document.createElement('h2');
      h.className = 'tema';
      h.textContent = tema;
      spremnik.appendChild(h);
      spremnik.appendChild(popisPjesama(pjesme));
    });
    filtriraj();
  }

  // A− / A+: ista zapamćena veličina kao na stranicama pjesama (pjesma.js).
  // Zadana veličina nota na stranici pjesme (1,15) odgovara običnim slovima popisa.
  function dodajIzborVelicine() {
    var VELICINE = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
    var ZADANA = 2;
    var kljuc = 'pjesmarica.velicina';
    var odabrana = ZADANA;
    try {
      var i = VELICINE.indexOf(Number(localStorage.getItem(kljuc)));
      if (i >= 0) odabrana = i;
    } catch (e) { /* Preglednik može zabraniti pohranu. */ }
    var grupa = document.getElementById('velicina-popisa');
    if (!grupa) return;
    var gumbi = [-1, 1].map(function (korak) {
      var gumb = document.createElement('button');
      gumb.type = 'button';
      gumb.textContent = korak < 0 ? 'A−' : 'A+';
      gumb.title = korak < 0 ? 'Smanji slova' : 'Povećaj slova';
      gumb.setAttribute('aria-label', gumb.title);
      gumb.addEventListener('click', function () {
        odabrana = Math.max(0, Math.min(VELICINE.length - 1, odabrana + korak));
        try { localStorage.setItem(kljuc, VELICINE[odabrana]); } catch (e) { /* Samo za ovaj prikaz. */ }
        osvjezi();
      });
      grupa.appendChild(gumb);
      return gumb;
    });
    function osvjezi() {
      document.documentElement.style.setProperty('--mjerilo-popisa', String(VELICINE[odabrana] / VELICINE[ZADANA]));
      gumbi[0].disabled = odabrana === 0;
      gumbi[1].disabled = odabrana === VELICINE.length - 1;
    }
    osvjezi();
    // Povratak sa stranice pjesme: preuzmi veličinu koja je ondje možda promijenjena.
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      try {
        var j = VELICINE.indexOf(Number(localStorage.getItem(kljuc)));
        if (j >= 0) odabrana = j;
      } catch (err) { /* bez pohrane */ }
      osvjezi();
    });
  }

  dodajIzborVelicine();
  gumbAbeceda.addEventListener('click', function () { nacrtaj('abeceda'); });
  gumbTema.addEventListener('click', function () { nacrtaj('tema'); });
  trazilica.addEventListener('input', filtriraj);
  trazilica.addEventListener('change', zapamti);
  spremnik.addEventListener('click', function (e) {
    if (e.target.closest('a')) zapamti();
  });
  window.addEventListener('pageshow', filtriraj);
  nacrtaj(zapamceno.prikazPjesmarice === 'tema' ? 'tema' : 'abeceda');
})();

