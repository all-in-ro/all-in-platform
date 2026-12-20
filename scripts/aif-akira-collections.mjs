// Render: node scripts/aif-akira-collections.mjs          (csak olvasás)
//         node scripts/aif-akira-collections.mjs --apply  (csak ez az egy termék)
import { isDeepStrictEqual as same } from "node:util";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import pg from "pg";
import * as shopify from "../api/lib/aifShopify.js";

const PRODUCT = "gid://shopify/Product/11312615817543";
const HANDLE = "fundango-1spah06-aj";
const HANDLES = { jackets: "jachete-barbati", pants: "pantaloni-barbati" };
const VARIANTS = 9;
// Shopify/product-taxonomy, dist/en/categories.txt. Confirm both IDs and full paths on the shop.
const JACKETS = "gid://shopify/TaxonomyCategory/aa-1-10-2";
const PANTS = "gid://shopify/TaxonomyCategory/aa-1-12";
const jacketPath = "Apparel & Accessories > Clothing > Outerwear > Coats & Jackets";
const pantsPath = "Apparel & Accessories > Clothing > Pants";
const normalize = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim();
const unique = list => new Set(list).size === list.length;
const validId = (id, type) => new RegExp("^gid://shopify/" + type + "/[1-9]\\d*$").test(id);
function check(ok, text) { if (!ok) throw new Error(text); }

// From 2026-07 a null ruleSet does not imply a manual collection. Read the
// typed inclusion/exclusion conditions too. Alias incompatible GraphQL enums.
function conditions(direction) {
  const include = direction === "Inclusion";
  const types = ["ProductTag", "ProductType", "ProductVendor", "ProductCategory",
    ...(include ? ["ProductTitle", "ProductStatus", "VariantTitle", "MetafieldString",
      "MetafieldStringList", "VariantInventory", "VariantPrice"] : ["Collection"])];
  return types.map(t => {
    const relation = t === "Collection" ? "" : t + "Relation:relation";
    const detail = {
      ProductCategory: "categories:values { category { id fullName } includeDescendants }",
      Collection: "collections:values { id handle }",
      VariantInventory: "quantity:value",
      VariantPrice: "money:value { amount currencyCode }",
      ProductStatus: "statuses:values",
    }[t] || "values";
    return `... on CollectionSource${direction}Condition${t} {
      ${t === "VariantInventory" || t === "VariantPrice" ? "" : "matchType"}
      ${t.startsWith("Metafield") ? "definition { namespace key }" : ""}
      ${relation} ${detail}
    }`;
  }).join("\n");
}

const sources = `sources {
  __typename id title
  ... on CollectionSubCollectionsSource { collections { id handle } }
  ... on CollectionConditionsSource {
    targetType shareable
    inclusion { matchType conditions { __typename id ${conditions("Inclusion")} } }
    exclusion { matchType conditions { __typename id ${conditions("Exclusion")} }
      selections(first:1) { nodes { product { id } } }
    }
  }
}`;
const legacyRules = `ruleSet { appliedDisjunctively rules {
  column relation condition conditionObject {
    __typename
    ... on CollectionRuleCategoryCondition { category:value { id fullName } }
    ... on CollectionRuleProductCategoryCondition { legacyCategory:value { id fullName } }
    ... on CollectionRuleMetafieldCondition { metafieldDefinition { namespace key } }
  }
} }`;

const query = (modern, limited=false) => `query AkiraCheck($product:ID!, $target:ID!) {
  shop { primaryDomain { host } }
  product(id:$product) {
    id handle title status updatedAt vendor productType tags
    category { id fullName }
    variants(first:10) {
      pageInfo { hasNextPage }
      nodes { id sku barcode title price inventoryItem { id } }
    }
  }
  target:node(id:$target) { ... on TaxonomyCategory { id name fullName isArchived } }
  jackets:collectionByIdentifier(identifier:{handle:"${HANDLES.jackets}"}) { ...Details }
  pants:collectionByIdentifier(identifier:{handle:"${HANDLES.pants}"}) { ...Details }
}
fragment Details on Collection {
  id handle title updatedAt hasProduct(id:$product)
  ${limited ? "ruleSet { appliedDisjunctively rules { column relation condition } }" : legacyRules}
  ${modern && !limited ? sources : ""}
}`;

