// Prüft die Rechenlogik aus index.html (Block zwischen den Marken „Logik“ und „Oberfläche“).
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const a = html.indexOf("/* === Logik ===");
const b = html.indexOf("/* === Oberfläche ===");
if (a < 0 || b < 0) { console.error("Marken nicht gefunden"); process.exit(1); }
const L = new Function(html.slice(a, b) + "; return {rechne, kontoText, vomLagerBei, fuerAndereBei, reserviertBei, belegtBei, gueltig, euro, verteile, erinnerung, csv, beschreibe, hat, LAGER, STANDARD, proSorte, exportBlaetter, anteil, dateienVon, altImport, altKorrekturen, bierText, postenText, frei, zuWenig, preisVon, fassKey, artikelVon, autoAufgaben, aufgabenStand, aidVon, aufFuerMich, naechsteNr, rechnungZeilen, rechnungDaten, buchDaten};")();

let fehler = 0, n = 0;
const ist = (was, wert, soll) => { n++; const ok = JSON.stringify(wert) === JSON.stringify(soll); if (!ok) { fehler++; console.log(`✗ ${was}: ${JSON.stringify(wert)} statt ${JSON.stringify(soll)}`); } };

let t = 1000, k = 0;
const E = (art, x) => ({ id: "id-" + String(++k).padStart(6, "0"), zeit: t += 1000, art, durch: "Laurent", ...x });

// Ablauf: abfüllen, verteilen, verkaufen, bezahlen
const ein = [
  E("abfuellung", { sorte: "NEIPA", n: 48 }),
  E("abfuellung", { sorte: "Brown Porter", n: 24 }),
  E("bewegung", { sorte: "NEIPA", n: 12, von: "Lager", an: "Jeff" }),
  E("bewegung", { sorte: "NEIPA", n: 12, von: "Lager", an: "Marc" }),
  E("bewegung", { sorte: "Brown Porter", n: 6, von: "Lager", an: "Jeff" }),
];
const v1 = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Paul", posten: [{ sorte: "NEIPA", n: 4 }, { sorte: "Brown Porter", n: 2 }], betrag: 18 });
const v2 = E("verkauf", { verkaeufer: "Marc", kaeufer: "Anne", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 15 }); // Rabatt
const z1 = E("zahlung", { ref: v2.id, betrag: 15 });
const v3 = E("verkauf", { verkaeufer: "Jeff", kaeufer: "paul ", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6 });
ein.push(v1, v2, z1, v3);
let Z = L.rechne(ein);
ist("Lager NEIPA", L.hat(Z, "Lager", "NEIPA"), 24);
ist("Jeff NEIPA", L.hat(Z, "Jeff", "NEIPA"), 6);
ist("Jeff Porter", L.hat(Z, "Jeff", "Brown Porter"), 4);
ist("Marc NEIPA", L.hat(Z, "Marc", "NEIPA"), 6);
ist("Flaschen", Z.flaschen, { abgefuellt: 72, verkauft: 14, abgang: 0, da: 58 });
ist("Kasse", Z.kasse, 15);
ist("Offen", Z.offen, 24);
ist("Umsatz", Z.umsatz, 39);
ist("Paul zusammengefasst (Groß/klein, Leerzeichen)", Z.kaeufer.map(x => [x.name, x.offen]), [["Paul", 24], ["Anne", 0]]);
ist("Jeff Person", Z.personen.Jeff, { verkauft: 8, umsatz: 24, bezahlt: 0, offen: 24 });
ist("Marc Person", Z.personen.Marc, { verkauft: 6, umsatz: 15, bezahlt: 15, offen: 0 });
ist("White IPA trotzdem in der Liste", Z.sortenNamen, ["NEIPA", "White IPA", "Brown Porter"]);

// Teilzahlung verteilt auf älteste zuerst
const paul = Z.kaeufer.find(x => x.name === "Paul");
const vt = L.verteile(paul.verkaeufe, 20);
ist("Verteilen", vt.zahlungen.map(z => [z.ref, z.betrag]), [[v1.id, 18], [v3.id, 2]]);
ist("Verteilen Rest", vt.rest, 0);
ist("Verteilen zu viel", L.verteile(paul.verkaeufe, 30).rest, 6);
ein.push(...vt.zahlungen.map(z => E("zahlung", z)));
Z = L.rechne(ein);
ist("nach Teilzahlung offen", Z.offen, 4);
ist("nach Teilzahlung Kasse", Z.kasse, 35);
ist("Erinnerung", L.erinnerung(Z.kaeufer.find(x => x.name === "Paul")), "Moien Paul, vir den Millebéier (2x NEIPA) stinn nach 4 € op. Merci & Prost! 🍺");

// Rückgängig: Verkauf weg → Flaschen zurück, seine Zahlung zählt nicht mehr
const s1 = E("storno", { ref: v2.id });
Z = L.rechne([...ein, s1]);
ist("Storno: Marc hat wieder 12", L.hat(Z, "Marc", "NEIPA"), 12);
ist("Storno: Kasse ohne Annes 15", Z.kasse, 20);
ist("Storno: storniert gemerkt", Z.storniert.has(v2.id), true);
// Rückgängig vom Rückgängig wird ignoriert
Z = L.rechne([...ein, s1, E("storno", { ref: s1.id })]);
ist("Storno vom Storno zählt nicht", L.hat(Z, "Marc", "NEIPA"), 12);
// doppelte IDs zählen einmal (Ausgang + Server)
Z = L.rechne([...ein, ...ein]);
ist("doppelt gesendet zählt einmal", Z.flaschen.verkauft, 14);

// Abgang
Z = L.rechne([...ein, E("abgang", { sorte: "NEIPA", n: 2, wer: "Jeff", grund: "getrunken" })]);
ist("Abgang", [L.hat(Z, "Jeff", "NEIPA"), Z.flaschen.abgang, Z.flaschen.da], [4, 2, 56]);

// Einstellungen: letzte gilt, storniert → vorige
const c1 = E("einstellungen", { sorten: [{ name: "NEIPA", preis: 3.5 }, { name: "Stout", preis: 4 }], leute: ["Jeff", "Marc", "Claude", "Laurent", "Tom"] });
Z = L.rechne([...ein, c1]);
ist("Einstellungen", [Z.cfg.sorten.map(s => s.preis), Z.cfg.leute.length], [[3.5, 4], 5]);
ist("alte Sorte mit Bestand bleibt sichtbar", Z.sortenNamen, ["NEIPA", "Stout", "Brown Porter"]);
Z = L.rechne([...ein, c1, E("storno", { ref: c1.id })]);
ist("Einstellungen zurück", Z.cfg.sorten.length, 3);

// Ungültiges wird ignoriert
Z = L.rechne([...ein, { id: "kaputt-1", zeit: 1, art: "verkauf", verkaeufer: "Jeff", kaeufer: "X", posten: [], betrag: 3 },
  E("bewegung", { sorte: "NEIPA", n: 3, von: "Jeff", an: "Jeff" }), E("abfuellung", { sorte: "NEIPA", n: -5 }),
  E("zahlung", { ref: "gibtsnicht", betrag: 100 })]);
ist("Ungültiges ignoriert", [Z.flaschen.da, Z.kasse], [58, 35]);

ist("Artikel vor Verkäufern", [L.beschreibe({ art: "abgang", n: 2, sorte: "NEIPA", wer: "Jeff", grund: "kaputt" }), L.beschreibe({ art: "abgang", n: 1, sorte: "NEIPA", wer: "Lager", grund: "kaputt" })], ["🗑️ 2 × NEIPA beim Jeff: futti", "🗑️ 1 × NEIPA am Lager: futti"]);
ist("euro", [L.euro(3), L.euro(4.5), L.euro(0.1 + 0.2)], ["3 €", "4,50 €", "0,30 €"]);
const c = L.csv(L.rechne(ein), t => "T" + t);
ist("CSV Kopf", c.split("\r\n")[0], '﻿"Datum";"Verkeefer";"Keefer";"NEIPA";"White IPA";"Brown Porter";"Fläschen";"Betrag";"Bezuelt";"Op"');
ist("CSV Zeilen", c.trim().split("\r\n").length, 4);

