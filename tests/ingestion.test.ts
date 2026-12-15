import assert from "node:assert/strict";
import test from "node:test";
import { isTenderAdmin } from "../lib/ingestion/admin";
import { parseBatch, checkedDate, officialUrl } from "../lib/ingestion/validation";
import { readNotice } from "../scripts/ingestion/icmr";
import { matches } from "../lib/matching";
import { emailContent } from "../lib/notify/digest-email";

const id="GEM/2026/B/8288420";
const url="https://www.icmr.gov.in/icmrobject/uploads/Tender/1796638137_gem-bidding-101825577.pdf";
const title=`Bid document ${id} for procurement of Split Air Conditioner at ICMR-NIRBI, Kolkata`;
const pdf=`Bid Number: ${id} Bid End Date/Time 24-12-2026 18:00:00 Estimated Bid Value 9045000 EMD Detail Required No ePBG Detail Consignees/Reporting Officer and Quantity 700010,Beliaghata, Kolkata`;
test("publisher evidence drives search fields and the matching email", () => {
  const { tender:t }=readNotice(title,url,"Dec. 24, 2026",pdf);
  assert.equal(t.closing_at,"2026-12-24T12:30:00.000Z");
  assert.equal(t.estimated_value,9045000);
  assert.equal(t.emd_amount,0);
  assert.equal(t.category,"Electrical");
  const prefs={ districts:["Kolkata"], categories:["Electrical"], keywords:[], exclude_keywords:[] };
  const row={ ...t,id:"1",content_hash:"test",department:t.department!,district:t.district!,pincode:t.pincode!,closing_at:t.closing_at!,
    estimated_value:String(t.estimated_value),emd_amount:String(t.emd_amount),boq_summary:null,reference_no:null };
  assert.ok(matches(row,prefs));
  assert.ok(!matches(row,{...prefs,districts:["Birbhum"]}));
  const email=emailContent("Tester",[row],"daily");
  for(const fact of [id,url,"90,45,000","24 Dec 2026"]) assert.ok(email.text.includes(fact),fact);
  assert.throws(()=>readNotice(title,url,"Dec. 25, 2026",pdf));
  assert.throws(()=>readNotice(title,url,"Dec. 24, 2026",pdf.replace(id,"GEM/2026/B/123")));
  assert.equal(readNotice(title,url,"Dec. 24, 2026",pdf.replace("Required No","Unspecified")).tender.emd_amount,null);
});
test("imports enforce district, date, source, amounts, duplicate IDs and administrator identity",()=>{
  const r=readNotice(title,url,"Dec. 24, 2026",pdf);
  const row={...r.tender,publisher:r.publisher,evidence:r.evidence};
  const batch={portal:r.tender.portal,permission:"ICMR published reuse policy",records:[row]};
  assert.equal(parseBatch(batch).records.length,1);
  for(const bad of [{emd_amount:-1},{district:"Delhi"},{source_url:"https://example.com/notice"},{closing_at:"2026-02-30T10:00:00+05:30"}])
    assert.throws(()=>parseBatch({...batch,records:[{...row,...bad}]}));
  assert.throws(()=>parseBatch({...batch,records:[row,row]}));
  assert.throws(()=>officialUrl("https://www.icmr.gov.in@bad.example/x",r.tender.portal));
  assert.throws(()=>checkedDate("2026-12-24"));
  process.env.TENDER_ADMIN_EMAILS="operator@example.com";
  assert.equal(isTenderAdmin({email:"operator@example.com",email_verified_at:null}),false);
  assert.equal(isTenderAdmin({email:"other@example.com",email_verified_at:"today"}),false);
  assert.equal(isTenderAdmin({email:"operator@example.com",email_verified_at:"today"}),true);
});
