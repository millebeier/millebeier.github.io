// Browser: Livraison planen → geliwwert → Rechnung → bezuelt; Liste pro Bier; Excel-Export (Datei wird gelesen).
// Excel-Teil braucht SheetJS 0.18.5 lokal: XLSX_JS=/pfad/zu/xlsx.full.min.js (sonst übersprungen).
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
const pw = await import(process.env.PLAYWRIGHT || "/opt/node22/lib/node_modules/playwright/index.mjs");
const XLSX_JS = process.env.XLSX_JS || "";
let fehler = 0;
const ist = (was, a, b) => { const ok = typeof b === "function" ? b(a) : JSON.stringify(a) === JSON.stringify(b); console.log(ok ? "✓" : "✗", was, ok ? "" : "→ " + JSON.stringify(a)); if (!ok) fehler++; };
const warte = ms => new Promise(r => setTimeout(r, ms));

const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const seitenfehler = []; p.on("pageerror", e => seitenfehler.push(e.message));
p.on("dialog", d => d.accept());
await p.route(/workers\.dev/, r => r.abort());
await p.route(/cdnjs\.cloudflare\.com/, r => XLSX_JS && existsSync(XLSX_JS) ? r.fulfill({ body: readFileSync(XLSX_JS), contentType: "text/javascript" }) : r.abort());
await p.goto(new URL("../index.html", import.meta.url).href);
await p.evaluate(() => { localStorage.clear(); EIN = { code: "x", ich: "Marc" }; render(); });
await p.evaluate(() => eintragen([{ art: "abfuellung", sorte: "NEIPA", n: 100 }, { art: "abfuellung", sorte: "Brown Porter", n: 50 }]));
await warte(100);

await p.click('[data-tab="livraisons"]');
await p.click("#lAuf");
ist("Huelen aus: Vorgabe eigener Name, Auswahl erst nach Änneren", [await p.locator("#lAusText").innerText(), await p.locator("#lAus").count()], ["Marc", 0]);
await p.click("#lAusAendern");
ist("Änneren zeigt Auswahl", await p.evaluate(() => [...document.querySelectorAll("#lAus option")].map(o => o.value)), ["Lager", "Jeff", "Marc", "Claude", "Laurent"]);
await p.selectOption("#lAus", "Lager");
await p.fill("#lFirma", "Ferro Forum");
await p.fill("#lDatum", "2026-12-05");
await p.fill("#lAnlass", "Oarbechterkiermes");
await p.fill("#lN0", "24"); await p.fill("#lN2", "12");
ist("Betrag automatisch 36 × 3", await p.inputValue("#lBetrag"), "108");
await p.fill("#lBetrag", "90");
ist("Haken Rechnung standardmäßig aus (vom Nutzer, 20.11.)", await p.isChecked("#lRechnung"), false);
await p.check("#lRechnung");
await p.click("#lOk"); await warte(200);
ist("geplant angezeigt", await p.locator("#lListe").innerText(), s => s.includes("Ferro Forum") && s.includes("5.12.2026") && s.includes("Ze liwweren (1)"));
ist("Reiter zeigt 1 geplante", await p.locator('[data-tab="livraisons"]').innerText(), s => s.includes("1"));
ist("Lager noch voll", await p.evaluate(() => hat(Z, "Lager", "NEIPA")), 100);

