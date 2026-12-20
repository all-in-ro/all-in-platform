// One Shopify option value may be shared by multiple sizes. Never reassign
// variants: rename only that value, by ID, after checking every member.
import { isDeepStrictEqual as same } from "node:util";
import { colorIdentityKey } from "./aifShopifyColorNames.js";
import { trustedColorName } from "./aifShopifyColorSource.js";

const trim = value => String(value ?? "").trim();
const unique = values => new Set(values).size === values.length;
const validId = (id, kind) => typeof id === "string" && id.startsWith("gid://shopify/" + kind + "/")
  && /^[1-9]\d*$/.test(id.slice(("gid://shopify/" + kind + "/").length));
const colorField = name => ["culoare","culori","color","colour","szin"].includes(colorIdentityKey(name));
const hexColor = value => /^#[0-9a-f]{6}$/i.test(trim(value)) ? trim(value).toLowerCase() : "";
function check(ok, reason) {
  if (!ok) throw new Error(reason);
}

function verifiedMember(row, variant, productId) {
  if (!row || !trustedColorName(row)) return "nincs egyértelmű aktív színtörzs";
  if (row.variant_status !== "active" || row.model_status !== "active" ||
      !["mapped","synced"].includes(row.sync_status)) return "inaktív vagy hibás párosítás";
  if (!validId(variant.id,"ProductVariant") || !validId(variant.inventoryItem?.id,"InventoryItem") ||
      row.shopify_variant_id !== variant.id || row.shopify_product_id !== productId ||
      row.shopify_inventory_item_id !== variant.inventoryItem.id) return "eltérő Shopify-azonosító";
  const sku = trim(variant.sku);
  const barcode = trim(row.barcode);
  const remoteBarcode = trim(variant.barcode);
  if (!sku || sku !== trim(row.sku) || ![trim(row.barcode),trim(row.internal_sku)].includes(sku) ||
      (remoteBarcode && remoteBarcode !== barcode) ||
      (barcode && sku !== barcode && !remoteBarcode)) return "eltérő SKU vagy vonalkód";
  return "";
}

