import Link from "next/link";
import { BUSINESS } from "@/lib/business";

const LINKS = [
  ["/privacy-policy", "Privacy Policy"],
  ["/terms", "Terms & Conditions"],
  ["/refund-policy", "Refund Policy"],
  ["/contact", "Contact Us"],
  ["/pricing", "Pricing"],
] as const;

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-8 text-sm text-slate-600">
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {LINKS.map(([href, label]) => <li key={href}><Link href={href} className="hover:underline">{label}</Link></li>)}
        </ul>
        <p className="font-medium text-slate-800">
          A unit of {BUSINESS.legalName} (Udyam: {BUSINESS.udyam})
        </p>
        <p className="text-xs">
          {BUSINESS.brand} is a private information service. It is not affiliated with any government body, GeM or NIC.
          Always confirm tender details on the official portal before bidding.
        </p>
      </div>
    </footer>
  );
}