ist("roter Knopf heißt „🚚 Ze liwweren“ (vom Nutzer, Fassung 26.11. b)", await p.locator("[data-geliwwert]").first().innerText(), "🚚 Ze liwweren");
await p.click("[data-geliwwert]"); await warte(200);
ist("geliefert: weg aus Ze liwweren", await p.locator("#lListe").innerText(), t => t.includes("Ze liwweren (0)") && !t.includes("Ferro Forum"));
await p.click('[data-lstat="fertig"]'); await warte(200);
ist("danach: ✓ geliwwert", await p.locator("#lListe").innerText(), t => t.includes("✓ geliwwert"));
ist("geliwwert: aus dem Lager", await p.evaluate(() => [hat(Z, "Lager", "NEIPA"), hat(Z, "Lager", "Brown Porter")]), [76, 38]);
ist("geliwwert, nicht bezahlt: „✎ Präis“ an der Bestellung (vom Nutzer, 02.12.2026)", await p.locator("#lListe [data-vpreis]").count(), 1);
ist("geliwwert: Rechnung offen, Betrag offen", await p.locator("#lListe").innerText(), s => s.includes("Rechnung nach ze maachen") && s.includes("90 € op"));
ist("steht unter Ausstoend", await p.evaluate(() => Z.kaeufer.find(k => k.name === "Ferro Forum").offen), 90);
// Rechnung wie früher ohne Nummer (alter Haken) — das Fenster prüft test/rechnungen.mjs
await p.evaluate(() => { const v = Z.verkaeufe.find(x => x.kaeufer === "Ferro Forum"); eintragen([{ art: "rechnung", ref: v.id }]); }); await warte(900);
await p.click("[data-lbezuelt]"); await p.click("#zahlWahl [data-wie=\"bank\"]"); await warte(200);
// Überweisung ist erst angekündigt (vom Nutzer, 22.11.): zählt nicht, bis „✓ Ukomm“ unter Ausstoend
ist("Überweisung angekündigt: Kasse 0, steht unter Ausstoend zum Kontrollieren", [await p.evaluate(() => Z.kasse), await p.evaluate(() => Z.wartend.length)], [0, 1]);
await p.click('[data-tab="offen"]'); await warte(200);
ist("Ausstoend: kein eigener Kasten, Hinweis + Ukomm direkt am Verkauf", [await p.locator("#oBank").count(), await p.locator("#t-offen .kunde").innerText()], v => v[0] === 0 && v[1].includes("Ferro Forum") && v[1].includes("nach ausstoend") && v[1].includes("Ukomm") && v[1].includes("Aanescht bezuelt"));
await p.click("#t-offen [data-bk]"); await warte(300);
ist("✓ Ukomm: bezahlt, Hinweis weg", [await p.evaluate(() => Z.kasse), await p.locator("#t-offen [data-bk]").count()], [90, 0]);
await p.click('[data-tab="livraisons"]'); await warte(200);
ist("Rechnung gemaach und bezuelt", await p.locator("#lListe").innerText(), s => s.includes("Rechnung gemaach") && s.includes("✓ bezuelt"));
ist("Kasse", await p.evaluate(() => Z.kasse), 90);

// zweite Livraison nur planen
await p.click("#lAuf"); await p.fill("#lFirma", "BEST"); await p.fill("#lDatum", "2026-12-20"); await p.click('[data-lplus="0"]'); await p.click("#lOk"); await warte(200);

// Geplante Bestellung ändern: Datum und Menge korrigieren
await warte(900);
const bestId = await p.evaluate(() => Z.livraisons.find(L => L.kunde === "BEST").id);
await p.click(`[data-led="${bestId}"]`); await warte(200);
await p.evaluate(() => { L_NEU = false; LFORM = null; renderLForm(); });
await p.evaluate(() => { document.body.style.minHeight = "4000px"; window.scrollTo(0, 0); });
await warte(900); await p.click("#lAuf"); await warte(1000);
ist("Nei Bestellung: rutscht erop, Iwwerschrëft net ënnert dem Kapp", await p.evaluate(() => { const t = document.querySelector("#lForm h2").getBoundingClientRect().top, k = document.querySelector("header").getBoundingClientRect().bottom; return t >= k && t < k + 60; }), true);
await p.evaluate(() => { document.body.style.minHeight = ""; });
await p.evaluate(() => { L_NEU = false; LFORM = null; renderLForm(); window.scrollTo(0, 0); });
await warte(900); await p.click(`[data-led="${bestId}"]`); await warte(200);
await warte(1000);
ist("Bestellung änneren: Iwwerschrëft net ënnert dem Kapp", await p.evaluate(() => document.querySelector("#lForm h2").getBoundingClientRect().top >= document.querySelector("header").getBoundingClientRect().bottom), true);
ist("Formular vorbelegt", [await p.locator("#lForm h2").innerText(), await p.inputValue("#lFirma"), await p.inputValue("#lDatum"), await p.locator("#lOk").innerText()], ["Bestellung änneren", "BEST", "2026-12-20", "Späicheren"]);
await p.evaluate(() => { document.body.style.minHeight = "4000px"; });
await p.click("#lZu"); await warte(300);
ist("Ofbriechen: ganz no uewen", await p.evaluate(() => window.scrollY), 0);
await p.evaluate(() => { document.body.style.minHeight = ""; });
await warte(900); await p.click(`[data-led="${bestId}"]`); await warte(200);
await p.fill("#lDatum", "2026-12-21");
const iN = await p.evaluate(() => lArtikel().findIndex(x => x.key === "NEIPA"));
await p.fill(`#lN${iN}`, "4");
ist("Betrag rechnet neu", await p.inputValue("#lBetrag"), "12");
await p.click("#lOk"); await warte(300);
ist("geändert: nur noch eine BEST, neue Werte", await p.evaluate(() => Z.livraisons.filter(L => L.kunde === "BEST").map(L => [L.datum, L.posten[0].n, L.betrag])), [["2026-12-21", 4, 12]]);
ist("Reservierung angepasst (Bedarf 4; Marc hat keine, also vom Lager)", await p.evaluate(() => [Z.bedarf.Marc.NEIPA, reserviertBei(Z, "Marc", "NEIPA") + vomLagerBei(Z, "Marc", "NEIPA")]), [4, 4]);
ist("Meldung", await p.locator("#lMeld").innerText(), t => t.includes("Geännert: BEST"));
ist("gelieferte Bestellung ohne Änneren", await p.evaluate(() => { const L = Z.livraisons.find(x => x.kunde === "Ferro Forum"); return !!document.querySelector(`[data-led="${L.id}"]`); }), false);

