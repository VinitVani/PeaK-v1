import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { hasAccount, readSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (!hasAccount()) redirect("/signup");
  if (await readSession()) redirect("/");
  return (
    <>
      <h1 className="text-[20px] font-semibold tracking-tight">Welcome back</h1>
      <p className="text-[13px] text-ink-2 mt-1 mb-5">Sign in to open your portfolios.</p>
      <LoginForm />
    </>
  );
}
