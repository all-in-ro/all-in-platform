// No arguments = local status. Barcode only = compare with live Shopify.
// --apply BARCODE = guarded update of a single unambiguous product color.
import pg from "pg";
import { aifColorByBarcode, aifColorStatus, aifColorSyncEnabled } from "../api/lib/aifShopifyColorSync.js";

const args=process.argv.slice(2);
const apply=args[0]==="--apply";
const barcode=args[apply ? 1 : 0];
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:5000,query_timeout:15000});
try {
  if (args.length && (args.length!==(apply ? 2 : 1) || !/^\d{8,14}$/.test(barcode)))
    throw new Error("Használat: node scripts/aif-shopify-colors.mjs [--apply] [VONALKÓD]");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL nincs beállítva.");
  console.log("Színszinkron:",aifColorSyncEnabled() ? "engedélyezve":"kikapcsolva",
    apply ? "· egyedi frissítés":"· csak olvasás");
  if (barcode) {
    const r=await aifColorByBarcode(pool,barcode,apply);
    const v=r.local;
    console.table([{vonalkód:barcode,színkód:v.color_code,korábbi_név:v.color_name,
      színtörzs:v.name_ro,színminta:v.hex,Shopify:r.shopify?.join(", ") || r.handle || "—"}]);
    if (r.colors?.length) console.table(r.colors.map(c=>({Shopify:c.before,AllIn:c.name,HEX:c.hex,méretek:c.members})));
    console.log("Állapot:",r.status,"· Színnév-változás:",r.renamed??0,"· Színminta-frissítés:",r.palette?"igen":"nem");
    for (const reason of r.skipped || []) console.log("Kihagyva:",reason);
    if (r.error) throw new Error(r.error);
    if (apply && !["ok","changed"].includes(r.status)) process.exitCode=1;
  } else {
    const r=await aifColorStatus(pool);
    console.table([r.counts]);
    if (!r.ready) console.log("Az automatikus színellenőrzés még nem indult el.");
    if (r.states?.length) console.table(r.states);
    if (r.recent?.length) console.table(r.recent);
  }
} catch(error) {
  console.error("Színellenőrzés:",error.message);
  process.exitCode=1;
} finally { await pool.end(); }