// All / Just meng: Bestellung von Jeff (Kontakt Jeff, aus Lager) nur bei All
await p.evaluate(() => eintragen([{ art: "livraison", kunde: "Rock Solid", kontakt: "Jeff", aus: "Lager", datum: "2026-12-30", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18, rechnung: false }]));
await warte(300);
const kunden = async () => (await p.locator("#lListe").innerText());
await p.click('[data-lstat="zu"]'); await warte(200);
ist("All: alle geplanten", await kunden(), t => t.includes("Rock Solid") && t.includes("BEST") && !t.includes("Ferro Forum"));
ist("Namensreihe: All, ich (Marc) zuerst, dann die anderen", await p.locator("#lWer button").allInnerTexts(), t => t[0] === "All" && t[1] === "Marc" && t.length === 5);
await p.click('[data-lwer="Marc"]');
ist("Marc: ohne Jeffs Bestellung", await kunden(), t => !t.includes("Rock Solid") && t.includes("BEST"));
await p.click('[data-lwer="Jeff"]');
ist("Jeff: nur seine", await kunden(), t => t.includes("Rock Solid") && !t.includes("BEST"));
await p.click('[data-lwer=""]');
// Suchfeld unter All / Just meng (vom Nutzer, Fassung 25.11. b)
{ const namen = () => p.evaluate(() => [...document.querySelectorAll("#lListe .liv b")].map(b => b.textContent));
  const alle = await namen();
  await p.locator("#lSuche").type(alle[0].slice(0, 4).toLowerCase()); await warte(300);
  ist("Suche filtert, Tastatur bleibt (Feld behält Fokus)", [await namen(), await p.evaluate(() => document.activeElement && document.activeElement.id)], ([n, f]) => n.length >= 1 && n.length <= alle.length && n.every(x => x.toLowerCase().includes(alle[0].slice(0, 4).toLowerCase())) && f === "lSuche");
  ist("„n fonnt“", await p.locator("#lListe").innerText(), t => /\d+ fonnt/.test(t));
  await p.fill("#lSuche", "zzzqqq"); await warte(300);
  ist("nichts passt: Näischt fonnt", await p.locator("#lListe").innerText(), t => t.includes("Näischt fonnt") && t.includes("0 fonnt"));
  await p.fill("#lSuche", ""); await warte(300);
  ist("leer: wieder alle", await namen(), alle); }
ist("zurück auf All", await kunden(), t => t.includes("Rock Solid"));
await p.evaluate(() => eintragen([{ art: "storno", ref: Z.livraisons.find(L => L.kunde === "Rock Solid").id }])); await warte(200);

// Liste pro Bier in der Iwwersiicht
await p.click('[data-tab="uebersicht"]');
await p.click('tr[data-sorte="NEIPA"]');
const detail = await p.locator("#t-uebersicht").innerText();
ist("pro Bier: Ferro Forum und geplante BEST", detail, s => s.includes("NEIPA: wien huet wat wiem verkaaft") && s.includes("Ferro Forum") && s.includes("BEST") && s.includes("21.12.2026 · beim Marc · geplangt"));
await p.click('tr[data-sorte="NEIPA"]');
ist("zuklappen", await p.locator("#t-uebersicht").innerText(), s => !s.includes("NEIPA: wien huet wat wiem"));

