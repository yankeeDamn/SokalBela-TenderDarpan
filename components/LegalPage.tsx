import { BUSINESS } from "@/lib/business";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="legal mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-sm">Last updated: {BUSINESS.policyDate}</p>
      {children}
    </article>
  );
}

export function SupportContact() {
  const { supportEmail, supportPhone } = BUSINESS;
  return (
    <ul>
      {supportEmail && <li>Email: <a href={`mailto:${supportEmail}`}>{supportEmail}</a></li>}
      {supportPhone && <li>Phone: <a href={`tel:${supportPhone.replace(/[^\d+]/g, "")}`}>{supportPhone}</a></li>}
      <li>Post: {BUSINESS.legalName}, {BUSINESS.addressLines.join(", ")}</li>
    </ul>
  );
}
