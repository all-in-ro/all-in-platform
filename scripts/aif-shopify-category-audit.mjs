// Csak olvasás. A termékenkénti összevetés a teljes lapozás után indul.
import { setTimeout as wait } from "node:timers/promises";
import pg from "pg";
import { getAifShopifyPublicConfig, shopifyGraphql } from "../api/lib/aifShopify.js";
import { resolveAifShopifyClassification as classify } from "../api/lib/aifShopifyClassification.js";

const help = `node scripts/aif-shopify-category-audit.mjs [--memberships] [--rules] [--all]
Az aktív Shopify-termékeket és az AllIn-párosításokat vizsgálja. Csak olvas.
  --memberships  Gyanús bekerülések és kihagyott tagságok az ismert termékcsaládokban.
  --rules  Az Akira II két tagsága és a kollekciók típus- és kategóriafeltételei.
  --all    Az összes összevetést kiírja, tagságvizsgálatkor a kihagyott inaktívakat is.
Kilépési kódok: 0 egyezés, 1 hiányos futás, 2 ellenőrizendő tételek.`;
const akira = "gid://shopify/Product/11312615817543";
const args = process.argv.slice(2);
class AuditError extends Error {}
function check(ok, message) { if (!ok) throw new AuditError(message); }

async function localRows() {
  check(process.env.DATABASE_URL, "Hiányzik a DATABASE_URL.");
  const db = new pg.Client({ connectionString:process.env.DATABASE_URL, connectionTimeoutMillis:10000 });
  await db.connect();
  try {
    await db.query("BEGIN READ ONLY");
    await db.query("SET LOCAL statement_timeout='30s'");
    return (await db.query(`SELECT m.id AS model_id,m.model_code,m.product_type,m.gender,
      m.title_ro,m.shopify_title,m.status AS model_status,v.status AS variant_status,v.barcode,
      b.name AS brand_name,b.code AS brand_code,b.is_active AS brand_active,
      c.name_ro AS category_name_ro,c.name_hu AS category_name_hu,c.code AS category_code,
      s.name_ro AS subcategory_name_ro,s.name_hu AS subcategory_name_hu,s.code AS subcategory_code,
      a.shopify_product_id,a.shopify_variant_id,a.shopify_inventory_item_id,a.sku,a.sync_status
      FROM aif_shopify_variant_map a
      LEFT JOIN aif_product_variants v ON v.id=a.variant_id
      LEFT JOIN aif_product_models m ON m.id=v.model_id
      LEFT JOIN aif_brands b ON b.id=m.brand_id
      LEFT JOIN aif_categories c ON c.id=m.category_id
      LEFT JOIN aif_categories s ON s.id=m.subcategory_id`)).rows;
  } finally { try { await db.query("ROLLBACK"); } finally { await db.end(); } }
}

async function read(query, vars={}) {
  for (let retry=0; ; retry++) {
    try {
      const result = await shopifyGraphql(query, vars);
      check(result?.data && !result.errors?.length, "Hiányos Shopify-válasz.");
      return result.data;
    } catch (e) {
      if (retry>=4 || !(e.statusCode===429 || e.payload?.errors?.some(x=>x.extensions?.code==="THROTTLED"))) throw e;
      await wait(1000 * 2**retry);
    }
  }
}

async function pages(field, fields, first, collection) {
  const list=[], seen=new Set(), ids=new Set();
  let after=null;
  for (let page=0; ; page++) {
    check(page<1000,"Túl sok Shopify-lap. Az ellenőrzés nem teljes.");
    const connection=`${field}(first:${first},after:$after){pageInfo{hasNextPage endCursor} nodes{id ${fields}}}`;
    const data=collection
      ? await read(`query AuditProducts($after:String,$id:ID!){collection(id:$id){handle ${connection}}}`,{after,id:collection.id})
      : await read(`query Audit($after:String){ ${connection} }`,{after});
    if (collection) check(data.collection?.handle===collection.handle, "A kollekció megváltozott vagy nem érhető el.");
    const {nodes,pageInfo:p}=(collection ? data.collection : data)[field] ?? {};
    check(Array.isArray(nodes) && typeof p?.hasNextPage==="boolean", "Hiányos Shopify-lap.");
    for (const n of nodes) {
      check(n?.id && !ids.has(n.id), "Hiányzó vagy ismételt Shopify-sor. Próbáld újra.");
      list.push(n); ids.add(n.id);
    }
    if (!p.hasNextPage) return list;
    after=p.endCursor;
    check(nodes.length && after && !seen.has(after), "A Shopify lapozása elakadt.");
    seen.add(after);
  }
}

