// The same active brand + current variant code relation used by Admin Raktár.
// Ignore supplier codes, product suffixes and historical text. Group once for
// the whole export, including case/space collisions in older mapping tables.
export const masterColorJoin = `
  LEFT JOIN (
    SELECT bc.brand_id, lower(btrim(bc.color_code)) AS key,
           min(ct.id::text) AS color_id, min(ct.name_ro) AS name_ro, min(ct.hex) AS hex
      FROM aif_brand_color_codes bc
      JOIN aif_brands brand ON brand.id=bc.brand_id AND brand.is_active
      LEFT JOIN aif_color_types ct ON ct.id=bc.color_type_id AND ct.is_active
     WHERE bc.is_active AND btrim(bc.color_code)<>''
     GROUP BY bc.brand_id, lower(btrim(bc.color_code))
    HAVING count(*)=1 AND count(ct.id)=1
  ) AS aif_master
    ON aif_master.brand_id=m.brand_id AND aif_master.key=lower(btrim(v.color_code))`;

const missing = /^(?:n[./ ]?a\.?|na|nincs|ismeretlen|nincs megadva|none|null|unknown|undefined|necunoscut[aă]?|f[aă]r[aă] culoare|nespecificat[aă]?|default(?: title)?|various|not set|tbd)$/iu;

export function trustedColorName(row) {
  const name = String(row?.master_color_name || '').trim();
  const code = String(row?.color_code || '').trim();
  if (!row?.master_color_id || !/[\p{L}\p{N}]/u.test(code) || !name || name.length > 255 ||
      missing.test(code) || missing.test(name) || !/\p{L}/u.test(name) ||
      /[\p{Cc}\p{Cf}<>]|^[=+@]/u.test(name) || /^#?[a-f\d]{6}$/i.test(name) ||
      /^(?:[a-z]{0,3}\d+[a-z]{0,3}|\d+[a-z]+\d+)$/i.test(name)) return '';
  return name;
}
