// Render Shell, from the project root:
//   node scripts/aif-shopify-prp.mjs           (local read-only status)
//   node scripts/aif-shopify-prp.mjs --apply   (current mapped PRPs only)
import pg from "pg";
import { aifShopifyPrpEnabled, aifShopifyPrpStatus, processAifShopifyPrpSyncBatch } from "../api/lib/aifShopifyPrp.js";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--apply")) {
  console.error("Használat: node scripts/aif-shopify-prp.mjs [--apply]");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("A DATABASE_URL nincs beállítva.");
  process.exit(1);
}

const pool = new pg.Pool({connectionString:process.env.DATABASE_URL, max:3, connectionTimeoutMillis:5000, query_timeout:15000});
try {
  const write = args[0] === "--apply";
  console.log("Shopify PRP szinkron:", aifShopifyPrpEnabled() ? "engedélyezve" : "kikapcsolva");
  if (write) {
    if (!aifShopifyPrpEnabled()) throw Error("A SHOPIFY_SYNC_ENABLED vagy SHOPIFY_PRP_SYNC_ENABLED tiltja a szinkront.");
    // Bound a manual pass even when new items are arriving continuously.
    for (let n = 0; n < 200; n++) {
      const result = await processAifShopifyPrpSyncBatch(pool);
      if (result.waitingForSchema) throw Error("A PRP vagy a Shopify párosítás sémája még nem érhető el.");
      if (result.lockSkipped) {
        console.log("A Shopify feldolgozó foglalt, a függő tételek megmaradtak. Később újraindítható.");
        break;
      }
      if (!result.processed) break;
      console.log("Feldolgozás", result);
      if (result.retry || result.blocked) process.exitCode = 1;
      if (result.processed < 25) break;
    }
  } else console.log("Csak olvasás, a helyi adatok alapján.");
  const report = await aifShopifyPrpStatus(pool);
  if (!report.counts) console.log("A séma még nem teljes.",report.tables);
  else {
    console.table([report.counts]);
    if (report.states) console.table(report.states);
    else console.log("A PRP feldolgozó még nem indult el.");
    if (report.errors?.length) console.table(report.errors);
  }
} catch (error) {
  console.error("PRP ellenőrzés:",error.message);
  process.exitCode = 1;
} finally { await pool.end(); }