function group(rows,key) {
  const groups=new Map();
  for (const row of rows) {
    const k=key(row);
    if (!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(row);
  }
  return groups;
}

// Összevonás után a régi termékeken megmaradhat az SKU. Az archív sorok
// csak az SKU egyediségének ellenőrzésénél kaphatnak kivételt.
function archiveCounts(rows, bySku) {
  const products=new Set(rows.map(r=>r.shopify_product_id));
  const variants=new Set(rows.map(r=>r.shopify_variant_id));
  const inventory=new Set(rows.map(r=>r.shopify_inventory_item_id));
  const counts=new Map();
  for (const [sku,items] of bySku) {
    if (!sku?.trim() || items.length<2) continue;
    const active=items.filter(v=>v.product.status==="ACTIVE");
    if (active.length!==1) continue;
    const archived=items.filter(v=>v.product.status!=="ACTIVE");
    if (archived.every(v=>v.product.status==="ARCHIVED" && v.inventoryQuantity===0 &&
      v.inventoryItem?.id && !products.has(v.product.id) && !variants.has(v.id) &&
      !inventory.has(v.inventoryItem.id))) {
      counts.set(active[0].id,archived.length);
    }
  }
  return counts;
}

function compare(rows, variants) {
  const local=group(rows,r=>r.shopify_product_id);
  const remote=group(variants,v=>v.product?.id);
  const byId=group(rows,r=>r.shopify_variant_id), bySku=group(variants,v=>v.sku);
  const archiveByVariant=archiveCounts(rows,bySku);
  const report=[], known=new Map(), excluded=new Map(), archives=[];
  const localSku=group(rows,r=>r.sku);
  let matches=0, differences=0, uncertain=0, inactive=0;
  for (const id of new Set([...remote.keys(),...local.keys()])) {
    const rs=local.get(id) ?? [], vs=remote.get(id) ?? [], p=vs[0]?.product;
    check(vs.every(v=>v.product.status===p.status && v.product.handle===p.handle &&
      v.product.productType===p.productType && v.product.category?.fullName===p.category?.fullName),
      "Lapozás közben megváltozott egy Shopify-termék. Próbáld újra.");
    if (p && p.status!=="ACTIVE") {
      inactive++;
      excluded.set(id,{status:p.status,handle:p.handle,reason:"Nem aktív Shopify-termék"});
      continue;
    }
    const model=[...new Set(rs.map(r=>r.model_code))].join(", ");
    const pairOK=v=>{
      const links=byId.get(v.id), r=links?.[0];
      return links?.length===1 && r.shopify_product_id===id && r.model_id && r.brand_active &&
        r.variant_status==="active" && r.model_status==="active" && ["mapped","synced"].includes(r.sync_status) &&
        v.sku?.trim() && (bySku.get(v.sku).length===1 || archiveByVariant.has(v.id)) &&
        r.sku===v.sku && localSku.get(r.sku).length===1 && r.barcode===v.sku &&
        (!v.barcode || v.barcode===v.sku) && v.inventoryItem?.id && v.inventoryItem.id===r.shopify_inventory_item_id;
    };
    let issue=!p ? "A párosítás Shopify-terméke hiányzik" : !rs.length ? "Nincs AllIn-párosítás" :
      new Set(rs.map(r=>r.model_id)).size!==1 ? "Több AllIn-modell" :
      rs.length!==vs.length || !vs.every(pairOK) ? "Hiányos, eltérő vagy inaktív párosítás" : "";
    if (!issue) {
      const count=vs.reduce((n,v)=>n+(archiveByVariant.get(v.id) ?? 0),0);
      if (count) archives.push({termék:p.handle,archív:count});
    }
    const expected=issue ? {} : classify(rs[0]);
    issue ||= expected.issue || (!expected.path || !expected.type ? "Hiányos AllIn-besorolás" : "");
    const path=p?.category?.fullName ?? "", type=p?.productType ?? "";
    const mismatch=[];
    if (issue) {
      uncertain++;
      excluded.set(id,{status:p?.status,handle:p?.handle,reason:issue});
    } else {
      known.set(id,{model, handle:p.handle, type:expected.type, path:expected.path});
      if (type!==expected.type) mismatch.push("típus");
      if (path!==expected.path) mismatch.push(path.startsWith(expected.path+" > ") ? "szűkebb kategória" : "kategória");
      if (mismatch.length) differences++;
      else matches++;
    }
    if (issue || mismatch.length || id===akira || args.includes("--all")) {
      const line=[model || "–",p?.handle || id || "–",issue || mismatch.join(" + ") || "Egyezik"].join(" · ");
      let detail=p ? "\n  Shopify   "+(type || "–")+" · "+(path || "–") : "";
      if (issue && rs.length) detail+="\n  AllIn     "+
        [rs[0].category_name_ro,rs[0].subcategory_name_ro,rs[0].product_type].filter(Boolean).join(" / ");
      if (mismatch.length) {
        const r=rs[0];
        detail+="\n  AllIn     "+expected.type+" · "+expected.path;
        detail+="\n  Forrás    "+[r.category_name_ro,r.subcategory_name_ro].filter(Boolean).join(" / ")+
          " · RODESCR "+(r.product_type || "–");
      }
      report.push({rank:id===akira?0:mismatch.length?1:issue?2:3,line:line+detail});
    }
  }
  const visible=args.includes("--all") ? report : report.sort((a,b)=>a.rank-b.rank).slice(0,20);
  for (const r of visible) console.log(r.line);
  if (visible.length<report.length) console.log("További",report.length-visible.length,"tétel. A teljes listához használd a --all kapcsolót.");
  console.table([{egyezik:matches, eltér:differences, bizonytalan:uncertain, inaktív_Shopify_kihagyva:inactive}]);
  console.log("Külön kezelt archív SKU-sorok",archives.reduce((n,r)=>n+r.archív,0),"· érintett aktív termékek",archives.length);
  if (archives.length && args.includes("--all")) console.table(archives);
  if (differences) console.log("Az eltérés vizsgálandó. A szűkebb Shopify-kategória is lehet helyes.");
  return {issues:differences+uncertain, known, excluded};
}

// Exact storefront handles. Allow related types in broader families. Ignore
// audience, brand, sport, promotion and other cross-family collections.
const families=new Map(Object.entries({
  jachete:["Jachete"], "jachete-de-iarna":["Jachete"], "jachete-tehnice":["Jachete"],
  "jachete-softshell":["Jachete"], veste:["Veste"], pantaloni:["Pantaloni","Pantaloni scurți","Colanti"],
  "pantaloni-trening":["Pantaloni","Treninguri"], "pantaloni-scurti":["Pantaloni scurți","Șorturi de baie","Colanti"],
  colanti:["Colanti"], "sorturi-baie":["Șorturi de baie"], tricouri:["Tricouri"],
  bluze:["Bluza","Polar","Hanorac","Lenjerie de corp"], hanorace:["Hanorac","Polar"],
  boxeri:["Boxeri"], "lenjerie-intima":["Boxeri","Lenjerie de corp"], sosete:["Șosete"],
  "pantofi-sport":["Pantofi sport"], papuci:["Papuci"], bentite:["Bentita"],
  caciuli:["Caciula"], sepci:["Sepci"], manusi:["Mănuși"], bandane:["Bandană"], cagule:["CAGULA"],
  polar:["Polar"], treninguri:["Treninguri"], fuste:["Fuste"], rochii:["Rochii"], genti:["Genți"], rucsacuri:["Genți"], borsete:["Genți"]
}));

function reportSkipped(skipped, excluded, count) {
  console.log("Kihagyott tagságok összesen",count,"· egyedi termékek",skipped.size);
  const byStatus=group(skipped.keys(),id=>excluded.get(id)?.status || "UNKNOWN");
  for (const [status,ids] of byStatus) {
    const total=ids.reduce((n,id)=>n+skipped.get(id).length,0);
    console.log(status,"· egyedi termékek",ids.length,"· kihagyott tagságok",total);
    if (status!=="ACTIVE" && status!=="UNKNOWN" && !args.includes("--all")) continue;
    for (const id of ids) {
      const entry=excluded.get(id);
      const reason=status==="UNKNOWN" ? "ellenőrizendő · hiányzik a Shopify-variánslistából" : entry.reason;
      const label=status==="UNKNOWN" ? id : entry.handle || id;
      console.log("  "+[label,reason,skipped.get(id).join(", ")].join(" · "));
    }
  }
}

async function memberships(known, excluded) {
  const all=await pages("collections","handle",100);
  check(all.every(c=>c.handle),"Hiányos kollekciólista.");
  const family=c=>families.get(c.handle.replace(/-(copii|femei|barbati)$/,""));
  const list=all.filter(family);
  check(list.length,"Nincs azonosítható termékcsalád a kollekciók között.");
  console.log("Tagságvizsgálat ·",list.length,"kollekció");
  let compared=0, skipped=0, done=0;
  const flags=[], skippedByProduct=new Map();
  for (const c of list) {
    stage="tagság · "+c.handle;
    const types=family(c);
    for (const p of await pages("products","",100,c)) {
      const row=known.get(p.id);
      if (!row) {
        skipped++;
        if (!skippedByProduct.has(p.id)) skippedByProduct.set(p.id,[]);
        skippedByProduct.get(p.id).push(c.handle);
        continue;
      }
      compared++;
      const otherBag = (c.handle.startsWith("borsete") && row.path === "Luggage & Bags > Backpacks") ||
        (c.handle.startsWith("rucsacuri") && row.path === "Luggage & Bags > Fanny Packs");
      if (!types.includes(row.type) || otherBag) {
        flags.push([c.handle,row.model,row.handle,"AllIn "+row.type, row.path].join(" · "));
      }
    }
    if (++done%25===0 && done<list.length) console.log("Tagságvizsgálat ·",done,"/",list.length);
  }
  console.log("Ellenőrzött tagság",compared,"· kihagyott",skipped,"· gyanús bekerülés",flags.length);
  for (const line of flags) console.log(line);
  reportSkipped(skippedByProduct,excluded,skipped);
  console.log("Csak egyértelműen párosított aktív termékek meglévő tagságait vizsgáltuk. Az átfedés lehet szándékos.");
  return flags.length;
}

async function rules() {
  const sources=["Inclusion","Exclusion"].map(part=>`
    ${part.toLowerCase()} { matchType conditions { __typename
      ... on CollectionSource${part}ConditionProductType { matchType kind:relation values }
      ... on CollectionSource${part}ConditionProductCategory {
        matchType taxonomy:relation categories:values { category { fullName } includeDescendants }
      }
    } }`).join("");
  const modern=getAifShopifyPublicConfig().apiVersion>="2026-07";
  const list=await pages("collections",`handle
    ruleSet { appliedDisjunctively rules { column relation condition } }
    ${modern ? "sources { __typename ... on CollectionConditionsSource { "+sources+" } }" : ""}`,25);
  let count=0;
  for (const c of list) {
    const details=[];
    for (const [i,s] of (c.sources ?? []).entries()) {
      for (const [key,label] of [["inclusion","bevétel"],["exclusion","kizárás"]]) {
        const part=s[key];
        for (const condition of part?.conditions ?? []) {
          const {kind,taxonomy,values,categories,matchType}=condition;
          if (!kind && !taxonomy) continue;
          const val=kind ? JSON.stringify(values) : categories.map(x=>x.category?.fullName+(x.includeDescendants?" (+ alkategóriák)":"")).join(" / ");
          details.push(`#${i+1} ${label} ${part.matchType} (${part.conditions.length}) · ${kind?"TYPE":"CATEGORY"} ${kind || taxonomy} ${matchType} ${val}`);
        }
      }
    }
    if (!details.length && c.ruleSet) {
      for (const r of c.ruleSet.rules) if (r.column==="TYPE" || r.column.includes("CATEGORY"))
        details.push(`ruleSet ${c.ruleSet.appliedDisjunctively?"ANY":"ALL"} (${c.ruleSet.rules.length}) · ${r.column} ${r.relation} ${r.condition}`);
    }
    if (details.length) { count++; console.log(c.handle,"·",details.join(" | ")); }
  }
  console.log(list.length,"kollekcióból",count,"esetében látható közvetlen típus- vagy kategóriafeltétel.");
  console.log("Ez feltétellista. Más feltételek, alkollekciók és kézi kivételek is befolyásolhatják a tagságot.");
  const {jackets,pants}=await read(`query Membership($id:ID!) {
    jackets:collectionByIdentifier(identifier:{handle:"jachete-barbati"}) {hasProduct(id:$id)}
    pants:collectionByIdentifier(identifier:{handle:"pantaloni-barbati"}) {hasProduct(id:$id)}
  }`,{id:akira});
  check(typeof jackets?.hasProduct==="boolean" && typeof pants?.hasProduct==="boolean","Az Akira II tagsága nem ellenőrizhető.");
  console.log("Akira II · jachete-barbati",jackets.hasProduct?"BENNE VAN":"nincs benne",
    "· pantaloni-barbati",pants.hasProduct?"benne van":"HIÁNYZIK");
  return jackets.hasProduct || !pants.hasProduct;
}

let stage="indítás";
async function main() {
  if (args.includes("--help")) return console.log(help);
  check(args.every(a=>["--all","--rules","--memberships"].includes(a)),help);
  console.log("AllIn → Shopify · kategória és terméktípus · csak olvasás");
  stage="áruház";
  const {shop}=await read("query AuditShop {shop{primaryDomain{host}}}");
  check(["allinfashion.ro","www.allinfashion.ro"].includes(shop?.primaryDomain?.host),"Eltérő Shopify-áruház.");
  stage="AllIn-párosítások";
  const rows=await localRows();
  stage="Shopify-termékek";
  const variants=await pages("productVariants",`sku barcode inventoryQuantity inventoryItem{id}
    product{id handle status productType category{fullName}}`,100);
  check(variants.some(v=>v.product?.status==="ACTIVE") && variants.every(v=>v.product?.id && v.product.status &&
    typeof v.product.productType==="string" && (v.product.category===null || v.product.category?.fullName)),
    "Üres vagy hiányos Shopify-katalógus.");
  console.log(rows.length,"AllIn-párosítás ·",variants.length,"Shopify-variáns");
  stage="besorolás";
  const {issues,known,excluded}=compare(rows,variants);
  stage="tagságok";
  const suspicious=args.includes("--memberships") && await memberships(known,excluded);
  stage="kollekciók";
  const membershipIssue=args.includes("--rules") && await rules();
  if (issues || membershipIssue || suspicious) process.exitCode=2;
}
main().catch(e=>{
  console.error("Hiányos ellenőrzés ·",stage,"·",e instanceof AuditError ? e.message : "Ellenőrizd a kapcsolatot és a modulverziót.");
  process.exitCode=1;
});
