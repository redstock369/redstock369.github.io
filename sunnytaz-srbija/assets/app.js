/* SunnyTaz Srbija — radni prostor za knjigovođe (UI). Podaci ostaju u ovom pregledaču (localStorage). */
(function () {
  'use strict';
  const S = window.STZ;
  const KEY = 'stz-rs-knjigovodja-v1';
  const $ = sel => document.querySelector(sel);
  const app = () => $('#view');

  // ---------- stanje ----------
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const today = () => new Date().toISOString().slice(0, 10);
  function blankFirm() {
    return { id: uid(), naziv: '', vlasnik: '', pib: '', mb: '', adresa: '', mesto: '', racun: '', iban: '', swift: '',
      sifra: '', oblik: 'pausal', pdv: false, pdvPeriod: 'kvartal', pausal: { porez: 0, pio: 0, zdr: 0, nez: 0 },
      zaposleni: 0, danIsplate: 30, honorar: 0, email: '', telefon: '', napomena: '',
      kupci: [], docs: [], troskovi: [], banka: [], radnici: [], obracuni: [], check: {}, done: {} };
  }
  function blankState() {
    return { godina: new Date().getFullYear() >= 2027 ? 2027 : 2026,
      agencija: Object.assign(blankFirm(), { naziv: '', oblik: 'pausal' }), firms: [], zadaci: [] };
  }
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)) || blankState(); } catch (e) { state = blankState(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('Greška pri čuvanju: ' + e.message); } }

  // ---------- pomoćne ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, cur = 'RSD') => (Number(n) || 0).toLocaleString('sr-Latn-RS', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + cur;
  const fmtD = d => d ? d.split('-').reverse().join('.') + '.' : '';
  const firmById = id => state.firms.find(f => f.id === id);
  const OBLIK = { pausal: 'Preduzetnik paušalac', knjigas: 'Preduzetnik (knjige)', doo: 'D.O.O.' };
  const TIP = { faktura: 'Faktura', predracun: 'Predračun', ponuda: 'Ponuda', avans: 'Avansni račun', knjizno: 'Knjižno odobrenje' };
  const STATUS = { nacrt: 'Nacrt', poslato: 'Poslato', sef: 'Poslato u SEF', prihvaceno: 'Prihvaćeno', odbijeno: 'Odbijeno', placeno: 'Plaćeno', storno: 'Stornirano' };
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600); }
  function quarterOf(d) { const m = Number(d.slice(5, 7)); return Math.ceil(m / 3); }
  function inPeriod(d, y, q) { return d && Number(d.slice(0, 4)) === y && (!q || quarterOf(d) === q); }
  const curQ = () => Math.ceil((new Date().getMonth() + 1) / 3);
  function download(name, text, type = 'text/plain') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const csv = rows => '\ufeff' + rows.map(r => r.map(v => { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';')).join('\n');

  // forme: [{n:'pib', l:'PIB', t:'text', v:..., opts:[[v,l]], req, w:'half'}]
  function field(f) {
    const v = f.v == null ? '' : f.v;
    let input;
    if (f.t === 'select') input = `<select name="${f.n}">${f.opts.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (f.t === 'check') return `<label class="chk ${f.w || ''}"><input type="checkbox" name="${f.n}" ${v ? 'checked' : ''}> ${esc(f.l)}</label>`;
    else if (f.t === 'area') input = `<textarea name="${f.n}" rows="3">${esc(v)}</textarea>`;
    else input = `<input name="${f.n}" type="${f.t || 'text'}" value="${esc(v)}" ${f.t === 'number' ? 'step="any"' : ''} ${f.req ? 'required' : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>`;
    return `<label class="fld ${f.w || ''}"><span>${esc(f.l)}${f.hint ? ` <em>${esc(f.hint)}</em>` : ''}</span>${input}</label>`;
  }
  function readForm(form) {
    const o = {};
    form.querySelectorAll('[name]').forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'number') o[el.name] = el.value === '' ? 0 : Number(el.value);
      else o[el.name] = el.value.trim();
    });
    return o;
  }

  // ---------- navigacija ----------
  function nav() {
    const h = location.hash.replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean);
    const firmId = parts[0] === 'f' ? parts[1] : null;
    const firm = firmId && firmById(firmId);
    const sel = $('#firmSel');
    sel.innerHTML = `<option value="">— izaberite klijenta —</option>` + state.firms
      .slice().sort((a, b) => a.naziv.localeCompare(b.naziv))
      .map(f => `<option value="${f.id}" ${firm && f.id === firm.id ? 'selected' : ''}>${esc(f.naziv || '(bez naziva)')}</option>`).join('');
    $('#firmNav').style.display = firm ? '' : 'none';
    document.querySelectorAll('#side a[data-r]').forEach(a => {
      const r = a.dataset.r;
      a.href = r.startsWith('f:') ? (firm ? `#/f/${firm.id}/${r.slice(2)}` : '#/') : '#/' + r;
      const active = r.startsWith('f:') ? (firm && parts[2] === r.slice(2)) : (!firm && (parts[0] || '') === r);
      a.classList.toggle('on', !!active);
    });
    $('#yearSel').value = state.godina;
    document.body.classList.toggle('printing', parts[0] === 'print' || parts[2] === 'print');
    try { route(parts, firm); } catch (e) { console.error(e); app().innerHTML = `<div class="card err">Greška: ${esc(e.message)}</div>`; }
    window.scrollTo(0, 0);
  }

  function route(p, firm) {
    if (p[0] === 'f') {
      if (!firm) return (location.hash = '#/klijenti');
      const v = p[2] || 'pregled';
      const views = { pregled: vFirmHome, firma: vFirmEdit, kupci: vKupci, fakture: vFakture, dok: vDoc, print: vPrint,
        troskovi: vTroskovi, banka: vBanka, knjige: vKnjige, pdv: vPdv, porezi: vPorezi, zarade: vZarade, zatvaranje: vZatvaranje };
      return (views[v] || vFirmHome)(firm, p[3], p[4]);
    }
    const views = { '': vPortfolio, klijenti: vKlijenti, rokovi: vRokovi, zadaci: vZadaci, naplata: vNaplata,
      kalkulator: vKalkulator, podesavanja: vPodesavanja, izvoz: vIzvoz, print: vPrintAgency };
    (views[p[0] || ''] || vPortfolio)(p[1]);
  }

  // ---------- statistika ----------
  function firmStats(f, y = state.godina, q) {
    const fakture = f.docs.filter(d => (d.tip === 'faktura' || d.tip === 'avans') && d.status !== 'storno' && d.status !== 'nacrt');
    const knj = f.docs.filter(d => d.tip === 'knjizno' && d.status !== 'storno');
    let prihod = 0, pdvIzl = 0;
    fakture.filter(d => inPeriod(d.datumPrometa || d.datum, y, q)).forEach(d => { const t = S.docRSD(d); prihod += t.osnovica; pdvIzl += t.pdv; });
    knj.filter(d => inPeriod(d.datum, y, q)).forEach(d => { const t = S.docRSD(d); prihod -= t.osnovica; pdvIzl -= t.pdv; });
    let rashod = 0, pdvUl = 0;
    f.troskovi.filter(t => inPeriod(t.datum, y, q)).forEach(t => { rashod += Number(t.osnovica) || 0; if (t.odbitan) pdvUl += Number(t.pdvIznos) || 0; });
    // paušal limit: kalendarska godina; PDV prag: poslednjih 12 meseci
    let godina = 0, rolling = 0;
    const from = new Date(); from.setFullYear(from.getFullYear() - 1); const fromS = from.toISOString().slice(0, 10);
    fakture.forEach(d => { const dt = d.datumPrometa || d.datum; const v = S.docRSD(d).ukupno; if (inPeriod(dt, y)) godina += v; if (dt >= fromS) rolling += v; });
    const nenaplaceno = f.docs.filter(d => d.tip === 'faktura' && ['poslato', 'sef', 'prihvaceno'].includes(d.status));
    const ponude = f.docs.filter(d => (d.tip === 'ponuda' || d.tip === 'predracun') && ['poslato'].includes(d.status));
    return { prihod: S.r2(prihod), rashod: S.r2(rashod), pdvIzl: S.r2(pdvIzl), pdvUl: S.r2(pdvUl), godina: S.r2(godina), rolling: S.r2(rolling), nenaplaceno, ponude };
  }
  function taxEstimate(f, y, q) {
    const s = firmStats(f, y, q); const p = S.params(y); const meseci = q ? 3 : 12;
    const r = { stavke: [] };
    if (f.oblik === 'pausal') {
      const m = f.pausal || {};
      const mes = (Number(m.porez) || 0) + (Number(m.pio) || 0) + (Number(m.zdr) || 0) + (Number(m.nez) || 0);
      r.stavke.push(['Paušal (porez + doprinosi) po rešenju', S.r2(mes * meseci)]);
    } else if (f.oblik === 'knjigas') {
      const k = S.estimateKnjigas(s.prihod, s.rashod, y, meseci);
      r.stavke.push(['Doprinosi preduzetnika (PIO 24%, zdr. 10,3%, nez. 0,75%)', k.doprinosi], ['Porez na prihod od samostalne delatnosti 10%', k.porez]);
    } else {
      r.stavke.push([`Porez na dobit ${p.porezDobit}% (procena na razliku prihod − rashod)`, S.r2(Math.max(0, s.prihod - s.rashod) * p.porezDobit / 100)]);
    }
    if (f.pdv) r.stavke.push(['PDV (izlazni − odbitni ulazni)', S.r2(s.pdvIzl - s.pdvUl)]);
    r.ukupno = S.r2(r.stavke.reduce((a, b) => a + b[1], 0));
    return r;
  }
  function alertsFor(f) {
    const s = firmStats(f); const p = S.params(state.godina); const a = [];
    if (f.oblik === 'pausal') {
      const pr = s.godina / p.pausalLimit;
      if (pr >= 0.8) a.push([pr >= 1 ? 'bad' : 'warn', `Paušal limit: ${Math.round(pr * 100)}% od 6.000.000 RSD u ${state.godina}.`]);
    }
    if (!f.pdv) {
      const pr = s.rolling / p.pdvPrag;
      if (pr >= 0.8) a.push([pr >= 1 ? 'bad' : 'warn', `PDV prag: ${Math.round(pr * 100)}% od 8.000.000 RSD (poslednjih 12 meseci).`]);
    }
    if (f.pib && !S.validPIB(f.pib)) a.push(['warn', 'PIB nije ispravan (kontrolna cifra).']);
    if (f.racun && !S.validAccount(f.racun)) a.push(['warn', 'Tekući račun nema ispravnu kontrolnu cifru.']);
    const late = s.nenaplaceno.filter(d => d.rok && d.rok < today());
    if (late.length) a.push(['warn', `Fakture koje kasne sa naplatom: ${late.length}.`]);
    return a;
  }
  function upcomingDeadlines(days = 45) {
    const out = []; const now = new Date(); const lim = new Date(); lim.setDate(lim.getDate() + days);
    const lo = new Date(); lo.setDate(lo.getDate() - 20);
    for (let i = -1; i <= 2; i++) {
      const dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
      state.firms.forEach(f => S.deadlinesFor(f, dt.getFullYear(), dt.getMonth() + 1).forEach(r => {
        const dd = new Date(r.datum);
        const key = r.code + '|' + r.datum;
        if (dd <= lim && (dd >= lo)) out.push(Object.assign({ firm: f, key, done: !!f.done[key] }, r));
      }));
    }
    return out.filter(r => !(r.done && r.datum < today())).sort((a, b) => a.datum.localeCompare(b.datum));
  }
  function checkProgress(f, ym) {
    const items = S.checklistFor(f); const c = (f.check || {})[ym] || {};
    const n = items.filter(([k]) => c[k]).length; return { n, of: items.length, pct: items.length ? Math.round(n / items.length * 100) : 0 };
  }
  const ymNow = () => { const d = new Date(); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); };

  // ---------- AGENCIJA: portfolio ----------
  function vPortfolio() {
    const ym = ymNow();
    const dl = upcomingDeadlines(21);
    const rows = state.firms.map(f => ({ f, s: firmStats(f), a: alertsFor(f), c: checkProgress(f, ym) }));
    const alerts = rows.flatMap(r => r.a.map(a => ({ f: r.f, a })));
    const neodradjeno = dl.filter(d => !d.done);
    app().innerHTML = `
      <div class="head"><div><h1>Dobro jutro${state.agencija.vlasnik ? ', ' + esc(state.agencija.vlasnik.split(' ')[0]) : ''}</h1>
      <p class="muted">${esc(state.agencija.naziv || 'Vaša knjigovodstvena agencija')} · ${state.firms.length} klijenata · obrada za ${ym.split('-').reverse().join('/')}</p></div>
      <div class="actions"><a class="btn" href="#/klijenti/novi">+ Novi klijent</a><a class="btn ghost" href="#/rokovi">Svi rokovi</a></div></div>
      ${!state.firms.length ? `<div class="card hero"><h2>Počnite dodavanjem prvog klijenta</h2><p>Unesite paušalce, preduzetnike koji vode knjige i d.o.o. firme. Za svakog klijenta SunnyTaz Srbija vodi fakture, troškove, izvode, KPO knjigu, PDV, zarade, rokove i mesečno zatvaranje.</p>
        <div class="actions"><a class="btn" href="#/klijenti/novi">Dodaj klijenta</a><button class="btn ghost" id="demo">Učitaj demo podatke</button></div></div>` : ''}
      <div class="kpis">
        <div class="kpi"><span>Rokovi u narednih 21 dan</span><b>${neodradjeno.length}</b><small>${dl.filter(d => d.done).length} završeno</small></div>
        <div class="kpi"><span>Upozorenja</span><b class="${alerts.length ? 'neg' : ''}">${alerts.length}</b><small>limiti, PIB, kašnjenja</small></div>
        <div class="kpi"><span>Zatvoren mesec ${ym.slice(5)}/${ym.slice(0, 4)}</span><b>${rows.filter(r => r.c.pct === 100).length}/${rows.length}</b><small>klijenata 100%</small></div>
        <div class="kpi warm"><span>Mesečni honorari</span><b>${fmt(state.firms.reduce((a, f) => a + (Number(f.honorar) || 0), 0))}</b><small><a href="#/naplata">Fakturiši klijentima →</a></small></div>
      </div>
      <div class="grid2">
        <div class="card"><h3>Rokovi koji dolaze</h3>${deadlineTable(neodradjeno.slice(0, 12))}</div>
        <div class="card"><h3>Upozorenja</h3>${alerts.length ? `<ul class="alerts">${alerts.map(({ f, a }) => `<li class="${a[0]}"><a href="#/f/${f.id}/pregled">${esc(f.naziv)}</a> — ${esc(a[1])}</li>`).join('')}</ul>` : '<p class="muted">Nema upozorenja.</p>'}</div>
      </div>
      <div class="card"><h3>Klijenti</h3>${firmTable(rows, ym)}</div>`;
    const demo = $('#demo'); if (demo) demo.onclick = loadDemo;
    bindDone();
  }
  function deadlineTable(list, showFirm = true) {
    if (!list.length) return '<p class="muted">Nema rokova u ovom periodu.</p>';
    return `<table class="tbl"><thead><tr><th></th><th>Rok</th>${showFirm ? '<th>Klijent</th>' : ''}<th>Obaveza</th></tr></thead><tbody>${list.map(d => {
      const late = !d.done && d.datum < today(); const soon = !d.done && !late && (new Date(d.datum) - new Date()) / 864e5 <= 3;
      return `<tr class="${d.done ? 'done' : ''}"><td><input type="checkbox" data-done="${d.firm.id}|${esc(d.key)}" ${d.done ? 'checked' : ''} title="Označi kao završeno"></td>
      <td><span class="pill ${late ? 'bad' : soon ? 'warn' : ''}">${fmtD(d.datum)}</span></td>${showFirm ? `<td><a href="#/f/${d.firm.id}/pregled">${esc(d.firm.naziv)}</a></td>` : ''}<td>${esc(d.naziv)}</td></tr>`;
    }).join('')}</tbody></table>`;
  }
  function bindDone() {
    document.querySelectorAll('[data-done]').forEach(el => el.onchange = () => {
      const [fid, ...k] = el.dataset.done.split('|'); const f = firmById(fid); const key = k.join('|');
      if (el.checked) f.done[key] = today(); else delete f.done[key]; save(); nav();
    });
  }
  function firmTable(rows, ym) {
    if (!rows.length) return '<p class="muted">Još nema klijenata.</p>';
    const p = S.params(state.godina);
    return `<table class="tbl"><thead><tr><th>Klijent</th><th>Oblik</th><th>PIB</th><th class="r">Promet ${state.godina}</th><th>Limit</th><th>Zatvaranje ${ym.slice(5)}</th><th></th></tr></thead><tbody>${rows.map(({ f, s, c }) => {
      const lim = f.oblik === 'pausal' ? s.godina / p.pausalLimit : (f.pdv ? null : s.rolling / p.pdvPrag);
      return `<tr><td><a href="#/f/${f.id}/pregled"><b>${esc(f.naziv)}</b></a><div class="muted sm">${esc(f.vlasnik || '')}</div></td><td>${OBLIK[f.oblik]}${f.pdv ? ' · <span class="pill">PDV</span>' : ''}</td>
      <td class="mono">${esc(f.pib)}</td><td class="r">${fmt(s.godina)}</td>
      <td>${lim == null ? '<span class="muted">—</span>' : bar(lim)}</td><td>${bar(c.pct / 100, `${c.n}/${c.of}`)}</td>
      <td class="r"><a class="btn sm ghost" href="#/f/${f.id}/zatvaranje">Zatvori mesec</a></td></tr>`;
    }).join('')}</tbody></table>`;
  }
  function bar(v, label) {
    const pct = Math.min(100, Math.round(v * 100));
    const cls = label ? (pct === 100 ? 'ok' : '') : (v >= 1 ? 'bad' : v >= 0.8 ? 'warn' : 'ok');
    return `<div class="bar ${cls}"><i style="width:${pct}%"></i><span>${label || pct + '%'}</span></div>`;
  }

  // ---------- AGENCIJA: klijenti ----------
  function vKlijenti(sub) {
    if (sub === 'novi') return vFirmEdit(null);
    const q = (vKlijenti.q || '').toLowerCase();
    const list = state.firms.filter(f => !q || (f.naziv + f.pib + f.vlasnik).toLowerCase().includes(q));
    app().innerHTML = `<div class="head"><h1>Klijenti</h1><div class="actions"><input id="q" placeholder="Pretraga: naziv, PIB…" value="${esc(vKlijenti.q || '')}"><a class="btn" href="#/klijenti/novi">+ Novi klijent</a></div></div>
      <div class="card"><table class="tbl"><thead><tr><th>Naziv</th><th>Oblik</th><th>PIB / MB</th><th>Kontakt</th><th class="r">Honorar</th><th></th></tr></thead><tbody>
      ${list.map(f => `<tr><td><a href="#/f/${f.id}/pregled"><b>${esc(f.naziv)}</b></a><div class="muted sm">${esc(f.mesto)}</div></td><td>${OBLIK[f.oblik]}${f.pdv ? ' · PDV' : ''}${f.zaposleni ? ` · ${f.zaposleni} zap.` : ''}</td>
      <td class="mono">${esc(f.pib)} ${f.pib && !S.validPIB(f.pib) ? '<span class="pill bad">PIB?</span>' : ''}<div class="muted sm">${esc(f.mb)}</div></td><td>${esc(f.email)}<div class="muted sm">${esc(f.telefon)}</div></td>
      <td class="r">${fmt(f.honorar)}</td><td class="r"><a class="btn sm ghost" href="#/f/${f.id}/firma">Uredi</a></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nema klijenata.</td></tr>'}
      </tbody></table></div>`;
    $('#q').oninput = e => { vKlijenti.q = e.target.value; const pos = e.target.selectionStart; vKlijenti(); const i = $('#q'); i.focus(); i.setSelectionRange(pos, pos); };
  }

  function firmFields(f) {
    return [
      { n: 'naziv', l: 'Poslovno ime', v: f.naziv, req: true, w: 'full' },
      { n: 'vlasnik', l: 'Vlasnik / odgovorno lice', v: f.vlasnik },
      { n: 'oblik', l: 'Oblik i način oporezivanja', t: 'select', v: f.oblik, opts: Object.entries(OBLIK) },
      { n: 'pib', l: 'PIB', v: f.pib, hint: '9 cifara' }, { n: 'mb', l: 'Matični broj', v: f.mb, hint: '8 cifara' },
      { n: 'sifra', l: 'Šifra delatnosti', v: f.sifra, ph: 'npr. 6201' },
      { n: 'adresa', l: 'Adresa', v: f.adresa }, { n: 'mesto', l: 'Mesto i poštanski broj', v: f.mesto },
      { n: 'racun', l: 'Tekući račun (RSD)', v: f.racun, ph: '160-0000000000000-00' },
      { n: 'iban', l: 'IBAN (devizni)', v: f.iban }, { n: 'swift', l: 'SWIFT/BIC', v: f.swift },
      { n: 'email', l: 'E-pošta', v: f.email }, { n: 'telefon', l: 'Telefon', v: f.telefon },
      { n: 'pdv', l: 'U sistemu PDV-a', t: 'check', v: f.pdv },
      { n: 'pdvPeriod', l: 'Poreski period PDV', t: 'select', v: f.pdvPeriod, opts: [['kvartal', 'Tromesečno'], ['mesec', 'Mesečno (promet > 50M)']] },
      { n: 'zaposleni', l: 'Broj zaposlenih', t: 'number', v: f.zaposleni }, { n: 'danIsplate', l: 'Dan isplate zarade', t: 'number', v: f.danIsplate },
      { n: 'pausal_porez', l: 'Paušal: porez mesečno (rešenje)', t: 'number', v: f.pausal.porez },
      { n: 'pausal_pio', l: 'Paušal: PIO mesečno', t: 'number', v: f.pausal.pio },
      { n: 'pausal_zdr', l: 'Paušal: zdravstvo mesečno', t: 'number', v: f.pausal.zdr },
      { n: 'pausal_nez', l: 'Paušal: nezaposlenost mesečno', t: 'number', v: f.pausal.nez },
      { n: 'honorar', l: 'Mesečni honorar agencije (RSD)', t: 'number', v: f.honorar },
      { n: 'napomena', l: 'Interne napomene', t: 'area', v: f.napomena, w: 'full' }
    ];
  }
  function vFirmEdit(firm) {
    const isNew = !firm; const f = firm || blankFirm();
    app().innerHTML = `<div class="head"><h1>${isNew ? 'Novi klijent' : 'Podaci o klijentu'}</h1>${!isNew ? `<div class="actions"><button class="btn ghost danger" id="del">Obriši klijenta</button></div>` : ''}</div>
      <form class="card form" id="ff">${firmFields(f).map(field).join('')}<div class="full actions"><button class="btn">Sačuvaj</button><span id="chk" class="muted"></span></div></form>`;
    const form = $('#ff');
    const check = () => { const o = readForm(form); const m = [];
      if (o.pib) m.push(S.validPIB(o.pib) ? '✓ PIB ispravan' : '✗ PIB neispravan');
      if (o.mb) m.push(S.validMB(o.mb) ? '✓ MB format' : '✗ MB mora imati 8 cifara');
      if (o.racun) m.push(S.validAccount(o.racun) ? '✓ račun ispravan' : '✗ kontrola računa ne prolazi');
      $('#chk').textContent = m.join(' · '); };
    form.oninput = check; check();
    form.onsubmit = e => {
      e.preventDefault(); const o = readForm(form);
      f.pausal = { porez: o.pausal_porez, pio: o.pausal_pio, zdr: o.pausal_zdr, nez: o.pausal_nez };
      ['pausal_porez', 'pausal_pio', 'pausal_zdr', 'pausal_nez'].forEach(k => delete o[k]);
      if (o.racun && S.validAccount(o.racun)) o.racun = S.formatAccount(o.racun);
      Object.assign(f, o); if (isNew) state.firms.push(f); save(); toast('Sačuvano'); location.hash = `#/f/${f.id}/pregled`;
    };
    const del = $('#del'); if (del) del.onclick = () => {
      if (confirm(`Obrisati klijenta „${f.naziv}" sa svim podacima? Ovo se ne može poništiti. Preporuka: prvo napravite rezervnu kopiju (Izvoz).`)) {
        state.firms = state.firms.filter(x => x.id !== f.id); save(); location.hash = '#/klijenti';
      }
    };
  }

  // ---------- AGENCIJA: rokovi, zadaci ----------
  function vRokovi() {
    const list = upcomingDeadlines(75);
    app().innerHTML = `<div class="head"><div><h1>Poreski kalendar</h1><p class="muted">Rokovi svih klijenata — prethodnih 20 i narednih 75 dana. Rokovi koji padaju u neradni dan pomeraju se na prvi naredni radni dan.</p></div>
      <div class="actions"><button class="btn ghost" id="ics">Izvezi u kalendar (.ics)</button></div></div>
      <div class="card">${deadlineTable(list)}</div>`;
    bindDone();
    $('#ics').onclick = () => {
      const ev = list.filter(d => !d.done).map(d => `BEGIN:VEVENT\r\nUID:${d.firm.id}-${d.key}@sunnytaz-srbija\r\nDTSTAMP:${today().replace(/-/g, '')}T000000Z\r\nDTSTART;VALUE=DATE:${d.datum.replace(/-/g, '')}\r\nSUMMARY:${(d.firm.naziv + ': ' + d.naziv).replace(/[,;]/g, ' ')}\r\nEND:VEVENT`).join('\r\n');
      download('rokovi.ics', `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//SunnyTaz Srbija//SR\r\n${ev}\r\nEND:VCALENDAR`, 'text/calendar');
    };
  }
  function vZadaci() {
    const open = state.zadaci.filter(t => !t.done), done = state.zadaci.filter(t => t.done);
    const row = t => { const f = firmById(t.firmId); return `<tr class="${t.done ? 'done' : ''}"><td><input type="checkbox" data-t="${t.id}" ${t.done ? 'checked' : ''}></td><td>${esc(t.naslov)}</td><td>${f ? `<a href="#/f/${f.id}/pregled">${esc(f.naziv)}</a>` : '—'}</td><td>${t.rok ? `<span class="pill ${!t.done && t.rok < today() ? 'bad' : ''}">${fmtD(t.rok)}</span>` : ''}</td><td>${esc(t.ko || '')}</td><td class="r"><button class="lnk" data-x="${t.id}">obriši</button></td></tr>`; };
    app().innerHTML = `<div class="head"><h1>Radni zadaci</h1></div>
      <form class="card form" id="tf">${[{ n: 'naslov', l: 'Zadatak', req: true, w: 'full', ph: 'npr. Tražiti izvode za novembar' },
        { n: 'firmId', l: 'Klijent', t: 'select', opts: [['', '—']].concat(state.firms.map(f => [f.id, f.naziv])) },
        { n: 'rok', l: 'Rok', t: 'date' }, { n: 'ko', l: 'Zadužen', ph: 'ime saradnika' }].map(field).join('')}<div class="actions"><button class="btn">Dodaj</button></div></form>
      <div class="card"><table class="tbl"><thead><tr><th></th><th>Zadatak</th><th>Klijent</th><th>Rok</th><th>Zadužen</th><th></th></tr></thead><tbody>${open.concat(done).map(row).join('') || '<tr><td colspan="6" class="muted">Nema zadataka.</td></tr>'}</tbody></table></div>`;
    $('#tf').onsubmit = e => { e.preventDefault(); state.zadaci.push(Object.assign({ id: uid(), done: false }, readForm(e.target))); save(); vZadaci(); };
    document.querySelectorAll('[data-t]').forEach(el => el.onchange = () => { state.zadaci.find(t => t.id === el.dataset.t).done = el.checked; save(); vZadaci(); });
    document.querySelectorAll('[data-x]').forEach(el => el.onclick = () => { state.zadaci = state.zadaci.filter(t => t.id !== el.dataset.x); save(); vZadaci(); });
  }

  // ---------- AGENCIJA: naplata honorara ----------
  function vNaplata() {
    const ag = state.agencija; const docs = ag.docs || (ag.docs = []);
    const ym = new Date().toISOString().slice(0, 7);
    app().innerHTML = `<div class="head"><div><h1>Fakturisanje klijentima</h1><p class="muted">Mesečni honorari agencije. Izdavalac je agencija (Podešavanja).</p></div>
      <div class="actions"><button class="btn" id="gen">Generiši fakture za ${ym.slice(5)}/${ym.slice(0, 4)}</button></div></div>
      ${!ag.naziv ? '<div class="card warnbox">Prvo unesite podatke agencije u <a href="#/podesavanja">Podešavanjima</a>.</div>' : ''}
      <div class="card"><table class="tbl"><thead><tr><th>Broj</th><th>Klijent</th><th>Datum</th><th>Rok</th><th class="r">Iznos</th><th>Status</th><th></th></tr></thead><tbody>
      ${docs.slice().reverse().map(d => { const f = firmById(d.kupacId); return `<tr><td class="mono">${esc(d.broj)}</td><td>${esc(f ? f.naziv : '?')}</td><td>${fmtD(d.datum)}</td><td>${fmtD(d.rok)}</td><td class="r">${fmt(S.docTotals(d).ukupno)}</td>
        <td><select data-st="${d.id}">${['poslato', 'placeno', 'storno'].map(s => `<option value="${s}" ${d.status === s ? 'selected' : ''}>${STATUS[s]}</option>`).join('')}</select></td><td class="r"><a class="btn sm ghost" href="#/print/${d.id}">Štampa / PDF</a></td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Još nema faktura.</td></tr>'}
      </tbody></table></div>`;
    document.querySelectorAll('[data-st]').forEach(el => el.onchange = () => { docs.find(d => d.id === el.dataset.st).status = el.value; save(); });
    $('#gen').onclick = () => {
      let n = 0;
      state.firms.filter(f => Number(f.honorar) > 0).forEach(f => {
        if (docs.some(d => d.kupacId === f.id && d.period === ym)) return;
        const broj = nextNumber(docs, 'faktura');
        const rok = new Date(); rok.setDate(rok.getDate() + 15);
        docs.push({ id: uid(), tip: 'faktura', broj, period: ym, kupacId: f.id, datum: today(), datumPrometa: today(), rok: rok.toISOString().slice(0, 10), valuta: 'RSD', kurs: 1,
          status: 'poslato', stavke: [{ opis: `Knjigovodstvene usluge za ${ym.slice(5)}/${ym.slice(0, 4)}`, kol: 1, jm: 'kom', cena: Number(f.honorar), pdv: ag.pdv ? 20 : 0, rabat: 0 }], napomena: '' });
        n++;
      });
      save(); toast(n ? `Generisano faktura: ${n}` : 'Nema novih faktura (već postoje ili nema honorara).'); vNaplata();
    };
  }
  function vPrintAgency(id) {
    const d = (state.agencija.docs || []).find(x => x.id === id); if (!d) return (location.hash = '#/naplata');
    const f = firmById(d.kupacId) || {};
    printDoc(d, state.agencija, { naziv: f.naziv, pib: f.pib, mb: f.mb, adresa: f.adresa, mesto: f.mesto }, '#/naplata');
  }

  // ---------- AGENCIJA: kalkulator zarada ----------
  function vKalkulator() {
    app().innerHTML = `<div class="head"><div><h1>Kalkulator zarade</h1><p class="muted">Parametri za ${state.godina}: neoporezivi iznos ${fmt(S.params(state.godina).neoporezivi)}, najniža osnovica ${fmt(S.params(state.godina).najnizaOsnovica)}, najviša ${fmt(S.params(state.godina).najvisaOsnovica)}.</p></div></div>
      <form class="card form" id="kf">${[{ n: 'smer', l: 'Računam iz', t: 'select', opts: [['neto', 'Neto zarade'], ['bruto', 'Bruto 1']] }, { n: 'iznos', l: 'Iznos (RSD)', t: 'number', v: 100000 }, { n: 'udeo', l: 'Radno vreme (%)', t: 'number', v: 100 }].map(field).join('')}</form>
      <div class="card" id="kr"></div>`;
    const run = () => { const o = readForm($('#kf')); const opts = { udeoRadnogVremena: (o.udeo || 100) / 100 };
      const r = o.smer === 'neto' ? S.payrollFromNet(o.iznos, state.godina, opts) : S.payrollFromGross(o.iznos, state.godina, opts);
      $('#kr').innerHTML = payrollBreakdown(r); };
    $('#kf').oninput = run; run();
  }
  function payrollBreakdown(r) {
    const p = S.params(state.godina);
    return `<table class="tbl calc"><tbody>
      <tr><td>Bruto 1</td><td class="r">${fmt(r.bruto)}</td></tr><tr><td class="muted">Osnovica za doprinose</td><td class="r muted">${fmt(r.osnovica)}</td></tr>
      <tr><td>Porez na zarade ${p.porezDohodak}%</td><td class="r">− ${fmt(r.porez)}</td></tr>
      <tr><td>PIO zaposleni ${p.zapPio}%</td><td class="r">− ${fmt(r.zPio)}</td></tr><tr><td>Zdravstvo zaposleni ${String(p.zapZdr).replace('.', ',')}%</td><td class="r">− ${fmt(r.zZdr)}</td></tr>
      <tr><td>Nezaposlenost ${String(p.zapNez).replace('.', ',')}%</td><td class="r">− ${fmt(r.zNez)}</td></tr>
      <tr class="tot"><td>Neto zarada</td><td class="r">${fmt(r.neto)}</td></tr>
      <tr><td>PIO poslodavac ${p.poslPio}%</td><td class="r">+ ${fmt(r.pPio)}</td></tr><tr><td>Zdravstvo poslodavac ${String(p.poslZdr).replace('.', ',')}%</td><td class="r">+ ${fmt(r.pZdr)}</td></tr>
      <tr class="tot"><td>Bruto 2 (trošak poslodavca)</td><td class="r">${fmt(r.bruto2)}</td></tr>
      <tr><td>Ukupno porez i doprinosi (PP OPO)</td><td class="r">${fmt(r.ukupnoObaveze)}</td></tr></tbody></table>`;
  }

  // ---------- AGENCIJA: podešavanja, izvoz ----------
  function vPodesavanja() {
    const a = state.agencija;
    app().innerHTML = `<div class="head"><div><h1>Podešavanja agencije</h1><p class="muted">Podaci vaše knjigovodstvene agencije — koriste se na fakturama za honorare.</p></div></div>
      <form class="card form" id="af">${firmFields(a).filter(f => !f.n.startsWith('pausal_') && !['honorar', 'zaposleni', 'danIsplate', 'pdvPeriod', 'napomena'].includes(f.n)).map(field).join('')}
      <div class="full actions"><button class="btn">Sačuvaj</button></div></form>
      <div class="card"><h3>Zakonski parametri ${state.godina}</h3><table class="tbl"><tbody>${Object.entries(S.params(state.godina)).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r mono">${typeof v === 'number' && v > 1000 ? fmt(v) : esc(v)}</td></tr>`).join('')}</tbody></table>
      <p class="muted sm">Parametri za 2027. su prema najavama Ministarstva finansija i stručnim izvorima — proverite po objavi u Službenom glasniku.</p></div>`;
    $('#af').onsubmit = e => { e.preventDefault(); const o = readForm(e.target); if (o.racun && S.validAccount(o.racun)) o.racun = S.formatAccount(o.racun); Object.assign(a, o); save(); toast('Sačuvano'); };
  }
  function vIzvoz() {
    app().innerHTML = `<div class="head"><div><h1>Centar za izvoz</h1><p class="muted">Svi podaci se čuvaju samo u ovom pregledaču. Redovno pravite rezervnu kopiju.</p></div></div>
      <div class="grid2"><div class="card"><h3>Rezervna kopija</h3><p>Ceo radni prostor (svi klijenti) u JSON fajlu.</p><div class="actions"><button class="btn" id="bk">Preuzmi kopiju</button>
      <label class="btn ghost">Vrati iz kopije<input type="file" id="rs" accept=".json" hidden></label></div></div>
      <div class="card"><h3>Izvoz po klijentu</h3><p>Fakture, troškovi i KPO u CSV (Excel). XML za SEF iz pregleda svake fakture.</p>
      <select id="fx">${state.firms.map(f => `<option value="${f.id}">${esc(f.naziv)}</option>`).join('')}</select>
      <div class="actions"><button class="btn ghost" data-x="fakture">Fakture CSV</button><button class="btn ghost" data-x="troskovi">Troškovi CSV</button><button class="btn ghost" data-x="kpo">KPO CSV</button></div></div></div>
      <div class="card"><h3>Zaštita podataka</h3><p class="muted">Kao knjigovođa obrađujete podatke o ličnosti klijenata i njihovih zaposlenih (Zakon o zaštiti podataka o ličnosti). Ova aplikacija ne šalje podatke na server; uređaj zaštitite lozinkom, a rezervne kopije čuvajte šifrovano.</p>
      <button class="btn ghost danger" id="wipe">Obriši sve podatke iz ovog pregledača</button></div>`;
    $('#bk').onclick = () => download(`sunnytaz-srbija-${today()}.json`, JSON.stringify(state, null, 1), 'application/json');
    $('#rs').onchange = e => { const file = e.target.files[0]; if (!file) return; const r = new FileReader(); r.onload = () => {
      try { const s = JSON.parse(r.result); if (!s.firms) throw new Error('Nije ispravna kopija');
        if (confirm(`Zameniti trenutne podatke kopijom (${s.firms.length} klijenata)?`)) { state = s; save(); toast('Vraćeno'); location.hash = '#/'; nav(); } } catch (err) { toast(err.message); } }; r.readAsText(file); };
    document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const f = firmById($('#fx').value); if (!f) return toast('Izaberite klijenta');
      const x = b.dataset.x;
      if (x === 'fakture') download(`${f.naziv}-fakture.csv`, csv([['Tip', 'Broj', 'Datum', 'Datum prometa', 'Kupac', 'PIB kupca', 'Valuta', 'Osnovica', 'PDV', 'Ukupno', 'Ukupno RSD', 'Status']].concat(f.docs.map(d => { const k = f.kupci.find(c => c.id === d.kupacId) || {}; const t = S.docTotals(d);
        return [TIP[d.tip], d.broj, d.datum, d.datumPrometa, k.naziv, k.pib, d.valuta, t.osnovica, t.pdv, t.ukupno, S.docRSD(d).ukupno, STATUS[d.status]]; }))), 'text/csv');
      if (x === 'troskovi') download(`${f.naziv}-troskovi.csv`, csv([['Datum', 'Dobavljač', 'PIB', 'Broj računa', 'Opis', 'Kategorija', 'Osnovica', 'Stopa PDV', 'PDV', 'Ukupno', 'Odbitni PDV']].concat(f.troskovi.map(t => [t.datum, t.dobavljac, t.pib, t.brojRacuna, t.opis, t.kategorija, t.osnovica, t.pdvStopa, t.pdvIznos, t.ukupno, t.odbitan ? 'da' : 'ne']))), 'text/csv');
      if (x === 'kpo') download(`${f.naziv}-KPO-${state.godina}.csv`, csv([['R.br.', 'Datum i opis knjiženja', 'Prihod od prodaje proizvoda', 'Prihod od usluga', 'Svega']].concat(kpoRows(f).map(r => [r.rb, r.opis, r.roba, r.usluge, r.svega]))), 'text/csv');
    });
    $('#wipe').onclick = () => { if (confirm('Obrisati SVE podatke iz ovog pregledača? Ovo se ne može poništiti.')) { localStorage.removeItem(KEY); state = blankState(); location.hash = '#/'; nav(); } };
  }

  // ---------- KLIJENT: pregled ----------
  function vFirmHome(f) {
    const y = state.godina, q = curQ(); const s = firmStats(f, y, q); const sPrev = firmStats(f, y, q > 1 ? q - 1 : 4);
    const tax = taxEstimate(f, y, q); const p = S.params(y); const sy = firmStats(f, y);
    const dl = upcomingDeadlines(45).filter(d => d.firm.id === f.id);
    app().innerHTML = `<div class="head"><div><h1>${esc(f.naziv)}</h1><p class="muted">${OBLIK[f.oblik]} · PIB ${esc(f.pib) || '—'}${f.pdv ? ' · PDV obveznik' : ' · nije u sistemu PDV-a'} · Q${q} ${y}</p></div>
      <div class="actions"><a class="btn" href="#/f/${f.id}/dok/novi">+ Nova faktura</a><a class="btn" href="#/f/${f.id}/troskovi">+ Trošak</a><a class="btn ghost" href="#/f/${f.id}/banka">Izvod</a></div></div>
      ${alertsFor(f).map(a => `<div class="card ${a[0] === 'bad' ? 'err' : 'warnbox'}">${esc(a[1])}</div>`).join('')}
      <div class="kpis"><div class="kpi"><span>Prihodi (osnovica) Q${q}</span><b class="pos">${fmt(s.prihod)}</b><small>vs ${fmt(sPrev.prihod)} (Q${q > 1 ? q - 1 : 4})</small></div>
      <div class="kpi"><span>Rashodi Q${q}</span><b class="neg">${fmt(s.rashod)}</b><small>${f.oblik === 'pausal' ? 'paušalac: ne utiču na porez' : 'priznati rashodi'}</small></div>
      <div class="kpi warm"><span>Obaveze Q${q} (procena)</span><b>${fmt(tax.ukupno)}</b><small><a href="#/f/${f.id}/porezi">Detalji →</a></small></div></div>
      ${f.oblik === 'pausal' ? `<div class="card"><h3>Limiti</h3><div class="grid2"><div><p>Paušal ${y}: ${fmt(sy.godina)} / ${fmt(p.pausalLimit)}</p>${bar(sy.godina / p.pausalLimit)}</div>
        <div><p>PDV prag (12 meseci): ${fmt(sy.rolling)} / ${fmt(p.pdvPrag)}</p>${bar(sy.rolling / p.pdvPrag)}</div></div></div>` : ''}
      <div class="grid2"><div class="card"><h3>Novac na čekanju</h3><p class="muted sm">Poslate ponude i predračuni bez odgovora.</p>${docList(f, s.ponude)}</div>
      <div class="card"><h3>Nenaplaćeno</h3><p class="muted sm">Izdate fakture koje nisu plaćene.</p>${docList(f, s.nenaplaceno)}</div></div>
      <div class="card"><h3>Rokovi klijenta</h3>${deadlineTable(dl, false)}</div>
      ${f.napomena ? `<div class="card"><h3>Napomene</h3><p>${esc(f.napomena).replace(/\n/g, '<br>')}</p></div>` : ''}`;
    bindDone();
  }
  function docList(f, list) {
    if (!list.length) return '<p class="muted">Nema stavki.</p>';
    return `<table class="tbl"><tbody>${list.map(d => { const k = f.kupci.find(c => c.id === d.kupacId) || {}; const late = d.rok && d.rok < today();
      return `<tr><td><a href="#/f/${f.id}/dok/${d.id}">${TIP[d.tip]} ${esc(d.broj)}</a><div class="muted sm">${esc(k.naziv || '')}</div></td><td>${d.rok ? `<span class="pill ${late ? 'bad' : ''}">${fmtD(d.rok)}</span>` : ''}</td><td class="r">${fmt(S.docTotals(d).ukupno, d.valuta)}</td></tr>`; }).join('')}</tbody></table>`;
  }

  // ---------- KLIJENT: kupci ----------
  function vKupci(f, sub) {
    const edit = sub && sub !== 'novi' ? f.kupci.find(k => k.id === sub) : null;
    const k = edit || { id: uid(), naziv: '', pib: '', mb: '', jbkjs: '', adresa: '', mesto: '', drzava: 'Srbija', email: '', strani: false, vatId: '' };
    app().innerHTML = `<div class="head"><h1>Kupci — ${esc(f.naziv)}</h1></div>
      <form class="card form" id="kf"><h3 class="full">${edit ? 'Izmena kupca' : 'Novi kupac'}</h3>${[
        { n: 'naziv', l: 'Naziv', v: k.naziv, req: true, w: 'full' }, { n: 'strani', l: 'Inostrani kupac', t: 'check', v: k.strani },
        { n: 'pib', l: 'PIB', v: k.pib }, { n: 'mb', l: 'Matični broj', v: k.mb }, { n: 'jbkjs', l: 'JBKJS (javni sektor)', v: k.jbkjs },
        { n: 'vatId', l: 'VAT ID (inostrani)', v: k.vatId }, { n: 'adresa', l: 'Adresa', v: k.adresa }, { n: 'mesto', l: 'Mesto', v: k.mesto },
        { n: 'drzava', l: 'Država', v: k.drzava }, { n: 'email', l: 'E-pošta', v: k.email }].map(field).join('')}
      <div class="full actions"><button class="btn">Sačuvaj</button>${edit ? `<a class="btn ghost" href="#/f/${f.id}/kupci">Otkaži</a>` : ''}<span id="pc" class="muted"></span></div></form>
      <div class="card"><table class="tbl"><thead><tr><th>Naziv</th><th>PIB / VAT</th><th>Mesto</th><th></th></tr></thead><tbody>${f.kupci.map(c => `<tr><td><b>${esc(c.naziv)}</b>${c.strani ? ' <span class="pill">ino</span>' : ''}${c.jbkjs ? ' <span class="pill">JBKJS</span>' : ''}</td><td class="mono">${esc(c.pib || c.vatId)}</td><td>${esc(c.mesto)}, ${esc(c.drzava)}</td><td class="r"><a class="btn sm ghost" href="#/f/${f.id}/kupci/${c.id}">Uredi</a></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nema kupaca.</td></tr>'}</tbody></table></div>`;
    const form = $('#kf');
    form.oninput = () => { const o = readForm(form); $('#pc').textContent = o.pib && !o.strani ? (S.validPIB(o.pib) ? '✓ PIB ispravan' : '✗ PIB neispravan') : ''; };
    form.onsubmit = e => { e.preventDefault(); Object.assign(k, readForm(form)); if (!edit) f.kupci.push(k); save(); toast('Kupac sačuvan');
      if (vKupci.back) { const b = vKupci.back; vKupci.back = null; location.hash = b; } else location.hash = `#/f/${f.id}/kupci`; };
  }

  // ---------- KLIJENT: dokumenti ----------
  function nextNumber(docs, tip) {
    const y = new Date().getFullYear(); const pref = { faktura: '', predracun: 'PR-', ponuda: 'PON-', avans: 'AV-', knjizno: 'KO-' }[tip] || '';
    const n = docs.filter(d => d.tip === tip && String(d.broj).endsWith('/' + y)).length + 1;
    return `${pref}${n}/${y}`;
  }
  function vFakture(f) {
    const filt = vFakture.tip || 'sve';
    const list = f.docs.filter(d => filt === 'sve' || d.tip === filt).slice().sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
    app().innerHTML = `<div class="head"><h1>Fakture i ponude — ${esc(f.naziv)}</h1><div class="actions">
      <select id="tf"><option value="sve">Sve vrste</option>${Object.entries(TIP).map(([k, v]) => `<option value="${k}" ${filt === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <a class="btn ghost" href="#/f/${f.id}/kupci">Kupci</a><a class="btn" href="#/f/${f.id}/dok/novi">+ Novi dokument</a></div></div>
      <div class="card"><table class="tbl"><thead><tr><th>Dokument</th><th>Kupac</th><th>Datum</th><th>Rok</th><th class="r">Ukupno</th><th>Status</th></tr></thead><tbody>
      ${list.map(d => { const k = f.kupci.find(c => c.id === d.kupacId) || {}; return `<tr><td><a href="#/f/${f.id}/dok/${d.id}"><b>${TIP[d.tip]} ${esc(d.broj)}</b></a></td><td>${esc(k.naziv || '')}</td><td>${fmtD(d.datum)}</td><td>${fmtD(d.rok)}</td><td class="r">${fmt(S.docTotals(d).ukupno, d.valuta)}</td><td><span class="pill st-${d.status}">${STATUS[d.status]}</span></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Nema dokumenata.</td></tr>'}
      </tbody></table></div>`;
    $('#tf').onchange = e => { vFakture.tip = e.target.value; vFakture(f); };
  }
  function vDoc(f, id) {
    const isNew = id === 'novi'; let d = isNew ? null : f.docs.find(x => x.id === id);
    if (!isNew && !d) return (location.hash = `#/f/${f.id}/fakture`);
    if (isNew) { const rok = new Date(); rok.setDate(rok.getDate() + 15);
      d = { id: uid(), tip: 'faktura', broj: nextNumber(f.docs, 'faktura'), kupacId: (f.kupci[0] || {}).id || '', datum: today(), datumPrometa: today(), mestoPrometa: f.mesto, rok: rok.toISOString().slice(0, 10),
        valuta: 'RSD', kurs: 1, status: 'nacrt', stavke: [{ opis: '', kol: 1, jm: 'kom', cena: 0, pdv: f.pdv ? 20 : 0, rabat: 0 }], napomena: '', osnovOslobodjenja: '' }; }
    const stopeOpts = f.pdv ? [[20, '20%'], [10, '10%'], [0, '0% / oslobođeno']] : [[0, 'bez PDV']];
    app().innerHTML = `<div class="head"><h1>${isNew ? 'Novi dokument' : TIP[d.tip] + ' ' + esc(d.broj)}</h1><div class="actions">${!isNew ? `<a class="btn ghost" href="#/f/${f.id}/print/${d.id}">Štampa / PDF</a><button class="btn ghost" id="ubl">XML za SEF</button>${d.tip !== 'faktura' ? '<button class="btn ghost" id="conv">Pretvori u fakturu</button>' : ''}<button class="btn ghost danger" id="del">Obriši</button>` : ''}</div></div>
      <form class="card form" id="df">${[
        { n: 'tip', l: 'Vrsta', t: 'select', v: d.tip, opts: Object.entries(TIP) }, { n: 'broj', l: 'Broj', v: d.broj, req: true },
        { n: 'kupacId', l: 'Kupac', t: 'select', v: d.kupacId, opts: [['', '— izaberite —']].concat(f.kupci.map(k => [k.id, k.naziv])).concat([['__novi', '+ Novi kupac…']]) },
        { n: 'status', l: 'Status', t: 'select', v: d.status, opts: Object.entries(STATUS) },
        { n: 'datum', l: 'Datum izdavanja', t: 'date', v: d.datum }, { n: 'datumPrometa', l: 'Datum prometa', t: 'date', v: d.datumPrometa },
        { n: 'mestoPrometa', l: 'Mesto prometa', v: d.mestoPrometa }, { n: 'rok', l: 'Rok plaćanja / važenja', t: 'date', v: d.rok },
        { n: 'kpoVrsta', l: 'KPO kolona', t: 'select', v: d.kpoVrsta || 'usluge', opts: [['usluge', 'Prihod od usluga'], ['roba', 'Prihod od prodaje proizvoda']] },
        { n: 'valuta', l: 'Valuta', t: 'select', v: d.valuta, opts: [['RSD', 'RSD'], ['EUR', 'EUR'], ['USD', 'USD'], ['CHF', 'CHF']] },
        { n: 'kurs', l: 'Srednji kurs NBS', t: 'number', v: d.kurs, hint: 'za devizne' },
        { n: 'osnovOslobodjenja', l: 'Osnov oslobođenja / napomena o PDV', v: d.osnovOslobodjenja, w: 'full', ph: f.pdv ? 'npr. čl. 12 st. 4 ZPDV — promet usluga izvršen u inostranstvu' : 'Obveznik nije u sistemu PDV-a (čl. 33 ZPDV)' }
      ].map(field).join('')}
      <div class="full"><table class="tbl lines"><thead><tr><th>Opis</th><th>Kol.</th><th>JM</th><th>Cena</th><th>Rabat %</th><th>PDV</th><th class="r">Iznos</th><th></th></tr></thead><tbody id="lines"></tbody></table>
      <button type="button" class="btn sm ghost" id="addl">+ Stavka</button></div>
      ${field({ n: 'napomena', l: 'Napomena na dokumentu', t: 'area', v: d.napomena, w: 'full' })}
      <div class="full tots" id="tots"></div>
      <div class="full actions"><button class="btn">Sačuvaj</button><a class="btn ghost" href="#/f/${f.id}/fakture">Nazad</a></div></form>`;
    const lines = d.stavke.map(s => Object.assign({}, s));
    const drawLines = () => {
      $('#lines').innerHTML = lines.map((s, i) => `<tr data-i="${i}"><td><input data-k="opis" value="${esc(s.opis)}" placeholder="Opis usluge/robe"></td><td><input data-k="kol" type="number" step="any" value="${s.kol}"></td>
        <td><input data-k="jm" value="${esc(s.jm)}" size="4"></td><td><input data-k="cena" type="number" step="any" value="${s.cena}"></td><td><input data-k="rabat" type="number" step="any" value="${s.rabat || 0}"></td>
        <td><select data-k="pdv">${stopeOpts.map(([v, l]) => `<option value="${v}" ${Number(s.pdv) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
        <td class="r">${fmt(S.lineTotals(s).ukupno, '')}</td><td><button type="button" class="lnk" data-rm="${i}">✕</button></td></tr>`).join('');
      const t = S.docTotals({ stavke: lines }); const cur = $('[name=valuta]').value;
      $('#tots').innerHTML = `<div>Osnovica <b>${fmt(t.osnovica, cur)}</b></div>${f.pdv ? `<div>PDV <b>${fmt(t.pdv, cur)}</b></div>` : ''}<div class="big">Za plaćanje <b>${fmt(t.ukupno, cur)}</b></div>`;
    };
    drawLines();
    $('#lines').oninput = $('#lines').onchange = e => { const tr = e.target.closest('tr'); const k = e.target.dataset.k; if (!tr || !k) return;
      const i = Number(tr.dataset.i); lines[i][k] = ['kol', 'cena', 'rabat', 'pdv'].includes(k) ? Number(e.target.value) : e.target.value;
      const t = S.lineTotals(lines[i]); tr.lastElementChild.previousElementSibling.textContent = fmt(t.ukupno, '');
      const tt = S.docTotals({ stavke: lines }); const cur = $('[name=valuta]').value;
      $('#tots').innerHTML = `<div>Osnovica <b>${fmt(tt.osnovica, cur)}</b></div>${f.pdv ? `<div>PDV <b>${fmt(tt.pdv, cur)}</b></div>` : ''}<div class="big">Za plaćanje <b>${fmt(tt.ukupno, cur)}</b></div>`; };
    $('#lines').onclick = e => { const i = e.target.dataset.rm; if (i != null) { lines.splice(Number(i), 1); if (!lines.length) lines.push({ opis: '', kol: 1, jm: 'kom', cena: 0, pdv: 0, rabat: 0 }); drawLines(); } };
    $('#addl').onclick = () => { lines.push({ opis: '', kol: 1, jm: 'kom', cena: 0, pdv: f.pdv ? 20 : 0, rabat: 0 }); drawLines(); };
    $('[name=kupacId]').onchange = e => { if (e.target.value === '__novi') { vKupci.back = location.hash; location.hash = `#/f/${f.id}/kupci/novi`; } };
    $('[name=tip]').onchange = e => { if (isNew) $('[name=broj]').value = nextNumber(f.docs, e.target.value); };
    $('#df').onsubmit = e => { e.preventDefault(); const o = readForm(e.target);
      if (!o.kupacId || o.kupacId === '__novi') return toast('Izaberite kupca');
      if (o.valuta !== 'RSD' && !(o.kurs > 0)) return toast('Unesite srednji kurs NBS za deviznu fakturu');
      if (o.valuta === 'RSD') o.kurs = 1;
      if (o.status === 'placeno' && !d.placeno) o.placeno = today();
      Object.assign(d, o, { stavke: lines.filter(s => s.opis || s.cena) }); if (isNew) f.docs.push(d); save(); toast('Sačuvano'); location.hash = `#/f/${f.id}/dok/${d.id}`; };
    if (!isNew) {
      $('#del').onclick = () => { if (confirm(`Obrisati ${TIP[d.tip]} ${d.broj}? Za izdate fakture u SEF-u umesto brisanja koristite storniranje.`)) { f.docs = f.docs.filter(x => x.id !== d.id); save(); location.hash = `#/f/${f.id}/fakture`; } };
      $('#ubl').onclick = () => { const k = f.kupci.find(c => c.id === d.kupacId); if (!k) return toast('Kupac nije pronađen'); download(`${d.broj.replace(/\W+/g, '-')}-SEF.xml`, ublXml(f, d, k), 'application/xml'); };
      const conv = $('#conv'); if (conv) conv.onclick = () => { const nd = JSON.parse(JSON.stringify(d)); Object.assign(nd, { id: uid(), tip: 'faktura', broj: nextNumber(f.docs, 'faktura'), datum: today(), datumPrometa: today(), status: 'nacrt' });
        d.status = 'prihvaceno'; f.docs.push(nd); save(); location.hash = `#/f/${f.id}/dok/${nd.id}`; };
    }
  }

  // UBL 2.1 za Sistem e-faktura (SEF). Proverite kroz SEF demo okruženje pre produkcije.
  function ublXml(f, d, k) {
    const t = S.docTotals(d); const x = s => esc(s);
    const cat = st => f.pdv ? (Number(st) > 0 ? 'S' : 'O') : 'SS';
    const exempt = (c) => c === 'SS' ? '<cbc:TaxExemptionReasonCode>PDV-RS-33</cbc:TaxExemptionReasonCode>' : c === 'O' ? `<cbc:TaxExemptionReason>${x(d.osnovOslobodjenja || 'Oslobođeno')}</cbc:TaxExemptionReason>` : '';
    const party = (p, isSupplier) => `<cac:Party><cbc:EndpointID schemeID="9948">${x(S.digits(p.pib))}</cbc:EndpointID>
      <cac:PartyName><cbc:Name>${x(p.naziv)}</cbc:Name></cac:PartyName>
      <cac:PostalAddress><cbc:StreetName>${x(p.adresa)}</cbc:StreetName><cbc:CityName>${x(p.mesto)}</cbc:CityName><cac:Country><cbc:IdentificationCode>RS</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
      <cac:PartyTaxScheme><cbc:CompanyID>RS${x(S.digits(p.pib))}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>
      <cac:PartyLegalEntity><cbc:RegistrationName>${x(p.naziv)}</cbc:RegistrationName><cbc:CompanyID>${x(S.digits(p.mb))}</cbc:CompanyID></cac:PartyLegalEntity>
      ${isSupplier && p.email ? `<cac:Contact><cbc:ElectronicMail>${x(p.email)}</cbc:ElectronicMail></cac:Contact>` : ''}</cac:Party>`;
    const subtotals = Object.entries(t.poStopi).map(([st, v]) => { const c = cat(st);
      return `<cac:TaxSubtotal><cbc:TaxableAmount currencyID="${d.valuta}">${v.osnovica.toFixed(2)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${d.valuta}">${v.pdv.toFixed(2)}</cbc:TaxAmount>
      <cac:TaxCategory><cbc:ID>${c}</cbc:ID><cbc:Percent>${Number(st).toFixed(2)}</cbc:Percent>${exempt(c)}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>`; }).join('');
    const lines = d.stavke.map((s, i) => { const l = S.lineTotals(s); const c = cat(s.pdv);
      return `<cac:InvoiceLine><cbc:ID>${i + 1}</cbc:ID><cbc:InvoicedQuantity unitCode="H87">${Number(s.kol)}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="${d.valuta}">${l.osnovica.toFixed(2)}</cbc:LineExtensionAmount>
      <cac:Item><cbc:Name>${x(s.opis)}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>${c}</cbc:ID><cbc:Percent>${Number(s.pdv).toFixed(2)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
      <cac:Price><cbc:PriceAmount currencyID="${d.valuta}">${(l.osnovica / (Number(s.kol) || 1)).toFixed(2)}</cbc:PriceAmount></cac:Price></cac:InvoiceLine>`; }).join('');
    const typeCode = d.tip === 'avans' ? 386 : d.tip === 'knjizno' ? 381 : 380;
    const root = d.tip === 'knjizno' ? 'CreditNote' : 'Invoice';
    return `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:mfin.gov.rs:srbdt:2022</cbc:CustomizationID>
<cbc:ID>${x(d.broj)}</cbc:ID><cbc:IssueDate>${d.datum}</cbc:IssueDate>${d.rok && root === 'Invoice' ? `<cbc:DueDate>${d.rok}</cbc:DueDate>` : ''}
<cbc:${root}TypeCode>${typeCode}</cbc:${root}TypeCode>${d.napomena ? `<cbc:Note>${x(d.napomena)}</cbc:Note>` : ''}
<cbc:DocumentCurrencyCode>${d.valuta}</cbc:DocumentCurrencyCode>
<cac:InvoicePeriod><cbc:DescriptionCode>35</cbc:DescriptionCode></cac:InvoicePeriod>
<cac:AccountingSupplierParty>${party(f, true)}</cac:AccountingSupplierParty>
<cac:AccountingCustomerParty>${party(k, false)}${k.jbkjs ? `<!-- JBKJS: ${x(k.jbkjs)} -->` : ''}</cac:AccountingCustomerParty>
<cac:Delivery><cbc:ActualDeliveryDate>${d.datumPrometa || d.datum}</cbc:ActualDeliveryDate></cac:Delivery>
<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode><cbc:PaymentID>(97) ${S.model97(d.broj)}</cbc:PaymentID><cac:PayeeFinancialAccount><cbc:ID>${x(S.normalizeAccount(f.racun) || '')}</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans>
<cac:TaxTotal><cbc:TaxAmount currencyID="${d.valuta}">${t.pdv.toFixed(2)}</cbc:TaxAmount>${subtotals}</cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${d.valuta}">${t.osnovica.toFixed(2)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${d.valuta}">${t.osnovica.toFixed(2)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${d.valuta}">${t.ukupno.toFixed(2)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${d.valuta}">${t.ukupno.toFixed(2)}</cbc:PayableAmount></cac:LegalMonetaryTotal>
${root === 'CreditNote' ? lines.replace(/InvoiceLine/g, 'CreditNoteLine').replace(/InvoicedQuantity/g, 'CreditedQuantity') : lines}
</${root}>`;
  }

  function vPrint(f, id) {
    const d = f.docs.find(x => x.id === id); if (!d) return (location.hash = `#/f/${f.id}/fakture`);
    printDoc(d, f, f.kupci.find(c => c.id === d.kupacId) || {}, `#/f/${f.id}/dok/${d.id}`);
  }
  function printDoc(d, izd, k, back) {
    const t = S.docTotals(d); const ino = !!k.strani || d.valuta !== 'RSD';
    const L = (sr, en) => ino ? `${sr} / <i>${en}</i>` : sr;
    const naslov = { faktura: ['FAKTURA', 'INVOICE'], predracun: ['PREDRAČUN', 'PRO FORMA INVOICE'], ponuda: ['PONUDA', 'QUOTE'], avans: ['AVANSNI RAČUN', 'ADVANCE INVOICE'], knjizno: ['KNJIŽNO ODOBRENJE', 'CREDIT NOTE'] }[d.tip];
    const ips = !ino && d.tip !== 'ponuda' && d.tip !== 'knjizno' ? S.ipsString({ racun: izd.racun, primalac: `${izd.naziv}\n${izd.adresa}, ${izd.mesto}`, iznos: t.ukupno, svrha: `${TIP[d.tip]} ${d.broj}`, referenca: d.broj }) : null;
    let qr = '';
    if (ips && window.qrcode) { try { qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; const q = qrcode(0, 'M'); q.addData(ips, 'Byte'); q.make(); qr = q.createSvgTag({ cellSize: 3, margin: 2, scalable: true }); } catch (e) { console.warn(e); } }
    const pdvNote = izd.pdv ? (d.osnovOslobodjenja || '') : (d.osnovOslobodjenja || 'Obveznik nije u sistemu PDV-a (čl. 33 Zakona o PDV-u).');
    app().innerHTML = `<div class="noprint actions bar-top"><a class="btn ghost" href="${back}">← Nazad</a><button class="btn" onclick="window.print()">Štampaj / Sačuvaj kao PDF</button></div>
    <div class="paper">
      <div class="p-head"><div><h2>${esc(izd.naziv)}</h2><p>${esc(izd.adresa)}<br>${esc(izd.mesto)}<br>${[izd.pib && 'PIB: ' + esc(izd.pib), izd.mb && 'MB: ' + esc(izd.mb), izd.sifra && 'Šifra delatnosti: ' + esc(izd.sifra)].filter(Boolean).join(' · ')}<br>
        ${L('Tekući račun', 'Bank account')}: ${esc(izd.racun)}${ino && izd.iban ? `<br>IBAN: ${esc(izd.iban)} · SWIFT: ${esc(izd.swift)}` : ''}${izd.email ? '<br>' + esc(izd.email) : ''}${izd.telefon ? ' · ' + esc(izd.telefon) : ''}</p></div>
        <div class="p-title"><h1>${naslov[0]}${ino ? `<small>${naslov[1]}</small>` : ''}</h1><p><b>${L('Broj', 'No.')}:</b> ${esc(d.broj)}<br><b>${L('Datum izdavanja', 'Issue date')}:</b> ${fmtD(d.datum)}<br>
        ${d.tip !== 'ponuda' ? `<b>${L('Datum prometa', 'Date of supply')}:</b> ${fmtD(d.datumPrometa)}<br><b>${L('Mesto prometa', 'Place of supply')}:</b> ${esc(d.mestoPrometa || izd.mesto)}<br>` : ''}
        ${d.rok ? `<b>${d.tip === 'ponuda' ? L('Važi do', 'Valid until') : L('Rok plaćanja', 'Due date')}:</b> ${fmtD(d.rok)}` : ''}</p></div></div>
      <div class="p-buyer"><span>${L('Kupac', 'Customer')}</span><b>${esc(k.naziv)}</b><br>${esc(k.adresa)}, ${esc(k.mesto)}${k.drzava && k.drzava !== 'Srbija' ? ', ' + esc(k.drzava) : ''}<br>
        ${k.pib ? 'PIB: ' + esc(k.pib) : ''}${k.mb ? ' · MB: ' + esc(k.mb) : ''}${k.vatId ? 'VAT ID: ' + esc(k.vatId) : ''}${k.jbkjs ? ' · JBKJS: ' + esc(k.jbkjs) : ''}</div>
      <table class="p-tbl"><thead><tr><th>#</th><th>${L('Opis', 'Description')}</th><th class="r">${L('Kol.', 'Qty')}</th><th>${L('JM', 'Unit')}</th><th class="r">${L('Cena', 'Price')}</th>${d.stavke.some(s => s.rabat) ? `<th class="r">${L('Rabat', 'Disc.')}</th>` : ''}${izd.pdv ? '<th class="r">PDV</th>' : ''}<th class="r">${L('Iznos', 'Amount')}</th></tr></thead>
      <tbody>${d.stavke.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.opis)}</td><td class="r">${s.kol}</td><td>${esc(s.jm)}</td><td class="r">${fmt(s.cena, '')}</td>${d.stavke.some(x => x.rabat) ? `<td class="r">${s.rabat || 0}%</td>` : ''}${izd.pdv ? `<td class="r">${s.pdv}%</td>` : ''}<td class="r">${fmt(S.lineTotals(s).osnovica, '')}</td></tr>`).join('')}</tbody></table>
      <div class="p-foot"><div class="p-notes">${pdvNote ? `<p>${esc(pdvNote)}</p>` : ''}${d.napomena ? `<p>${esc(d.napomena).replace(/\n/g, '<br>')}</p>` : ''}
        ${d.tip !== 'ponuda' ? `<p>${L('Poziv na broj', 'Payment reference')}: (97) ${S.model97(d.broj)}</p>` : ''}
        ${d.valuta !== 'RSD' ? `<p>${L('Srednji kurs NBS', 'NBS middle rate')}: ${d.kurs} · ${L('Protivvrednost', 'RSD equivalent')}: ${fmt(S.docRSD(d).ukupno)}</p>` : ''}
        <p class="muted">${L('Dokument je važeći bez pečata i potpisa.', 'This document is valid without stamp and signature.')}</p></div>
        <div class="p-tot">${qr ? `<div class="qr">${qr}<small>NBS IPS QR</small></div>` : ''}<table><tr><td>${L('Osnovica', 'Net')}</td><td class="r">${fmt(t.osnovica, d.valuta)}</td></tr>
        ${izd.pdv ? Object.entries(t.poStopi).map(([st, v]) => `<tr><td>PDV ${st}%</td><td class="r">${fmt(v.pdv, d.valuta)}</td></tr>`).join('') : ''}
        <tr class="tot"><td>${L('Za plaćanje', 'Total due')}</td><td class="r">${fmt(t.ukupno, d.valuta)}</td></tr></table></div></div>
    </div>`;
  }

  // ---------- KLIJENT: troškovi ----------
  const KAT = ['Roba i materijal', 'Usluge', 'Zakup', 'Komunalije i telefon', 'Gorivo i putni troškovi', 'Računovodstvo i pravne usluge', 'Oprema (osnovna sredstva)', 'Bankarske provizije', 'Ostalo'];
  function vTroskovi(f, sub) {
    const edit = sub ? f.troskovi.find(t => t.id === sub) : null;
    const t = edit || { id: uid(), datum: today(), dobavljac: '', pib: '', brojRacuna: '', opis: '', kategorija: KAT[0], osnovica: 0, pdvStopa: 20, pdvIznos: 0, ukupno: 0, odbitan: !!f.pdv, placeno: false, prilog: '' };
    const y = state.godina; const list = f.troskovi.filter(x => inPeriod(x.datum, y)).sort((a, b) => b.datum.localeCompare(a.datum));
    app().innerHTML = `<div class="head"><div><h1>Ulazni računi i troškovi — ${esc(f.naziv)}</h1>${f.oblik === 'pausal' ? '<p class="muted">Paušalac: troškovi ne utiču na porez, ali su korisni za praćenje poslovanja.</p>' : ''}</div></div>
      <form class="card form" id="tf"><h3 class="full">${edit ? 'Izmena' : 'Novi ulazni račun'}</h3>${[
        { n: 'datum', l: 'Datum', t: 'date', v: t.datum }, { n: 'dobavljac', l: 'Dobavljač', v: t.dobavljac, req: true }, { n: 'pib', l: 'PIB dobavljača', v: t.pib },
        { n: 'brojRacuna', l: 'Broj računa', v: t.brojRacuna }, { n: 'kategorija', l: 'Kategorija', t: 'select', v: t.kategorija, opts: KAT.map(k => [k, k]) },
        { n: 'opis', l: 'Opis', v: t.opis }, { n: 'ukupno', l: 'Ukupno sa PDV', t: 'number', v: t.ukupno }, { n: 'pdvStopa', l: 'Stopa PDV', t: 'select', v: t.pdvStopa, opts: [[20, '20%'], [10, '10%'], [0, '0% / bez PDV']] },
        { n: 'osnovica', l: 'Osnovica', t: 'number', v: t.osnovica }, { n: 'pdvIznos', l: 'PDV', t: 'number', v: t.pdvIznos },
        { n: 'odbitan', l: 'Prethodni PDV se odbija', t: 'check', v: t.odbitan }, { n: 'placeno', l: 'Plaćeno', t: 'check', v: t.placeno }].map(field).join('')}
        <label class="fld"><span>Prilog (slika/PDF računa)</span><input type="file" id="att" accept="image/*,application/pdf"></label>
        <div class="full actions"><button class="btn">Sačuvaj</button>${edit ? `<a class="btn ghost" href="#/f/${f.id}/troskovi">Otkaži</a><button type="button" class="btn ghost danger" id="del">Obriši</button>` : ''}${t.prilog ? `<a class="btn ghost" href="${t.prilog}" target="_blank" rel="noopener">Prilog</a>` : ''}</div></form>
      <div class="card"><table class="tbl"><thead><tr><th>Datum</th><th>Dobavljač</th><th>Kategorija</th><th class="r">Osnovica</th><th class="r">PDV</th><th class="r">Ukupno</th><th></th></tr></thead><tbody>
      ${list.map(x => `<tr><td>${fmtD(x.datum)}</td><td><b>${esc(x.dobavljac)}</b><div class="muted sm">${esc(x.brojRacuna)} ${esc(x.opis)}</div></td><td>${esc(x.kategorija)}</td><td class="r">${fmt(x.osnovica)}</td><td class="r">${fmt(x.pdvIznos)}${x.odbitan ? '' : ' <span class="pill">ne odbija</span>'}</td><td class="r">${fmt(x.ukupno)}</td><td class="r"><a class="btn sm ghost" href="#/f/${f.id}/troskovi/${x.id}">Uredi</a></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nema troškova.</td></tr>'}
      </tbody></table></div>`;
    const form = $('#tf');
    const recalc = e => { const n = e && e.target.name; if (!['ukupno', 'pdvStopa'].includes(n)) return; const o = readForm(form);
      const osn = S.r2(o.ukupno / (1 + Number(o.pdvStopa) / 100)); form.osnovica.value = osn; form.pdvIznos.value = S.r2(o.ukupno - osn); };
    form.oninput = form.onchange = recalc;
    let prilog = t.prilog;
    $('#att').onchange = e => { const file = e.target.files[0]; if (!file) return; if (file.size > 1.5e6) return toast('Prilog je veći od 1,5 MB — sačuvajte ga van aplikacije.');
      const r = new FileReader(); r.onload = () => { prilog = r.result; toast('Prilog dodat'); }; r.readAsDataURL(file); };
    form.onsubmit = e => { e.preventDefault(); const o = readForm(form); delete o.att; o.pdvStopa = Number(o.pdvStopa);
      if (!o.osnovica && o.ukupno) { o.osnovica = S.r2(o.ukupno / (1 + o.pdvStopa / 100)); o.pdvIznos = S.r2(o.ukupno - o.osnovica); }
      if (!o.ukupno) o.ukupno = S.r2(o.osnovica + o.pdvIznos);
      Object.assign(t, o, { prilog }); if (!edit) f.troskovi.push(t); save(); toast('Sačuvano'); location.hash = `#/f/${f.id}/troskovi`; if (!edit) vTroskovi(f); };
    const del = $('#del'); if (del) del.onclick = () => { if (confirm('Obrisati ovaj trošak?')) { f.troskovi = f.troskovi.filter(x => x.id !== t.id); save(); location.hash = `#/f/${f.id}/troskovi`; } };
  }

  // ---------- KLIJENT: banka ----------
  function parseCSV(text) {
    const first = text.split(/\r?\n/)[0] || ''; const delim = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c; }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(v => v.trim()));
  }
  const parseAmount = s => { s = String(s || '').replace(/\s/g, ''); if (!s) return 0; if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); return Number(s) || 0; };
  const parseDate = s => { s = String(s || '').trim(); let m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : ''; };
  function vBanka(f) {
    const list = f.banka.slice().sort((a, b) => b.datum.localeCompare(a.datum));
    app().innerHTML = `<div class="head"><div><h1>Banka — ${esc(f.naziv)}</h1><p class="muted">Uvezite izvod u CSV formatu (e-banking izvoz) i uparite uplate sa fakturama.</p></div>
      <div class="actions"><label class="btn">Uvezi CSV izvod<input type="file" id="csv" accept=".csv,.txt" hidden></label><button class="btn ghost" id="auto">Automatski upari</button></div></div>
      <div id="map"></div>
      <div class="card"><table class="tbl"><thead><tr><th>Datum</th><th>Opis / poziv na broj</th><th class="r">Iznos</th><th>Upareno sa</th></tr></thead><tbody>
      ${list.map(b => { const d = b.docId && f.docs.find(x => x.id === b.docId); return `<tr><td>${fmtD(b.datum)}</td><td>${esc(b.opis)}<div class="muted sm">${esc(b.ref || '')}</div></td><td class="r ${b.iznos < 0 ? 'neg' : 'pos'}">${fmt(b.iznos)}</td>
        <td>${b.iznos > 0 ? `<select data-b="${b.id}"><option value="">—</option>${f.docs.filter(x => x.tip === 'faktura' || x.tip === 'avans').map(x => `<option value="${x.id}" ${d && d.id === x.id ? 'selected' : ''}>${esc(x.broj)} (${fmt(S.docRSD(x).ukupno)})</option>`).join('')}</select>` : '<span class="muted">isplata</span>'}</td></tr>`; }).join('') || '<tr><td colspan="4" class="muted">Nema stavki izvoda.</td></tr>'}
      </tbody></table></div>`;
    document.querySelectorAll('[data-b]').forEach(el => el.onchange = () => { const b = f.banka.find(x => x.id === el.dataset.b); b.docId = el.value;
      const d = f.docs.find(x => x.id === el.value); if (d) { d.status = 'placeno'; d.placeno = b.datum; } save(); toast('Upareno'); });
    $('#auto').onclick = () => { let n = 0;
      f.banka.filter(b => b.iznos > 0 && !b.docId).forEach(b => {
        const open = f.docs.filter(d => d.tip === 'faktura' && d.status !== 'placeno' && d.status !== 'storno');
        const hit = open.find(d => (b.ref && S.digits(b.ref).endsWith(S.digits(d.broj))) || b.opis.includes(d.broj)) || open.find(d => Math.abs(S.docRSD(d).ukupno - b.iznos) < 0.01);
        if (hit) { b.docId = hit.id; hit.status = 'placeno'; hit.placeno = b.datum; n++; } });
      save(); toast(`Upareno: ${n}`); vBanka(f); };
    $('#csv').onchange = e => { const file = e.target.files[0]; if (!file) return; const r = new FileReader();
      r.onload = () => { const rows = parseCSV(r.result); if (rows.length < 2) return toast('Prazan fajl'); const head = rows[0];
        const guess = re => Math.max(0, head.findIndex(h => re.test(h.toLowerCase())));
        const opts = head.map((h, i) => [i, h || 'kolona ' + (i + 1)]); const none = [[-1, '— nema —']].concat(opts);
        $('#map').innerHTML = `<form class="card form" id="mf"><h3 class="full">Mapiranje kolona (${rows.length - 1} redova)</h3>${[
          { n: 'datum', l: 'Datum', t: 'select', v: guess(/datum|date/), opts },
          { n: 'opis', l: 'Opis / svrha / nalogodavac', t: 'select', v: guess(/svrh|opis|naziv|nalog|description/), opts },
          { n: 'ref', l: 'Poziv na broj', t: 'select', v: head.findIndex(h => /poziv|referen/.test(h.toLowerCase())), opts: none },
          { n: 'potrazuje', l: 'Uplate (potražuje) / iznos', t: 'select', v: guess(/potra|uplat|credit|iznos|amount/), opts },
          { n: 'duguje', l: 'Isplate (duguje)', t: 'select', v: head.findIndex(h => /dugu|isplat|debit/.test(h.toLowerCase())), opts: none }].map(field).join('')}
          <div class="full actions"><button class="btn">Uvezi</button></div></form>`;
        $('#mf').onsubmit = ev => { ev.preventDefault(); const m = readForm(ev.target); let n = 0;
          rows.slice(1).forEach(rw => { const dt = parseDate(rw[m.datum]); if (!dt) return;
            const iznos = S.r2(parseAmount(rw[m.potrazuje]) - (Number(m.duguje) >= 0 ? Math.abs(parseAmount(rw[m.duguje])) : 0)); if (!iznos) return;
            const opis = rw[m.opis] || ''; const ref = Number(m.ref) >= 0 ? rw[m.ref] : '';
            if (f.banka.some(b => b.datum === dt && b.iznos === iznos && b.opis === opis)) return;
            f.banka.push({ id: uid(), datum: dt, opis, ref, iznos, docId: '' }); n++; });
          save(); toast(`Uvezeno stavki: ${n}`); vBanka(f); };
      }; r.readAsText(file, 'utf-8'); };
  }

  // ---------- KLIJENT: knjige ----------
  function kpoRows(f, y = state.godina) {
    const docs = f.docs.filter(d => (d.tip === 'faktura' || d.tip === 'knjizno') && d.status !== 'nacrt' && d.status !== 'storno' && inPeriod(d.datumPrometa || d.datum, y))
      .sort((a, b) => (a.datumPrometa || a.datum).localeCompare(b.datumPrometa || b.datum));
    let rb = 0;
    return docs.map(d => { const k = f.kupci.find(c => c.id === d.kupacId) || {}; const v = S.docRSD(d).ukupno * (d.tip === 'knjizno' ? -1 : 1);
      const roba = d.kpoVrsta === 'roba' ? v : 0; const usluge = d.kpoVrsta === 'roba' ? 0 : v;
      return { rb: ++rb, opis: `${fmtD(d.datumPrometa || d.datum)} ${TIP[d.tip]} ${d.broj} — ${k.naziv || ''}`, roba: S.r2(roba), usluge: S.r2(usluge), svega: S.r2(v) }; });
  }
  function vKnjige(f) {
    const y = state.godina; const tab = vKnjige.tab || (f.oblik === 'pausal' ? 'kpo' : 'izlazne');
    let body = '';
    if (tab === 'kpo') { const rows = kpoRows(f); const sum = rows.reduce((a, r) => a + r.svega, 0);
      body = `<p class="muted">KPO knjiga (Obrazac KPO) za ${y}. Prihodi u dinarima; devizne fakture po srednjem kursu NBS na dan prometa.</p>
      <table class="tbl"><thead><tr><th>R.br.</th><th>Datum i opis knjiženja</th><th class="r">Prihod od prodaje proizvoda</th><th class="r">Prihod od usluga</th><th class="r">Svega</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${r.rb}</td><td>${esc(r.opis)}</td><td class="r">${fmt(r.roba, '')}</td><td class="r">${fmt(r.usluge, '')}</td><td class="r">${fmt(r.svega, '')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nema knjiženja.</td></tr>'}
      <tr class="tot"><td></td><td>Ukupno</td><td></td><td></td><td class="r">${fmt(sum)}</td></tr></tbody></table>`; }
    if (tab === 'izlazne' || tab === 'ulazne') {
      const isOut = tab === 'izlazne';
      const rows = isOut ? f.docs.filter(d => ['faktura', 'avans', 'knjizno'].includes(d.tip) && d.status !== 'nacrt' && inPeriod(d.datum, y)).map(d => { const k = f.kupci.find(c => c.id === d.kupacId) || {}; const t = S.docRSD(d); const s = d.tip === 'knjizno' ? -1 : 1;
        return [d.datum, `${TIP[d.tip]} ${d.broj}`, k.naziv, k.pib || k.vatId, t.osnovica * s, t.pdv * s, t.ukupno * s]; })
        : f.troskovi.filter(t => inPeriod(t.datum, y)).map(t => [t.datum, t.brojRacuna, t.dobavljac, t.pib, Number(t.osnovica), t.odbitan ? Number(t.pdvIznos) : 0, Number(t.ukupno)]);
      rows.sort((a, b) => a[0].localeCompare(b[0]));
      const sum = i => rows.reduce((a, r) => a + (Number(r[i]) || 0), 0);
      body = `<table class="tbl"><thead><tr><th>Datum</th><th>Dokument</th><th>${isOut ? 'Kupac' : 'Dobavljač'}</th><th>PIB</th><th class="r">Osnovica</th><th class="r">${isOut ? 'PDV' : 'Odbitni PDV'}</th><th class="r">Ukupno</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${fmtD(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td class="mono">${esc(r[3])}</td><td class="r">${fmt(r[4], '')}</td><td class="r">${fmt(r[5], '')}</td><td class="r">${fmt(r[6], '')}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nema stavki.</td></tr>'}
      <tr class="tot"><td colspan="4">Ukupno</td><td class="r">${fmt(sum(4), '')}</td><td class="r">${fmt(sum(5), '')}</td><td class="r">${fmt(sum(6), '')}</td></tr></tbody></table>`; }
    if (tab === 'pr') { const months = Array.from({ length: 12 }, (_, i) => i + 1);
      const row = m => { let p = 0, r = 0; const mm = `${y}-${String(m).padStart(2, '0')}`;
        f.docs.filter(d => ['faktura', 'avans'].includes(d.tip) && !['nacrt', 'storno'].includes(d.status) && (d.datumPrometa || d.datum).startsWith(mm)).forEach(d => p += S.docRSD(d).osnovica);
        f.docs.filter(d => d.tip === 'knjizno' && d.status !== 'storno' && d.datum.startsWith(mm)).forEach(d => p -= S.docRSD(d).osnovica);
        f.troskovi.filter(t => t.datum.startsWith(mm)).forEach(t => r += Number(t.osnovica) || 0); return [p, r]; };
      const data = months.map(row); const P = data.reduce((a, b) => a + b[0], 0), R = data.reduce((a, b) => a + b[1], 0);
      body = `<p class="muted">Pregled prihoda i rashoda po mesecima (osnova za bilans uspeha / PPDG-1R). Konačan obračun radi knjigovođa.</p><table class="tbl"><thead><tr><th>Mesec</th><th class="r">Prihodi</th><th class="r">Rashodi</th><th class="r">Rezultat</th></tr></thead><tbody>
      ${data.map(([p, r], i) => `<tr><td>${i + 1}/${y}</td><td class="r">${fmt(p, '')}</td><td class="r">${fmt(r, '')}</td><td class="r ${p - r < 0 ? 'neg' : ''}">${fmt(p - r, '')}</td></tr>`).join('')}
      <tr class="tot"><td>Ukupno</td><td class="r">${fmt(P, '')}</td><td class="r">${fmt(R, '')}</td><td class="r">${fmt(P - R, '')}</td></tr></tbody></table>`; }
    const tabs = [['kpo', 'KPO knjiga'], ['izlazne', 'Izlazni računi'], ['ulazne', 'Ulazni računi'], ['pr', 'Prihodi i rashodi']];
    app().innerHTML = `<div class="head"><h1>Knjige — ${esc(f.naziv)} (${y})</h1><div class="actions"><button class="btn ghost" id="csvx">CSV</button><button class="btn ghost" onclick="window.print()">Štampa</button></div></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div class="card">${body}</div>`;
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { vKnjige.tab = b.dataset.tab; vKnjige(f); });
    $('#csvx').onclick = () => { const tbl = document.querySelector('.card .tbl'); const rows = [...tbl.querySelectorAll('tr')].map(tr => [...tr.children].map(td => td.textContent.trim()));
      download(`${f.naziv}-${tab}-${y}.csv`, csv(rows), 'text/csv'); };
  }

  // ---------- KLIJENT: PDV ----------
  function vPdv(f) {
    if (!f.pdv) { app().innerHTML = `<div class="head"><h1>PDV — ${esc(f.naziv)}</h1></div><div class="card">Klijent nije u sistemu PDV-a. Pratite PDV prag (8.000.000 RSD u poslednjih 12 meseci) na pregledu klijenta. <a href="#/f/${f.id}/firma">Promeni status</a></div>`; return; }
    const y = state.godina; const mesecno = f.pdvPeriod === 'mesec';
    const periods = mesecno ? Array.from({ length: 12 }, (_, i) => ({ l: `${i + 1}/${y}`, test: d => d && d.startsWith(`${y}-${String(i + 1).padStart(2, '0')}`) }))
      : [1, 2, 3, 4].map(q => ({ l: `Q${q} ${y}`, test: d => inPeriod(d, y, q) }));
    const rows = periods.map(p => { const r = { l: p.l, o20: 0, p20: 0, o10: 0, p10: 0, o0: 0, ul: 0, ulNe: 0 };
      f.docs.filter(d => ['faktura', 'avans', 'knjizno'].includes(d.tip) && !['nacrt', 'storno'].includes(d.status) && p.test(d.datumPrometa || d.datum)).forEach(d => {
        const s = d.tip === 'knjizno' ? -1 : 1; const k = d.valuta !== 'RSD' ? Number(d.kurs) || 0 : 1;
        Object.entries(S.docTotals(d).poStopi).forEach(([st, v]) => { if (st === '20') { r.o20 += s * v.osnovica * k; r.p20 += s * v.pdv * k; } else if (st === '10') { r.o10 += s * v.osnovica * k; r.p10 += s * v.pdv * k; } else r.o0 += s * v.osnovica * k; }); });
      f.troskovi.filter(t => p.test(t.datum)).forEach(t => { if (t.odbitan) r.ul += Number(t.pdvIznos) || 0; else r.ulNe += Number(t.pdvIznos) || 0; });
      r.obaveza = S.r2(r.p20 + r.p10 - r.ul); return r; });
    app().innerHTML = `<div class="head"><div><h1>PDV — ${esc(f.naziv)}</h1><p class="muted">Priprema za POPDV i PPPDV (${mesecno ? 'mesečno' : 'tromesečno'}). Podnošenje preko ePorezi do 15. u mesecu po isteku perioda. Evidencija PDV u SEF do 10. u mesecu.</p></div></div>
      <div class="card"><table class="tbl"><thead><tr><th>Period</th><th class="r">Osnovica 20%</th><th class="r">PDV 20%</th><th class="r">Osnovica 10%</th><th class="r">PDV 10%</th><th class="r">Oslobođeno / 0</th><th class="r">Prethodni PDV</th><th class="r">Za uplatu / povraćaj</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${r.l}</td><td class="r">${fmt(r.o20, '')}</td><td class="r">${fmt(r.p20, '')}</td><td class="r">${fmt(r.o10, '')}</td><td class="r">${fmt(r.p10, '')}</td><td class="r">${fmt(r.o0, '')}</td><td class="r">${fmt(r.ul, '')}</td><td class="r ${r.obaveza < 0 ? 'pos' : 'neg'}"><b>${fmt(r.obaveza)}</b></td></tr>`).join('')}
      </tbody></table><p class="muted sm">Mapiranje na POPDV: 20% → polja 3.1/3.2, 10% → 3.3/3.4, oslobođeno sa pravom na odbitak → odeljak 1, bez prava → odeljak 2, prethodni PDV → odeljak 8. Proverite raspodelu pre podnošenja.</p></div>`;
  }

  // ---------- KLIJENT: porezi ----------
  function vPorezi(f) {
    const y = state.godina;
    const rows = [1, 2, 3, 4].map(q => ({ q, t: taxEstimate(f, y, q) }));
    const yr = taxEstimate(f, y);
    app().innerHTML = `<div class="head"><div><h1>Poreski pregled — ${esc(f.naziv)} (${y})</h1><p class="muted">${OBLIK[f.oblik]}. Iznosi su procena za planiranje; konačni iznosi proizilaze iz rešenja i prijava.</p></div></div>
      ${f.oblik === 'pausal' && !(f.pausal.porez || f.pausal.pio) ? `<div class="card warnbox">Unesite mesečne iznose iz rešenja o paušalnom oporezivanju u <a href="#/f/${f.id}/firma">podacima klijenta</a>.</div>` : ''}
      <div class="card"><table class="tbl"><thead><tr><th>Obaveza</th>${rows.map(r => `<th class="r">Q${r.q}</th>`).join('')}<th class="r">Godina</th></tr></thead><tbody>
      ${yr.stavke.map(([l], i) => `<tr><td>${esc(l)}</td>${rows.map(r => `<td class="r">${fmt(r.t.stavke[i][1], '')}</td>`).join('')}<td class="r">${fmt(yr.stavke[i][1], '')}</td></tr>`).join('')}
      <tr class="tot"><td>Ukupno</td>${rows.map(r => `<td class="r">${fmt(r.t.ukupno, '')}</td>`).join('')}<td class="r">${fmt(yr.ukupno)}</td></tr></tbody></table>
      ${f.oblik === 'pausal' ? `<p class="muted sm">Paušal se plaća do 15. u mesecu za prethodni mesec, na račune iz rešenja (model 97, poziv na broj iz rešenja).</p>` : ''}
      ${f.oblik === 'knjigas' ? `<p class="muted sm">Procena: doprinosi na mesečnu dobit (najmanje najniža osnovica ${fmt(S.params(y).najnizaOsnovica)}), porez 10% na dobit umanjenu za doprinose. Godišnja prijava PPDG-1R do 15. aprila.</p>` : ''}
      ${f.oblik === 'doo' ? `<p class="muted sm">Procena poreza na dobit pre usklađivanja iz poreskog bilansa. PDP i finansijski izveštaji do 30. juna.</p>` : ''}</div>`;
  }

  // ---------- KLIJENT: zarade ----------
  function vZarade(f) {
    const y = state.godina;
    app().innerHTML = `<div class="head"><div><h1>Zarade — ${esc(f.naziv)}</h1><p class="muted">Parametri ${y}. Obračun je pomoć — PP OPO se podnosi preko ePorezi na dan isplate.</p></div></div>
      <form class="card form" id="rf"><h3 class="full">Zaposleni</h3>${[{ n: 'ime', l: 'Ime i prezime', req: true }, { n: 'jmbg', l: 'JMBG', hint: 'čuva se samo lokalno' }, { n: 'radnoMesto', l: 'Radno mesto' },
        { n: 'bruto', l: 'Ugovoreni bruto 1 (RSD)', t: 'number' }, { n: 'udeo', l: 'Radno vreme (%)', t: 'number', v: 100 }].map(field).join('')}<div class="actions"><button class="btn">Dodaj</button></div></form>
      <div class="card"><h3>Obračun za mesec</h3><div class="actions"><input type="month" id="mes" value="${new Date().toISOString().slice(0, 7)}"><button class="btn" id="obr">Obračunaj</button></div>
      <table class="tbl"><thead><tr><th>Zaposleni</th><th class="r">Bruto 1</th><th class="r">Porez</th><th class="r">Doprinosi zap.</th><th class="r">Neto</th><th class="r">Doprinosi posl.</th><th class="r">Bruto 2</th><th></th></tr></thead><tbody>
      ${f.radnici.map(r => { const c = S.payrollFromGross(Number(r.bruto) || 0, y, { udeoRadnogVremena: (r.udeo || 100) / 100 });
        return `<tr><td><b>${esc(r.ime)}</b><div class="muted sm">${esc(r.radnoMesto || '')}</div></td><td class="r">${fmt(c.bruto, '')}</td><td class="r">${fmt(c.porez, '')}</td><td class="r">${fmt(c.zPio + c.zZdr + c.zNez, '')}</td><td class="r"><b>${fmt(c.neto, '')}</b></td><td class="r">${fmt(c.pPio + c.pZdr, '')}</td><td class="r">${fmt(c.bruto2, '')}</td><td class="r"><button class="lnk" data-rr="${r.id}">ukloni</button></td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Nema zaposlenih.</td></tr>'}
      </tbody></table></div>
      <div class="card"><h3>Sačuvani obračuni</h3><table class="tbl"><thead><tr><th>Mesec</th><th class="r">Neto ukupno</th><th class="r">Porez + doprinosi (PP OPO)</th><th class="r">Bruto 2</th><th></th></tr></thead><tbody>
      ${f.obracuni.slice().reverse().map(o => `<tr><td>${o.mesec}</td><td class="r">${fmt(o.neto)}</td><td class="r">${fmt(o.obaveze)}</td><td class="r">${fmt(o.bruto2)}</td><td class="r"><button class="lnk" data-csv="${o.id}">CSV</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nema obračuna.</td></tr>'}</tbody></table></div>`;
    $('#rf').onsubmit = e => { e.preventDefault(); f.radnici.push(Object.assign({ id: uid() }, readForm(e.target))); f.zaposleni = f.radnici.length; save(); vZarade(f); };
    document.querySelectorAll('[data-rr]').forEach(b => b.onclick = () => { if (confirm('Ukloniti zaposlenog?')) { f.radnici = f.radnici.filter(r => r.id !== b.dataset.rr); f.zaposleni = f.radnici.length; save(); vZarade(f); } });
    $('#obr').onclick = () => { if (!f.radnici.length) return toast('Dodajte zaposlene'); const mesec = $('#mes').value;
      const st = f.radnici.map(r => Object.assign({ ime: r.ime, jmbg: r.jmbg }, S.payrollFromGross(Number(r.bruto) || 0, Number(mesec.slice(0, 4)), { udeoRadnogVremena: (r.udeo || 100) / 100 })));
      f.obracuni = f.obracuni.filter(o => o.mesec !== mesec);
      f.obracuni.push({ id: uid(), mesec, stavke: st, neto: S.r2(st.reduce((a, s) => a + s.neto, 0)), obaveze: S.r2(st.reduce((a, s) => a + s.ukupnoObaveze, 0)), bruto2: S.r2(st.reduce((a, s) => a + s.bruto2, 0)) });
      save(); toast('Obračun sačuvan'); vZarade(f); };
    document.querySelectorAll('[data-csv]').forEach(b => b.onclick = () => { const o = f.obracuni.find(x => x.id === b.dataset.csv);
      download(`${f.naziv}-zarade-${o.mesec}.csv`, csv([['Ime', 'JMBG', 'Bruto 1', 'Osnovica', 'Porez', 'PIO zap.', 'Zdr. zap.', 'Nez. zap.', 'Neto', 'PIO posl.', 'Zdr. posl.', 'Bruto 2']].concat(o.stavke.map(s => [s.ime, s.jmbg, s.bruto, s.osnovica, s.porez, s.zPio, s.zZdr, s.zNez, s.neto, s.pPio, s.pZdr, s.bruto2]))), 'text/csv'); });
  }

  // ---------- KLIJENT: zatvaranje meseca ----------
  function vZatvaranje(f) {
    const ym = vZatvaranje.ym || ymNow(); f.check = f.check || {}; const c = f.check[ym] = f.check[ym] || {};
    const items = S.checklistFor(f); const pr = checkProgress(f, ym);
    app().innerHTML = `<div class="head"><div><h1>Zatvaranje meseca — ${esc(f.naziv)}</h1><p class="muted">Kontrolna lista za ${OBLIK[f.oblik]}${f.pdv ? ' u sistemu PDV-a' : ''}.</p></div><div class="actions"><input type="month" id="ym" value="${ym}"></div></div>
      <div class="card">${bar(pr.pct / 100, `${pr.n}/${pr.of}`)}<ul class="checklist">${items.map(([k, l]) => `<li><label><input type="checkbox" data-c="${k}" ${c[k] ? 'checked' : ''}> ${esc(l)}</label>${c[k] ? `<span class="muted sm">${fmtD(c[k])}</span>` : ''}</li>`).join('')}</ul></div>`;
    $('#ym').onchange = e => { vZatvaranje.ym = e.target.value; vZatvaranje(f); };
    document.querySelectorAll('[data-c]').forEach(el => el.onchange = () => { if (el.checked) c[el.dataset.c] = today(); else delete c[el.dataset.c]; save(); vZatvaranje(f); });
  }

  // ---------- demo ----------
  function loadDemo() {
    const mk = (o) => Object.assign(blankFirm(), o);
    const y = new Date().getFullYear(); const m = String(new Date().getMonth() + 1).padStart(2, '0');
    const a = mk({ naziv: 'Marko Petrović PR Programiranje Beograd', vlasnik: 'Marko Petrović', adresa: 'Bulevar oslobođenja 10', mesto: '11000 Beograd', racun: '', sifra: '6201', oblik: 'pausal', pausal: { porez: 4900, pio: 16420, zdr: 5280, nez: 380 }, honorar: 6000, iban: 'RS35 0000 0000 0000 0000 00', swift: 'XXXXRSBG' });
    const k1 = { id: uid(), naziv: 'Adriatic Digital d.o.o.', strani: true, vatId: 'HR12345678901', adresa: 'Ilica 1', mesto: 'Zagreb', drzava: 'Hrvatska' };
    a.kupci.push(k1);
    for (let i = 1; i <= 3; i++) a.docs.push({ id: uid(), tip: 'faktura', broj: `${i}/${y}`, kupacId: k1.id, datum: `${y}-${m}-0${i}`, datumPrometa: `${y}-${m}-0${i}`, rok: `${y}-${m}-2${i}`, valuta: 'EUR', kurs: 117.2, status: i === 1 ? 'placeno' : 'poslato', stavke: [{ opis: 'Software development services', kol: 1, jm: 'kom', cena: 1500, pdv: 0, rabat: 0 }], napomena: '', osnovOslobodjenja: 'Obveznik nije u sistemu PDV-a (čl. 33 ZPDV)' });
    const b = mk({ naziv: 'Pekara Zlatni klas d.o.o.', vlasnik: 'Jelena Ilić', adresa: 'Glavna 5', mesto: '12000 Požarevac', sifra: '1071', oblik: 'doo', pdv: true, pdvPeriod: 'kvartal', zaposleni: 2, danIsplate: 10, honorar: 18000 });
    const k2 = { id: uid(), naziv: 'Market Centar d.o.o.', adresa: 'Trg 1', mesto: 'Smederevo', drzava: 'Srbija' };
    b.kupci.push(k2);
    b.docs.push({ id: uid(), tip: 'faktura', broj: `1/${y}`, kupacId: k2.id, datum: `${y}-${m}-05`, datumPrometa: `${y}-${m}-05`, rok: `${y}-${m}-20`, valuta: 'RSD', kurs: 1, status: 'sef', stavke: [{ opis: 'Hleb beli 500g', kol: 400, jm: 'kom', cena: 60, pdv: 10, rabat: 0 }, { opis: 'Peciva', kol: 200, jm: 'kom', cena: 45, pdv: 20, rabat: 5 }], napomena: '' });
    b.troskovi.push({ id: uid(), datum: `${y}-${m}-03`, dobavljac: 'Mlin Banat a.d.', pib: '', brojRacuna: 'R-882', opis: 'Brašno T-500', kategorija: KAT[0], osnovica: 50000, pdvStopa: 10, pdvIznos: 5000, ukupno: 55000, odbitan: true, placeno: true });
    b.radnici.push({ id: uid(), ime: 'Ana Jović', radnoMesto: 'Pekar', bruto: 95000, udeo: 100 }, { id: uid(), ime: 'Nikola Savić', radnoMesto: 'Prodavac', bruto: 80000, udeo: 100 });
    const c = mk({ naziv: 'Studio Forma PR Smederevo', vlasnik: 'Ivana Đorđević', pib: '', mb: '', mesto: '11300 Smederevo', oblik: 'knjigas', honorar: 12000 });
    state.firms.push(a, b, c);
    state.zadaci.push({ id: uid(), naslov: 'Zatražiti izvode za prošli mesec', firmId: c.id, rok: today(), ko: '', done: false });
    save(); toast('Demo podaci učitani'); nav();
  }

  // ---------- start ----------
  $('#firmSel').onchange = e => { location.hash = e.target.value ? `#/f/${e.target.value}/pregled` : '#/'; };
  $('#yearSel').onchange = e => { state.godina = Number(e.target.value); save(); nav(); };
  $('#menu').onclick = () => document.body.classList.toggle('nav-open');
  document.addEventListener('click', e => { if (e.target.closest('#side a')) document.body.classList.remove('nav-open'); });
  window.addEventListener('hashchange', nav);
  nav();
})();
