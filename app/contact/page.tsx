import type { Metadata } from "next";
import { LegalPage, SupportContact } from "@/components/LegalPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Contact Us" };

export default function Contact() {
  return (
    <LegalPage title="Contact Us">
      <p><strong>{BUSINESS.brand}</strong> is a unit of <strong>{BUSINESS.legalName}</strong> (Udyam: {BUSINESS.udyam}).</p>
      <h2>Registered address</h2>
      <address className="mb-3 not-italic">
        {BUSINESS.legalName}<br />
        {BUSINESS.addressLines.map((line) => <span key={line}>{line}<br /></span>)}
      </address>
      <h2>Support</h2>
      <SupportContact />
      <p>Support hours: Monday to Saturday, 10:00 AM to 6:00 PM IST, except public holidays. We reply within 2 working days. For payment questions, include your Cashfree order ID.</p>
    </LegalPage>
  );
}
