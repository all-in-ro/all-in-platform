// One decision for the product CSV, saved CSVs, reconciliation and the audit.
// Only exact structured AllIn fields are evidence. Never parse a marketing title,
// an SKU, a colour or a fragment such as "cap", "softshell" or "training".
const key = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const apparel = "Apparel & Accessories > ";
const clothing = apparel + "Clothing > ";
const tops = clothing + "Clothing Tops";
const outerwear = clothing + "Outerwear > ";
const accessories = apparel + "Clothing Accessories > ";
const bags = "Luggage & Bags > ";
const rules = new Map(), aliases = new Map();

function add(id, type, path, names, departments = "clothing") {
  rules.set(id, { type, path, departments: departments.split(" ") });
  for (const name of names.split("|")) {
    const k = key(name);
    if (!k || (aliases.has(k) && aliases.get(k) !== id)) throw new Error("Ambiguous AllIn alias: " + name);
    aliases.set(k, id);
  }
}

// Type is the store's Romanian collection key. More specific descriptions stay
// in the AllIn record and tags. A Shopify taxonomy path is verified before use.
add("pants", "Pantaloni", clothing + "Pants",
  "pantaloni|pantalon|pantaloni lungi|pantaloni softshell|pantalon softshell|pantaloni trening|pantaloni de trening|pants|trousers|softshell pants|track pants|sweatpants|joggers|nadrág|nadrágok|hosszúnadrág|melegítőnadrág|softshell nadrág");
add("ski", "Pantaloni", outerwear + "Snow Pants & Suits > Snow Pants",
  "pantaloni ski|pantaloni schi|pantaloni de schi|pantaloni de ski|pantalon ski|ski pants|snow pants|sínadrág|sínadrágok");
add("shorts", "Pantaloni scurți", clothing + "Shorts",
  "pantaloni scurți|pantalon scurt|șort|șorturi|shorts|rövidnadrág|rövidnadrágok");
add("leggings", "Colanti", clothing + "Pants > Leggings",
  "colanți|colant|colanți scurți|colanți lungi|leggings|legging|jegar|cicanadrág|cicanadrágok|testnadrág");
add("swim", "Șorturi de baie", clothing + "Swimwear > Swim Shorts",
  "șorturi de baie|șort de baie|șorturi baie|swim shorts|fürdőnadrág|fürdőnadrágok");
add("jacket", "Jachete", outerwear + "Coats & Jackets",
  "jachete|jachetă|geacă|geci|jacheta softshell|jachete softshell|geaca softshell|geci softshell|jachete de iarna|geaca de iarna|jachete tehnice|jacheta ski|geaca ski|jacket|jackets|down jacket|softshell jacket|winter jacket|windbreaker|dzseki|dzsekik|kabát|kabátok|síkabát|softshell dzseki");
add("vest", "Veste", outerwear + "Vests",
  "vestă|veste|vest|vests|vest jacket|puffer vest|gilet|mellény|mellények");
add("tee", "Tricouri", tops + " > T-Shirts",
  "tricou|tricouri|t shirt|t shirts|tshirt|tshirts|tee|tees|póló|pólók");
add("top", "Bluza", tops, "bluză|bluze|blúz|blúzok|felső|felsők|longsleeve|long sleeve");
add("hoodie", "Hanorac", tops + " > Hoodies",
  "hanorac|hanorace|hanorac cu gluga|hoodie|hoodies|kapucnis pulóver|kapucnis felső|kapucnis pulóverek");
add("sweat", "Hanorac", tops + " > Sweatshirts", "sweatshirt|sweatshirts|hanorac fără glugă");
add("fleece", "Polar", tops + " > Sweatshirts", "polar|polare|fleece|polár felső|polár pulóver");
add("tracksuit", "Treninguri", clothing + "Activewear",
  "trening|treninguri|tracksuit|tracksuits|melegítő|melegítők|melegítő szett");
add("dress", "Rochii", clothing + "Dresses", "rochie|rochii|dress|dresses|egyberuha");
add("skirt", "Fuste", clothing + "Skirts", "fustă|fuste|skirt|skirts|szoknya|szoknyák");
add("thermalTop", "Lenjerie de corp", clothing + "Activewear > Activewear Tops > Base Layer Tops",
  "bluza termica|bluze termice|base layer top|thermal top|aláöltözet felső");
add("underlayer", "Lenjerie de corp", "", "lenjerie de corp|lenjerie termică|aláöltözet|aláöltözetek|base layer");
add("boxer", "Boxeri", clothing + "Men's Undergarments > Men's Underwear > Boxer Briefs",
  "boxer|boxeri|boxer briefs|boxeralsó|boxeralsók", "clothing accessories");
