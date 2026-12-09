import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, SupportContact } from "@/components/LegalPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Terms & Conditions" };

export default function Terms() {
  return (
    <LegalPage title="Terms & Conditions">
      <p>These terms govern your use of {BUSINESS.brand}, operated by {BUSINESS.legalName} (Udyam: {BUSINESS.udyam}). By registering or paying you accept them.</p>
      <h2>The service</h2>
      <p>We collect publicly available tender and bid notices relating to West Bengal, organise them and send alerts matching your preferences. We are a private information service. We are not affiliated with or endorsed by the Government of West Bengal, the Government of India, GeM or NIC, and we do not accept or submit bids.</p>
      <h2>Accuracy and your responsibility</h2>
      <p>Notices are collected automatically and may be delayed, incomplete, wrongly classified or out of date. A tender or corrigendum may be missed. The official portal and tender documents are the only authoritative source. Check values, EMD, eligibility and deadlines there before you act.</p>
      <h2>Account</h2>
      <p>You must give accurate details, be at least 18, and use contact details that belong to you or your firm. Keep your one-time codes private. One free trial is allowed per person or firm.</p>
      <h2>Trial and passes</h2>
      <ul>
        <li>New accounts get a free 7-day trial.</li>
        <li>The Monthly Contractor Pass costs ₹499 for 30 days. The Annual Pro Pass costs ₹3,999 for 365 days.</li>
        <li>Passes are one-time prepaid purchases that do not renew automatically. A new pass extends any remaining time.</li>
        <li>Prices may change for future purchases; a pass already bought is not affected.</li>
        <li>Refunds are governed by our <Link href="/refund-policy">Refund Policy</Link>.</li>
      </ul>
      <h2>Messaging</h2>
      <p>You consent to receive service messages and alerts on WhatsApp and email. Delivery depends on Meta, email providers and your network and is not guaranteed. You can switch channels off in your dashboard.</p>
      <h2>Acceptable use</h2>
      <p>Do not scrape, resell or redistribute the service in bulk, share one account across unrelated businesses, interfere with its operation or use it unlawfully. We may suspend accounts that do.</p>
      <h2>Liability</h2>
      <p>To the extent the law allows, the service is provided as is. We are not liable for lost bids, forfeited deposits, lost profit or other indirect loss. Our total liability for any claim is limited to the amount you paid us in the twelve months before it. Nothing here limits rights that cannot be limited under Indian consumer law.</p>
      <h2>Governing law</h2>
      <p>Indian law applies. Courts having jurisdiction over Rampurhat, Birbhum, West Bengal have exclusive jurisdiction, without affecting a consumer’s statutory right to approach a consumer commission.</p>
      <h2>Contact</h2>
      <SupportContact />
    </LegalPage>
  );
}