export function planShopifyColors(product, rows) {
  const result = { optionId:null, renames:[], patches:{}, skipped:[], approved:[] };
  const skipAll = message => ({ ...result, skipped:[message] });
  if (!validId(product?.id,"Product") || !["ACTIVE","DRAFT","UNLISTED"].includes(product.status))
    return skipAll("archivált vagy ismeretlen Shopify-termék");
  const colors = product.options?.filter(o => colorField(o.name)) ?? [];
  if (colors.length !== 1) return skipAll("nincs egyetlen azonosítható színopció");
  const color = colors[0];
  if (!validId(color.id,"ProductOption") || color.linkedMetafield) return skipAll("kötött vagy azonosíthatatlan színopció");
  result.optionId = color.id;
  const values = color.optionValues || [];
  const variants = product.variants;
  if (!Array.isArray(variants) || !variants.length || !values.length ||
      !unique(variants.map(v => v.id)) || !unique(values.map(v => v.id)) ||
      !unique(variants.map(v => trim(v.sku)).filter(Boolean)) ||
      !unique(variants.map(v => trim(v.barcode)).filter(Boolean)) ||
      !unique(variants.map(v => v.inventoryItem?.id).filter(Boolean)) ||
      !unique(rows.map(r => r.shopify_variant_id)) || !unique(rows.map(r => r.variant_id)) ||
      !unique(rows.map(r => r.shopify_inventory_item_id))) return skipAll("hiányos vagy többszörös párosítás");
  const local = new Map(rows.map(r => [r.shopify_variant_id,r]));
  if (rows.some(row => !variants.some(v => v.id === row.shopify_variant_id)))
    return skipAll("a helyi párosítás hiányzik a Shopify termékből");
  const members = new Map(values.map(v => [v.id,[]]));
  for (const variant of variants) {
    if (!Array.isArray(variant.selectedOptions) || variant.selectedOptions.length !== product.options.length ||
        variant.selectedOptions.some(s => !validId(s.optionValue?.id,"ProductOptionValue")))
      return skipAll("hiányos Shopify-variánsopciók");
    const selections = variant.selectedOptions?.filter(s => s.name === color.name) || [];
    const choice = selections[0];
    const option = values.find(v => v.id === choice?.optionValue?.id);
    if (selections.length !== 1 || !option || option.name !== choice.value || !option.hasVariants)
      return skipAll("hiányos Shopify-opcióadatok");
    members.get(option.id).push(variant);
  }

  const candidates = [];
  for (const value of values) {
    const group = members.get(value.id);
    if (!group.length && !value.hasVariants) continue;
    const skip = why => result.skipped.push(value.name + " · " + why);
    if (!group.length || !validId(value.id,"ProductOptionValue") || !trim(value.name) ||
        value.linkedMetafieldValue || value.swatch?.color || value.swatch?.image) {
      skip("kötött, saját mintás vagy hiányos opció");
      continue;
    }
    const error = group.map(v => verifiedMember(local.get(v.id),v,product.id)).find(Boolean);
    if (error) { skip(error); continue; }
    const sources = group.map(v => local.get(v.id));
    const first = sources[0];
    const name = trustedColorName(first);
    const hex = hexColor(first.master_hex);
    if (sources.some(row => row.brand_id !== first.brand_id || row.master_color_id !== first.master_color_id ||
        trustedColorName(row) !== name || hexColor(row.master_hex) !== hex)) {
      skip("a közös színhez tartozó variánsok eltérnek");
      continue;
    }
    candidates.push({ id:value.id, before:value.name, name, hex, members:group.length });
  }

  for (const item of candidates) {
    const key = colorIdentityKey(item.name);
    // Include unused values. Even a swap or a case/diacritic collision can
    // collapse a colorway or leave a stale variant selected in other clients.
    if (values.some(v => v.id !== item.id && colorIdentityKey(v.name) === key) ||
        candidates.some(c => c.id !== item.id && colorIdentityKey(c.name) === key)) {
      result.skipped.push(item.before + " · ütköző színnév (" + item.name + ")");
      continue;
    }
    result.approved.push(item);
    if (item.before !== item.name) result.renames.push({ id:item.id, name:item.name });
    if (item.hex) result.patches[item.id.split("/").pop()] = { name:item.name,hex:item.hex };
  }
  return result;
}

const productQuery = `query AifReadColors($id:ID!,$after:String) {
  product(id:$id) {
    id handle status updatedAt
    palette:metafield(namespace:"custom",key:"aif_color_swatches") { type value compareDigest }
    options {
      id name position linkedMetafield { namespace key }
      optionValues { id name hasVariants linkedMetafieldValue swatch {color image {id}} }
    }
    variants(first:50,after:$after) {
      pageInfo { hasNextPage endCursor }
      nodes { id sku barcode inventoryItem {id} selectedOptions { name value optionValue {id} } }
    }
  }
}`;
const renameMutation = `mutation AifRenameColors($productId:ID!,$option:OptionUpdateInput!,$values:[OptionValueUpdateInput!]!) {
  productOptionUpdate(productId:$productId,option:$option,optionValuesToUpdate:$values,variantStrategy:LEAVE_AS_IS) {
    product { id }
    userErrors { message field code }
  }
}`;
const swatchMutation = `mutation AifSetColorSwatches($fields:[MetafieldsSetInput!]!) {
  metafieldsSet(metafields:$fields) {
    metafields { namespace key type value }
    userErrors { message field }
  }
}`;

async function readProduct(api, id) {
  check(validId(id,"Product"),"Hibás Shopify-termékazonosító.");
  let product, after=null;
  const variants = [];
  do {
    const res = await api.shopifyGraphql(productQuery,{id,after});
    const p = res?.data?.product;
    check(!res?.errors?.length && p?.id === id && p.updatedAt && Array.isArray(p.options) &&
      Array.isArray(p.variants?.nodes) && typeof p.variants?.pageInfo?.hasNextPage === "boolean",
      "Hiányos Shopify-termékadatok.");
    const {variants:page,...header} = p;
    check(!product || same(header,product),"A termék megváltozott lapozás közben.");
    product = header;
    variants.push(...page.nodes);
    check(variants.length <= 2048,"Túl sok Shopify-variáns.");
    if (!page.pageInfo.hasNextPage) break;
    check(page.nodes.length && page.pageInfo.endCursor && page.pageInfo.endCursor !== after,"Hibás Shopify-lapozás.");
    after=page.pageInfo.endCursor;
  } while (true);
  return {...product,variants};
}