// Livraisons: geplant → geliwwert (Verkauf aus dem Lager) → Rechnung → bezahlt
{
  let k2 = 0, t2 = 5000;
  const F = (art, x) => ({ id: "lv-" + String(++k2).padStart(5, "0"), zeit: t2 += 1000, art, durch: "Marc", ...x });
  const basis = [F("abfuellung", { sorte: "NEIPA", n: 100 }), F("abfuellung", { sorte: "Brown Porter", n: 50 }),
    F("bewegung", { sorte: "NEIPA", n: 10, von: "Lager", an: "Jeff" })];
  const L1 = F("livraison", { kunde: "Ferro Forum", kontakt: "Marc", aus: "Lager", datum: "2026-12-05", posten: [{ sorte: "NEIPA", n: 24 }, { sorte: "Brown Porter", n: 12 }], betrag: 90, rechnung: true, anlass: "Kiermes", notiz: "" });
  let Y = L.rechne([...basis, L1]);
  ist("Livraison geplant: Lager unverändert", L.hat(Y, "Lager", "NEIPA"), 90);
  ist("Livraison geplant", Y.livraisons.map(l => [l.kunde, !!l.verkauf]), [["Ferro Forum", false]]);
  ist("geplant zählt nicht als verkauft", Y.flaschen.verkauft, 0);
  const v = F("verkauf", { verkaeufer: "Marc", kaeufer: "Ferro Forum", posten: L1.posten, betrag: 90, aus: "Lager", liv: L1.id });
  Y = L.rechne([...basis, L1, v]);
  ist("geliwwert: aus dem Lager", [L.hat(Y, "Lager", "NEIPA"), L.hat(Y, "Lager", "Brown Porter"), L.hat(Y, "Marc", "NEIPA")], [66, 38, 0]);
  ist("geliwwert: Marc hat verkauft", [Y.personen.Marc.verkauft, Y.personen.Marc.offen], [36, 90]);
  ist("geliwwert: verknüpft", Y.livraisons[0].verkauf && Y.livraisons[0].verkauf.id, v.id);
  ist("Anteil nach Listenpreis (gleich 3 €)", [L.anteil(Y.cfg, L1.posten, 90, L1.posten[0]), L.anteil(Y.cfg, L1.posten, 90, L1.posten[1])], [60, 30]);
  const r = F("rechnung", { ref: v.id }), z = F("zahlung", { ref: v.id, betrag: 90 });
  Y = L.rechne([...basis, L1, v, r, z]);
  ist("Rechnung und bezahlt", [Y.livraisons[0].verkauf.rechnungGemacht, Y.livraisons[0].verkauf.offen, Y.kasse], [true, 0, 90]);
  // Verkauf rückgängig → wieder geplant, Flaschen zurück
  Y = L.rechne([...basis, L1, v, F("storno", { ref: v.id })]);
  ist("Lieferung rückgängig: wieder geplant", [!!Y.livraisons[0].verkauf, L.hat(Y, "Lager", "NEIPA")], [false, 90]);
  // Pro Sorte: normaler Verkauf, Livraison, Abgang, geplante Livraison
  const L2 = F("livraison", { kunde: "BEST", kontakt: "Jeff", aus: "Jeff", datum: "2026-12-20", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 15, rechnung: false });
  const vj = F("verkauf", { verkaeufer: "Jeff", kaeufer: "Paul", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6 });
  const ab = F("abgang", { sorte: "NEIPA", n: 1, wer: "Jeff", grund: "verschenkt" });
  Y = L.rechne([...basis, L1, v, r, vj, ab, L2]);
  const ps = L.proSorte(Y, "NEIPA");
  ist("pro Sorte: Zeilen", ps.map(x => [x.kunde, x.n, x.recetten, x.geliwwert, x.bezuelt]), [
    ["Paul", 2, 6, "Jo", "Nee"], ["verschenkt / Prouf", 1, 0, "–", "–"], ["Ferro Forum", 24, 60, "Jo", "Nee"], ["BEST", 6, 15, "geplangt 20.12.2026", "–"]]);
  ist("pro Sorte: Rechnung und Anlass", [ps[2].rechnung, ps[2].remarque], ["gemaach", "Kiermes"]);
  const bl = L.exportBlaetter(Y, t => "T");
  ist("Export: Blätter", bl.map(b => b.name), ["NEIPA", "Brown Porter", "Bestellungen", "Clienten", "Stock", "Rechnungen", "Ze maachen", "Op den Konto"]);
  ist("Export: Summe NEIPA ohne geplant", bl[0].summe.slice(0, 7), ["Total", "", "", 27, "Fläschen", "", 66]);
  ist("Export: Livraisons", bl[2].zeilen.map(z => [z[1], z[6], z[7], z[8]]), [["Ferro Forum", "Jo", "gemaach", "Nee"], ["BEST", "geplangt", "", "–"]]);
  ist("Export: Stock Lager", bl[4].zeilen[0].slice(0, 3), ["Lager", 66, 0]);
  ist("Livraison ungültig ohne Datum", L.gueltig({ ...L2, datum: "20.12." }), false);
}

// Biere: anlegen mit Eigenschaften, Preis ändern, archivieren, löschen, wieder anlegen
{
  let k3 = 0, t3 = 90000;
  const B = (art, x) => ({ id: "bi-" + String(++k3).padStart(5, "0"), zeit: t3 += 1000, art, durch: "Laurent", ...x });
  const rusty = B("bier", { name: "Rusty", preis: 3, stil: "Red Ale", braudatum: "2026-02-06", alk: 5.6, liter: 156, mhd: "2027-02-01", notiz: "" });
  const ab = B("abfuellung", { sorte: "Rusty", n: 288 });
  let Y = L.rechne([rusty, ab]);
  ist("Bier angelegt", Y.cfg.sorten.map(c => c.name), ["NEIPA", "White IPA", "Brown Porter", "Rusty"]);
  ist("Bier im Lager", L.hat(Y, "Lager", "Rusty"), 288);
  ist("Eigenschaften", [Y.cfg.sorten[3].meta.alk, Y.cfg.sorten[3].meta.braudatum], [5.6, "2026-02-06"]);
  const bp = B("bier", { name: "Brown Porter", preis: 3.5, alk: 5.1 });
  Y = L.rechne([rusty, ab, bp]);
  ist("Altbestand-Sorte bekommt Preis und Eigenschaften", [Y.cfg.sorten[2].preis, Y.cfg.sorten[2].meta.alk], [3.5, 5.1]);
  const arch = B("bierstatus", { name: "Rusty", status: "archiv" });
  Y = L.rechne([rusty, ab, bp, arch]);
  ist("archiviert: aus, bleibt in Liste und Excel", [Y.cfg.sorten[3].aus, Y.cfg.sorten[3].archiv, Y.sortenNamen.includes("Rusty"), L.exportBlaetter(Y, () => "").some(b => b.name === "Rusty (06.02.2026)")], [true, true, true, true]);
  ist("Excel-Info mit Eigenschaften", L.exportBlaetter(Y, () => "").find(b => b.name === "Rusty (06.02.2026)").info[0], "Red Ale · Braugang vum 6.2.2026 · Alk: 5,6 % · Quantitéit: 156 L · Haltbar bis 1.2.2027 · ARCHIVÉIERT");
  Y = L.rechne([rusty, ab, bp, arch, B("bierstatus", { name: "Rusty", status: "aktiv" })]);
  ist("aus dem Archiv zurück", Y.cfg.sorten[3].aus, false);
  const weg = B("bierstatus", { name: "Rusty", status: "weg" });
  Y = L.rechne([rusty, ab, bp, weg]);
  ist("gelöscht: überall weg", [Y.cfg.sorten.some(c => c.name === "Rusty"), Y.sortenNamen.includes("Rusty"), L.exportBlaetter(Y, () => "").some(b => b.name === "Rusty (06.02.2026)"), Y.flaschen.da], [false, false, false, 0]);
  Y = L.rechne([rusty, ab, bp, weg, B("bier", { name: "Rusty", preis: 3 })]);
  ist("neu angelegt nach Löschen: wieder da", Y.sortenNamen.includes("Rusty"), true);
  ist("Bier ungültig: Lager als Name", L.gueltig({ ...rusty, name: "Lager" }), false);
  ist("Bier ungültig: Alkohol zu hoch", L.gueltig({ ...rusty, alk: 55 }), false);
  ist("Verlauf-Text", L.beschreibe(rusty), "🍺 Béier: Rusty · Red Ale · 5,6 % · 3 € · gebraut 6.2.2026");
  // Braudatum hinter dem Namen (Fassung r)
  Y = L.rechne([rusty, ab]);
  ist("Anzeige mit Braudatum", [L.bierText("Rusty"), L.postenText([{ sorte: "Rusty", n: 2 }, { sorte: "Rusty Keg 20l", n: 1 }])], ["Rusty (06.02.2026)", "2 × Rusty (06.02.2026), 1 × Rusty (06.02.2026) (Fass 20 l)"]);
  ist("Excel-Blatt heißt mit Datum", L.exportBlaetter(Y, () => "").map(b => b.name).includes("Rusty (06.02.2026)"), true);
  ist("Name mit Datum oder Monat bleibt", [L.bierText("NEIPA (28.07.2026)"), L.bierText("Brown Porter 01/2026")], ["NEIPA (28.07.2026)", "Brown Porter 01/2026"]);
  ist("ohne Braudatum nichts dahinter", L.bierText("White IPA"), "White IPA");
  // Datum nachtragen oder ändern: Bestand bleibt, Anzeige folgt dem aktuellen Datum
  {
    const B = (id, x) => ({ id, zeit: Date.parse("2026-11-14T10:00:00Z") + id.length, durch: "Laurent", ...x });
    const ohne = [B("w1", { art: "bier", name: "White IPA", preis: 3 }), B("w2", { art: "abfuellung", sorte: "White IPA", n: 50 }), B("w3", { art: "bewegung", sorte: "White IPA", n: 10, von: "Lager", an: "Jeff" })];
    let Q = L.rechne([...ohne, B("w4xx", { art: "bier", name: "White IPA", preis: 3, braudatum: "2026-09-26" })]);
    ist("Datum nachgetragen: Bestand bleibt, Anzeige mit Datum", [L.hat(Q, "Lager", "White IPA"), L.hat(Q, "Jeff", "White IPA"), L.bierText("White IPA")], [40, 10, "White IPA (26.09.2026)"]);
    const mit = [B("n1", { art: "bier", name: "NEIPA (28.07.2026)", preis: 3, braudatum: "2026-07-28" }), B("n2", { art: "abfuellung", sorte: "NEIPA (28.07.2026)", n: 120 })];
    Q = L.rechne([...mit, B("n3xx", { art: "bier", name: "NEIPA (28.07.2026)", preis: 3, braudatum: "2026-07-29" })]);
    ist("Datum geändert: Bestand bleibt, Anzeige neues Datum", [L.hat(Q, "Lager", "NEIPA (28.07.2026)"), L.bierText("NEIPA (28.07.2026)"), Q.cfg.sorten.filter(c => c.name === "NEIPA (28.07.2026)").length], [120, "NEIPA (29.07.2026)", 1]);
  }
}

