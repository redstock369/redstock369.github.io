# SunnyTaz Srbija — radni prostor za knjigovođe

Serbian adaptation of SunnyTaz, rebuilt for **bookkeepers and accounting agencies** (knjigovođe / računovodstvene agencije) who manage many client businesses: preduzetnici paušalci, preduzetnici koji vode poslovne knjige, and d.o.o. companies.

Static web app (HTML + vanilla JS). No server, no build step. Data stays in the browser's `localStorage`; use **Centar za izvoz → Rezervna kopija** for JSON backups.

## What it does

**Agency level (all clients)**
- Kontrolna tabla: upcoming deadlines for every client, warnings (paušal limit 6M RSD, PDV threshold 8M RSD over 12 months, invalid PIB/account, overdue invoices), monthly close progress per client
- Poreski kalendar: deadlines generated per client type (paušal by the 15th, akontacije, PPPDV/POPDV, SEF PDV evidencija by the 10th, PP OPO, PPDG-1R, PDP, APR), export to `.ics`
- Radni zadaci: tasks per client and staff member
- Fakturisanje klijentima: generates the agency's monthly fee invoices
- Kalkulator zarade: neto ↔ bruto with 2026 and 2027 parameters

**Per client**
- Fakture, predračuni, ponude, avansni računi, knjižna odobrenja — Serbian legal content, čl. 33 ZPDV note for non-VAT payers, foreign-currency invoices at the NBS middle rate, bilingual SR/EN print for foreign customers
- **NBS IPS QR code** on RSD invoices and **poziv na broj model 97**
- **UBL 2.1 XML for SEF** (Sistem e-faktura), incl. tax category `SS` / `PDV-RS-33` for paušalci
- Kupci with PIB check digit (ISO 7064 MOD 11,10), JBKJS for public sector, foreign VAT IDs
- Ulazni računi / troškovi with VAT split and attachments
- Banka: CSV bank-statement import with column mapping and automatic invoice matching
- Knjige: KPO (auto-filled from invoices), izlazni/ulazni računi, prihodi i rashodi by month — CSV export
- PDV: bases and VAT by 20% / 10%, input VAT, liability per period (POPDV/PPPDV prep)
- Poreski pregled: paušal (from rešenje), knjigaš (doprinosi + 10% porez estimate), d.o.o. (15% profit tax estimate)
- Zarade: employees, monthly payroll for PP OPO, CSV export
- Zatvaranje meseca: checklist tailored to the client's form of business

## Legal parameters (`assets/core.js`)

| | 2026 | 2027 |
|---|---|---|
| Neoporezivi iznos zarade | 34.221 | 37.369 |
| Najniža osnovica doprinosa | 51.297 | ~57.174 (expected) |
| Najviša osnovica doprinosa | 732.820 | ~816.775 (expected) |
| Minimalna cena rada (neto/h) | 371 | 405 |
| Paušal limit / PDV prag | 6M / 8M | 6M / 8M |

Check the 2027 bases once officially published. Calculations are a working aid and do not replace professional review.

## Run locally

Open `index.html`, or serve the folder: `python3 -m http.server` → http://localhost:8000/app.html. Works on GitHub Pages as-is. Click **Učitaj demo podatke** on the dashboard to try it.

## Not included yet (next steps)
- Direct SEF API submission (needs the client's SEF API key and a backend)
- ePorezi XML for PPPDV / PP OPO
- Multi-user accounts and cloud sync (currently single browser)
- e-Fiskalizacija (retail fiscal receipts)

Third-party: `assets/qrcode.js` — qrcode-generator by Kazuhiko Arase, MIT license.
