// Read-only: node scripts/aif-prp-sizes.mjs 4FWAW26TFTRF1468
// Opt in:    node scripts/aif-prp-sizes.mjs --apply 4FWAW26TFTRF1468 479.90
import pg from "pg";
import { parsePrpRon } from "../api/lib/aifPrp.js";
import { prpIdsByProductCode,loadPrpSizes,planPrpSizes,writePrpFills } from "../api/lib/aifPrpSizes.js";
import { trustedColorName } from "../api/lib/aifShopifyColorSource.js";

import { inspectAifShopifyPrp, syncAifPrpIds } from "../api/lib/aifShopifyPrp.js";

async function checkShopify(db,ids,expected,apply) {
  if (apply) {
    const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:7000});
    try {
      const result=await syncAifPrpIds(pool,ids,expected);
      console.log("Shopify · elküldve:",result.set,"· már egyezett:",result.equal,
        "· blokkolva:",result.blocked,"· újrapróbálás:",result.retry);
      if (result.deferred) console.warn("A szinkron foglalt vagy le van tiltva. Ellenőrizd újra később.");
    } finally { await pool.end(); }
  }
  const rows=await inspectAifShopifyPrp(db,ids);
  console.table(rows);
  if (apply && rows.some(r=>r.AllIn_PRP!=null && r.állapot!=="Egyezik")) {
    console.error("Van még ellenőrizendő Shopify-méret. A raktári mentés már megtörtént.");
    process.exitCode=2;
  }
}

const args=process.argv.slice(2);
const apply=args[0]==="--apply";
const code=String(args[apply ? 1 : 0]||"").trim();
const expected=parsePrpRon(args[2]);
const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:7000});
try {
  if (!code || code.startsWith("--") || args.length!==(apply ? 3 : 1) || (apply && !expected))
    throw new Error("Használat: node scripts/aif-prp-sizes.mjs TERMÉKKÓD   vagy   --apply TERMÉKKÓD PRP");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL nincs beállítva.");
  await db.connect();
  await db.query(apply ? "BEGIN ISOLATION LEVEL SERIALIZABLE" : "BEGIN READ ONLY");
  await db.query("SET LOCAL lock_timeout='5s'");
  await db.query("SET LOCAL statement_timeout='20s'");
  const ids=await prpIdsByProductCode(db,code);
  if (!ids.length) throw new Error("Nem található aktív variáns a megadott termékkódra.");
  const all=await loadPrpSizes(db,ids,apply);
  const items=all.filter(row=>ids.includes(row.id));
  const {fills,skipped}=planPrpSizes(all,ids);
  console.log(code,apply ? "· hiányzó PRP-k kitöltése":"· csak olvasás");
  console.table(items.map(v=>({
    termék:v.title,kód:v.product_code,szín:trustedColorName(v)||v.color,színkód:v.color_code,
    méret:v.size,vonalkód:v.barcode,eladási_ár:v.sell,PRP:v.prpRon,
    kitöltendő:fills.find(f=>f.id===v.id)?.next ?? (v.cleared && v.prpRon==null ? "kézzel törölve":"—")
  })));
  for (const reason of skipped) console.log("Kihagyva:",reason);
  if (apply) {
    const unique = field=>new Set(items.map(i=>String(field(i)||"").trim().toLowerCase())).size===1;
    if (items.length!==ids.length || skipped.length || !unique(r=>r.model_id) || !unique(r=>r.product_code) ||
        !unique(r=>r.sell) || items.some(r=>r.ambiguous) ||
        !items.some(r=>r.prpRon===expected) || items.some(r=>r.prpRon!=null && r.prpRon!==expected) || !unique(r=>r.color_code) ||
        !unique(r=>trustedColorName(r)||r.color) || fills.some(f=>!ids.includes(f.id) || f.next!==expected))
      throw new Error("Hiányzó vagy eltérő raktári PRP, illetve bizonytalan termékcsoport. Nem történt módosítás.");
    const saved=await writePrpFills(db,fills);
    const check=await loadPrpSizes(db,ids);
    if (!saved.every(s=>check.some(r=>r.id===s.variantId && r.prpRon===expected)))
      throw new Error("A mentés visszaellenőrzése sikertelen.");
    await db.query("COMMIT");
    console.log("Visszaellenőrzött új PRP:",saved.length,"méret ·",expected.toFixed(2),"RON");
  } else {
    await db.query("ROLLBACK");
    console.log("Kitölthető méretek:",fills.length,"· Nem történt módosítás.");
  }
  try {
    await checkShopify(db,ids,expected,apply);
  } catch (e) {
    console.error("Shopify-ellenőrzés sikertelen.",apply ? "A helyi mentés megtörtént.":"",e.message);
    process.exitCode=2;
  }
} catch (error) {
  await db.query("ROLLBACK").catch(()=>{});
  console.error("PRP:",error.message);
  process.exitCode=1;
} finally { await db.end(); }
