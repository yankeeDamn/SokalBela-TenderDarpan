import assert from "node:assert/strict";
import test from "node:test";
import { DISTRICTS } from "../lib/constants";
import { districtCoverage, districtSearch, DISTRICT_TILES, coverageBand } from "../lib/district-map";

test("district coverage preserves zero rows and omits unknown district from mapped totals",()=>{
  const rows=districtCoverage([{district:"Kolkata",count:"1",nearest:"2026-12-24T12:30:00Z"},{district:null,count:4,nearest:null}]);
  assert.equal(rows.length,23);
  assert.equal(rows.find(row=>row.district==="Kolkata")?.count,1);
  assert.equal(rows.find(row=>row.district==="Birbhum")?.count,0);
  assert.equal(rows.reduce((n,row)=>n+row.count,0),1);
  assert.equal(rows.find(row=>row.district==="Kolkata")?.nearest,"2026-12-24T12:30:00Z");
});
test("all districts have a distinct tile and a valid search link",()=>{
  assert.equal(new Set(DISTRICTS.map(d=>DISTRICT_TILES[d].join(","))).size,23);
  for(const d of DISTRICTS) assert.equal(new URL(districtSearch(d),"https://example.test").searchParams.get("district"),d);
  assert.deepEqual([0,1,3,4,10,11].map(coverageBand),[0,1,1,2,2,3]);
});
