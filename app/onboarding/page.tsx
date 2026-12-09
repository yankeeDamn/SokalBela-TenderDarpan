import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { whatsappConfigured } from "@/lib/notify/whatsapp";
import { AuthForm } from "./AuthForm";

export const metadata: Metadata = { title: "Start your 7-day free trial" };
export const dynamic = "force-dynamic";

export default async function Onboarding() {
  if (await getCurrentUser()) redirect("/dashboard");
  return <AuthForm whatsappAvailable={whatsappConfigured()} />;
}