const readLocal = `SELECT v.id AS variant_id,v.barcode,v.size,v.status AS variant_status,
  m.id AS model_id,m.status AS model_status,m.model_code,m.title_ro,m.shopify_title,m.gender,
  m.product_type,b.name AS brand,b.is_active AS brand_active,
  c.name_ro AS category,sc.name_ro AS subcategory,
  sm.shopify_product_id,sm.shopify_variant_id,sm.shopify_inventory_item_id,sm.sku,sm.sync_status
  FROM aif_product_variants v
  JOIN aif_product_models m ON m.id=v.model_id
  LEFT JOIN aif_brands b ON b.id=m.brand_id
  LEFT JOIN aif_categories c ON c.id=m.category_id
  LEFT JOIN aif_categories sc ON sc.id=m.subcategory_id
  LEFT JOIN aif_shopify_variant_map sm ON sm.variant_id=v.id
  WHERE sm.shopify_product_id=$1 OR
    (v.status='active' AND m.status='active' AND btrim(v.barcode)=ANY($2::text[]))
  ORDER BY v.id`;

function schemaError(error) {
  const issues=error?.payload?.errors || [error];
  return Array.isArray(issues) && issues.length>0 && issues.every(e =>
    /^(?:GRAPHQL_VALIDATION_FAILED|undefinedField|undefinedType|selectionMismatch|selectionConflict|argumentNotAccepted|invalidFragmentType|cannotSpreadFragment|fieldConflict)$/i.test(e?.extensions?.code ?? "") ||
    /doesn't exist on type|cannot query field|unknown (?:type|field)|[Cc]annot (?:be )?spread|[Ff]ield .* conflict|isn't a defined type/i.test(e?.message ?? ""));
}

async function read(db, api) {
  const version = api.getAifShopifyPublicConfig().apiVersion;
  check(/^20\d\d-(01|04|07|10)$/.test(version), "Ismeretlen Shopify API-verzió.");
  const modern = version >= "2026-07";
  const fetchState=async limited => {
    const result=await api.shopifyGraphql(query(modern,limited), { product: PRODUCT, target: PANTS });
    if (result.errors?.length) throw Object.assign(new Error("Hiányos Shopify-válasz."),{payload:result});
    return result.data;
  };
  let data,limited=false;
  try { data=await fetchState(false); }
  catch(error) {
    if (!schemaError(error)) throw error;
    limited=true;
    console.log("A részletes kollekciólekérdezést ez az API nem támogatja. Csak az alapszabályok olvashatók. Írás letiltva.");
    data=await fetchState(true);
  }
  check(data?.product?.id === PRODUCT, "Az Akira II nem olvasható a megadott Shopify-azonosítóval.");
  const skus = data.product.variants.nodes.map(v => v.sku).filter(Boolean);
  return { ...data, modern, limited, rows: (await db.query(readLocal, [PRODUCT, skus])).rows };
}

function manual(c, modern) {
  if (c?.ruleSet !== null) return false;
  if (!modern) return true;
  if (c.sources?.length !== 1) return false;
  const [s] = c.sources;
  const ex = s.exclusion;
  return s.__typename === "CollectionConditionsSource" && s.targetType === "PRODUCTS" &&
    s.shareable === false && s.inclusion?.conditions?.length === 0 &&
    (ex === null || (ex?.conditions?.length === 0 && ex.selections?.nodes?.length === 0));
}

function report(state) {
  const { product:p, rows, modern } = state;
  console.log("Shopify", p.id, p.status, p.handle, p.vendor, p.title);
  console.log("Típus", p.productType, "· Kategória", p.category?.fullName, p.category?.id);
  console.log("Címkék", p.tags.join(", "));
  console.log("Célkategória", state.target?.fullName, state.target?.id);
  for (const [k,handle] of Object.entries(HANDLES)) {
    const c=state[k];
    if (!c) { console.log(handle, "nem található"); continue; }
    console.log(handle, c.id, state.limited ? "korlátozott adatok" : manual(c,modern) ? "kézi" : "automatikus vagy összetett",
      "· Akira II", c.hasProduct ? "benne van" : "nincs benne");
    if (c.ruleSet) console.log(c.ruleSet.appliedDisjunctively ? "Bármelyik feltétel" : "Minden feltétel",
      JSON.stringify(c.ruleSet.rules));
    for (const s of c.sources ?? []) {
      const { inclusion, exclusion, collections } = s;
      console.log("Forrás", s.__typename, s.title, s.targetType ?? "", s.shareable ? "megosztott" : "");
      if (collections) console.log("Alkollekciók", JSON.stringify(collections));
      if (inclusion) console.log("Bevételi feltételek", JSON.stringify(inclusion));
      if (exclusion) console.log("Kizárási feltételek", JSON.stringify(exclusion.conditions),
        "· Van kézi kizárás", !!exclusion.selections?.nodes?.length);
    }
  }
  console.log("AllIn-modellek");
  console.table([...new Map(rows.map(r=>[r.model_id, {
    modell:r.model_code, márka:r.brand, állapot:r.model_status, név:r.title_ro,
    típus:r.product_type, kategória:r.category, alkategória:r.subcategory, nem:r.gender,
  }])).values()]);
  console.table(rows.map(r=>({
    méret:r.size, állapot:r.variant_status, vonalkód:r.barcode, párosítás:r.sync_status,
    SKU:r.sku, Shopify_SKU:p.variants.nodes.find(v=>v.id===r.shopify_variant_id)?.sku,
    Shopify_variáns:r.shopify_variant_id?.split("/").pop()
  })));
}

