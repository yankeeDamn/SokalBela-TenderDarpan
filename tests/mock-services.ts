/** Fake GePNIC portal, GeM BidPlus, Resend, WhatsApp and Cashfree for local tests. */
import { createServer } from "node:http";

export const sent: { service: string; body: any }[] = [];
export const state = { closing: "30-Dec-2027 05:00 PM", cashfreeStatus: "ACTIVE", failWhatsapp: false };

const page = (body: string) => `<!DOCTYPE html><html><body>${body}</body></html>`;

function pdf(lines: string[]): Buffer {
  const content = `BT /F1 10 Tf 40 760 Td ${lines.map((l) => `(${l}) Tj 0 -14 Td`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

export function startMocks(port: number) {
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url!, "http://x");
    const html = (s: string) => { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(page(s)); };
    const json = (s: unknown, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(s)); };

    // ── GePNIC ──
    if (url.pathname === "/nicgep/app") {
      const p = url.searchParams.get("page");
      if (p === "FrontEndTendersByOrganisation" && !req.headers.referer)
        return html("<h1>Error</h1><p>Your session in the client area has expired.</p>");
      if (p === "FrontEndTendersByOrganisation")
        return html(`<table><tr><td>S.No</td><td>Organisation Name</td><td>Tender Count</td></tr>
          <tr><td>1</td><td>ZILLA PARISHAD</td><td><a href="/nicgep/app?component=%24DirectLink&page=list">2</a></td></tr></table>`);
      if (p === "list")
        return html(`<table><tr><td>S.No</td><td>e-Published Date</td><td>Closing Date</td><td>Opening Date</td><td>Title and Ref.No./Tender ID</td><td>Organisation Chain</td></tr>
          <tr><td>1.</td><td>01-Dec-2026 10:00 AM</td><td>${state.closing}</td><td>31-Dec-2027 05:00 PM</td>
            <td><a href="/nicgep/app?component=%24DirectLink&page=detail&id=1">[Construction of CC road and drain at Rampurhat-I block]</a> [WBZP/NIT-12/2026-27][2026_ZPHD_900001_1]</td><td>ZILLA PARISHAD||BIRBHUM ZILLA PARISHAD</td></tr>
          <tr><td>2.</td><td>01-Dec-2026 10:00 AM</td><td>20-Dec-2027 03:00 PM</td><td>21-Dec-2027 03:00 PM</td>
            <td><a href="/nicgep/app?component=%24DirectLink&page=detail&id=2">[Supply of solar street light [Phase II]]</a> [NIT/7][2026_ZPHD_900002_1]</td><td>ZILLA PARISHAD||ENGINEERING WING</td></tr></table>`);
      if (p === "detail") {
        const solar = url.searchParams.get("id") === "2";
        return html(`<table>
          <tr><td class="td_caption">Tender ID</td><td>2026_ZPHD_90000${solar ? 2 : 1}_1</td></tr>
          <tr><td>Tender Value in ₹</td><td>${solar ? "8,50,000" : "24,75,310"}</td><td>Product Category</td><td>${solar ? "Electrical Works" : "Civil Works - Roads"}</td></tr>
          <tr><td>EMD Amount in ₹</td><td>${solar ? "17,000" : "49,506"}</td></tr>
          <tr><td>Work Description</td><td>${solar ? "Installation of solar lamps" : "Cement concrete road with side drain"}</td></tr>
          <tr><td>Pincode</td><td>${solar ? "700001" : "731224"}</td><td>Location</td><td>${solar ? "Sainthia" : "Rampurhat"}</td></tr></table>`);
      }
      return html(`<h1>eProcurement</h1><a href="/nicgep/app?page=FrontEndTendersByOrganisation&service=page">Tenders by Organisation</a>`);
    }

    // ── GeM ──
    if (url.pathname === "/advance-search")
      return html(`<a href="#" id="tab">Search by Consignee Location</a>
        <div id="panel" style="display:none"><select id="s"><option value="">Select</option><option value="WEST BENGAL">WEST BENGAL</option></select>
        <select id="c"><option value="">Select city</option><option value="BIRBHUM">BIRBHUM</option></select>
        <button type="button" id="go">Search</button></div>
        <script>tab.onclick=()=>panel.style.display='block';
        go.onclick=()=>fetch('/search-bids',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
          body:new URLSearchParams({payload:JSON.stringify({searchType:'con',state_name_con:s.value,city_name_con:c.value}),csrf_bd_gem_nk:'tok'})})</script>`);
    if (url.pathname === "/search-bids") {
      const form = new URLSearchParams(body);
      if (form.get("csrf_bd_gem_nk") !== "tok") return json({}, 403);
      const p = JSON.parse(form.get("payload")!);
      const docs = p.page === 1 ? [{ b_id: [555], b_bid_number: ["GEM/2026/B/7000001"], b_category_name: ["Surgical Gloves and Reagent kits"],
        b_total_quantity: [500], ba_official_details_minName: ["Health and Family Welfare Department West Bengal"],
        final_start_date_sort: ["2026-12-01T10:00:00Z"], final_end_date_sort: ["2027-12-25T15:00:00Z"] }] : [];
      return json({ response: { response: { numFound: 1, docs } } });
    }
    if (url.pathname === "/showbidDocument/555") {
      res.writeHead(200, { "Content-Type": "application/pdf" });
      return res.end(pdf(["Bid Number: GEM/2026/B/7000001", "Estimated Bid Value 350000", "EMD Amount 7000", "Consignees/Reporting Officer", "1 ****731101,District Hospital"]));
    }

    // ── Providers ──
    if (url.pathname === "/emails") { sent.push({ service: "email", body: JSON.parse(body) }); return json({ id: "e1" }); }
    if (url.pathname.endsWith("/messages")) {
      if (state.failWhatsapp) return json({ error: "down" }, 500);
      sent.push({ service: "whatsapp", body: JSON.parse(body) });
      return json({ messages: [{ id: "w1" }] });
    }
    if (url.pathname === "/pg/orders" && req.method === "POST") {
      sent.push({ service: "cashfree", body: JSON.parse(body) });
      return json({ payment_session_id: "session_test" });
    }
    if (url.pathname.startsWith("/pg/orders/")) return json({ order_status: state.cashfreeStatus, order_amount: 3999, order_currency: "INR" });
    json({ error: "not found" }, 404);
  });
  server.listen(port);
  return { close: () => server.close() };
}