// Dateien je Bier: feste Felder nehmen die neueste, „anner“ sammelt; Löschen per storno
{
  let k4 = 0, t4 = 200000;
  const D = x => ({ id: "da-" + String(++k4).padStart(5, "0"), zeit: t4 += 1000, art: "datei", durch: "Laurent", groesse: 1000, teile: 1, typ: "application/pdf", ...x });
  const e1 = D({ fid: "fid-etikett-1", name: "etikett-alt.pdf", bier: "Rusty", feld: "etikett" });
  const e2 = D({ fid: "fid-etikett-2", name: "etikett-neu.pdf", bier: "Rusty", feld: "etikett" });
  const a1 = D({ fid: "fid-anner-001", name: "foto.jpg", bier: "Rusty", feld: "anner" });
  const a2 = D({ fid: "fid-anner-002", name: "zoll.pdf", bier: "Rusty", feld: "anner" });
  const g1 = D({ fid: "fid-allgem-01", name: "hygiene.pdf", bier: "", feld: "anner" });
  let Y = L.rechne([e1, e2, a1, a2, g1]);
  let d = L.dateienVon(Y, "Rusty");
  ist("Etikett: neueste gilt", d.etikett.name, "etikett-neu.pdf");
  ist("Aner: neueste zuerst", d.anner.map(x => x.name), ["zoll.pdf", "foto.jpg"]);
  ist("Anzahl", [d.anzahl, d.rezept], [3, null]);
  ist("allgemein getrennt", L.dateienVon(Y, "").anner.map(x => x.name), ["hygiene.pdf"]);
  Y = L.rechne([e1, e2, a1, a2, g1, { id: "da-st-1", zeit: t4 += 1000, art: "storno", ref: e2.id }]);
  ist("neueste gelöscht → alte wieder da", L.dateienVon(Y, "Rusty").etikett.name, "etikett-alt.pdf");
  ist("Datei ungültig: böse fid", L.gueltig({ ...e1, fid: "../x" }), false);
  ist("Datei ungültig: falsches Feld", L.gueltig({ ...e1, feld: "foto" }), false);
}

// Alte Verkäufe aus der Excel-Tabelle: archiviert, nicht in Kasse/Ausstoend, Zahlen wie in der Tabelle
{
  const alt = L.altImport();
  ist("Import: alle Einträge gültig", alt.filter(e => !L.gueltig(e)).map(e => e.id), []);
  ist("Import: ids eindeutig", new Set(alt.map(e => e.id)).size, alt.length);
  const Y = L.rechne(alt);
  ist("Import: nichts in Kasse/Ausstoend/Personen", [Y.kasse, Y.offen, Y.kaeufer.length, Y.umsatz, Y.personen.Jeff.verkauft], [0, 0, 0, 0, 0]);
  ist("Import: alle archiviert", Y.cfg.sorten.filter(c => c.name.includes("2026")).every(c => c.archiv), true);
  const bp = Y.sorten["Brown Porter 01/2026"], ru = Y.sorten["Rusty 02/2026"];
  ist("Brown Porter: 310 ofgefëllt, 225 verkaaft, 85 fort, 0 do", [bp.abgefuellt, bp.verkauft, bp.abgang, L.hat(Y, "Claude", "Brown Porter 01/2026"), bp.da], [310, 225, 85, 0, 0]);
  ist("Rusty: 288 = 285 verkaaft + 3 fort", [ru.abgefuellt, ru.verkauft, ru.abgang, ru.da], [288, 285, 3, 0]);
  ist("Fässer: 2 BP-Keg und 1 Rusty-20l-Keg noch am Lager", [L.hat(Y, "Lager", "Brown Porter 01/2026 Keg 30l"), L.hat(Y, "Lager", "Rusty 02/2026 Keg 30l"), L.hat(Y, "Lager", "Rusty 02/2026 Keg 20l")], [2, 0, 1]);
  const z = L.proSorte(Y, "Rusty 02/2026");
  ist("pro Bier Rusty mit Fässern: Zeilen und Recetten", [z.length, z.reduce((a, r) => a + r.recetten, 0), z.filter(r => r.geb !== "Fläsch").map(r => r.geb + ":" + r.recetten).sort()], [11, 957, ["Fass 20 l:150", "Fass 30 l:180"]]);
  ist("Gambrinuskelle als Verkauf zu 3 €", z.find(r => r.kunde === "Gambrinuskelle").recetten, 72);
  ist("alte Zeile: bezuel? –, Bemerkung", [z.find(r => r.kunde === "Rock Solid").bezuelt, z.find(r => r.kunde === "Rock Solid").remarque, z.find(r => r.kunde === "Rock Solid").datum], ["–", "2,50 €/Fl", "2026-05-09"]);
  ist("Excel: ein Blatt je altes Bier, Fässer darin", L.exportBlaetter(Y, () => "").map(b => b.name).filter(n => n.includes("2026")), ["Brown Porter 01/2026", "Rusty 02/2026"]);
  ist("Excel Rusty: Fass-Info", L.exportBlaetter(Y, () => "").find(b => b.name === "Rusty 02/2026").info.filter(i => i.startsWith("Fass")), ["Fass 20 l — ofgefëllt: 2 · verkaaft: 1 · fort: 0 · nach do: 1", "Fass 30 l — ofgefëllt: 1 · verkaaft: 1 · fort: 0 · nach do: 0"]);
  ist("alte Zeile ohne Datum: im Excel leer statt erfundenem Tag", L.exportBlaetter(Y, () => "ERFUNDEN").find(b => b.name === "Rusty 02/2026").zeilen.find(r => r[1] === "Brennerdag")[0], "");
  // Korrektur für schon eingespielten alten Stand (mit Umbuchung zu Claude)
  const altStand = [...alt.filter(e => e.id !== "alt26-bp-cw-fort"), { id: "alt26-bp-cw", zeit: Date.parse("2026-01-24T12:00:00Z"), durch: "Excel-Import", art: "bewegung", sorte: "Brown Porter 01/2026", n: 4, von: "Lager", an: "Claude" }];
  ist("alter Stand: 4 bei Claude", L.hat(L.rechne(altStand), "Claude", "Brown Porter 01/2026"), 4);
  const korr = L.altKorrekturen(new Set(altStand.map(e => e.id)));
  const Yk = L.rechne([...altStand, ...korr]);
  ist("Korrektur: Claude 0, fort 85, Fässer bleiben", [L.hat(Yk, "Claude", "Brown Porter 01/2026"), Yk.sorten["Brown Porter 01/2026"].abgang, Yk.sorten["Brown Porter 01/2026"].da, L.hat(Yk, "Lager", "Brown Porter 01/2026 Keg 30l"), L.hat(Yk, "Lager", "Rusty 02/2026 Keg 20l")], [0, 85, 0, 2, 1]);
  ist("Korrektur nur einmal", L.altKorrekturen(new Set([...altStand, ...korr].map(e => e.id))), []);
  ist("frischer Import braucht keine Korrektur", L.altKorrekturen(new Set(alt.map(e => e.id))), []);
  ist("doppelt importiert = einmal", L.rechne([...alt, ...alt]).sorten["Rusty 02/2026"].verkauft, 285);
  // neben neuen Verkäufen: Kasse nur aus den neuen
  const neuV = { id: "neu-1", zeit: Date.now(), art: "verkauf", verkaeufer: "Jeff", kaeufer: "Paul", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6 };
  const neuZ = { id: "neu-2", zeit: Date.now() + 1, art: "zahlung", ref: "neu-1", betrag: 6 };
  const Y2 = L.rechne([...alt, neuV, neuZ]);
  ist("mit neuen Verkäufen: Kasse nur neu", [Y2.kasse, Y2.personen.Jeff.verkauft, Y2.kaeufer.map(k => k.name)], [6, 2, ["Paul"]]);
}

// Fässer als Gebinde, Reservierungen, Zahlungsarten
{
  let k5 = 0, t5 = 300000;
  const E5 = (art, x) => ({ id: "fz-" + String(++k5).padStart(5, "0"), zeit: t5 += 1000, art, durch: "Jeff", ...x });
  const ne = E5("bier", { name: "NEIPA", preis: 3, preis20: 140 });
  const ab = [E5("abfuellung", { sorte: "NEIPA", n: 100 }), E5("abfuellung", { sorte: L.fassKey("NEIPA", 20), n: 3 }), E5("abfuellung", { sorte: L.fassKey("NEIPA", 30), n: 1 })];
  let Y = L.rechne([ne, ...ab]);
  ist("Fässer kein eigenes Bier", Y.cfg.sorten.some(c => c.name.includes("Keg")), false);
  ist("Fässer am Bier", L.artikelVon(Y, "NEIPA"), ["NEIPA", "NEIPA Keg 20l", "NEIPA Keg 30l"]);
  ist("Fasspreise: eigener und Vorgabe", [L.preisVon(Y.cfg, "NEIPA Keg 20l"), L.preisVon(Y.cfg, "NEIPA Keg 30l")], [140, 180]);
  ist("Flaschen-Summe ohne Fässer", Y.flaschen.da, 100);
  // Altbestand: Fass als eigenes Bier → Preis wandert ans Bier, Bier verschwindet aus der Liste
  const altF = E5("bier", { name: "NEIPA Keg 30l", preis: 175 });
  Y = L.rechne([ne, ...ab, altF]);
  ist("altes Fass-Bier: kein eigenes Bier, Preis am Bier", [Y.cfg.sorten.map(c => c.name).includes("NEIPA Keg 30l"), L.preisVon(Y.cfg, "NEIPA Keg 30l")], [false, 175]);
  // Reservierung durch geplante Livraison
  const L1 = E5("livraison", { kunde: "BEST", kontakt: "Jeff", aus: "Lager", datum: "2026-12-01", posten: [{ sorte: "NEIPA", n: 60 }, { sorte: "NEIPA Keg 20l", n: 2 }], betrag: 460, rechnung: true });
  Y = L.rechne([ne, ...ab, L1]);
  ist("reserviert", [L.frei(Y, "Lager", "NEIPA"), L.frei(Y, "Lager", "NEIPA Keg 20l"), L.hat(Y, "Lager", "NEIPA")], [40, 1, 100]);
  ist("zweite Livraison reicht nicht: Warnung", L.zuWenig(Y, "Lager", [{ sorte: "NEIPA", n: 50 }, { sorte: "NEIPA Keg 20l", n: 1 }]).map(p => [p.sorte, p.n, p.frei, p.res]), [["NEIPA", 50, 40, 60]]);
  const v1 = E5("verkauf", { verkaeufer: "Jeff", kaeufer: "BEST", posten: L1.posten, betrag: 460, aus: "Lager", liv: L1.id });
  Y = L.rechne([ne, ...ab, L1, v1]);
  ist("geliefert: Reservierung weg, Bestand runter", [L.frei(Y, "Lager", "NEIPA"), L.reserviertBei ? 0 : 0, L.hat(Y, "Lager", "NEIPA Keg 20l")], [40, 0, 1]);
  // Zahlungsarten
  const z1 = E5("zahlung", { ref: v1.id, betrag: 400, wie: "bank" }), z2 = E5("zahlung", { ref: v1.id, betrag: 60, wie: "bar" });
  Y = L.rechne([ne, ...ab, L1, v1, z1, z2]);
  ist("Kasse nach Art", Y.kasseNach, { bank: 400, bar: 60 });
  ist("bezuel? und Art getrennt", [L.proSorte(Y, "NEIPA")[0].bezuelt, L.proSorte(Y, "NEIPA")[0].wie], ["Jo", "Iwwerweisung, Bar"]);
  const blN = L.exportBlaetter(Y, () => "").find(b => b.name === "NEIPA");
  ist("Excel: Spalte „bezuelt per“", [blN.kopf[9], blN.zeilen[0][8], blN.zeilen[0][9]], ["bezuelt per", "Jo", "Iwwerweisung, Bar"]);
  ist("Zahlung: unbekannte Art ungültig", L.gueltig({ ...z1, wie: "paypal" }), false);
  ist("Verlauf: Zahlart", L.beschreibe(z2, Y), "✓ 60 € bezuelt per Bar: BEST (beim Jeff)");
}