function plan(state) {
  const { product:p, rows, target, modern, jackets, pants } = state;
  check(!state.limited,"A hiányos kollekcióadatok miatt csak az ellenőrzés végezhető el.");
  check(["allinfashion.ro","www.allinfashion.ro"].includes(state.shop?.primaryDomain?.host),
    "Eltérő Shopify-áruház.");
  check(p.id===PRODUCT && p.handle===HANDLE && p.status==="ACTIVE" && p.updatedAt &&
    normalize(p.vendor)==="fundango" && normalize(p.productType)==="pantaloni softshell" &&
    /\bakira ii\b/.test(normalize(p.title)) && /\bpantaloni\b/.test(normalize(p.title)) &&
    p.tags.includes("audience-barbati") && p.tags.includes("pantaloni-softshell"),
    "Eltér a termék, az állapot, a típus vagy a két várt címke.");
  for (const [key,handle] of Object.entries(HANDLES)) {
    const c=state[key];
    check(c?.handle===handle && validId(c.id,"Collection") && typeof c.hasProduct==="boolean" &&
      c.updatedAt && (c.ruleSet===null || Array.isArray(c.ruleSet?.rules)) &&
      (!modern || Array.isArray(c.sources) && c.sources.length>0), "Hiányos kollekcióadatok – " + handle);
  }
  check(jackets.id!==pants.id,"A két kollekció azonosítója megegyezik.");
  const variants = p.variants.nodes;
  check(p.variants.pageInfo?.hasNextPage===false && variants.length===VARIANTS && rows.length===VARIANTS &&
    unique(rows.map(r=>r.variant_id)) && unique(variants.map(v=>v.id)) && unique(variants.map(v=>v.sku)) &&
    unique(variants.map(v=>v.inventoryItem?.id)), "Nem pontosan 9 egyedi és párosított variáns található.");
  const conflict = /\b(?:geaca|geci|jachet\w*|jacket\w*|coat\w*|dzseki\w*|kabat\w*|shorts?|scurti|rovidnadrag\w*|fusta|rochie|women|femei|female|copii)\b/;
  check(!conflict.test(normalize([p.title,...p.tags].join(" "))), "A Shopify-név vagy címke ellentmond a férfinadrág-besorolásnak.");
  for (const v of variants) {
    const r=rows.find(row=>row.shopify_variant_id===v.id);
    check(r && validId(v.id,"ProductVariant") && validId(v.inventoryItem?.id,"InventoryItem") &&
      r.shopify_product_id===PRODUCT && r.shopify_inventory_item_id===v.inventoryItem.id &&
      ["mapped","synced"].includes(r.sync_status) && r.model_status==="active" && r.variant_status==="active" &&
      v.sku?.trim() && v.sku===r.sku && v.sku===r.barcode && (!v.barcode || v.barcode===r.barcode),
      "Eltérő vagy inaktív AllIn-párosítás, SKU vagy vonalkód – " + v.id);
    const evidence = normalize([r.product_type,r.category,r.subcategory,r.title_ro,r.shopify_title,r.gender].join(" "));
    check(r.brand_active && normalize(r.brand)==="fundango" && !conflict.test(evidence) &&
      /\b(?:pantalon[i]?|pants?|trousers?|nadrag\w*)\b/.test(evidence),
      "Az AllIn nem igazolja egyértelműen a Fundango nadrágot – " + v.sku);
  }
  check(target?.id===PANTS && target.fullName===pantsPath && target.name==="Pants" && target.isArchived===false,
    "A Shopify nem igazolta a Pants kategória nevét és azonosítóját.");
  const input={id:PRODUCT};
  if (p.category?.id===JACKETS && p.category.fullName===jacketPath) {
    input.category=PANTS;
    input.deleteConflictingConstrainedMetafields=false;
  } else check(p.category?.id===PANTS && p.category.fullName===pantsPath,
    "Váratlan Shopify-kategória. Csak az igazolt Coats & Jackets besorolás javítható.");
  if (!pants.hasProduct && manual(pants,modern)) input.collectionsToJoin=[pants.id];
  // A mixed configuration must not leave the product without either collection.
  if (jackets.hasProduct && manual(jackets,modern) && (pants.hasProduct || input.collectionsToJoin))
    input.collectionsToLeave=[jackets.id];
  return input;
}