// Excel
if (XLSX_JS && existsSync(XLSX_JS)) {
  await p.evaluate(() => { eintragen([{ art: "kunde", v: 2, kid: "k-ferro-01", firma: "Ferro Forum", name: "Muller", vorname: "Jeff",
    adresse: "1, rue de l'Usine\nBâtiment B", ort: "L-3895 Foetz", tel: "+352 621 123 456", mail: "info@ferroforum.lu", notiz: "Rechnung per Mail" },
    { art: "kunde", v: 2, kid: "k-best-001", firma: "BEST", name: "", vorname: "" }]); render(); });
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-excel]")]);
  const pfad = await dl.path();
  const require = createRequire(XLSX_JS);
  const X = require(XLSX_JS);
  const wb = X.read(readFileSync(pfad), { cellNF: true });
  ist("Excel: Blätter", wb.SheetNames, ["NEIPA", "Brown Porter", "Bestellungen", "Clienten", "Stock", "Rechnungen", "Ze maachen", "Op den Konto"]);
  const kl = X.utils.sheet_to_json(wb.Sheets.Clienten, { header: 1, defval: "" });
  const kk = kl.findIndex(r => r[0] === "Firma");
  ist("Excel Clienten: Kopf", kl[kk], ["Firma", "Numm", "Virnumm", "Adress", "Uertschaft", "Telefon", "E-Mail", "Remarque", "Akeef", "Total", "dovun op", "geplangt", "Leschten Akaf"]);
  ist("Excel Clienten: alphabetisch, BEST mit geplanter Bestellung", kl[kk + 1].slice(0, 1).concat(kl[kk + 1].slice(8, 12)), ["BEST", 1, 0, 0, 12]);
  ist("Excel Clienten: Ferro Forum ganz", kl[kk + 2], ["Ferro Forum", "Muller", "Jeff", "1, rue de l'Usine, Bâtiment B", "L-3895 Foetz", "+352 621 123 456", "info@ferroforum.lu", "Rechnung per Mail", 1, 90, 0, 0, "5.12.2026"]);
  const neipa = X.utils.sheet_to_json(wb.Sheets.NEIPA, { header: 1, defval: "" });
  const kopf = neipa.findIndex(r => r[0] === "Datum");
  ist("Excel NEIPA: Kopf", neipa[kopf].slice(0, 9), ["Datum", "Client", "Kontakt", "Unzuel", "Gebinde", "Präis", "Recetten", "geliwwert?", "bezuel?"]);
  ist("Excel NEIPA: Ferro Forum", neipa[kopf + 1].slice(0, 10), ["5.12.2026", "Ferro Forum", "Marc", 24, "Fläsch", 2.5, 60, "Jo", "Jo", "Iwwerweisung"]);
  ist("Excel NEIPA: BEST geplant", neipa[kopf + 2].slice(1, 8), ["BEST", "Marc", 4, "Fläsch", 3, 12, "geplangt 21.12.2026"]);
  ist("Excel NEIPA: Total ohne geplant", neipa[neipa.length - 1].slice(0, 7), ["Total", "", "", 24, "Fläschen", "", 60]);
  ist("Excel: Euro-Format", wb.Sheets.NEIPA[X.utils.encode_cell({ r: kopf + 1, c: 5 })].z, '#,##0.00 "€"');
  const liv = X.utils.sheet_to_json(wb.Sheets.Bestellungen, { header: 1, defval: "" });
  ist("Excel Livraisons", liv.filter(r => r[1] === "Ferro Forum" || r[1] === "BEST").map(r => [r[1], r[6], r[7], r[8], r[9]]), [["Ferro Forum", "Jo", "gemaach", "Jo", "Iwwerweisung"], ["BEST", "geplangt", "", "–", ""]]);
  // Altbestand mit zwei gleich aussehenden Bieren: Export klappt trotzdem, Blattnamen eindeutig
  await p.evaluate(() => eintragen([{ art: "bier", name: "NEIPA", preis: 3, braudatum: "2026-07-28" }, { art: "bier", name: "NEIPA (28.07.2026)", preis: 3, braudatum: "2026-07-28" }, { art: "abfuellung", sorte: "NEIPA (28.07.2026)", n: 5 }]));
  await warte(900);
  const [dl2] = await Promise.all([p.waitForEvent("download"), p.click("[data-excel]")]);
  const wb2 = X.read(readFileSync(await dl2.path()));
  ist("Excel: gleiche Namen → eindeutige Blätter", wb2.SheetNames.filter(n => n.startsWith("NEIPA")), ["NEIPA (28.07.2026)", "NEIPA (28.07.2026) (2)"]);
} else console.log("– Excel-Teil übersprungen (XLSX_JS nicht gesetzt)");
// Alter Worker (kennt „livraison“ nicht): normale Verkäufe dürfen nicht hängen bleiben.
{
  const p2 = await b.newPage();
  p2.on("pageerror", e => seitenfehler.push(e.message));
  const db = [];
  await p2.route(/workers\.dev/, async r => {
    const q = JSON.parse(r.request().postData() || "{}");
    if (q.aktion === "neu") {
      if (q.eintraege.some(e => !["abfuellung", "bewegung", "abgang", "verkauf", "zahlung", "einstellungen", "storno"].includes(e.art)))
        return r.fulfill({ status: 400, body: JSON.stringify({ fehler: "Ongëlteg Agab: art" }), contentType: "application/json" });
      for (const e of q.eintraege) if (!db.some(x => x.id === e.id)) db.push(e);
    }
    r.fulfill({ body: JSON.stringify({ eintraege: db }), contentType: "application/json" });
  });
  await p2.addInitScript(() => { window.OHNE_ALTIMPORT = true; }); // nur der Test-Eintrag, keine alten Verkäufe
  await p2.goto(new URL("../index.html", import.meta.url).href);
  await p2.evaluate(() => { localStorage.clear(); EIN = { code: "x", ich: "Jeff" }; render(); });
  await p2.evaluate(() => {
    eintragen([{ art: "livraison", kunde: "X", kontakt: "Jeff", aus: "Lager", datum: "2026-12-01", posten: [{ sorte: "NEIPA", n: 1 }], betrag: 3, rechnung: false }]);
    eintragen([{ art: "verkauf", verkaeufer: "Jeff", kaeufer: "Paul", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6 }]);
  });
  await warte(800);
  ist("alter Worker: Verkauf kommt trotzdem an", db.map(e => e.art), ["verkauf"]);
  ist("alter Worker: Livraison wartet mit Hinweis", [await p2.evaluate(() => AUSGANG.map(e => e.art)), await p2.evaluate(() => document.querySelector("#syncInfo").textContent)], v => v[0].join() === "livraison" && v[1].includes("Worker muss aktualiséiert"));
  await p2.close();
}
// Vorauszahlung (vom Nutzer, Fassung h): kein eigener Knopf, die Bezahl-Zeile an der geplanten Bestellung antippen
{
  const p3 = await b.newPage({ viewport: { width: 390, height: 844 } });
  let dlgOk = true, dlgText = ""; p3.on("dialog", d => { dlgText = d.message(); dlgOk ? d.accept() : d.dismiss(); });
  await p3.route(/workers\.dev/, r => r.abort());
  await p3.addInitScript(() => { window.OHNE_ALTIMPORT = true; });
  await p3.goto(new URL("../index.html", import.meta.url).href);
  await p3.evaluate(() => { localStorage.clear(); localStorage.setItem("millebeier_v1", JSON.stringify({ code: "x", ich: "Laurent" })); });
  await p3.reload();
  await p3.evaluate(() => { eintragen([{ art: "abfuellung", sorte: "NEIPA", n: 100 },
    { art: "livraison", kunde: "TC Smash", kontakt: "Laurent", aus: "Lager", datum: plusTage(heuteLux(), 3), posten: [{ sorte: "NEIPA", n: 24 }], betrag: 72, rechnung: false }]);
    TAB = "livraisons"; render(); });
  ist("Vorauszahlung: Zeile statt Knopf, Knöpfe bleiben in einer Zeile", await p3.evaluate(() => [document.querySelector("[data-lvor]").textContent.trim(), document.querySelector("#lListe .knopfe.einz").children.length]), ["💶 Nach net bezuelt ›", 4]);
  await p3.click("[data-lvor]");
  ist("Fenster: Wéivill? mit ganzem Betrag", [await p3.locator("#zahlBetrag").isVisible(), await p3.inputValue("#zahlWieviel")], [true, "72"]);
  await p3.fill("#zahlWieviel", "30");
  await p3.click('#zahlWahl [data-wie="bar"]'); await warte(200);
  ist("Acompte: 30 € Bar — 42 € op", await p3.locator("[data-lvor]").innerText(), t => t.includes("30 € Acompte · Bar — 42 € op"));
  ist("in der Kasse", await p3.evaluate(() => Z.kasse), 30);
  await warte(900); await p3.click("[data-lvor]");
  ist("Rest vorbelegt", await p3.inputValue("#zahlWieviel"), "42");
  await p3.fill("#zahlWieviel", "50");
  dlgOk = false; await p3.click('#zahlWahl [data-wie="wero"]'); await warte(200); dlgOk = true;
  ist("zu viel: fragt nach Drénkgeld; Abbriechen = Fenster bleibt (Fassung 29.11. a)", [dlgText.includes("8 € méi wéi de Rescht") && dlgText.includes("Drénkgeld"), await p3.locator("#zahlWahl").isVisible(), await p3.evaluate(() => Z.kasse)], [true, true, 30]);
  await p3.fill("#zahlWieviel", "42"); await warte(900);
  await p3.click('#zahlWahl [data-wie="wero"]'); await warte(200);
  ist("ganz bezahlt: grüne Zeile, nicht mehr antippbar", [await p3.locator("#lListe .chip.ok").innerText(), await p3.locator("[data-lvor]").count()], [ "✓ 72 € bezuelt · Bar, WERO", 0]);
  ist("Aufgabe: huet scho bezuelt — nach liwweren", await p3.evaluate(() => aufStand().op.map(a => a.text)), t => t.includes("TC Smash huet scho bezuelt — nach liwweren"));
  // Löschen fragt nach; „Nee“ lässt alles stehen
  await p3.click("[data-lweg]");
  ist("Löschen fragt nach (schon bezahlt)", await p3.locator("#frageWahl").innerText(), t => t.includes("72 € bezuelt") && t.includes("zréckbezuelt"));
  await p3.click('#frageWahl [data-wahl="nee"]'); await warte(200);
  ist("„Nee“: Bestellung bleibt", await p3.evaluate(() => [Z.livraisons.length, Z.kasse]), [1, 72]);
  // Liefern: angerechnet, nichts unter Ausstoend
  await p3.click("[data-geliwwert]"); await warte(200);
  ist("geliefert: bezahlt, nichts offen", await p3.evaluate(() => [Z.verkaeufe[0].offen, Z.offen, Z.kasse, aufStand().op.some(a => a.typ === "liwweren")]), [0, 0, 72, false]);
  // Drénkgeld (vom Nutzer, 29.11.2026): Bestellung 54 €, Client zahlt 60 €
  await p3.evaluate(() => { eintragen([{ art: "livraison", kunde: "Colbach Philippe", kontakt: "Laurent", aus: "Lager", datum: plusTage(heuteLux(), 4), posten: [{ sorte: "NEIPA", n: 18 }], betrag: 54, rechnung: false }]); render(); });
  await warte(900); await p3.locator(".liv", { hasText: "Colbach Philippe" }).locator("[data-lvor]").click();
  await p3.fill("#zahlWieviel", "60"); await p3.click('#zahlWahl [data-wie="bar"]'); await warte(300);
  ist("Drénkgeld: grüne Zeile mit Drénkgeld, Kasse +60, Bestellung bleibt 54", [await p3.locator(".liv", { hasText: "Colbach Philippe" }).locator(".chip.ok").innerText(), await p3.evaluate(() => [Z.kasse, Z.trinkgeld, Z.livraisons.find(L => L.kunde === "Colbach Philippe").betrag])],
    ["✓ 60 € bezuelt · Bar (dovun 6 € Drénkgeld)", [132, 6, 54]]);
  // Überweisung an geplanter Bestellung: nicht in der roten Zahl an Ausstoend (steht nur bei Bestellungen; vom Nutzer gemeldet, Fassung 29.11. b)
  await p3.evaluate(() => { eintragen([{ art: "livraison", kunde: "Iwwerweiser", kontakt: "Laurent", aus: "Lager", datum: plusTage(heuteLux(), 5), posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18, rechnung: false }]);
    const L = Z.livraisons.find(x => x.kunde === "Iwwerweiser"); eintragen([{ art: "zahlung", ref: L.lid, vor: true, betrag: 18, wie: "bank", wart: true }]); render(); });
  await p3.evaluate(() => { const L = Z.livraisons.find(x => x.kunde === "Iwwerweiser"); eintragen([{ art: "zahlung", ref: L.lid, vor: true, betrag: 2, wie: "bar" }]); });
  await p3.evaluate(() => { const L = Z.livraisons.find(x => x.kunde === "Iwwerweiser"); const w = Z.wartend[0].e; eintragen([{ art: "storno", ref: w.id }, { art: "zahlung", ref: L.lid, vor: true, betrag: 20, tip: 4, wie: "bank", wart: true }]); TAB = "livraisons"; render(); });
  ist("Hinweis zeigt Drénkgeld der angekündigten Überweisung", await p3.locator(".liv", { hasText: "Iwwerweiser" }).locator(".wartb").innerText(), t => t.includes("20 €") && t.includes("dovun 4 € Drénkgeld"));
  ist("Ausstoend-Zahl zählt angekündigte Überweisung einer geplanten Bestellung nicht", await p3.evaluate(() => [Z.wartend.length, (document.querySelector('#nav [data-tab="offen"] .badge') || {}).textContent || ""]), [1, ""]);
  await p3.close();
}
// Filter in Bestellungen (vom Nutzer, 30.11.2026): Geliwwert nach Monaten, ✅ / ❗, zuklappbar; Namensreihe auch in Ausstoend
{ const p4 = await b.newPage({ viewport: { width: 390, height: 844 } });
  p4.on("pageerror", e => seitenfehler.push(e.message)); p4.on("dialog", d => d.accept());
  await p4.route(/workers\.dev/, r => r.abort()); await p4.route(/cdnjs\.cloudflare\.com/, r => r.abort());
  await p4.goto(new URL("../index.html", import.meta.url).href);
  await p4.evaluate(() => { localStorage.clear(); EIN = { code: "x", ich: "Jeff" }; window.OHNE_ALTIMPORT = true;
    const jetzt = Date.now(), alt = Date.parse("2026-09-15T10:00:00Z"), d = 24 * 3600e3;
    const E = (id, zeit, x) => ({ id, zeit, durch: "Jeff", ...x });
    AUSGANG.push(E("ab", alt - d, { art: "abfuellung", sorte: "NEIPA", n: 200 }),
      E("l1", alt, { art: "livraison", kunde: "Sept Bezahlt", kontakt: "Jeff", aus: "Lager", datum: "2026-09-15", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18, rechnung: false }),
      E("v1", alt + 1, { art: "verkauf", liv: "l1", aus: "Lager", verkaeufer: "Jeff", kaeufer: "Sept Bezahlt", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18 }),
      E("z1", alt + 2, { art: "zahlung", ref: "v1", betrag: 18, wie: "sumup" }),
      E("l2", alt + 3, { art: "livraison", kunde: "Sept Offen", kontakt: "Marc", aus: "Lager", datum: "2026-09-20", posten: [{ sorte: "NEIPA", n: 4 }], betrag: 12, rechnung: false }),
      E("v2", alt + 4, { art: "verkauf", liv: "l2", aus: "Lager", verkaeufer: "Marc", kaeufer: "Sept Offen", posten: [{ sorte: "NEIPA", n: 4 }], betrag: 12 }),
      E("l3", jetzt - 5000, { art: "livraison", kunde: "Haut Geliwwert", kontakt: "Jeff", aus: "Lager", datum: heuteLux(), posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6, rechnung: false }),
      E("v3", jetzt - 4000, { art: "verkauf", liv: "l3", aus: "Lager", verkaeufer: "Jeff", kaeufer: "Haut Geliwwert", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6 }),
      E("z3", jetzt - 3000, { art: "zahlung", ref: "v3", betrag: 6, wie: "bar" }),
      E("l4", jetzt - 2000, { art: "livraison", kunde: "Nach Geplangt", kontakt: "Marc", aus: "Lager", datum: plusTage(heuteLux(), 3), posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6, rechnung: false }));
    neuRechnen(); TAB = "livraisons"; render(); });
  await warte(200);
  const lt = () => p4.locator("#lListe").innerText();
  ist("Status-Knöpfe mit Zahlen, Vorgabe Ze liwweren", [await p4.locator("#lStat button").allInnerTexts(), await lt()], ([k, t]) => k[0] === "🚚 Ze liwweren (1)" && k[1] === "✓ Geliwwert (3)" && t.includes("Nach Geplangt") && !t.includes("Sept"));
  await p4.click('[data-lstat="fertig"]'); await warte(200);
  const mon = () => p4.evaluate(() => [...document.querySelectorAll("#lListe .lmon")].map(m => m.innerText.replace(/\s+/g, " ").trim()));
  ist("Monate: aktueller ✅ offen, September ❗ mit 1 op zu", await mon(), m => m.length === 2 && m[0].startsWith("✅") && m[0].includes("▲") && m[1].startsWith("❗") && m[1].includes("September 2026") && m[1].includes("2 Bestellungen") && m[1].includes("30 €") && m[1].includes("1 op") && m[1].includes("▼"));
  ist("zugeklappter Monat zeigt keine Bestellungen", await lt(), t => t.includes("Haut Geliwwert") && !t.includes("Sept Offen"));
  await p4.click('[data-lmon="2026-09"]'); await warte(200);
  ist("aufgeklappt: offene zuerst", await p4.evaluate(() => [...document.querySelectorAll("#lListe .liv b")].map(b => b.textContent)), ["Haut Geliwwert", "Sept Offen", "Sept Bezahlt"]);
  await p4.click('[data-lmon="2026-09"]'); await warte(200);
  ist("wieder zu", await lt(), t => !t.includes("Sept Offen"));
  await p4.fill("#lSuche", "sept"); await warte(200);
  ist("Suche: beide Bereiche, Monate mit Treffern offen", await lt(), t => t.includes("Ze liwweren (0)") && t.includes("Sept Offen") && t.includes("Sept Bezahlt") && t.includes("2 fonnt"));
  await p4.fill("#lSuche", ""); await warte(200);
  await p4.click('[data-lwer="Marc"]'); await warte(200);
  ist("Marc + Geliwwert: nur September mit seiner offenen", await mon(), m => m.length === 1 && m[0].includes("1 Bestellung ·") && m[0].includes("1 op"));
  await p4.click('[data-lwer=""]'); await warte(200);
  // Sprung zu einer gelieferten Bestellung: Geliwwert und Monat auf
  await p4.evaluate(() => { L_STATUS = "zu"; L_MON = {}; aufGehe("liv:l2"); }); await warte(200);
  ist("Sprung: Geliwwert, September offen", [await p4.evaluate(() => L_STATUS), await lt()], ([s, t]) => s === "fertig" && t.includes("Sept Offen"));
  // nach 5 min weg: Monate und Status zurück
  await p4.evaluate(() => { ZU_WEG.livraisons = Date.now() - 6 * 60e3; zuklappenPruefen("livraisons"); render(); }); await warte(100);
  ist("nach 5 min: zurück auf Ze liwweren", await p4.evaluate(() => [L_STATUS, Object.keys(L_MON).length]), ["zu", 0]);
  // Ausstoend: Namensreihe statt All / Just meng
  await p4.click('#nav [data-tab="offen"]'); await warte(200);
  ist("Ausstoend: Namensreihe All, Jeff (ich) zuerst", await p4.locator("#t-offen .seg.wer button").allInnerTexts(), t => t[0] === "All" && t[1] === "Jeff" && t.length === 5);
  ist("Ausstoend All: Marcs Käufer da", await p4.locator("#t-offen").innerText(), t => t.includes("Sept Offen"));
  await p4.click('#t-offen [data-ower="Jeff"]'); await warte(200);
  ist("Ausstoend Jeff: Marcs Käufer weg", await p4.locator("#t-offen").innerText(), t => !t.includes("Sept Offen") && t.includes("Alles bezuelt"));
  await p4.click('#t-offen [data-ower="Marc"]'); await warte(200);
  ist("Ausstoend Marc: sein Käufer", await p4.locator("#t-offen").innerText(), t => t.includes("Sept Offen"));
  await p4.close();
}
ist("Reiter heißt Bestellungen", await p.evaluate(() => document.querySelector('[data-tab="livraisons"]').textContent.includes("Bestellungen")), true);
ist("keine Seitenfehler", seitenfehler, []);
await p.screenshot({ path: process.env.BILD || "/dev/null", fullPage: true }).catch(() => {});
await b.close();
console.log(fehler ? `${fehler} Fehler` : "Livraisons: alles bestanden");
process.exit(fehler ? 1 : 0);
