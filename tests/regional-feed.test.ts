import assert from "node:assert/strict";
import test from "node:test";
import { feedConfig, validateSnapshot } from "../lib/ingestion/feed";

const config = feedConfig({REGIONAL_FEED_PORTAL:"tenders.wb.gov.in",REGIONAL_FEED_HOST:"example.gov.in",REGIONAL_FEED_URL:"https://example.gov.in/feed",REGIONAL_FEED_PERMISSION:"TEST ONLY"});
const now = Date.parse("2026-12-15T12:00:00Z");
const record = {tender_id:"2026_TEST_123_1",title:"Test Rampurhat road",department:"Test issuer",district:"Birbhum",source_url:"https://tenders.wb.gov.in/notice/123",closing_at:"2026-12-20T12:00:00+05:30",publisher:"Test issuer",evidence:"Fixture only",estimated_value:null,emd_amount:null};
const snapshot = {portal:config.portal,generated_at:"2026-12-15T11:00:00Z",records:[record]};
test("approved feed enforces freshness, region, ID uniqueness and stable notice links",()=>{
  assert.equal(validateSnapshot(snapshot,config,now).length,1);
  assert.deepEqual(validateSnapshot({...snapshot,records:[]},config,now),[]);
  for (const bad of [{...snapshot,generated_at:"2026-12-10T12:00:00Z"},{...snapshot,portal:"wbtenders.gov.in"},{...snapshot,records:[record,record]},{...snapshot,records:[{...record,district:"Kolkata"}]},{...snapshot,records:[{...record,closing_at:"2026-12-14T12:00:00+05:30"}]},{...snapshot,records:[{...record,source_url:"https://unapproved.example/notice"}]}]) assert.throws(()=>validateSnapshot(bad,config,now));
  const rows=Array.from({length:26},(_,i)=>({...record,tender_id:"2026_TEST_"+(i+123)+"_1"}));
  rows[25]=rows[0]!;
  assert.throws(()=>validateSnapshot({...snapshot,records:rows},config,now));
});
test("feed configuration fails closed without documented permission or exact HTTPS host",()=>{
  assert.throws(()=>feedConfig({}));
  const env={REGIONAL_FEED_PORTAL:config.portal,REGIONAL_FEED_HOST:"example.gov.in",REGIONAL_FEED_PERMISSION:"TEST ONLY"};
  assert.throws(()=>feedConfig({...env,REGIONAL_FEED_URL:"https://evil.example/feed"}));
  assert.throws(()=>feedConfig({...env,REGIONAL_FEED_URL:"http://example.gov.in/feed"}));
  assert.throws(()=>feedConfig({...env,REGIONAL_FEED_URL:"https://secret@example.gov.in/feed"}));
});
