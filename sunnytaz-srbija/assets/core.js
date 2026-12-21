/* SunnyTaz Srbija — core: parameters, validators, calculators (no DOM).
   Usable in browser (window.STZ) and Node (module.exports) for tests. */
(function (root) {
  'use strict';

  // Zakonski parametri po godini. Proverite pre upotrebe — menjaju se svake godine.
  const PARAMS = {
    2026: {
      neoporezivi: 34221,        // čl. 15a ZPDG
      najnizaOsnovica: 51297,
      najvisaOsnovica: 732820,
      minCenaRada: 371,          // RSD neto po satu
      pausalLimit: 6000000,      // kalendarska godina
      pdvPrag: 8000000,          // poslednjih 12 meseci
      pdvOpsta: 20, pdvPosebna: 10,
      porezDobit: 15, porezDohodak: 10,
      // doprinosi (%)
      zapPio: 14, zapZdr: 5.15, zapNez: 0.75,
      poslPio: 10, poslZdr: 5.15,
      preduzPio: 24, preduzZdr: 10.3, preduzNez: 0.75
    },
    2027: {
      neoporezivi: 37369,
      najnizaOsnovica: 57174,    // očekivano, proveriti objavu
      najvisaOsnovica: 816775,   // očekivano, proveriti objavu
      minCenaRada: 405,
      pausalLimit: 6000000, pdvPrag: 8000000,
      pdvOpsta: 20, pdvPosebna: 10,
      porezDobit: 15, porezDohodak: 10,
      zapPio: 14, zapZdr: 5.15, zapNez: 0.75,
      poslPio: 10, poslZdr: 5.15,
      preduzPio: 24, preduzZdr: 10.3, preduzNez: 0.75
    }
  };
  function params(year) { return PARAMS[year] || PARAMS[2026]; }

  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const digits = s => String(s || '').replace(/\D/g, '');

  // PIB: 9 cifara, kontrolna cifra ISO 7064 MOD 11,10
  function validPIB(pib) {
    const d = digits(pib);
    if (d.length !== 9) return false;
    let a = 10;
    for (let i = 0; i < 8; i++) {
      a = (a + Number(d[i])) % 10;
      if (a === 0) a = 10;
      a = (a * 2) % 11;
    }
    return (11 - a) % 10 === Number(d[8]);
  }

  // Matični broj pravnog lica / preduzetnika: 8 cifara (provera formata)
  function validMB(mb) { return digits(mb).length === 8; }

  // Tekući račun: 3-13-2, ISO 7064 MOD 97-10 (ceo broj mod 97 = 1)
  function normalizeAccount(acc) {
    const parts = String(acc || '').trim().split('-');
    if (parts.length === 3) {
      const [b, m, k] = parts.map(digits);
      if (b.length !== 3 || k.length !== 2 || m.length > 13) return null;
      return b + m.padStart(13, '0') + k;
    }
    const d = digits(acc);
    return d.length === 18 ? d : null;
  }
  function validAccount(acc) {
    const n = normalizeAccount(acc);
    return !!n && BigInt(n) % 97n === 1n;
  }
  function formatAccount(acc) {
    const n = normalizeAccount(acc);
    return n ? `${n.slice(0, 3)}-${n.slice(3, 16)}-${n.slice(16)}` : String(acc || '');
  }

  // Poziv na broj, model 97
  function model97(ref) {
    const d = digits(ref);
    if (!d) return '';
    const c = 98n - (BigInt(d + '00') % 97n);
    return String(c).padStart(2, '0') + d;
  }

  // Iznosi dokumenta
  function lineTotals(st) {
    const osnovica = r2((Number(st.kol) || 0) * (Number(st.cena) || 0) * (1 - (Number(st.rabat) || 0) / 100));
    const pdv = r2(osnovica * (Number(st.pdv) || 0) / 100);
    return { osnovica, pdv, ukupno: r2(osnovica + pdv) };
  }
  function docTotals(doc) {
    const t = { osnovica: 0, pdv: 0, ukupno: 0, poStopi: {} };
    (doc.stavke || []).forEach(st => {
      const l = lineTotals(st);
      t.osnovica += l.osnovica; t.pdv += l.pdv; t.ukupno += l.ukupno;
      const k = String(Number(st.pdv) || 0);
      t.poStopi[k] = t.poStopi[k] || { osnovica: 0, pdv: 0 };
      t.poStopi[k].osnovica = r2(t.poStopi[k].osnovica + l.osnovica);
      t.poStopi[k].pdv = r2(t.poStopi[k].pdv + l.pdv);
    });
    t.osnovica = r2(t.osnovica); t.pdv = r2(t.pdv); t.ukupno = r2(t.ukupno);
    return t;
  }
  // Iznos u dinarima (za KPO, limite) — devizne fakture po srednjem kursu NBS
  function docRSD(doc) {
    const t = docTotals(doc);
    const k = doc.valuta && doc.valuta !== 'RSD' ? (Number(doc.kurs) || 0) : 1;
    return { osnovica: r2(t.osnovica * k), pdv: r2(t.pdv * k), ukupno: r2(t.ukupno * k) };
  }

  // Obračun zarade iz bruto 1
  function payrollFromGross(bruto, year, opts = {}) {
    const p = params(year);
    const fond = opts.udeoRadnogVremena || 1; // 1 = puno radno vreme
    const osnovica = Math.min(Math.max(bruto, p.najnizaOsnovica * fond), p.najvisaOsnovica);
    const zPio = r2(osnovica * p.zapPio / 100);
    const zZdr = r2(osnovica * p.zapZdr / 100);
    const zNez = r2(osnovica * p.zapNez / 100);
    const poreskaOsn = Math.max(0, bruto - p.neoporezivi * fond);
    const porez = r2(poreskaOsn * p.porezDohodak / 100);
    const neto = r2(bruto - zPio - zZdr - zNez - porez);
    const pPio = r2(osnovica * p.poslPio / 100);
    const pZdr = r2(osnovica * p.poslZdr / 100);
    return {
      bruto: r2(bruto), osnovica: r2(osnovica), porez, zPio, zZdr, zNez,
      pPio, pZdr, neto, bruto2: r2(bruto + pPio + pZdr),
      ukupnoObaveze: r2(porez + zPio + zZdr + zNez + pPio + pZdr)
    };
  }
  // Iz neto u bruto (bisekcija — radi i van granica osnovica)
  function payrollFromNet(neto, year, opts) {
    let lo = 0, hi = neto * 3 + 100000;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      if (payrollFromGross(mid, year, opts).neto < neto) lo = mid; else hi = mid;
    }
    return payrollFromGross(Math.round(hi * 100) / 100, year, opts);
  }

  // Procena doprinosa i poreza za preduzetnika knjigaša (kvartal)
  function estimateKnjigas(prihod, rashod, year, meseci = 3) {
    const p = params(year);
    const dobit = Math.max(0, prihod - rashod);
    const mesecna = dobit / meseci;
    const osn = Math.min(Math.max(mesecna, p.najnizaOsnovica), p.najvisaOsnovica);
    const stopa = (p.preduzPio + p.preduzZdr + p.preduzNez) / 100;
    const doprinosi = r2(osn * stopa * meseci);
    const porez = r2(Math.max(0, dobit - doprinosi) * p.porezDohodak / 100);
    return { dobit: r2(dobit), doprinosi, porez, ukupno: r2(doprinosi + porez) };
  }

  // NBS IPS QR (Instant plaćanje) — tekst za QR kod na fakturi
  function ipsString({ racun, primalac, iznos, sifra = '221', svrha, referenca }) {
    const acc = normalizeAccount(racun);
    if (!acc) return null;
    const amt = 'RSD' + (Number(iznos) || 0).toFixed(2).replace('.', ',');
    const clean = s => String(s || '').replace(/\|/g, ' ').trim();
    const parts = ['K:PR', 'V:01', 'C:1', 'R:' + acc, 'N:' + clean(primalac).slice(0, 70), 'I:' + amt, 'SF:' + sifra];
    if (svrha) parts.push('S:' + clean(svrha).slice(0, 35));
    if (referenca) parts.push('RO:97' + model97(referenca));
    return parts.join('|');
  }

  // Rokovi za jednu firmu u datom mesecu (godina, mesec 1–12)
  function deadlinesFor(firm, year, month) {
    const out = [];
    const d = (day, m = month, y = year) => {
      let mm = m, yy = y;
      if (mm > 12) { mm -= 12; yy += 1; }
      return `${yy}-${String(mm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    };
    const prev = month === 1 ? 12 : month - 1;
    const prevY = month === 1 ? year - 1 : year;
    if (firm.oblik === 'pausal') {
      out.push({ code: 'PAUSAL', datum: d(15), naziv: `Uplata paušalnog poreza i doprinosa za ${prev}/${prevY}` });
    }
    if (firm.oblik === 'knjigas') {
      out.push({ code: 'AKONT', datum: d(15), naziv: `Akontacija poreza i doprinosa (preduzetnik) za ${prev}/${prevY}` });
    }
    if (firm.oblik === 'doo') {
      out.push({ code: 'AKONTDOB', datum: d(15), naziv: `Mesečna akontacija poreza na dobit za ${prev}/${prevY}` });
    }
    if (firm.pdv) {
      const kvartalno = firm.pdvPeriod !== 'mesec';
      if (!kvartalno || [1, 4, 7, 10].includes(month)) {
        out.push({ code: 'PPPDV', datum: d(15), naziv: `PPPDV + POPDV za ${kvartalno ? 'Q' + (Math.ceil(prev / 3)) : prev}/${prevY}` });
      }
      out.push({ code: 'EVPDV', datum: d(10), naziv: `Pojedinačna/zbirna evidencija PDV u SEF za ${prev}/${prevY}` });
    }
    if ((firm.zaposleni || 0) > 0) {
      const dim = new Date(year, month, 0).getDate();
      out.push({ code: 'PPOPO', datum: d(Math.min(firm.danIsplate || 30, dim)), naziv: 'Zarade: isplata + PP OPO na dan isplate' });
    }
    if (month === 2 && firm.oblik !== 'pausal') {
      out.push({ code: 'STAT', datum: d(28), naziv: `Statistički izveštaj APR za ${year - 1}` });
    }
    if (month === 4 && firm.oblik === 'knjigas') {
      out.push({ code: 'PPDG1R', datum: d(15), naziv: `PPDG-1R godišnja prijava za ${year - 1}` });
    }
    if (month === 6 && firm.oblik === 'doo') {
      out.push({ code: 'PDP', datum: d(30), naziv: `PDP prijava poreza na dobit + finansijski izveštaji APR za ${year - 1}` });
    }
    if (month === 10 && firm.oblik === 'knjigas') {
      out.push({ code: 'PAUSZAHT', datum: d(31), naziv: 'Rok za zahtev za prelazak na paušal od naredne godine' });
    }
    return out.sort((a, b) => a.datum.localeCompare(b.datum));
  }

  // Mesečna kontrolna lista (zatvaranje meseca) po obliku
  function checklistFor(firm) {
    const base = [
      ['izvodi', 'Izvodi banke uneti i upareni'],
      ['izlazne', 'Izlazne fakture izdate/registrovane u SEF'],
    ];
    if (firm.oblik === 'pausal') {
      base.push(['kpo', 'KPO knjiga ažurirana'], ['pausal', 'Paušal plaćen (15.)'], ['limit', 'Proveren limit 6M / 8M']);
    } else {
      base.push(['ulazne', 'Ulazni računi primljeni i proknjiženi'], ['blagajna', 'Blagajna / gotovina usklađena']);
      if (firm.oblik === 'knjigas') base.push(['akont', 'Akontacija poreza i doprinosa plaćena']);
      if (firm.oblik === 'doo') base.push(['dobit', 'Akontacija poreza na dobit plaćena']);
    }
    if (firm.pdv) base.push(['pdv', 'PDV evidencija + PPPDV/POPDV podneti']);
    if ((firm.zaposleni || 0) > 0) base.push(['zarade', 'Zarade obračunate, PP OPO podnet, M-forme ažurne']);
    return base;
  }

  const api = { PARAMS, params, r2, digits, validPIB, validMB, validAccount, normalizeAccount, formatAccount,
    model97, lineTotals, docTotals, docRSD, payrollFromGross, payrollFromNet, estimateKnjigas,
    ipsString, deadlinesFor, checklistFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.STZ = api;
})(typeof window !== 'undefined' ? window : globalThis);
