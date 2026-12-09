/**
 * West Bengal pincode and place-name → district mapper.
 * Priority: district named in the work text → town/block named in the work text
 * → pincode → district/town named in the department chain.
 */
import type { District } from "./constants";

const DISTRICT_ALIASES: [RegExp, District][] = (
  [
    ["alipur ?duar", "Alipurduar"], ["bankura", "Bankura"], ["birbhum", "Birbhum"],
    ["coo?ch ?behar|koch ?bihar", "Cooch Behar"], ["dakshin dinajpur|south dinajpur", "Dakshin Dinajpur"],
    ["darjeeling", "Darjeeling"], ["hooghly|hugli", "Hooghly"], ["howrah", "Howrah"],
    ["jalpaiguri", "Jalpaiguri"], ["jhargram", "Jhargram"], ["kalimpong", "Kalimpong"],
    ["kolkata|calcutta", "Kolkata"], ["malda|maldah", "Malda"], ["murshidabad", "Murshidabad"],
    ["nadia", "Nadia"], ["north (?:24|twenty ?four) parganas|24 parganas ?\\(? ?north", "North 24 Parganas"],
    ["south (?:24|twenty ?four) parganas|24 parganas ?\\(? ?south", "South 24 Parganas"],
    ["pas?chim (?:bardhaman|burdwan|barddhaman)", "Paschim Bardhaman"],
    ["purba (?:bardhaman|burdwan|barddhaman)", "Purba Bardhaman"],
    ["pas?chim (?:medinipur|midnapore)|west midnapore", "Paschim Medinipur"],
    ["purba (?:medinipur|midnapore)|east midnapore", "Purba Medinipur"],
    ["puruli?ya", "Purulia"], ["uttar dinajpur|north dinajpur", "Uttar Dinajpur"],
  ] as [string, District][]
).map(([p, d]) => [new RegExp(`\\b(?:${p})\\b`, "i"), d]);

// Towns, subdivisions, blocks and municipalities. Ambiguous words are deliberately left out.
const PLACES: Record<District, string[]> = {
  Alipurduar: ["falakata", "kumargram", "madarihat", "kalchini"],
  Bankura: ["bishnupur", "khatra", "sonamukhi", "barjora", "chhatna", "onda", "kotulpur"],
  Birbhum: ["rampurhat", "suri sadar", "suri municipality", "bolpur", "santiniketan", "sainthia", "nalhati",
    "murarai", "dubrajpur", "mayureswar", "mohammad bazar", "md\\.? bazar", "labpur", "nanoor", "ilambazar",
    "khoyrasol", "rajnagar block", "tarapith", "mallarpur"],
  "Cooch Behar": ["dinhata", "mathabhanga", "tufanganj", "mekhliganj"],
  "Dakshin Dinajpur": ["balurghat", "gangarampur", "buniadpur", "kushmandi"],
  Darjeeling: ["siliguri", "kurseong", "mirik", "naxalbari", "matigara", "phansidewa"],
  Hooghly: ["chinsurah", "chuchura", "serampore", "chandannagar", "arambagh", "tarakeswar", "singur",
    "pandua", "uttarpara", "rishra", "bansberia"],
  Howrah: ["uluberia", "bagnan", "domjur", "amta", "shyampur block", "sankrail"],
  Jalpaiguri: ["mal municipality", "dhupguri", "maynaguri", "malbazar"],
  Jhargram: ["gopiballavpur", "binpur", "nayagram"],
  Kalimpong: ["gorubathan", "pedong"],
  Kolkata: ["kmc", "alipore", "behala", "tollygunge", "bhowanipore", "ballygunge", "shyambazar", "jadavpur"],
  Malda: ["english bazar", "old malda", "chanchal", "gazole", "kaliachak", "harishchandrapur"],
  Murshidabad: ["berhampore", "baharampur", "jangipur", "raghunathganj", "kandi", "lalbagh", "domkal",
    "farakka", "dhuliyan", "beldanga", "jiaganj", "sagardighi"],
  Nadia: ["krishnanagar", "ranaghat", "kalyani", "nabadwip", "chakdaha", "tehatta", "santipur", "shantipur"],
  "North 24 Parganas": ["barasat", "barrackpore", "basirhat", "bongaon", "bidhannagar", "salt ?lake",
    "new ?town", "dum ?dum", "habra", "naihati", "kamarhati", "panihati"],
  "Paschim Bardhaman": ["asansol", "durgapur", "raniganj", "kulti", "jamuria", "andal", "pandabeswar",
    "kanksa", "chittaranjan"],
  "Paschim Medinipur": ["kharagpur", "ghatal", "midnapore town", "medinipur town", "garhbeta", "debra", "belda"],
  "Purba Bardhaman": ["katwa", "kalna", "memari", "guskara", "ausgram", "bhatar", "galsi", "jamalpur block",
    "burdwan municipality", "bardhaman municipality"],
  "Purba Medinipur": ["tamluk", "haldia", "contai", "kanthi", "egra", "digha", "panskura", "nandigram", "mecheda"],
  Purulia: ["raghunathpur", "jhalda", "manbazar", "adra", "balarampur block"],
  "South 24 Parganas": ["diamond harbour", "baruipur", "canning", "kakdwip", "sonarpur", "budge budge",
    "maheshtala", "sagar island"],
  "Uttar Dinajpur": ["raiganj", "islampur", "kaliyaganj", "dalkhola", "chopra"],
};
const PLACE_PATTERNS: [RegExp, District][] = (Object.entries(PLACES) as [District, string[]][]).map(
  ([d, words]) => [new RegExp(`\\b(?:${words.join("|")})\\b`, "i"), d],
);