// ---------- Aufgaben (vom Nutzer, 17.11.2026) ----------
{
  const H = "2026-11-17", T = Date.parse("2026-11-17T10:00:00Z"), TAG = 86400000;
  let z = T - 40 * TAG, i = 0;
  const A = (art, x, zeit) => ({ id: "auf-" + String(++i).padStart(5, "0"), zeit: zeit ?? (z += 1000), art, durch: "Laurent", ...x });
  const bier = A("bier", { name: "NEIPA", preis: 3, mhd: "2026-12-01" });
  const ab = A("abfuellung", { sorte: "NEIPA", n: 40 });
  const zuJeff = A("bewegung", { sorte: "NEIPA", n: 10, von: "Lager", an: "Jeff" });
  // offen seit 35 Tagen (Jeff → Paul), offen seit 5 Tagen (Laurent → Anne)
  const alt = A("verkauf", { verkaeufer: "Jeff", kaeufer: "Paul", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6, datum: "2026-10-13" });
  const neu = A("verkauf", { verkaeufer: "Laurent", kaeufer: "Anne", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6, datum: "2026-11-12" });
  // Bestellung geliefert, Rechnung offen; Bestellung übermorgen, zu wenig im Lager; Bestellung von gestern, nicht geliefert
  const l1 = A("livraison", { kunde: "Ferro Forum", kontakt: "Marc", aus: "Lager", datum: "2026-11-10", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18, rechnung: true });
  const v1 = A("verkauf", { verkaeufer: "Marc", kaeufer: "Ferro Forum", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18, aus: "Lager", liv: l1.id }, T - 7 * TAG);
  const l2 = A("livraison", { kunde: "BEST", kontakt: "Laurent", aus: "Lager", datum: "2026-11-19", posten: [{ sorte: "NEIPA", n: 30 }], betrag: 90, rechnung: false });
  const l3 = A("livraison", { kunde: "Rock Solid", kontakt: "Claude", aus: "Lager", datum: "2026-11-16", posten: [{ sorte: "NEIPA", n: 1 }], betrag: 3, rechnung: false });
  const br = A("termin", { tid: "t-brau-01", typ: "braudag", titel: "Braudag", datum: "2026-11-05", bier: "IPA" });
  const eig = A("aufgabe", { aid: "a-eigen-01", text: "Etiketten bestellen", fuer: ["Laurent"], bis: "2026-11-16" });
  const eig2 = A("aufgabe", { aid: "a-eigen-02", text: "Malz kafen", fuer: ["All"] });
  const ein = [bier, ab, zuJeff, alt, neu, l1, v1, l2, l3, br, eig, eig2];
  let Y = L.rechne(ein);
  const auto = L.autoAufgaben(Y, H);
  const typen = auto.map(a => a.typ).sort();
  ist("Auto: alle Arten", typen, ["afuellen", "erinnern", "fehlt", "geliwwert", "leer", "mhd", "rechnung"]);
  const von = t => auto.find(a => a.typ === t);
  ist("Rechnung: Text, für Kontakt, öffnet das Fenster", [von("rechnung").text, von("rechnung").fuer, von("rechnung").link.typ], ["Rechnung maachen: Ferro Forum", ["Marc"], "rech"]);
  ist("Erinnern: nur ab 30 Tagen, für den Verkäufer", [von("erinnern").text, von("erinnern").sub, von("erinnern").fuer, auto.filter(a => a.typ === "erinnern").length], ["Paul erënneren · 6 €", "op zënter 35 Deeg", ["Jeff"], 1]);
  // Lager 24 (31 reserviert), Jeff 8, Laurent −2 → zusammen −1 frei
  ist("Leer: nichts mehr frei", [von("leer").text, von("leer").sub, von("leer").fuer], ["Keen NEIPA méi do", "just nach 0 fräi", ["All"]]);
  ist("Leer: unter 24 frei", L.autoAufgaben(L.rechne([...ein, A("abfuellung", { sorte: "NEIPA", n: 10 })]), H).find(a => a.typ === "leer").text, "Gläich keen NEIPA méi do");
  ist("Fehlt: Bestellung in 2 Tagen, Rock Solid (früher) zuerst bedient", [von("fehlt").text, von("fehlt").fuer, von("fehlt").bis], ["Am Lager feelen: 7 NEIPA fir BEST", ["Laurent"], "2026-11-19"]);
  { const Y2 = L.rechne([...ein, A("livraison", { kunde: "Wilwert Marc", kontakt: "Jeff", aus: "Jeff", datum: H, posten: [{ sorte: "NEIPA", n: 20 }], betrag: 60, rechnung: false })]);
    const f = L.autoAufgaben(Y2, H).filter(a => a.typ === "fehlt" && a.fuer[0] === "Jeff");
    ist("Fehlt aus eigenem Stock: „Dir feelen an dengem Stock doheem …“ (vom Nutzer, Fassung n)", f.map(a => a.text), ["Dir feelen an dengem Stock doheem: 12 NEIPA fir Wilwert Marc"]); }
  ist("Nicht geliefert: gestern", [von("geliwwert").text, von("geliwwert").fuer, von("geliwwert").wieder], ["Bestellung Rock Solid (16.11.) nach net als geliwwert markéiert", ["Claude"], 7]);
  ist("Haltbar bis", von("mhd").text, "NEIPA nach haltbar bis 1.12. · 30 Fläschen do");
  ist("Afëllen plangen", [von("afuellen").text, von("afuellen").ref], ["Afëllen fir IPA plangen", { typ: "termin", id: "t-brau-01" }]);
  // Gegenproben: Afëllen-Termin da → weg; Rechnung gemacht → weg; bezahlt → weg
  const gegen = L.autoAufgaben(L.rechne([...ein, A("termin", { tid: "t-afue-01", typ: "abfuellen", titel: "Afëllen", datum: "2026-11-20", bier: "ipa " }),
    A("rechnung", { ref: v1.id }), A("zahlung", { ref: alt.id, betrag: 6 })]), H).map(a => a.typ).sort();
  ist("Gegenprobe: erledigte Sachen verschwinden von selbst", gegen, ["fehlt", "geliwwert", "leer", "mhd"]);
  ist("Fehlt am Liefertag: eigene aid", L.autoAufgaben(Y, "2026-11-19").find(a => a.typ === "fehlt").aid !== von("fehlt").aid, true);
  // Liste: überfällige eigene zuerst
  let S = L.aufgabenStand(Y, H, T);
  ist("Liste: Überfälliges zuerst", S.op[0].text, "Bestellung Rock Solid (16.11.) nach net als geliwwert markéiert");
  ist("Liste: eigene drin, keine erledigten", [S.op.some(a => a.aid === "a-eigen-01"), S.erl.length], [true, 0]);
  // Abhaken: eigene → erledigt; Rechnung → 14 Tage weg, danach wieder; Leer → nie wieder
  const hak = (a, zeit) => A("aufgabe", { aid: a.aid, text: a.text, fuer: a.fuer, ...(a.auto ? { auto: true } : {}), erledigt: true }, zeit);
  const ein2 = [...ein, hak({ aid: "a-eigen-01", text: "Etiketten bestellen", fuer: ["Laurent"] }, T - TAG), hak(von("rechnung"), T - TAG), hak(von("leer"), T - TAG), hak(von("geliwwert"), T - 8 * TAG)];
  Y = L.rechne(ein2);
  S = L.aufgabenStand(Y, H, T);
  ist("Abgehakt: eigene, Rechnung und Leer weg; nicht geliefert nach 7 Tagen wieder da",
    ["a-eigen-01", von("rechnung").aid, von("leer").aid, von("geliwwert").aid].map(aid => S.op.some(a => a.aid === aid)), [false, false, false, true]);
  ist("… und als „nochmal“ markiert", S.op.find(a => a.aid === von("geliwwert").aid).nochmal, true);
  ist("Erledigt-Liste", S.erl.map(a => a.text).sort(), ["Etiketten bestellen", "Keen NEIPA méi do", "Rechnung maachen: Ferro Forum"]);
  S = L.aufgabenStand(Y, "2026-12-02", T + 15 * TAG);
  ist("Nach 15 Tagen: Rechnung wieder da, Leer nicht", [S.op.some(a => a.aid === von("rechnung").aid), S.op.some(a => a.typ === "leer")], [true, false]);
  // Neue Abfüllung → Leer kann neu kommen (andere aid)
  const nachAb = L.autoAufgaben(L.rechne([...ein2, A("abfuellung", { sorte: "NEIPA", n: 1 })]), H).find(a => a.typ === "leer");
  ist("Leer nach neuer Abfüllung: neue aid", nachAb && nachAb.aid !== von("leer").aid, true);
  // Bestellung ändern: lid bleibt, Aufgabe hängt weiter dran
  const l2b = A("livraison", { ...l2, id: undefined, datum: "2026-11-20", vorher: l2.id });
  const Y3 = L.rechne([...ein, A("storno", { ref: l2.id }), { ...l2b, id: "auf-l2b" }]);
  ist("Geänderte Bestellung behält lid", Y3.livraisons.find(x => x.id === "auf-l2b").lid, l2.id);
  ist("Gültig: Aufgabe ohne Text nein, weg ja", [L.gueltig({ id: "x", zeit: 1, art: "aufgabe", aid: "a-eigen-09", fuer: ["All"] }), L.gueltig({ id: "x", zeit: 1, art: "aufgabe", aid: "a-eigen-09", weg: true })], [false, true]);
  ist("Verlauf: Aufgabe", L.beschreibe(eig, Y), "✅ Aufgab: Etiketten bestellen · fir Laurent · bis 16.11.2026");
  const bl = L.exportBlaetter(Y, t => "x", H).find(b => b.name === "Ze maachen");
  ist("Excel: Ze maachen mit offenen und erledigten", [bl.zeilen.some(r => r[0] === "Malz kafen" && r[3] === "op"), bl.zeilen.some(r => r[0] === "Etiketten bestellen" && r[3] === "erleedegt" && r[4] === "Laurent")], [true, true]);
}

