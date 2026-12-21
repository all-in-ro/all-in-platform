// Egyszeri, megismételhető pontosítás a fénykép alapján ellenőrzött 4F felsőhöz.
// A többi aláöltözet besorolása változatlan. Alapesetben csak olvas.
import pg from "pg";
import { isDeepStrictEqual as same } from "node:util";
import { setTimeout as wait } from "node:timers/promises";
import { acquireAifShopifyProcessLock, getAifShopifyPublicConfig, shopifyGraphql } from "../api/lib/aifShopify.js";
import { resolveAifShopifyClassification as classify } from "../api/lib/aifShopifyClassification.js";

const code = "4f:4fwaw26ubruf132";
const id = "gid://shopify/Product/11791715107143";
const oldCategory = "gid://shopify/TaxonomyCategory/aa-1-4";
const target = "gid://shopify/TaxonomyCategory/aa-1-1-2-4";
const path = "Apparel & Accessories > Clothing > Activewear > Activewear Tops > Base Layer Tops";
const type = "Lenjerie de corp", source = "LENJERIE DE CORP", refined = "Bluză termică";
const expected = [
  ["S","5905700206149","56536644813127"],
  ["M","5905700206132","56536644780359"],
  ["L","5905700206255","56536644747591"]
];
const query = `query F132($id:ID!, $target:ID!) {
  shop { primaryDomain { host } }
  product(id:$id) {
    id handle vendor status updatedAt title productType category { id fullName }
    variants(first:4) { pageInfo { hasNextPage } nodes { id sku barcode price inventoryItem { id } } }
  }
  target:node(id:$target) { ... on TaxonomyCategory { id fullName isArchived } }
}`;
const update = `mutation F132Update($product:ProductUpdateInput!) {
  productUpdate(product:$product) { product { id category { id } } userErrors { field message } }
}`;
const sql = `SELECT v.size, v.barcode, v.status AS variant_status, m.id AS model_id,
    m.model_code, m.product_type, m.status AS model_status, b.name AS brand, b.is_active AS brand_active,
    c.name_ro AS category_name_ro, c.name_hu AS category_name_hu, c.code AS category_code,
    s.name_ro AS subcategory_name_ro, s.name_hu AS subcategory_name_hu, s.code AS subcategory_code,
    a.shopify_product_id, a.shopify_variant_id, a.shopify_inventory_item_id, a.sku, a.sync_status
  FROM aif_product_models m
  JOIN aif_product_variants v ON v.model_id=m.id
  LEFT JOIN aif_brands b ON b.id=m.brand_id
  LEFT JOIN aif_categories c ON c.id=m.category_id
  LEFT JOIN aif_categories s ON s.id=m.subcategory_id
  LEFT JOIN aif_shopify_variant_map a ON a.variant_id=v.id
  WHERE lower(m.model_code)=$1 OR a.shopify_product_id=$2 OR a.sku=ANY($3::text[])
    OR (v.status='active' AND m.status='active' AND btrim(v.barcode)=ANY($3::text[]))
  ORDER BY v.id`;
const local = async db => (await db.query(sql,[code,id,expected.map(x=>x[1])])).rows;
const remote = async () => (await shopifyGraphql(query,{id,target})).data;
const check = (ok, message) => { if (!ok) throw new Error(message); };
const stable = ({category,updatedAt,...other}) => other;
function verify(rows, data) {
  const p=data?.product, t=data?.target;
  check(["allinfashion.ro","www.allinfashion.ro"].includes(data?.shop?.primaryDomain?.host),"Eltérő bolt.");
  check(p?.id===id && p.status==="ACTIVE" && p.handle==="4f-4fwaw26ubruf132" && p.vendor==="4F" &&
    p.updatedAt && p.title?.trim().replace(/\s+/g," ").toUpperCase()==="BRUSHED UNDERWEAR F132" &&
    p.productType===type,"Eltérő termék, állapot vagy terméktípus.");
  check(t?.id===target && t.isArchived===false && t.fullName===path,"A célkategória nem igazolható.");
  check((p.category?.id===oldCategory && p.category.fullName==="Apparel & Accessories > Clothing > Dresses") ||
    (p.category?.id===target && p.category.fullName===path),"A termék kategóriája megváltozott.");
  const vs=p.variants?.nodes;
  check(p.variants?.pageInfo?.hasNextPage===false && vs?.length===3 && rows.length===3 &&
    new Set(rows.map(r=>r.model_id)).size===1 && new Set(rows.map(r=>r.product_type)).size===1 &&
    new Set(vs.map(v=>v.inventoryItem?.id)).size===3,"Eltérő modell vagy hiányos méretlista.");
  for (const [size,sku,number] of expected) {
    const v=vs.find(x=>x.id==="gid://shopify/ProductVariant/"+number);
    const r=rows.find(x=>x.barcode===sku);
    check(r?.model_id && r.model_code===code && r.model_status==="active" && r.variant_status==="active" &&
      r.brand_active===true && r.brand==="4F" && r.size===size && r.sku===sku &&
      ["mapped","synced"].includes(r.sync_status) && r.shopify_product_id===id && v?.sku===sku &&
      v.barcode===sku && r.shopify_variant_id===v.id && v.inventoryItem?.id &&
      r.shopify_inventory_item_id===v.inventoryItem.id,"Eltérő párosítás · "+size);
    check(r.category_name_ro==="Îmbrăcăminte" && r.subcategory_name_ro===type &&
      [source,refined].includes(r.product_type),"Eltérő AllIn-besorolás.");
    const proposed=classify({...r,product_type:refined});
    check(!proposed.issue && proposed.type===type && proposed.path===path,"Az AllIn besoroló más kategóriát ad.");
  }
}