const update = `mutation AkiraCorrect($product:ProductUpdateInput!) {
  productUpdate(product:$product) { product { id } userErrors { field message } }
}`;
const resolved = s => s.pants.hasProduct && !s.jackets.hasProduct;
const fixedFields = ({updatedAt,category,...rest})=>rest;
function nextStep(s) {
  if (resolved(s)) return;
  for (const key of ["pants","jackets"]) {
    if (s[key].hasProduct === (key==="pants")) continue;
    if (!manual(s[key],s.modern)) console.log(HANDLES[key],
      "· A szabályokat nem írjuk át. Újraszámolás után futtasd ismét az ellenőrzést. Ha változatlan, ellenőrizd a fenti feltételeket a Shopify adminban.");
    else if (key==="jackets" && !s.pants.hasProduct) console.log("A kézi kabátbesorolás csak a nadrágkollekcióba kerülés után törölhető az --apply kapcsolóval.");
  }
}

export async function runAkira(db, apply=false, api=shopify) {
  const before=await read(db,api);
  report(before);
  if (before.limited && !apply) return false;
  const input=plan(before);
  if (Object.keys(input).length===1) {
    console.log("Nincs biztonságosan elvégezhető termékmódosítás.",resolved(before)?"A besorolás már helyes.":"");
    nextStep(before);
    return resolved(before);
  }
  console.log("Tervezett termékmódosítás",JSON.stringify(input));
  if (!apply) { nextStep(before); return false; }
  check(api.getAifShopifyPublicConfig().enabled,"A Shopify-szinkron ki van kapcsolva.");
  const guard=await api.acquireAifShopifyProcessLock(db);
  check(guard.locked,"Másik Shopify-folyamat fut. Próbáld újra később.");
  let after;
  try {
    const current=await read(db,api);
    check(same(before,current) && same(input,plan(current)),"Az adatok megváltoztak. Nem történt írás.");
    console.log("Az egyetlen termékmódosítás indítása. Megszakadás esetén ellenőrizd újra --apply nélkül.");
    const { data,errors }=await api.shopifyGraphql(update,{product:input});
    const result=data?.productUpdate;
    check(!errors?.length && result?.userErrors?.length===0 && result.product?.id===PRODUCT,
      result?.userErrors?.map(e=>e.message).join(" | ") || "A Shopify nem igazolta a módosítást.");
    after=await read(db,api);
  } finally { await guard.release(); }
  for (let attempt=0;attempt<3 && !resolved(after);attempt++) {
    await wait(1200);
    after=await read(db,api);
  }
  check(same(fixedFields(before.product),fixedFields(after.product)) &&
    after.product.category?.id===PANTS && after.product.category.fullName===pantsPath &&
    ["jackets","pants"].every(k=>after[k]?.id===before[k].id && after[k].handle===HANDLES[k]),
    "A Shopify visszaolvasása eltér a tervtől. További írás nem történt.");
  console.log("Visszaolvasás",after.product.category.fullName,
    "· jachete-barbati",after.jackets.hasProduct,"· pantaloni-barbati",after.pants.hasProduct);
  check((!input.collectionsToJoin || after.pants.hasProduct) && (!input.collectionsToLeave || !after.jackets.hasProduct),
    "A kézi tagság még nem igazolható. Ellenőrizd újra --apply nélkül.");
  nextStep(after);
  return resolved(after);
}

async function main() {
  const args=process.argv.slice(2);
  check(!args.length || args.length===1 && args[0]==="--apply",
    "Használat: node scripts/aif-akira-collections.mjs [--apply]");
  check(process.env.DATABASE_URL,"Hiányzik a DATABASE_URL.");
  const apply=args.length===1;
  console.log(apply?"Javítás kizárólag ellenőrzött adatokkal.":"Csak olvasás. Nem történik módosítás.");
  const db=new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:5000,query_timeout:15000});
  try {
    if (!await runAkira(db,apply) && apply) process.exitCode=2;
  } finally { await db.end(); }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{ console.error("Akira II ellenőrzés –",e.message); process.exitCode=1; });