// ---------- Vorauszahlung an der Bestellung (vom Nutzer, Fassung h) ----------
{
  const H = "2026-11-17", T = Date.parse("2026-11-17T10:00:00Z");
  let z = T - 5 * 86400000, i = 0;
  const A = (art, x) => ({ id: "vor-" + String(++i).padStart(5, "0"), zeit: (z += 1000), art, durch: "Laurent", ...x });
  const ab = A("abfuellung", { sorte: "NEIPA", n: 100 });
  const L1 = A("livraison", { kunde: "TC Smash", kontakt: "Laurent", aus: "Lager", datum: "2026-11-20", posten: [{ sorte: "NEIPA", n: 24 }], betrag: 72, rechnung: true });
  const L2 = A("livraison", { kunde: "Barthel Steve", kontakt: "Jeff", aus: "Lager", datum: "2026-11-15", posten: [{ sorte: "NEIPA", n: 12 }], betrag: 36, rechnung: false });
  const z1 = A("zahlung", { ref: L1.id, vor: true, betrag: 72, wie: "wero" });
  const z2 = A("zahlung", { ref: L2.id, vor: true, betrag: 30, wie: "bar" });
  let ein = [ab, L1, L2, z1, z2];
  let Y = L.rechne(ein);
  const l = k => Y.livraisons.find(x => x.kunde === k);
  ist("Vorauszahlung: an der Bestellung", [l("TC Smash").vorbezahlt, l("TC Smash").vorWie, l("Barthel Steve").vorbezahlt], [72, ["wero"], 30]);
  ist("Vorauszahlung: sofort in der Kasse, je Art", [Y.kasse, Y.kasseNach], [102, { wero: 72, bar: 30 }]);
  ist("Vorauszahlung: nicht unter Ausstoend", [Y.offen, Y.kaeufer.length], [0, 0]);
  const auto = L.autoAufgaben(Y, H);
  const liw = auto.filter(a => a.typ === "liwweren");
  ist("Erinnerung: bezahlt, nach liwweren", liw.map(a => [a.text, a.sub, a.fuer[0], !!a.rot]), [
    ["Barthel Steve huet scho bezuelt — nach liwweren", "30 € Acompte per Bar · geplangt 15.11.", "Jeff", true],
    ["TC Smash huet scho bezuelt — nach liwweren", "72 € per WERO · geplangt 20.11.", "Laurent", false]]);
  ist("Lieferdatum vorbei + bezahlt: kein zweites „nach net als geliwwert markéiert“", auto.some(a => a.typ === "geliwwert"), false);
  ist("Verlauf: Virauszuelung", L.beschreibe(z1, Y), "💶 Virauszuelung 72 € per WERO: TC Smash");
  // Bestellung ändern: Zahlung bleibt (lid)
  const L1b = { ...A("livraison", { kunde: "TC Smash", kontakt: "Laurent", aus: "Lager", datum: "2026-11-21", posten: [{ sorte: "NEIPA", n: 24 }], betrag: 72, rechnung: true, vorher: L1.id }) };
  ein = [...ein, A("storno", { ref: L1.id }), L1b];
  Y = L.rechne(ein);
  ist("Geänderte Bestellung behält die Vorauszahlung", [l("TC Smash").vorbezahlt, Y.kasse], [72, 102]);
  // Liefern: angerechnet, Rest offen; Erinnerung weg
  const v1 = A("verkauf", { verkaeufer: "Laurent", kaeufer: "TC Smash", posten: [{ sorte: "NEIPA", n: 24 }], betrag: 72, aus: "Lager", liv: L1b.id });
  const v2 = A("verkauf", { verkaeufer: "Jeff", kaeufer: "Barthel Steve", posten: [{ sorte: "NEIPA", n: 12 }], betrag: 36, aus: "Lager", liv: L2.id });
  Y = L.rechne([...ein, v1, v2]);
  const vk = k => Y.verkaeufe.find(x => x.kaeufer === k);
  ist("Geliefert: Vorauszahlung angerechnet", [vk("TC Smash").offen, vk("TC Smash").wie, vk("Barthel Steve").offen, Y.offen, Y.kasse], [0, ["wero"], 6, 6, 102]);
  ist("Geliefert: Erinnerung weg", L.autoAufgaben(Y, H).some(a => a.typ === "liwweren"), false);
  // Liefertag (vom Nutzer, Fassung i): „Haut liwweren“, bei bezahlten stattdessen „nach liwweren“ mit „bis haut“
  {
    const L3 = A("livraison", { kunde: "Café Millen", kontakt: "Marc", aus: "Lager", datum: H, posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18, rechnung: false });
    const Yh = L.rechne([ab, L1, L2, z1, z2, L3]);
    const ah = L.autoAufgaben(Yh, H);
    ist("Haut liwweren: Text, für Kontakt, bis haut", ah.filter(a => a.typ === "haut").map(a => [a.text, a.sub, a.fuer[0], a.bis]), [["Haut liwweren: Café Millen", "6 × NEIPA · vum Lager", "Marc", H]]);
    const ah20 = L.autoAufgaben(Yh, "2026-11-20");
    ist("Liefertag einer bezahlten: keine zweite, „nach liwweren“ mit bis haut", [ah20.some(a => a.typ === "haut" && a.text.includes("TC Smash")), (ah20.find(a => a.typ === "liwweren" && a.text.startsWith("TC Smash")) || {}).bis], [false, "2026-11-20"]);
    ist("Am Tag davor noch nicht", L.autoAufgaben(Yh, "2026-11-16").some(a => a.typ === "haut"), false);
    ist("Am Tag danach: nach net als geliwwert markéiert statt Haut liwweren", L.autoAufgaben(Yh, "2026-11-18").filter(a => a.text.includes("Café Millen")).map(a => a.typ), ["geliwwert"]);
  }
  // Bestellung gelöscht: Geld fällt aus der Kasse
  Y = L.rechne([...ein, A("storno", { ref: L2.id })]);
  ist("Gelöscht: Vorauszahlung zählt nicht mehr", Y.kasse, 72);
  const bl = L.exportBlaetter(L.rechne([ab, L1, L2, z1, z2]), t => "x", H).find(b => b.name === "Bestellungen");
  ist("Excel: vor der Lieferung bezahlt", bl.zeilen.map(r => [r[1], r[8], r[9]]), [["Barthel Steve", "Acompte 30 €", "Bar"], ["TC Smash", "Jo (am Viraus)", "WERO"]]);
}

