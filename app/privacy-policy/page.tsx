import type { Metadata } from "next";
import { LegalPage, SupportContact } from "@/components/LegalPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>{BUSINESS.brand} is operated by {BUSINESS.legalName} (Udyam: {BUSINESS.udyam}), the data fiduciary for the personal data described here. We process it in line with the Digital Personal Data Protection Act, 2023, the Information Technology Act, 2000 and the rules made under them, as they come into force.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Account details: name or firm name, WhatsApp number and email address.</li>
        <li>Alert preferences: districts, trade categories, keywords and channel choices.</li>
        <li>Payment records: order ID, plan, amount and status. Card, UPI and bank details are entered with Cashfree and never reach our servers.</li>
        <li>Technical data: IP address for security and rate limiting, delivery logs of the alerts we send, and a sign-in cookie.</li>
      </ul>
      <h2>Why we use it</h2>
      <ul>
        <li>To create and secure your account and verify your contact details.</li>
        <li>To match tenders to your preferences and send the alerts you asked for.</li>
        <li>To process payments, keep accounting records and answer support requests.</li>
        <li>To prevent abuse and meet legal obligations.</li>
      </ul>
      <p>We rely on the consent you give at registration. We do not sell personal data or use it for third-party advertising.</p>
      <h2>Who processes data for us</h2>
      <ul>
        <li>Cloudflare (website hosting) and Neon (database).</li>
        <li>Meta Platforms (WhatsApp Business messaging) and Resend (email delivery).</li>
        <li>Cashfree Payments (payment processing).</li>
        <li>GitHub (scheduled jobs that prepare and send alerts).</li>
      </ul>
      <p>Some of these providers process data outside India. We may also disclose data when the law or a competent authority requires it.</p>
      <h2>Cookies</h2>
      <p>We set one essential cookie to keep you signed in for up to 30 days. We use no advertising or tracking cookies. The Cashfree checkout may set its own cookies.</p>
      <h2>Retention and security</h2>
      <p>We keep account data while your account exists. On a deletion request we erase it within 30 days, except payment and tax records that the law requires us to keep. Data is encrypted in transit and access is limited to people who need it. No system is perfectly secure; we will notify affected users and authorities of a personal data breach as the law requires.</p>
      <h2>Your rights</h2>
      <p>You may ask to access, correct or erase your data, withdraw consent, nominate a person to exercise your rights, or raise a grievance. Withdrawing consent stops alerts; you can also switch channels off in your dashboard. The service is meant for businesses and persons aged 18 or over.</p>
      <h2>Grievance Officer</h2>
      <p>Write to the Grievance Officer using the details below. We acknowledge grievances within 48 hours and aim to resolve them within 30 days.</p>
      <SupportContact />
      <h2>Changes</h2>
      <p>We will post changes here and update the date above. We will tell registered users about material changes.</p>
    </LegalPage>
  );
}
