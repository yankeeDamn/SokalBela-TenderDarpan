import type { District } from "./constants";

export const PILOT_AREAS = [
  { name: "Birbhum", district: "Birbhum", keyword: "", source: "https://birbhum.gov.in/notice_category/tenders/", policy: "https://birbhum.gov.in/website-policies/" },
  { name: "Rampurhat", district: "Birbhum", keyword: "Rampurhat", source: "https://birbhum.gov.in/notice_category/tenders/", policy: "https://birbhum.gov.in/website-policies/" },
  { name: "Purba Bardhaman", district: "Purba Bardhaman", keyword: "", source: "https://purbabardhaman.nic.in/notice_category/tenders/", policy: "https://purbabardhaman.nic.in/website-policies/" },
  { name: "Paschim Bardhaman", district: "Paschim Bardhaman", keyword: "", source: "https://paschimbardhaman.gov.in/notice_category/tenders/", policy: "https://paschimbardhaman.gov.in/website-policies/" },
] as const satisfies readonly {name:string;district:District;keyword:string;source:string;policy:string}[];

export function pilotSearch(area: typeof PILOT_AREAS[number]) {
  const params = new URLSearchParams({ district: area.district });
  if (area.keyword) params.set("q", area.keyword);
  return "/?" + params.toString();
}