// ---------- „Jidderee muss“ (vom Nutzer, Fassung b) ----------
{
  let z = 5000, i = 0;
  const A = (art, x, durch = "Laurent") => ({ id: "jed-" + String(++i).padStart(5, "0"), zeit: (z += 1000), art, durch, ...x });
  const a1 = A("aufgabe", { aid: "a-jeder-001", text: "Etiketten opklewen", fuer: ["Laurent", "Jeff", "Marc"], jeder: true });
  const a2 = A("aufgabe", { aid: "a-jeder-002", text: "HACCP ënnerschreiwen", fuer: ["All"], jeder: true });
  const a3 = A("aufgabe", { aid: "a-eener-003", text: "Malz kafen", fuer: ["Laurent", "Jeff"] });
  let ein = [a1, a2, a3, A("aufhak", { aid: "a-jeder-001" }, "Jeff"), A("aufhak", { aid: "a-jeder-001" }, "Marc"), A("aufhak", { aid: "a-jeder-002" }, "Claude")];
  let Y = L.rechne(ein);
  const auf = aid => Y.aufgaben.find(a => a.aid === aid);
  ist("Jidderee: Stand je Person", [auf("a-jeder-001").gemacht.map(g => g.wer), auf("a-jeder-001").noetig, auf("a-jeder-001").erledigt], [["Jeff", "Marc"], ["Laurent", "Jeff", "Marc"], false]);
  ist("Jidderee bei All: alle Leute nötig", [auf("a-jeder-002").noetig.length, auf("a-jeder-002").gemacht.length], [4, 1]);
  ist("Just meng: weg für wer schon hat, da für wer noch muss", [L.aufFuerMich(auf("a-jeder-001"), "Jeff"), L.aufFuerMich(auf("a-jeder-001"), "Laurent")], [false, true]);
  // Gegenprobe: zurücknehmen, dann alle → erledigt
  ein = [...ein, A("aufhak", { aid: "a-jeder-001", an: false }, "Marc")];
  ist("Haken zurückgenommen", L.rechne(ein).aufgaben.find(a => a.aid === "a-jeder-001").gemacht.map(g => g.wer), ["Jeff"]);
  ein = [...ein, A("aufhak", { aid: "a-jeder-001" }, "Marc"), A("aufhak", { aid: "a-jeder-001" }, "Laurent")];
  Y = L.rechne(ein);
  const S = L.aufgabenStand(Y, "2026-11-18", z + 1000);
  ist("Alle haben abgehakt: erledigt, zuletzt Laurent", [auf("a-jeder-001").erledigt, auf("a-jeder-001").durch, S.erl.some(a => a.aid === "a-jeder-001"), S.op.some(a => a.aid === "a-jeder-002")], [true, "Laurent", true, true]);
  ist("Een eleng: unverändert", [auf("a-eener-003").jeder, auf("a-eener-003").gemacht], [undefined, undefined]);
  ist("Verlauf: Haken je Person", L.beschreibe(ein[3], Y), "☑️ Jeff huet ofgehaakt: Etiketten opklewen");
  ist("Gültig: Haken ohne aid nein", L.gueltig({ id: "x", zeit: 1, art: "aufhak", durch: "Jeff" }), false);
}

// ---------- Rechnungen (Fassung 20.11. b) ----------
{
  let z = Date.parse("2026-11-20T09:00:00Z"), i = 0;
  const R = (art, x, durch = "Laurent") => ({ id: "rch-" + String(++i).padStart(5, "0"), zeit: (z += 1000), art, durch, ...x });
  const ab = R("abfuellung", { sorte: "NEIPA", n: 100 });
  const v1 = R("verkauf", { verkaeufer: "Laurent", kaeufer: "Ferro", posten: [{ sorte: "NEIPA", n: 20 }, { sorte: "NEIPA Keg 20l", n: 1 }], betrag: 210, rechnung: true });
  const v2 = R("verkauf", { verkaeufer: "Jeff", kaeufer: "Café", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18 });
  let Y = L.rechne([ab, v1, v2]);
  ist("Wunsch: Haken beim Verkauf", [Y.vkNachId.get(v1.id).rechnungWunsch, Y.vkNachId.get(v2.id).rechnungWunsch], [true, false]);
  ist("Erste Nummer im Jahr", L.naechsteNr(Y, "2026-11-20"), "2026-001");
  ist("Zeilen: Preis aus dem Anteil, Fass als keg", L.rechnungZeilen(Y, Y.vkNachId.get(v1.id)).map(r => [r.menge, r.txt, r.preis, r.total]), [["20 btls.", "NEIPA", 3, 60], ["1 keg 20 l", "NEIPA", 150, 150]]);
  const r1 = R("rechnung", { ref: v1.id, nr: "2026-001", datum: "2026-11-20", adresse: "Ferro\nRue 1", frei: [{ n: 1, txt: "Transport", preis: 40 }] });
  const z1 = R("zahlung", { ref: v1.id, betrag: 100, wie: "bank" });
  Y = L.rechne([ab, v1, v2, r1, z1]);
  const V = Y.vkNachId.get(v1.id);
  ist("Freie Position erhöht Betrag, Umsatz, Offen", [V.betrag, V.ware, V.offen, Y.umsatz, Y.personen.Laurent.umsatz, Y.offen], [250, 210, 150, 268, 250, 168]);
  ist("Pro Bier nur der Bier-Betrag", L.proSorte(Y, "NEIPA").filter(x => x.kunde === "Ferro").reduce((a, x) => a + x.recetten, 0), 210);
  ist("Nächste Nummer", [L.naechsteNr(Y, "2026-12-01"), L.naechsteNr(Y, "2027-01-02")], ["2026-002", "2027-001"]);
  const D = L.rechnungDaten(Y, V, V.rech);
  ist("PDF-Daten: Total, bezahlt, Rescht, fällig, Adresse", [D.total, D.bezahlt, D.rest, D.faelligText, D.adresse, D.bezahltText, D.lieferLabel], [250, 100, 150, "20.12.2026", ["Ferro", "Rue 1"], "Déjà payé le 20.11.2026 (Iwwerweisung) — acompte", "Date de vente"]);
  ist("💡 Rechnung maachen nur für Café nicht, für Ferro gemacht → weg", L.autoAufgaben(Y, "2026-11-20").filter(a => a.typ === "rechnung").length, 0);
  ist("💡 nicht verschickt erst ab dem Tag danach", [L.autoAufgaben(Y, "2026-11-20").some(a => a.typ === "verschickt"), L.autoAufgaben(Y, "2026-11-21").filter(a => a.typ === "verschickt").map(a => a.text)], [false, ["Rechnung 2026-001 nach net verschéckt: Ferro"]]);
  const Y2 = L.rechne([ab, v1, v2, r1, z1, R("rversand", { ref: v1.id })]);
  ist("verschickt → 💡 weg", L.autoAufgaben(Y2, "2026-11-21").some(a => a.typ === "verschickt"), false);
  ist("Erënneren mit Rechnung: ab Rechnungsdatum, mit Nummer", [L.autoAufgaben(Y2, "2026-12-19").some(a => a.typ === "erinnern" && a.text.startsWith("Ferro")), L.autoAufgaben(Y2, "2026-12-25").filter(a => a.typ === "erinnern" && a.text.startsWith("Ferro")).map(a => a.sub)],
    [false, ["Rechnung 2026-001 · zënter 5 Deeg iwwer d'Frist"]]);
  // Ändern behält die Nummer; gelöschter Verkauf gibt seine Nummer nicht frei
  const r2 = R("rechnung", { ref: v1.id, nr: "2026-001", datum: "2026-11-20", adresse: "Ferro", frei: [] });
  Y = L.rechne([ab, v1, v2, r1, z1, r2, R("storno", { ref: v1.id })]);
  ist("Storno: Nummer bleibt vergeben", [Y.rechnungen.length, L.naechsteNr(Y, "2026-11-22")], [0, "2026-002"]);
  // Buchhaltung: Rechnung selbst gelöscht (Verkauf bleibt) = storniert; neue Rechnung für denselben Verkauf = neue Nummer, gilt
  { const r3 = R("rechnung", { ref: v2.id, nr: "2026-003", datum: "2026-11-21", adresse: "Café" });
    const s3 = R("storno", { ref: r3.id });
    const r4 = R("rechnung", { ref: v2.id, nr: "2026-004", datum: "2026-11-21", adresse: "Café" });
    const Yb = L.rechne([ab, v1, v2, r1, z1, r3, s3, r4]);
    const Rb = L.buchDaten(Yb, { von: "2026-01-01", bis: "2026-12-31", bier: "", wie: "", verk: "", kunde: "", status: "" }).rechnungen;
    ist("Buchhaltung: gelöschte Rechnung storniert, neue gilt", Rb.map(r => [r.nr, r.storniert]), [["2026-001", false], ["2026-003", true], ["2026-004", false]]); }
  ist("Gültig: falsche Nummer nein, ohne Nummer ja", [L.gueltig({ ...r1, nr: "26-1" }), L.gueltig({ id: "x", zeit: 1, art: "rechnung", ref: "a" })], [false, true]);
  // Eigener Stückpreis (Fassung d): genau auf der Rechnung, Anteil pro Bier danach gewichtet
  const v3 = R("verkauf", { verkaeufer: "Laurent", kaeufer: "Weber", posten: [{ sorte: "NEIPA", n: 12, preis: 2.5 }, { sorte: "NEIPA Keg 20l", n: 1 }], betrag: 180 });
  const Y3 = L.rechne([ab, v3]), V3 = Y3.vkNachId.get(v3.id);
  ist("Eigener Preis: Zeilen genau", L.rechnungZeilen(Y3, V3).map(r => [r.preis, r.total]), [[2.5, 30], [150, 150]]);
  ist("Eigener Preis: Anteil", L.anteil(Y3.cfg, v3.posten, 180, v3.posten[0]), 30);
  ist("Gültig: Preis negativ nein", L.gueltig({ ...v3, posten: [{ sorte: "NEIPA", n: 1, preis: -1 }] }), false);
  ist("Text mit Preis", L.postenText(v3.posten), "12 × NEIPA à 2,50 €, 1 × NEIPA (Fass 20 l)");
  ist("Verlauf", [L.beschreibe(r1, L.rechne([ab, v1, r1])), L.beschreibe(r2, L.rechne([ab, v1, r1, r2]))], ["🧾 Rechnung 2026-001 gemaach: Ferro · 250 €", "🧾 Rechnung 2026-001 geännert: Ferro · 210 €"]);
}