async function run(db, apply) {
  const before=await remote(), rows=await local(db);
  verify(rows,before);
  const p=before.product, row=rows[0];
  const changeLocal=row.product_type!==refined, changeShop=p.category.id!==target;
  console.log("4FWAW26UBRUF132 · egyező S, M, L méretek és vonalkódok");
  console.log("AllIn RODESCR ·",row.product_type,changeLocal?"→ "+refined:"· rendben");
  console.log("Shopify ·",p.category.fullName,changeShop?"→ "+path:"· rendben");
  if (!changeLocal && !changeShop) return console.log("Már helyes. Nincs teendő.");
  if (!apply) return console.log("ELŐNÉZET RENDBEN · nem történt mentés.");

  check(same(before,await remote()) && same(rows,await local(db)),"Közben változtak az adatok. Ellenőrizd újra.");
  if (changeLocal) {
    const result=await db.query(`UPDATE aif_product_models SET product_type=$1, updated_at=now()
      WHERE id=$2 AND model_code=$3 AND product_type=$4 AND status='active'
      RETURNING product_type`,[refined,row.model_id,code,source]);
    check(result.rowCount===1 && result.rows[0].product_type===refined,"Az AllIn mentése nem igazolható.");
  }
  const now=await local(db);
  check(same(now,rows.map(r=>({...r,product_type:refined}))),"Eltérő raktári visszaolvasás.");
  if (changeShop) {
    // A Shopify külön rendszer. Elveszett válasz esetén az állapotot ismét le kell kérni.
    console.log("Shopify-kategória módosítása. Megszakadás esetén futtasd a --check parancsot.");
    const product={id,category:target,deleteConflictingConstrainedMetafields:false};
    const u=(await shopifyGraphql(update,{product})).data?.productUpdate;
    check(u?.userErrors?.length===0 && u.product?.id===id && u.product.category?.id===target,
      u?.userErrors?.map(e=>e.message).join(" · ") || "A Shopify mentése nem igazolható.");
  }
  const after=await remote();
  const finalRows=await local(db);
  verify(finalRows,after);
  check(after.product.category.id===target && same(stable(after.product),stable(p)) &&
    same(finalRows,now),"A Shopify vagy az AllIn visszaolvasása eltér.");
}

async function main() {
  const args=process.argv.slice(2);
  check(!args.length || (args.length===1 && ["--check","--apply"].includes(args[0])),
    "Használat: node scripts/aif-f132-category.mjs [--check | --apply]");
  const apply=args[0]==="--apply";
  check(process.env.DATABASE_URL,"Hiányzik a DATABASE_URL.");
  check(!apply || getAifShopifyPublicConfig().enabled,"A Shopify-szinkron le van tiltva.");
  console.log(apply?"ÉLES JAVÍTÁS · kizárólag F132":"CSAK ELLENŐRZÉS · F132");
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:10000,max:2});
  let lock, db, transaction=false;
  try {
    if (apply) {
      for (let i=0;i<13;i++) {
        lock=await acquireAifShopifyProcessLock(pool);
        if (lock.locked) break;
        if (i<12) { console.log("A szinkron foglalt, várakozás 5 másodpercig."); await wait(5000); }
      }
      check(lock?.locked,"A szinkron még foglalt. Nem indult mentés.");
    }
    db=await pool.connect();
    await db.query(apply?"BEGIN":"BEGIN READ ONLY");
    transaction=true;
    await db.query("SET LOCAL statement_timeout='15s'");
    await db.query("SET LOCAL lock_timeout='3s'");
    await db.query("SET LOCAL idle_in_transaction_session_timeout='120s'");
    await run(db,apply);
    await db.query(apply?"COMMIT":"ROLLBACK");
    transaction=false;
    if (apply) {
      const current=await local(db), result=await remote();
      verify(current,result);
      check(current[0].product_type===refined && result.product.category.id===target,"A végső ellenőrzés eltér.");
      console.log("F132 RENDBEN · AllIn Bluză termică · Shopify Base Layer Tops · 3/3 méret");
    }
  } finally {
    try {
      if (transaction) await db.query("ROLLBACK");
    } finally {
      db?.release();
      try { await lock?.release(); } finally { await pool.end(); }
    }
  }
}
main().catch(e=>{
  console.error("LEÁLLT ·",e.message);
  if (process.argv.includes("--apply")) console.error("A két rendszer állapotát ellenőrizd újra a --check paranccsal.");
  process.exitCode=1;
});
