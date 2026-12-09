import Link from "next/link";
import { FileSearch } from "lucide-react";
import { BUSINESS } from "@/lib/business";

export function Header() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-emerald-800">
          <FileSearch className="h-5 w-5" aria-hidden /> {BUSINESS.brand}
        </Link>
        <div className="flex items-center gap-4 text-sm font-medium text-slate-700">
          <Link href="/pricing">Pricing</Link>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/onboarding" className="btn hidden sm:inline-flex">Free trial</Link>
        </div>
      </nav>
    </header>
  );
}