// ---------- Überweisung angekündigt → bestätigt (vom Nutzer, 22.11.) ----------
{
  let z = Date.parse("2026-11-01T09:00:00Z"), i = 0;
  const U = (art, x) => ({ id: "uw-" + String(++i).padStart(5, "0"), zeit: (z += 1000), art, durch: "Jeff", ...x });
  const ab = U("abfuellung", { sorte: "NEIPA", n: 50 });
  const v = U("verkauf", { verkaeufer: "Jeff", kaeufer: "Hoffmann", posten: [{ sorte: "NEIPA", n: 10 }], betrag: 30 });
  const zw = U("zahlung", { ref: v.id, betrag: 30, wie: "bank", wart: true });
  let Y = L.rechne([ab, v, zw]);
  ist("Angekündigt: nicht bezahlt, nicht in der Kasse, wartend", [Y.vkNachId.get(v.id).offen, Y.kasse, Y.wartend.length], [30, 0, 1]);
  ist("💡 erst nach 7 Tagen, für den Verkäufer", [L.autoAufgaben(Y, "2026-11-07").some(a => a.typ === "iwwerweisung"), L.autoAufgaben(Y, "2026-11-08").filter(a => a.typ === "iwwerweisung").map(a => [a.text, a.fuer])],
    [false, [["Iwwerweisung vu Hoffmann (30 €) kucken — ukomm?", ["Jeff"]]]]);
  const F = { von: "2026-01-01", bis: "2026-12-31", bier: "", wie: "", verk: "", kunde: "", status: "" };
  ist("Buchhaltung: angekündigt nicht im Total", L.buchDaten(Y, F).resume.agaangen, 0);
  const b = U("zbest", { ref: zw.id, datum: "2026-11-05" });
  Y = L.rechne([ab, v, zw, b]);
  ist("Bestätigt: bezahlt, Kasse, nichts mehr wartend, kein 💡", [Y.vkNachId.get(v.id).offen, Y.kasse, Y.wartend.length, L.autoAufgaben(Y, "2026-11-20").some(a => a.typ === "iwwerweisung")], [0, 30, 0, false]);
  const D = L.buchDaten(Y, F);
  ist("Buchhaltung: Zahltag = Tag laut Kontoauszug", [D.resume.agaangen, D.zahlungen[0].datum], [30, "2026-11-05"]);
  ist("Ausstoend am 4.11. noch offen, am 5.11. nicht", [L.buchDaten(Y, { ...F, bis: "2026-11-04" }).ausstoend.length, L.buchDaten(Y, { ...F, bis: "2026-11-05" }).ausstoend.length], [1, 0]);
  ist("Alte Überweisung ohne wart zählt sofort", L.rechne([ab, v, U("zahlung", { ref: v.id, betrag: 30, wie: "bank" })]).kasse, 30);
  ist("Verlauf: Abgang mit Bemerkung", L.beschreibe(U("abgang", { sorte: "NEIPA", n: 2, wer: "Jeff", grund: "verschenkt", notiz: "Carlo" }), Y), "🗑️ 2 × NEIPA beim Jeff: verschenkt / Prouf — Carlo");
  ist("Verlauf", [L.beschreibe(zw, Y), L.beschreibe(b, Y)], ["🏦 Iwwerweisung ugekënnegt: 30 € · Hoffmann (beim Jeff)", "✓ Iwwerweisung ukomm: 30 € den 5.11.2026 · Hoffmann"]);
}

// Präis nodréiglech änneren (vom Nutzer, 02.12.2026)
{
  const basis = [E("abfuellung", { sorte: "NEIPA", n: 50 }), E("abfuellung", { sorte: "Brown Porter", n: 20 })];
  const v = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Ferro", posten: [{ sorte: "NEIPA", n: 10 }, { sorte: "Brown Porter", n: 4 }], betrag: 42 });
  const p1 = E("preis", { ref: v.id, posten: [{ sorte: "NEIPA", n: 10, preis: 2.5 }, { sorte: "Brown Porter", n: 4, preis: 3 }], betrag: 37, vorher: 42 });
  ist("preis: gültig", L.gueltig(p1), true);
  ist("preis: ohne Stückpreis ungültig", L.gueltig({ ...p1, posten: [{ sorte: "NEIPA", n: 10 }] }), false);
  let Y = L.rechne([...basis, v, p1]); const vv = Y.verkaeufe[0];
  ist("neuer Betrag, Offen, Umsatz, Bestand unverändert", [vv.betrag, vv.ware, vv.offen, Y.personen.Jeff.umsatz, Y.offen, vv.preisAlt], [37, 37, 37, 37, 37, 42]);
  const p2 = E("preis", { ref: v.id, posten: [{ sorte: "NEIPA", n: 10, preis: 2 }, { sorte: "Brown Porter", n: 4, preis: 3 }], betrag: 32, vorher: 37 });
  ist("neueste Korrektur gilt", L.rechne([...basis, v, p1, p2]).verkaeufe[0].betrag, 32);
  ist("Korrektur gelöscht → vorige", L.rechne([...basis, v, p1, p2, E("storno", { ref: p2.id })]).verkaeufe[0].betrag, 37);
  const falsch = E("preis", { ref: v.id, posten: [{ sorte: "NEIPA", n: 9, preis: 2 }, { sorte: "Brown Porter", n: 4, preis: 3 }], betrag: 30 });
  ist("andere Menge: ignoriert", L.rechne([...basis, v, falsch]).verkaeufe[0].betrag, 42);
  const z = E("zahlung", { ref: v.id, betrag: 37, wie: "bar" });
  ist("danach bezahlt: offen 0", L.rechne([...basis, v, p1, z]).verkaeufe[0].offen, 0);
  const zw = E("zahlung", { ref: v.id, betrag: 20, wie: "bank", wart: true }), zb = E("zbest", { ref: zw.id, datum: "2026-11-28" }), zbar = E("zahlung", { ref: v.id, betrag: 17, wie: "bar", datum: "2026-11-20" });
  ist("Zahltage: Überweisung = Tag ukomm, Bar = Zahltag", L.rechne([...basis, v, p1, zw, zb, zbar]).verkaeufe[0].zahlTage.sort(), ["2026-11-20", "2026-11-28"]);
  ist("Zahltage: angekündigt zählt nicht", L.rechne([...basis, v, zw]).verkaeufe[0].zahlTage, undefined);
  ist("Verlauf-Text", L.beschreibe(p1, Y), "💶 Präis geännert: Ferro · 10 × NEIPA à 2,50 €, 4 × Brown Porter à 3 € · 42 € → 37 €");
}
// Rechnung vor der Lieferung (vom Nutzer, 03.12.2026): an der geplanten Bestellung (ref = lid), beim Liefern am Verkauf, gleiche Nummer
{
  const basis = [E("abfuellung", { sorte: "NEIPA", n: 50 })];
  const l1 = E("livraison", { kunde: "Amicale", kontakt: "Jeff", aus: "Lager", datum: "2026-12-10", posten: [{ sorte: "NEIPA", n: 12 }], betrag: 36, rechnung: true });
  const vz = E("zahlung", { ref: l1.id, vor: true, betrag: 10, wie: "bar", datum: "2026-12-04" });
  const r1 = E("rechnung", { ref: l1.id, nr: "2026-050", datum: "2026-12-05", adresse: "Amicale" });
  let Y = L.rechne([...basis, l1, vz, r1]); const P = Y.livraisons[0].rechP;
  ist("geplant: Rechnung am Pseudo-Verkauf, bezahlt/offen aus Vorauszahlung, in Z.rechnungen", [P.rech.nr, P.bezahlt, P.offen, P.zahlTage, Y.rechnungen.map(v => v.rech.nr), Y.verkaeufe.length], ["2026-050", 10, 26, ["2026-12-04"], ["2026-050"], 0]);
  const l2 = E("livraison", { ...l1, id: undefined, posten: [{ sorte: "NEIPA", n: 15 }], betrag: 45, vorher: l1.id }); delete l2.id; l2.id = "id-l2x";
  Y = L.rechne([...basis, l1, vz, r1, E("storno", { ref: l1.id }), l2]);
  ist("Bestellung geändert: Rechnung bleibt (lid), neuer Betrag", [Y.livraisons[0].rechP.rech.nr, Y.livraisons[0].rechP.betrag], ["2026-050", 45]);
  const v = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Amicale", posten: [{ sorte: "NEIPA", n: 15 }], betrag: 45, aus: "Lager", liv: "id-l2x" });
  Y = L.rechne([...basis, l1, vz, r1, E("storno", { ref: l1.id }), l2, v]);
  const vv = Y.verkaeufe[0];
  ist("geliefert: dieselbe Rechnung am Verkauf, keine offene „Rechnung maachen“", [vv.rech && vv.rech.nr, vv.rechnungGemacht, Y.rechnungen.length, vv.bezahlt], ["2026-050", true, 1, 10]);
  ist("Verlauf: Rechnung an Bestellung nennt den Client (nicht „undefined“)", L.beschreibe(r1, Y), "🧾 Rechnung 2026-050 gemaach: Amicale · 45 €");
  ist("Verlauf: auch wenn die Bestellung gelöscht ist", L.beschreibe(r1, L.rechne([...basis, l1, r1, E("storno", { ref: l1.id })])), "🧾 Rechnung 2026-050 gemaach: Amicale · 36 €");
  ist("Buchhaltung: Rechnung nicht storniert", L.buchDaten(Y, { von: "2026-01-01", bis: "2026-12-31", bier: "", wie: "", verk: "", kunde: "", status: "" }).rechnungen.map(r => [r.nr, r.storniert]), [["2026-050", false]]);
}
// Op den Konto (vom Nutzer, 30.11.2026): WERO/Bar, ab dem Stichtag (30.11.2026) eingetragen, bei dem, der einträgt, bis zur Weitergabe
{
  const basis = [E("abfuellung", { sorte: "NEIPA", n: 50 })];
  const v1 = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Colbach", posten: [{ sorte: "NEIPA", n: 20 }], betrag: 60 });
  const v2 = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Scheuer", posten: [{ sorte: "NEIPA", n: 4 }], betrag: 12 });
  const v3 = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Alt", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6 });
  const v4 = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Karte", posten: [{ sorte: "NEIPA", n: 2 }], betrag: 6 });
  const nach = Date.parse("2026-12-07T10:00:00Z");
  const z1 = { ...E("zahlung", { ref: v1.id, betrag: 60, wie: "wero", datum: "2026-12-05" }), durch: "Jeff", zeit: nach };
  const z2 = { ...E("zahlung", { ref: v2.id, betrag: 12, wie: "bar", datum: "2026-12-06" }), durch: "Marc", zeit: nach + 1000 };
  const z3 = E("zahlung", { ref: v3.id, betrag: 6, wie: "wero", datum: "2026-12-06" }); /* vor dem Stichtag eingetragen (zeit 1970) → gilt als weitergegeben, auch mit späterem Zahltag */
  const z5 = { ...E("zahlung", { ref: v3.id, betrag: 0.5, wie: "bar", datum: "2026-11-20" }), zeit: Date.parse("2026-11-30T08:00:00Z") }; /* heute eingetragen, alter Zahltag → offen */
  const z4 = E("zahlung", { ref: v4.id, betrag: 6, wie: "sumup", datum: "2026-12-05" });
  ist("heute eingetragen mit altem Zahltag: offen", L.rechne([...basis, v3, z5]).kontoOffen.map(O => O.betrag), [0.5]);
  const ein = [...basis, v1, v2, v3, v4, z1, z2, z3, z4];
  let Y = L.rechne(ein);
  ist("offen: WERO bei Jeff, Bar bei Marc; vor dem Stichtag und SumUp nicht", Y.kontoOffen.map(O => [O.wem, O.wer, O.betrag]), [["Colbach", "Jeff", 60], ["Scheuer", "Marc", 12]]);
  ist("Spalte: offen / vor Stichtag / direkt", [L.kontoText(Y, z1), L.kontoText(Y, z3), L.kontoText(Y, z4)], ["nach beim Jeff", "virum Stichdag", "direkt"]);
  const ab = { ...E("kontoabgabe", { zahlungen: [z1.id], betrag: 60, datum: "2026-12-10" }), durch: "Jeff", zeit: nach + 5000 };
  ist("Weitergabe gültig, leer nicht", [L.gueltig(ab), L.gueltig({ ...ab, zahlungen: [] }), L.gueltig({ ...ab, betrag: 0 })], [true, false, false]);
  Y = L.rechne([...ein, ab]);
  ist("nach der Weitergabe: nur noch Marc offen, Spalte mit Datum und wer", [Y.kontoOffen.map(O => O.wer), L.kontoText(Y, z1), Y.kontoAbgaben.length], [["Marc"], "10.12.2026 vum Jeff", 1]);
  ist("Kasse unverändert (Weitergabe ist kein Geld rein)", Y.kasse, 84);
  ist("Verlauf", L.beschreibe(ab, Y), "🏦 Op den Konto iwwerwisen: 60 € den 10.12.2026 · Colbach");
  Y = L.rechne([...ein, ab, E("storno", { ref: ab.id })]);
  ist("Weitergabe gelöscht: wieder offen", Y.kontoOffen.map(O => O.wer), ["Jeff", "Marc"]);
  const auf = L.autoAufgaben(L.rechne(ein), "2026-12-21").filter(a => a.typ === "konto");
  ist("💡 ab 14 Tagen: Jeff (seit 5.12.) und Marc (seit 6.12.), je für sich", auf.map(a => [a.fuer[0], a.text]), [["Jeff", "60 € nach op den Konto iwwerweisen"], ["Marc", "12 € nach op den Konto iwwerweisen"]]);
  ist("💡 vor 14 Tagen nicht", L.autoAufgaben(L.rechne(ein), "2026-12-15").filter(a => a.typ === "konto").length, 0);
}

