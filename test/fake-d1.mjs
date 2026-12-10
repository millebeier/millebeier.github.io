// Nachgebaute D1 für die Tests: Tabellen eintraege und teile, nur die Befehle, die worker.js benutzt.
export function fakeD1() {
  const rows = new Map(), teile = new Map();
  const stmt = sql => ({
    sql, args: [],
    bind(...a) { return { ...this, args: a }; },
    async run() {
      if (sql.startsWith("INSERT OR IGNORE INTO eintraege")) { const [id, zeit, daten, angekommen] = this.args; if (!rows.has(id)) rows.set(id, { id, zeit, daten, angekommen }); }
      else if (sql.startsWith("INSERT OR REPLACE INTO teile")) { const [fid, nr, daten] = this.args; teile.set(fid + "#" + nr, daten); }
      return {};
    },
    async all() {
      /* „nur Neues“ (10.12.2026): mit Index liest D1 nur die passenden Zeilen — gelesen zählt mit wie Cloudflares rows_read */
      if (sql.includes("WHERE angekommen >")) { const r = [...rows.values()].filter(x => x.angekommen > this.args[0]).sort((a, b) => a.angekommen - b.angekommen); db.gelesen += r.length; return { results: r }; }
      db.gelesen += rows.size;
      return { results: [...rows.values()].sort((a, b) => a.zeit - b.zeit || (a.id < b.id ? -1 : 1)) }; },
    async first() {
      if (sql.includes("MAX(angekommen)")) { db.gelesen += 1; return { m: Math.max(0, ...[...rows.values()].map(x => x.angekommen || 0)) || null }; }
      const [fid, nr] = this.args; const d = teile.get(fid + "#" + nr); return d == null ? null : { daten: d }; },
  });
  const db = { rows, teile, gelesen: 0, prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };
  return db;
}
