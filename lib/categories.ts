import type { Category } from "./constants";

const RULES: [Category, RegExp][] = [
  ["Medical/Hospital Supplies", /\b(medic(al|ines?)|hospital supplies|surgical|reagents?|drugs?|pharma\w*|diagnostics?|x-?ray|ambulance|pathology|syringes?|gloves|ventilator|laboratory (items|consumables|kits?))\b/gi],
  ["Electrical", /\b(electric(al)?|electrification|transformers?|wiring|solar|led|high ?mast|street ?lights?|lighting|cables?|d\.?g\.? sets?|generators?|substation|air ?condition\w*|fans?|inverters?|ups battery)\b/gi],
  ["IT/Hardware", /\b(computers?|laptops?|desktops?|printers?|servers?|software|cctv|network\w*|router|ups|scanner|projector|hardware|website|data entry|toners?|biometric)\b/gi],
  ["Stationery/Printing", /\b(stationery|printing|printed|books?|registers?|paper|forms|binding|booklets?|flex|banners?|calendars?)\b/gi],
  ["Catering/Food", /\b(catering|food(stuff)?s?|meals?|diet|canteen|rice|pulses|eggs?|vegetables?|tiffin|grocery|groceries|mid[- ]?day)\b/gi],
  ["Civil Works", /\b(civil|road|culvert|drain(age)?|bridge|building|construction|repair\w*|renovation|boundary wall|embankment|paver|concrete|c\.?c\.? road|bituminous|pcc|toilet|school room|tube ?well|water supply|pipeline|painting|earth ?work|guard ?wall)\b/gi],
];

/** Weighted vote: the portal's product category counts most, then title, then description. */
export function classify(title: string, productCategory = "", description = ""): Category {
  let best: Category = "Other";
  let bestScore = 0;
  for (const [category, re] of RULES) {
    const score =
      3 * (productCategory.match(re)?.length ?? 0) +
      2 * (title.match(re)?.length ?? 0) +
      (description.match(re)?.length ?? 0);
    if (score > bestScore) [best, bestScore] = [category, score];
  }
  return best;
}
