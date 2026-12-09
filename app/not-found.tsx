import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md text-center">
      <h1 className="text-xl font-bold">Page not found</h1>
      <p className="mt-2 text-slate-600">The page may have moved, or the tender may have been removed.</p>
      <Link href="/" className="btn mt-4">Search tenders</Link>
    </div>
  );
}
