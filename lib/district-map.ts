import { DISTRICTS, type District } from "./constants";

export type DistrictAggregate = { district: string | null; count: number | string; nearest: string | null };
export type DistrictCoverage = { district: District; count: number; nearest: string | null };

// Schematic tiles, not legal boundaries, survey coordinates or tender locations.
export const DISTRICT_TILES: Record<District, readonly [number, number]> = {
  "Darjeeling":[1,1], "Kalimpong":[2,1], "Jalpaiguri":[3,1], "Alipurduar":[4,1],
  "Uttar Dinajpur":[1,2], "Cooch Behar":[4,2],
  "Dakshin Dinajpur":[2,3], "Malda":[1,4], "Murshidabad":[2,5],
  "Birbhum":[1,6], "Nadia":[3,6],
  "Paschim Bardhaman":[1,7], "Purba Bardhaman":[2,7],
  "Purulia":[1,8], "Bankura":[2,8], "Hooghly":[3,8], "North 24 Parganas":[4,8],
  "Jhargram":[1,9], "Paschim Medinipur":[2,9], "Howrah":[3,9], "Kolkata":[4,9],
  "Purba Medinipur":[2,10], "South 24 Parganas":[4,10],
};

export function districtCoverage(rows: DistrictAggregate[]): DistrictCoverage[] {
  const byDistrict = new Map(rows.map(row => [row.district, row]));
  return DISTRICTS.map(district => {
    const row = byDistrict.get(district);
    return { district, count: Number(row?.count ?? 0), nearest: row?.nearest ?? null };
  });
}
export function districtSearch(district: District) {
  return "/?" + new URLSearchParams({ district }).toString();
}
export function coverageBand(count: number): 0 | 1 | 2 | 3 {
  return count === 0 ? 0 : count <= 3 ? 1 : count <= 10 ? 2 : 3;
}