add("socks", "Șosete", clothing + "Socks", "șosetă|șosete|socks|sock|zokni|zoknik", "clothing accessories");
add("shoes", "Pantofi sport", apparel + "Shoes",
  "pantofi sport|pantof sport|adidași|tenisi|sneakers|trainers|sportcipő|sportcipők|sports shoes", "footwear");
add("slides", "Papuci", apparel + "Shoes > Slippers",
  "papuc|papuci|șlap|șlapi|slippers|slides|slide|flip flop|flip flops|flipflops|flipflop|papucs|papucsok", "footwear");
add("beanie", "Caciula", accessories + "Hats > Beanies",
  "căciulă|căciuli|beanie|beanies|kötött sapka|téli sapka|téli sapkák", "accessories");
add("cap", "Sepci", accessories + "Hats > Baseball Caps",
  "șapcă|șepci|baseball cap|baseball caps|baseball sapka|baseball sapkák|siltes sapka", "accessories");
add("gloves", "Mănuși", accessories + "Gloves & Mittens",
  "mănușă|mănuși|gloves|mittens|kesztyű|kesztyűk", "accessories");
add("bandana", "Bandană", accessories + "Bandanas & Headties",
  "bandană|bandane|bandanas|fejkendő", "accessories");
add("balaclava", "CAGULA", accessories + "Balaclavas", "cagulă|cagule|balaclava|símaszk", "accessories");
add("headband", "Bentita", accessories + "Hair Accessories > Headbands",
  "bentiță|bentițe|bentițe sport|headband|headbands|fejpánt|fejpántok", "accessories");
add("bag", "Genți", apparel + "Handbags, Wallets & Cases",
  "geantă|genți|bag|bags|táska|táskák|geantă sport|genți sport|sporttáska", "accessories");
add("backpack", "Genți", bags + "Backpacks",
  "rucsac|rucsacuri|backpack|backpacks|sackpack|hátizsák|hátizsákok", "accessories");
add("beltbag", "Genți", bags + "Fanny Packs",
  "borsetă|borsete|waist bag|fanny pack|belt bag|övtáska|övtáskák", "accessories");

const divisions = new Map();
for (const [dept, names] of [
  ["clothing", "îmbrăcăminte|ruházat|clothing|apparel"],
  ["accessories", "accesorii|kiegészítők|kiegészítő|accessories"],
  ["footwear", "încălțăminte|incaltaminmte|lábbeli|lábbelik|cipők|footwear"],
]) for (const name of names.split("|")) divisions.set(key(name), dept);

// An exact subtype can refine a broad reference, in either language. Other
// combinations must be reviewed. Training, CAP, and supplier style codes alone
// are deliberately insufficient evidence for any family.
const refinements = new Map([
  ["pants", ["ski","shorts","leggings"]], ["shorts", ["swim"]],
  ["bag", ["backpack","beltbag"]], ["hoodie", ["sweat"]],
  ["top", ["tee","hoodie","sweat","fleece","thermalTop"]],
  ["underlayer", ["thermalTop"]],
]);
const problem = issue => ({ type: "", path: "", issue });

export function resolveAifShopifyClassification(row = {}) {
  const sub = [row.subcategory_name_ro, row.subcategory_name_hu, row.subcategory_code].map(key).filter(Boolean);
  const main = [row.category_name_ro, row.category_name_hu, row.category_code].map(key).filter(Boolean);
  const raw = key(row.product_type);
  const evidence = [...sub, raw, ...main].map(k => aliases.get(k)).filter(Boolean);
  const ids = new Set(evidence);
  // A specific category cannot be silently treated as a generic parent.
  if ([...sub,raw].some(k => aliases.get(k) === "pants" && /\b(softshell|trening|track)\b/.test(k)) &&
      ["shorts","ski","leggings"].some(id => ids.has(id))) {
    return problem("Eltérő nadrág-alkategóriák. Ellenőrizd a terméktípust.");
  }
  if (ids.has("underlayer") && ids.has("top")) ids.add("thermalTop");
  for (const [general, specific] of refinements) {
    if (specific.some(k => ids.has(k))) ids.delete(general);
  }
  if (!ids.size) return problem("Nincs egyértelmű AllIn-alkategória vagy terméktípus.");
  if (ids.size > 1) return problem("Ütköző AllIn-besorolás: " + [...ids].map(id => rules.get(id).type).join(" / "));
  const [id] = ids;
  const {type, path, departments} = rules.get(id);
  if ([...main,...sub].some(k => divisions.has(k) && !departments.includes(divisions.get(k)))) {
    return problem("A főkategória és a típus nem egyezik: " + type);
  }
  if (sub.length && !sub.some(k => aliases.has(k) || departments.includes(divisions.get(k)))) {
    return problem("Ismeretlen AllIn-alkategória: " + sub[0]);
  }
  if (!path) return problem("Aláöltözet: külön jelöld a felsőt vagy az alsót.");
  return { type, path, issue: "" };
}
