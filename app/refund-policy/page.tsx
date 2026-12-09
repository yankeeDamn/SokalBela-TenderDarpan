import type { Metadata } from "next";
import { LegalPage, SupportContact } from "@/components/LegalPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Refund & Cancellation Policy" };

export default function Refunds() {
  return (
    <LegalPage title="Refund & Cancellation Policy">
      <p>{BUSINESS.brand} ({BUSINESS.legalName}) sells digital subscription passes. Every new account can try the service free for 7 days before paying.</p>
      <h2>No refunds once a pass is active</h2>
      <p>A Monthly Contractor Pass (₹499) or Annual Pro Pass (₹3,999) is delivered instantly. Once it is active it is <strong>non-refundable and non-cancellable</strong>, including for unused days, change of mind, or not winning a tender.</p>
      <h2>Cancellation</h2>
      <p>There is no auto-renewal and nothing to cancel. Your access simply ends on the expiry date.</p>
      <h2>When we do refund</h2>
      <ul>
        <li>You were charged more than once for the same pass (duplicate charge).</li>
        <li>Money was debited but the pass was not activated and we cannot activate it.</li>
        <li>We permanently stop the service during your paid period (pro-rata refund of unused days).</li>
        <li>A refund is required by law.</li>
      </ul>
      <h2>How to request one</h2>
      <p>Contact us within 15 days of the charge with your registered number or email, the Cashfree order ID, the date and amount, and a bank or UPI statement showing the debit. We reply within 3 working days.</p>
      <p>Approved refunds go back to the original payment method and are started within 5 working days. Your bank may take a further 5 to 7 working days to show the credit. A failed payment that was never captured is normally reversed by your bank automatically.</p>
      <h2>Support</h2>
      <SupportContact />
    </LegalPage>
  );
}
