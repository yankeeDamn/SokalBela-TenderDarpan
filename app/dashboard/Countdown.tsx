"use client";
import { useEffect, useState } from "react";

export function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  if (now === null) return <span>…</span>;
  const mins = Math.max(0, Math.floor((new Date(until).getTime() - now) / 60_000));
  return <span>{Math.floor(mins / 1440)}d {Math.floor((mins % 1440) / 60)}h {mins % 60}m left</span>;
}