const DAKSHIN_DINAJPUR_PINS = new Set(["733101", "733102", "733103", "733124", "733125", "733126"]);

export function districtFromPincode(pin: string | null | undefined): District | null {
  const p = (pin ?? "").replace(/\s/g, "");
  if (!/^7[0-4]\d{4}$/.test(p)) return null;
  const three = p.slice(0, 3);
  const four = p.slice(0, 4);
  if (three === "713") return four === "7132" || four === "7133" ? "Paschim Bardhaman" : "Purba Bardhaman";
  if (three === "721") {
    if (four === "7214" || four === "7216") return "Purba Medinipur";
    if (four === "7215") return "Jhargram";
    return "Paschim Medinipur";
  }
  if (three === "733") {
    if (DAKSHIN_DINAJPUR_PINS.has(p)) return "Dakshin Dinajpur";
    return four === "7332" || p === "733134" || p === "733129" || p === "733130" ? "Uttar Dinajpur" : null;
  }
  if (three === "734") return p === "734301" || p === "734316" ? "Kalimpong" : "Darjeeling";
  if (three === "736") return p.startsWith("73612") ? "Alipurduar" : "Cooch Behar";
  if (three === "743") {
    if (four === "7433" || four === "7435") return "South 24 Parganas";
    if (four === "7431" || four === "7432" || four === "7434") return "North 24 Parganas";
    return null;
  }
  const simple: Record<string, District> = {
    "700": "Kolkata", "711": "Howrah", "712": "Hooghly", "722": "Bankura", "723": "Purulia",
    "731": "Birbhum", "732": "Malda", "735": "Jalpaiguri", "741": "Nadia", "742": "Murshidabad",
  };
  return simple[three] ?? null;
}

export function extractWbPincode(text: string): string | null {
  for (const m of text.matchAll(/(?<![\d/])(7[0-4]\d)[ ]?(\d{3})(?![\d/])/g)) {
    const pin = m[1]! + m[2]!;
    if (districtFromPincode(pin)) return pin;
  }
  return null;
}

function byName(text: string): District | null {
  return DISTRICT_ALIASES.find(([re]) => re.test(text))?.[1] ?? null;
}
function byPlace(text: string): District | null {
  return PLACE_PATTERNS.find(([re]) => re.test(text))?.[1] ?? null;
}

export function resolveDistrict(input: {
  workText: string; // title, description, work location, consignee city
  pincode?: string | null;
  department?: string | null;
}): District | null {
  const work = input.workText;
  const pin = input.pincode || extractWbPincode(work);
  const fromPin = districtFromPincode(pin);
  const direct = byName(work) ?? byPlace(work);
  if (direct) return direct;
  if (fromPin) return fromPin;
  const dept = input.department ?? "";
  // Office towns are more specific than "Kolkata", which appears in many head-office chains.
  const fromDept = byPlace(dept) ?? byName(dept);
  if (fromDept) return fromDept;
  if (/\b(?:burdwan|bardhaman|barddhaman)\b/i.test(`${work} ${dept}`)) return "Purba Bardhaman";
  return null;
}