function paletteChange(product, plan) {
  if (!Object.keys(plan.patches).length) return null;
  const field = product.palette;
  let stored = { version:1, values:{} };
  if (field !== null) {
    check(field?.type === "json" && field.compareDigest,"Ismeretlen AllIn-színminta mező.");
    stored = JSON.parse(field.value);
    check(stored?.version === 1 && stored.values && typeof stored.values === "object" &&
      !Array.isArray(stored.values),"Ismeretlen színmintaformátum.");
  }
  const next = {...stored,values:{...stored.values,...plan.patches}};
  return same(stored,next) ? null : next;
}

function checkMutation(res, name) {
  const data = res?.data?.[name];
  check(!res?.errors?.length && Array.isArray(data?.userErrors),"A Shopify válasza hiányos.");
  check(!data.userErrors.length,data.userErrors.map(e => e.message).join(", "));
  return data;
}

// After a rename the value and option IDs, variant set, and all choices must
// remain the same. Never create, delete, combine, or move a SKU.
function verifyRename(before, after, plan) {
  const rename = new Map(plan.renames.map(r=>[r.id,r.name]));
  const options = before.options.map(o => ({...o,optionValues:o.optionValues.map(v=>({
    ...v,name:rename.get(v.id) ?? v.name
  }))}));
  const variants = before.variants.map(v=>({...v,selectedOptions:v.selectedOptions.map(s=>({
    ...s,value:rename.get(s.optionValue.id) ?? s.value
  }))}));
  check(same(after.options,options) && same(after.variants,variants) && same(after.palette,before.palette) &&
    before.status === after.status && before.handle === after.handle,
    "A visszaolvasott opciók eltérnek a tervtől. További írás leállítva.");
}

export async function inspectShopifyColors(api, productId, rows) {
  const product = await readProduct(api,productId);
  const plan = planShopifyColors(product,rows);
  const palette = paletteChange(product,plan);
  return {product,plan,palette};
}

// Called with the Shopify process lock. Refresh both sides after waiting for
// the lock. Shopify's option API has no compareDigest, so keep writes by ID
// minimal and verify them before publishing the digest-guarded JSON swatches.
export async function applyShopifyColors(api, preview, confirmLocal, onVerifiedRename = () => {}) {
  const {product,plan,palette} = preview;
  if (!plan.renames.length && !palette) return;
  const current = await readProduct(api,product.id);
  check(same(product,current),"A Shopify-termék megváltozott, új ellenőrzés szükséges.");
  await confirmLocal();
  let active=current;
  if (plan.renames.length) {
    const result = await api.shopifyGraphql(renameMutation,{
      productId:product.id,option:{id:plan.optionId},values:plan.renames
    });
    const data=checkMutation(result,"productOptionUpdate");
    check(data.product?.id === product.id,"A Shopify nem igazolta a színváltozást.");
    active=await readProduct(api,product.id);
    verifyRename(product,active,plan);
    onVerifiedRename();
  }
  if (palette) {
    await confirmLocal();
    const res = await api.shopifyGraphql(swatchMutation,{fields:[{
      ownerId:active.id,namespace:"custom",key:"aif_color_swatches",type:"json",
      value:JSON.stringify(palette),compareDigest:active.palette?.compareDigest ?? null
    }]});
    const field = checkMutation(res,"metafieldsSet").metafields?.[0];
    check(field?.namespace==="custom" && field.key==="aif_color_swatches" && field.type==="json" &&
      same(JSON.parse(field.value),palette),"Hibás Shopify-színminta visszaigazolás.");
  }
}