// Drénkgeld (vom Nutzer, 29.11.2026): Bestellung 54 €, Client zahlt 60 € — 6 € Drénkgeld
{
  const bL = E("livraison", { kunde: "Colbach", kontakt: "Jeff", aus: "Lager", datum: "2026-12-01", posten: [{ sorte: "NEIPA", n: 18 }], betrag: 54, rechnung: false });
  const basis = [E("abfuellung", { sorte: "NEIPA", n: 50 }), bL];
  const Y0 = L.rechne(basis), lid = Y0.livraisons[0].lid;
  const z = E("zahlung", { ref: lid, vor: true, betrag: 60, tip: 6, wie: "bar" });
  ist("Drénkgeld gültig, mehr als der Betrag nicht", [L.gueltig(z), L.gueltig({ ...z, tip: 60 }), L.gueltig({ ...z, tip: -1 })], [true, false, false]);
  const Y = L.rechne([...basis, z]);
  ist("Vorauszahlung: 54 bezahlt, 6 Drénkgeld, Kasse 60", [Y.livraisons[0].vorbezahlt, Y.livraisons[0].vorTip, Y.kasse, Y.trinkgeld], [54, 6, 60, 6]);
  ist("Verlauf nennt das Drénkgeld", L.beschreibe(z, Y), "💶 Virauszuelung 60 € per Bar (dovun 6 € Drénkgeld): Colbach");
  const v = E("verkauf", { verkaeufer: "Jeff", kaeufer: "Paul", posten: [{ sorte: "NEIPA", n: 4 }], betrag: 12 });
  const Y2 = L.rechne([...basis, v, E("zahlung", { ref: v.id, betrag: 15, tip: 3, wie: "wero" })]);
  const vv = Y2.verkaeufe.find(x => x.id === v.id);
  // Überweisung mit Drénkgeld: erst nach „Ukomm“ in der Kasse, dann 54 + 6 (vom Nutzer, 29.11.: Colbach 60 € per Überweisung)
  const zw = E("zahlung", { ref: lid, vor: true, betrag: 60, tip: 6, wie: "bank", wart: true });
  const Yw = L.rechne([...basis, zw]);
  ist("angekündigt: noch nicht bezahlt, nicht in der Kasse", [Yw.livraisons[0].vorbezahlt, Yw.kasse, Yw.trinkgeld], [0, 0, 0]);
  const Yb = L.rechne([...basis, zw, E("zbest", { ref: zw.id })]);
  ist("nach Ukomm: 54 bezahlt, 6 Drénkgeld, Kasse 60", [Yb.livraisons[0].vorbezahlt, Yb.livraisons[0].vorTip, Yb.kasse, Yb.trinkgeld], [54, 6, 60, 6]);
  ist("Verkauf: bezahlt 12, offen 0, Drénkgeld 3, Umsatz 12", [vv.bezahlt, vv.offen, vv.tip, Y2.personen.Jeff.umsatz, Y2.kasse], [12, 0, 3, 12, 15]);
}

// Fehlendes für Bestellungen ist beim Lager vorgemerkt (vom Nutzer, Fassung 25.11. a)
{
  const basis = [E("abfuellung", { sorte: "NEIPA", n: 154 }), E("bewegung", { sorte: "NEIPA", n: 10, von: "Lager", an: "Jeff" })];
  const best = n => E("livraison", { kunde: "X", kontakt: "Jeff", aus: "Jeff", datum: "2026-12-01", posten: [{ sorte: "NEIPA", n }], betrag: 3 * n, rechnung: false });
  const stand = Y => [L.frei(Y, "Jeff", "NEIPA"), L.reserviertBei(Y, "Jeff", "NEIPA"), L.vomLagerBei(Y, "Jeff", "NEIPA"), L.frei(Y, "Lager", "NEIPA"), L.fuerAndereBei(Y, "NEIPA")];
  ist("hat 10, braucht 9: fräi 1, 🚚 9, nichts vom Lager", stand(L.rechne([...basis, best(9)])), [1, 9, 0, 144, 0]);
  ist("hat 10, braucht 12: fräi 0, 🚚 10, 📦 2; Lager fräi 142", stand(L.rechne([...basis, best(12)])), [0, 10, 2, 142, 2]);
  const Y = L.rechne([...basis, best(12)]);
  ist("Lager: Verkauf über fräi warnt mit belegt", L.zuWenig(Y, "Lager", [{ sorte: "NEIPA", n: 143 }]).map(p => [p.frei, p.res]), [[142, 2]]);
  ist("Lager: genau fräi warnt nicht", L.zuWenig(Y, "Lager", [{ sorte: "NEIPA", n: 142 }]).length, 0);
  ist("Bedarf bleibt vollständig (für den gelben Kasten)", Y.bedarf.Jeff.NEIPA, 12);
  const Y2 = L.rechne([...basis, best(12), E("bewegung", { sorte: "NEIPA", n: 2, von: "Lager", an: "Jeff" })]);
  ist("Jeff holt sich 2: Vormerkung beim Lager weg", stand(Y2), [0, 12, 0, 142, 0]);
  const Y3 = L.rechne([...basis, best(54), E("livraison", { kunde: "Y", kontakt: "Marc", aus: "Marc", datum: "2026-12-02", posten: [{ sorte: "NEIPA", n: 6 }], betrag: 18, rechnung: false })]);
  ist("zwei Leute: Lager fräi 144 − 44 − 6 = 94, für andere 50", [L.frei(Y3, "Lager", "NEIPA"), L.fuerAndereBei(Y3, "NEIPA")], [94, 50]);
  const Y4 = L.rechne([...basis, E("livraison", { kunde: "Z", kontakt: "Jeff", aus: "Lager", datum: "2026-12-01", posten: [{ sorte: "NEIPA", n: 200 }], betrag: 600, rechnung: false })]);
  ist("Bestellung aus dem Lager: Lager reserviert alles, darf rot werden", [L.reserviertBei(Y4, "Lager", "NEIPA"), L.frei(Y4, "Lager", "NEIPA")], [200, -56]);
}

console.log(fehler ? `${fehler} von ${n} Prüfungen fehlgeschlagen` : `Alle ${n} Prüfungen bestanden`);
process.exit(fehler ? 1 : 0);
